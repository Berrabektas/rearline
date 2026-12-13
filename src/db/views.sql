-- Rearline görünümleri: ekranları besleyen hazır sorgular.
-- Eşikler policy_params tablosundan okunur (yarışma verisi + kural dosyası); SQL içinde sabit eşik yoktur.
-- Sayılar metne çevrilirken ondalık ayırıcı virgüldür: replace(printf('%g', x), '.', ',').

-- Parametreleri tek satırda toplar
CREATE VIEW v_params AS
SELECT
  (SELECT simulation_date FROM scenario LIMIT 1)                                        AS sim_date,
  (SELECT value FROM policy_params WHERE key = 'critical_days_of_supply_threshold')      AS dos_critical,
  (SELECT value FROM policy_params WHERE key = 'warning_days_of_supply_threshold')       AS dos_warning,
  (SELECT value FROM policy_params WHERE key = 'max_acceptable_risk_for_auto')           AS risk_auto,
  (SELECT value FROM policy_params WHERE key = 'crisis_risk_threshold')                  AS risk_crisis,
  (SELECT value FROM policy_params WHERE key = 'total_emergency_budget_usd')             AS budget_usd,
  (SELECT value FROM policy_params WHERE key = 'mc_consumption_pct')                     AS mc_consumption_pct;

-- Sefer riski: en son gözlemin ağırlıklı toplamı, 0-1 ölçeğinde.
-- Seviye: risk <= otonom risk sınırı DÜŞÜK, <= kriz eşiği YÜKSELMİŞ, üstü KRİTİK (yetki kurallarıyla aynı eşikler).
CREATE VIEW v_voyage_risk AS
WITH latest AS (
  SELECT ra.* FROM risk_assessments ra
  WHERE ra.id = (SELECT r2.id FROM risk_assessments r2 WHERE r2.voyage_id = ra.voyage_id ORDER BY r2.assessed_at DESC, r2.id DESC LIMIT 1)
),
w AS (
  SELECT
    COALESCE(SUM(CASE factor WHEN 'weather' THEN weight END), 0)    AS ww,
    COALESCE(SUM(CASE factor WHEN 'congestion' THEN weight END), 0) AS wc,
    COALESCE(SUM(CASE factor WHEN 'delay' THEN weight END), 0)      AS wd,
    NULLIF(SUM(weight), 0)                                          AS wt
  FROM risk_weights
),
scored AS (
  SELECT
    v.id AS voyage_id, v.vessel_id, ve.name AS vessel_name, v.supplier_id, v.status,
    v.origin_port_id, po.name AS origin_name, v.transit_port_id, pt.name AS transit_name, pt.status AS transit_status,
    v.destination_port_id, pd.name AS destination_name,
    v.departed_on, v.eta_planned, v.eta_revised,
    CAST(ROUND(julianday(v.eta_revised) - julianday(v.eta_planned)) AS INTEGER) AS delay_days,
    l.assessed_at, l.weather_score, l.congestion_score, l.delay_score,
    ROUND((w.ww * l.weather_score + w.wc * l.congestion_score + w.wd * l.delay_score) / w.wt / 100.0, 4) AS risk_score,
    s.route_disruption_risk AS supplier_route_risk
  FROM voyages v
  JOIN vessels ve ON ve.id = v.vessel_id
  JOIN ports po ON po.id = v.origin_port_id
  LEFT JOIN ports pt ON pt.id = v.transit_port_id
  JOIN ports pd ON pd.id = v.destination_port_id
  LEFT JOIN suppliers s ON s.id = v.supplier_id
  LEFT JOIN latest l ON l.voyage_id = v.id
  CROSS JOIN w
)
SELECT scored.*,
  CASE
    WHEN risk_score IS NULL THEN 'UNKNOWN'
    WHEN risk_score > p.risk_crisis THEN 'CRITICAL'
    WHEN risk_score > p.risk_auto THEN 'ELEVATED'
    ELSE 'LOW'
  END AS risk_level,
  (SELECT COUNT(*) FROM orders o WHERE o.voyage_id = scored.voyage_id AND o.status IN ('PLANNED', 'IN_TRANSIT', 'DELAYED')) AS open_orders
