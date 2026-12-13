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
  (SELECT value FROM policy_params WHERE key = 'crisis_risk_threshold')                  AS risk_crisis;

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

-- Sipariş durumu: sefer, gemi ve rota riskiyle birlikte
CREATE VIEW v_order_status AS
SELECT
  o.order_code, o.component_id, c.name AS component_name, o.supplier_id, s.name AS supplier_name,
  o.voyage_id, vr.vessel_name, o.quantity, o.status, o.ordered_on, o.due_on, o.expected_on,
  CAST(ROUND(julianday(o.expected_on) - julianday(o.due_on)) AS INTEGER) AS delay_days,
  CAST(ROUND(julianday(o.expected_on) - julianday(p.sim_date)) AS INTEGER) AS days_until_expected,
  vr.risk_score, COALESCE(vr.risk_level, 'UNKNOWN') AS risk_level, vr.transit_name
FROM orders o
JOIN components c ON c.id = o.component_id
JOIN suppliers s ON s.id = o.supplier_id
LEFT JOIN v_voyage_risk vr ON vr.voyage_id = o.voyage_id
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
  (SELECT COUNT(*) FROM v_action_recommendations WHERE priority = 1)                      AS urgent_action_count;