FROM scored CROSS JOIN v_params p;

-- Stok durumu: stok ömrü, yeniden sipariş noktası, yoldaki miktar, tükenme tarihi.
-- Yeniden sipariş noktası = emniyet stoğu + günlük tüketim x en kısa AKTİF tedarik süresi.
-- Durum eşikleri motorla aynı: stok ömrü <= acil eşik CRITICAL (ekranda Acil), <= izleme eşiği WARNING (ekranda İzle).
CREATE VIEW v_stock_status AS
WITH base AS (
  SELECT
    c.id AS component_id, c.name AS component_name, c.criticality_level, c.daily_stockout_penalty_usd, c.sort_order,
    s.location_id, p.name AS location_name, s.on_hand, s.safety_stock, s.daily_consumption,
    CASE WHEN s.daily_consumption > 0 THEN s.on_hand * 1.0 / s.daily_consumption END AS days_of_supply,
    (SELECT MIN(su.lead_time_days) FROM supplier_capabilities sc JOIN suppliers su ON su.id = sc.supplier_id
      WHERE sc.component_id = c.id AND su.status = 'ACTIVE') AS min_active_lead_days,
    (SELECT COALESCE(SUM(o.quantity), 0) FROM orders o WHERE o.component_id = c.id AND o.status IN ('PLANNED', 'IN_TRANSIT', 'DELAYED')) AS inbound_qty,
    (SELECT COALESCE(SUM(o.quantity), 0) FROM orders o WHERE o.component_id = c.id AND o.status = 'DELAYED') AS delayed_qty,
    (SELECT MIN(o.expected_on) FROM orders o WHERE o.component_id = c.id AND o.status IN ('PLANNED', 'IN_TRANSIT', 'DELAYED')) AS next_expected_on
  FROM components c
  JOIN stock_levels s ON s.component_id = c.id
  JOIN ports p ON p.id = s.location_id
)
SELECT base.*,
  base.safety_stock + base.daily_consumption * base.min_active_lead_days AS reorder_point,
  CASE WHEN base.min_active_lead_days IS NOT NULL AND base.on_hand <= base.safety_stock + base.daily_consumption * base.min_active_lead_days THEN 1 ELSE 0 END AS below_reorder_point,
  CASE WHEN base.on_hand < base.safety_stock THEN 1 ELSE 0 END AS below_safety_stock,
  CASE
    WHEN base.days_of_supply IS NULL THEN 'OK'
    WHEN base.days_of_supply <= p.dos_critical THEN 'CRITICAL'
    WHEN base.days_of_supply <= p.dos_warning THEN 'WARNING'
    ELSE 'OK'
  END AS stock_status,
  CASE WHEN base.days_of_supply IS NOT NULL THEN date(p.sim_date, printf('+%f days', base.days_of_supply)) END AS stockout_on,
  CASE WHEN base.next_expected_on IS NOT NULL AND base.days_of_supply IS NOT NULL
        AND base.next_expected_on <= date(p.sim_date, printf('+%f days', base.days_of_supply)) THEN 1 ELSE 0 END AS covered_before_stockout
FROM base CROSS JOIN v_params p;

-- Sipariş durumu: sefer, gemi ve rota riskiyle birlikte (sefer riski bir kez hesaplanır)
CREATE VIEW v_order_status AS
WITH vr AS MATERIALIZED (SELECT * FROM v_voyage_risk)
SELECT
  o.order_code, o.component_id, c.name AS component_name, o.supplier_id, s.name AS supplier_name,
  o.voyage_id, vr.vessel_name, o.quantity, o.status, o.ordered_on, o.due_on, o.expected_on, o.delivered_on, o.unit_cost_usd,
  CAST(ROUND(julianday(o.expected_on) - julianday(o.due_on)) AS INTEGER) AS delay_days,
  CAST(ROUND(julianday(o.expected_on) - julianday(p.sim_date)) AS INTEGER) AS days_until_expected,
  vr.risk_score, COALESCE(vr.risk_level, 'UNKNOWN') AS risk_level, vr.transit_name
FROM orders o
JOIN components c ON c.id = o.component_id
JOIN suppliers s ON s.id = o.supplier_id
LEFT JOIN vr ON vr.voyage_id = o.voyage_id
CROSS JOIN v_params p;

-- Aksiyon önerileri: risk skoru ve stok eşiklerine göre kural tabanlı ön uyarı.
-- Öncelik 1 hemen, 2 bugün, 3 izle. Sipariş miktarı ve onay seviyesi karar motorundan gelir; bu görünüm neye bakılacağını söyler.
CREATE VIEW v_action_recommendations AS
-- 1) Acil stok ve tükenmeden önce gelecek sevkiyat yok: en hızlı aktif tedarikçiye yönlendir
SELECT 1 AS priority, 'ACIL_TEDARIK' AS action_code, 'COMPONENT' AS target_type, st.component_id AS target_id,
  'Acil alternatif tedarik: ' || COALESCE((
     SELECT su.id || ' (' || replace(printf('%g', su.lead_time_days), '.', ',') || ' gün)'
     FROM supplier_capabilities sc JOIN suppliers su ON su.id = sc.supplier_id
     WHERE sc.component_id = st.component_id AND su.status = 'ACTIVE'
     ORDER BY su.lead_time_days, su.route_disruption_risk LIMIT 1), 'aktif tedarikçi yok') AS action,
  'Stok ömrü ' || replace(printf('%g', ROUND(st.days_of_supply, 1)), '.', ',') || ' gün, acil eşik ' || replace(printf('%g', p.dos_critical), '.', ',') || ' gün. '
    || CASE WHEN st.next_expected_on IS NULL THEN 'Yolda sevkiyat yok.'
            ELSE 'Yoldaki sevkiyat ' || strftime('%d.%m.%Y', st.next_expected_on) || ' tarihinde geliyor, stok ' || strftime('%d.%m.%Y', st.stockout_on) || ' tarihinde bitiyor.' END AS reason,
  st.days_of_supply AS metric
FROM v_stock_status st CROSS JOIN v_params p
WHERE st.stock_status = 'CRITICAL' AND st.covered_before_stockout = 0
UNION ALL
-- 2) Acil eşiğin üstünde ama yeniden sipariş noktasının altında
SELECT 2, 'SIPARIS', 'COMPONENT', st.component_id,
  'Yeniden sipariş ver: plan ve miktar için karar merkezine bak',
  'Stok ' || replace(printf('%g', st.on_hand), '.', ',') || ' adet, yeniden sipariş noktası ' || replace(printf('%g', st.reorder_point), '.', ',') || ' adet. Stok ömrü ' || replace(printf('%g', ROUND(st.days_of_supply, 1)), '.', ',') || ' gün.',
  st.days_of_supply
FROM v_stock_status st
WHERE st.below_reorder_point = 1 AND NOT (st.stock_status = 'CRITICAL' AND st.covered_before_stockout = 0)
UNION ALL
-- 3) Kritik riskli sefer ve üzerinde açık sipariş var
SELECT 1, 'ROTA_RISKI', 'VOYAGE', vr.voyage_id,
  'Kriz Masası''na bildir, sevkiyatı alternatif rotaya aktarmayı değerlendir',
  vr.vessel_name || ': ağırlıklı risk %' || replace(printf('%g', ROUND(vr.risk_score * 100, 1)), '.', ',') || ' > kriz eşiği %' || replace(printf('%g', ROUND(p.risk_crisis * 100, 1)), '.', ',')
    || ', gecikme ' || vr.delay_days || ' gün, ' || vr.open_orders || ' açık sipariş.',
  vr.risk_score
FROM v_voyage_risk vr CROSS JOIN v_params p
WHERE vr.risk_level = 'CRITICAL' AND vr.open_orders > 0
UNION ALL
-- 4) Kesintideki tedarikçide açık sipariş
SELECT 2, 'TEDARIKCI_KESINTI', 'SUPPLIER', s.id,
  'Açık siparişleri aktif tedarikçilerle yeniden planla',
  s.name || ' kesintide; ' || COUNT(o.order_code) || ' açık sipariş, ' || replace(printf('%g', SUM(o.quantity)), '.', ',') || ' adet bekliyor.',
  SUM(o.quantity)
FROM suppliers s JOIN orders o ON o.supplier_id = s.id AND o.status IN ('PLANNED', 'IN_TRANSIT', 'DELAYED')
WHERE s.status = 'DISRUPTED'
GROUP BY s.id
UNION ALL
-- 5) Yükselmiş riskli sefer: izle
SELECT 3, 'IZLE', 'VOYAGE', vr.voyage_id,
  'Seferi izle, risk gözlemini güncelle',
  vr.vessel_name || ': ağırlıklı risk %' || replace(printf('%g', ROUND(vr.risk_score * 100, 1)), '.', ',') || ', otonom risk sınırı %' || replace(printf('%g', ROUND(p.risk_auto * 100, 1)), '.', ',') || ' üzerinde.',
  vr.risk_score
FROM v_voyage_risk vr CROSS JOIN v_params p
WHERE vr.risk_level = 'ELEVATED' AND vr.status <> 'ARRIVED';

-- Gösterge özeti: tek satır
CREATE VIEW v_dashboard_kpis AS
SELECT
  (SELECT COUNT(*) FROM v_stock_status)                                                  AS component_count,
  (SELECT COUNT(*) FROM v_stock_status WHERE stock_status = 'CRITICAL')                   AS critical_stock_count,
  (SELECT COUNT(*) FROM v_stock_status WHERE stock_status = 'WARNING')                    AS warning_stock_count,
  (SELECT COUNT(*) FROM v_stock_status WHERE below_reorder_point = 1)                     AS below_reorder_count,
  (SELECT COUNT(*) FROM orders WHERE status IN ('PLANNED', 'IN_TRANSIT', 'DELAYED'))      AS open_orders,
  (SELECT COUNT(*) FROM orders WHERE status = 'DELAYED')                                  AS delayed_orders,
  (SELECT COALESCE(SUM(quantity), 0) FROM orders WHERE status = 'DELAYED')                AS delayed_qty,
  (SELECT COUNT(*) FROM voyages WHERE status <> 'ARRIVED')                                AS active_voyages,
  (SELECT COUNT(*) FROM v_voyage_risk WHERE risk_level = 'CRITICAL' AND status <> 'ARRIVED') AS critical_voyages,
  (SELECT ROUND(AVG(risk_score), 4) FROM v_voyage_risk WHERE status <> 'ARRIVED')         AS avg_active_risk,
  (SELECT COUNT(*) FROM v_action_recommendations)                                         AS action_count,
  (SELECT COUNT(*) FROM v_action_recommendations WHERE priority = 1)                      AS urgent_action_count,
  (SELECT COUNT(*) FROM orders WHERE status = 'DELIVERED')                                AS delivered_orders,
  (SELECT COUNT(DISTINCT moved_on) FROM stock_movements WHERE kind = 'CONSUMPTION')        AS history_days;

-- ---------------------------------------------------------------- Geçmiş (history.json)

-- Stok defteri: her hareketten sonraki bakiye (birikimli toplam). Aynı gün içinde sıra id ile: devir, teslim, tüketim.
CREATE VIEW v_stock_ledger AS
SELECT m.id, m.component_id, m.location_id, m.moved_on, m.kind, m.quantity, m.order_code,
  SUM(m.quantity) OVER (PARTITION BY m.component_id, m.location_id ORDER BY m.id ROWS UNBOUNDED PRECEDING) AS balance
FROM stock_movements m;

-- Tüketim geçmişi ve Monte Carlo bandı.
-- hist_mean: geçmiş günlük ortalama; assumption: motorun kullandığı günlük tüketim (What-If ve küresel stres dahil).
-- max_window_dev_pct: planlama ufku (target_coverage_days) uzunluğundaki kayan ortalamanın genel ortalamadan en büyük sapması
-- (geçmişte her gün bir tüketim satırı vardır; gün sırası ROW_NUMBER ile).
-- Kararlılık testi tüketimi ±mc_consumption_pct oynatır; band_covers_history bu bandın geçmişteki dalgalanmayı kapsayıp kapsamadığını,
-- assumption_in_band güncel varsayımın geçmiş ortalamanın bandı içinde kalıp kalmadığını söyler.
CREATE VIEW v_consumption_stats AS
WITH cons AS (
  SELECT component_id, moved_on, -quantity AS q FROM stock_movements WHERE kind = 'CONSUMPTION'
),
base AS (
  SELECT component_id, COUNT(*) AS history_days, AVG(q) AS hist_mean, MIN(q) AS hist_min, MAX(q) AS hist_max,
    MIN(moved_on) AS first_on, MAX(moved_on) AS last_on
  FROM cons GROUP BY component_id
),
cum AS (
  -- gün sırası ve birikimli tüketim: kayan ortalama = (cs(n) - cs(n - w)) / w
  SELECT component_id, moved_on,
    ROW_NUMBER() OVER (PARTITION BY component_id ORDER BY moved_on) AS n,
    SUM(q) OVER (PARTITION BY component_id ORDER BY moved_on ROWS UNBOUNDED PRECEDING) AS cs
  FROM cons
),
win AS (
  SELECT a.component_id, CAST(k.target_coverage_days AS INTEGER) AS window_days,
    MAX(ABS((a.cs - COALESCE(z.cs, 0)) / CAST(k.target_coverage_days AS INTEGER) / bb.hist_mean - 1)) * 100 AS max_window_dev_pct
  FROM cum a
  JOIN components k ON k.id = a.component_id
  JOIN base bb ON bb.component_id = a.component_id
  LEFT JOIN cum z ON z.component_id = a.component_id AND z.n = a.n - CAST(k.target_coverage_days AS INTEGER)
  WHERE bb.hist_mean > 0 AND a.n >= CAST(k.target_coverage_days AS INTEGER)
  GROUP BY a.component_id
),
eod AS (
  SELECT l.component_id, MIN(l.balance) AS min_balance,
    SUM(CASE WHEN l.balance < s.safety_stock THEN 1 ELSE 0 END) AS days_below_safety,
    SUM(CASE WHEN l.balance <= 0 THEN 1 ELSE 0 END) AS stockout_days
  FROM v_stock_ledger l JOIN stock_levels s ON s.component_id = l.component_id AND s.location_id = l.location_id
  WHERE l.kind = 'CONSUMPTION'
  GROUP BY l.component_id
),
rec AS (
  SELECT component_id, COUNT(*) AS receipts, SUM(quantity) AS received_qty, MAX(moved_on) AS last_receipt_on
  FROM stock_movements WHERE kind = 'RECEIPT' GROUP BY component_id
),
led AS (
  SELECT component_id, SUM(quantity) AS ledger_balance FROM stock_movements GROUP BY component_id
)
SELECT b.component_id, k.name AS component_name, k.sort_order, b.history_days, b.first_on, b.last_on,
  ROUND(b.hist_mean, 4) AS hist_mean, b.hist_min, b.hist_max,
  s.daily_consumption AS assumption,
  ROUND((s.daily_consumption / b.hist_mean - 1) * 100, 2) AS assumption_vs_hist_pct,
  w.window_days, ROUND(w.max_window_dev_pct, 2) AS max_window_dev_pct, p.mc_consumption_pct,
  CASE WHEN p.mc_consumption_pct IS NULL OR w.max_window_dev_pct IS NULL THEN NULL
       WHEN ROUND(w.max_window_dev_pct, 6) <= p.mc_consumption_pct THEN 1 ELSE 0 END AS band_covers_history,
  CASE WHEN p.mc_consumption_pct IS NULL THEN NULL
       WHEN ROUND(ABS(s.daily_consumption / b.hist_mean - 1) * 100, 6) <= p.mc_consumption_pct THEN 1 ELSE 0 END AS assumption_in_band,
  COALESCE(r.receipts, 0) AS receipts, COALESCE(r.received_qty, 0) AS received_qty, r.last_receipt_on,
  e.min_balance, e.days_below_safety, e.stockout_days,
  l.ledger_balance, s.on_hand - l.ledger_balance AS ledger_gap
FROM base b
JOIN components k ON k.id = b.component_id
JOIN stock_levels s ON s.component_id = b.component_id
LEFT JOIN win w ON w.component_id = b.component_id
LEFT JOIN eod e ON e.component_id = b.component_id
LEFT JOIN rec r ON r.component_id = b.component_id
LEFT JOIN led l ON l.component_id = b.component_id
CROSS JOIN v_params p
WHERE b.hist_mean > 0;

-- Tedarikçi performansı: teslim edilmiş siparişlerden ölçülen zamanında teslim oranı, yarışma verisindeki
-- güvenilirlik puanıyla yan yana. Zamanında = teslim günü <= söz verilen gün.
CREATE VIEW v_supplier_performance AS
WITH d AS (
  SELECT o.supplier_id, o.quantity, o.unit_cost_usd,
    CAST(ROUND(julianday(o.delivered_on) - julianday(o.due_on)) AS INTEGER) AS delay_days,
    julianday(o.delivered_on) - julianday(o.ordered_on) AS actual_lead_days
  FROM orders o WHERE o.status = 'DELIVERED'
)
SELECT s.id AS supplier_id, s.name AS supplier_name, s.route_mode, s.status, s.sort_order,
  s.reliability_score, s.lead_time_days, s.route_disruption_risk,
  COUNT(d.supplier_id) AS delivered_orders,
  COALESCE(SUM(CASE WHEN d.delay_days <= 0 THEN 1 ELSE 0 END), 0) AS on_time_orders,
  ROUND(1.0 * SUM(CASE WHEN d.delay_days <= 0 THEN 1 ELSE 0 END) / NULLIF(COUNT(d.supplier_id), 0), 4) AS on_time_rate,
  ROUND(100.0 * (1.0 * SUM(CASE WHEN d.delay_days <= 0 THEN 1 ELSE 0 END) / NULLIF(COUNT(d.supplier_id), 0) - s.reliability_score), 2) AS rate_gap_pp,
  ROUND(AVG(CASE WHEN d.delay_days > 0 THEN d.delay_days END), 2) AS avg_delay_when_late,
  MAX(d.delay_days) AS max_delay_days,
  ROUND(AVG(d.actual_lead_days), 2) AS avg_actual_lead_days,
  COALESCE(SUM(d.quantity), 0) AS delivered_qty,
  ROUND(COALESCE(SUM(d.quantity * d.unit_cost_usd), 0), 2) AS spend_usd
FROM suppliers s LEFT JOIN d ON d.supplier_id = s.id
GROUP BY s.id;

-- Geçmiş maliyet tabanı: bileşen başına geçmişte ödenen ortalama birim fiyat (adet ağırlıklı), bugün kesintideki
-- tedarikçilerden gelen pay (darboğaz) ve motorun planındaki ortalama birim fiyatla farkı.
-- Bu fark KPI-04'ten (en ucuz aktif tedarikçiye göre sapma) ayrıdır: kriz öncesi olağan alıma göre kıyastır.
CREATE VIEW v_cost_baseline AS
WITH h AS (
  SELECT o.component_id, COUNT(*) AS hist_orders, SUM(o.quantity) AS hist_qty,
    SUM(o.quantity * o.unit_cost_usd) / SUM(o.quantity) AS hist_unit_cost,
    100.0 * SUM(CASE WHEN s.status = 'DISRUPTED' THEN o.quantity ELSE 0 END) / SUM(o.quantity) AS hist_disrupted_share_pct
  FROM orders o JOIN suppliers s ON s.id = o.supplier_id
  WHERE o.status = 'DELIVERED' AND o.unit_cost_usd IS NOT NULL
  GROUP BY o.component_id
),
pl AS (
  SELECT component_id, SUM(quantity) AS plan_qty, SUM(quantity * unit_cost_usd) / SUM(quantity) AS plan_unit_cost, SUM(cost_usd) AS plan_cost_usd
  FROM plan_lines GROUP BY component_id
)
SELECT c.id AS component_id, c.name AS component_name, c.sort_order,
  COALESCE(h.hist_orders, 0) AS hist_orders, COALESCE(h.hist_qty, 0) AS hist_qty, ROUND(h.hist_unit_cost, 2) AS hist_unit_cost,
  ROUND(h.hist_disrupted_share_pct, 1) AS hist_disrupted_share_pct,
  COALESCE(pl.plan_qty, 0) AS plan_qty, ROUND(pl.plan_unit_cost, 2) AS plan_unit_cost, COALESCE(pl.plan_cost_usd, 0) AS plan_cost_usd,
  ROUND((pl.plan_unit_cost / h.hist_unit_cost - 1) * 100, 2) AS plan_vs_hist_pct
FROM components c
LEFT JOIN h ON h.component_id = c.id
LEFT JOIN pl ON pl.component_id = c.id;

-- ---------------------------------------------------------------- Karar kaydı

-- Karar KPI'ları. auto_accuracy_pct motorun KPI-06 hesabıyla aynıdır (kpi.ts applyAuditKpis):
--   insan kararı = kullanıcının Onayla'sı (yanıtsızlıkla sistemin uyguladığı hariç) veya Geri al / Reddet
--   otonom kararlar = şu anki otonom plan satırları + geri alınmış otonom satırlar (satır|plan anahtarıyla)
--   isabet = 100 x (otonom kararlar - geri alınanlar) / otonom kararlar; insan kararı yoksa NULL (veri yok)
CREATE VIEW v_decision_kpis AS
WITH human AS (
  SELECT * FROM decision_log
  WHERE source = 'USER' AND ((event = 'APPROVE' AND COALESCE(no_response, '') <> 'APPLY') OR event = 'OVERRIDE')
),
cur AS (SELECT component_id || ':' || supplier_id || '|' || plan_id AS k FROM plan_lines WHERE authority_level = 0),
rev AS (SELECT DISTINCT target_id || '|' || COALESCE(recommended_plan_id, '') AS k FROM human WHERE event = 'OVERRIDE' AND authority_level = 0),
allk AS (SELECT k FROM cur UNION SELECT k FROM rev),
n AS (SELECT (SELECT COUNT(*) FROM human) AS human_n, (SELECT COUNT(*) FROM allk) AS all_n, (SELECT COUNT(*) FROM rev) AS rev_n)
SELECT
  (SELECT COUNT(*) FROM plan_lines)                                 AS plan_lines,
  (SELECT COUNT(*) FROM plan_lines WHERE authority_level = 0)       AS auto_lines,
  (SELECT COUNT(*) FROM plan_lines WHERE authority_level = 1)       AS manager_lines,
  (SELECT COUNT(*) FROM plan_lines WHERE authority_level = 2)       AS crisis_lines,
  (SELECT COALESCE(SUM(cost_usd), 0) FROM plan_components)          AS plan_cost_usd,
  p.budget_usd,
  n.human_n                                                         AS human_decisions,
  (SELECT COUNT(*) FROM human WHERE event = 'APPROVE')              AS approvals,
  (SELECT COUNT(*) FROM human WHERE event = 'OVERRIDE')             AS overrides,
  n.rev_n                                                           AS reverted_auto,
  (SELECT COUNT(*) FROM decision_log WHERE event = 'APPROVE' AND no_response = 'APPLY') AS system_applied,
  (SELECT COUNT(*) FROM decision_log WHERE event = 'ESCALATE')      AS escalations,
  (SELECT COUNT(*) FROM decision_log WHERE source = 'SYSTEM' AND event = 'AUTO_EXECUTE') AS auto_executed,
  CASE WHEN n.human_n = 0 OR n.all_n = 0 THEN NULL ELSE 100.0 * (n.all_n - n.rev_n) / n.all_n END AS auto_accuracy_pct,
  CASE WHEN n.human_n = 0 THEN NULL ELSE 100.0 * (SELECT COUNT(*) FROM human WHERE event = 'OVERRIDE') / n.human_n END AS override_rate_pct
FROM v_params p CROSS JOIN n;
