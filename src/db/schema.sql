-- Rearline veritabanı şeması (SQLite)
-- Deniz yolu lojistiği ERP + Karar Destek Sistemi veri katmanı.
-- Kaynaklar: yarışma senaryo verisi (bileşen, tedarikçi, kesinti, yoldaki sevkiyat, yetki parametreleri),
-- src/db/seed/maritime.json (liman, gemi, sefer, risk gözlemleri), src/db/seed/history.json (365 günlük stok hareketi
-- ve teslim edilmiş siparişler, yarışma verisinden türetilmiş sentetik geçmiş) ve karar motorunun o anki sonucu
-- (plan satırları, yetki seviyeleri, karar kaydı). Değerler koda yazılmaz, tablolardan okunur.

PRAGMA foreign_keys = ON;

-- Senaryo başlığı: tek satır
CREATE TABLE scenario (
  id               TEXT PRIMARY KEY,
  title            TEXT NOT NULL,
  simulation_date  TEXT NOT NULL,              -- ISO tarih, bütün gün farkları buna göre
  currency         TEXT NOT NULL DEFAULT 'USD'
);

-- Yetki ve eşik parametreleri: yarışma verisi (scenario) + kural dosyası (rules) + motor eklentileri (extensions, ör. Monte Carlo bandı)
-- Görünümler eşikleri buradan okur; böylece SQL içinde sabit eşik yoktur.
CREATE TABLE policy_params (
  key     TEXT PRIMARY KEY,
  value   REAL NOT NULL,
  source  TEXT NOT NULL CHECK (source IN ('scenario', 'rules', 'extensions'))
);

-- Liman, aktarma merkezi ve depolar
CREATE TABLE ports (
  id       TEXT PRIMARY KEY,
  name     TEXT NOT NULL,
  country  TEXT NOT NULL,
  kind     TEXT NOT NULL CHECK (kind IN ('ORIGIN', 'TRANSSHIPMENT', 'DESTINATION', 'WAREHOUSE')),
  status   TEXT NOT NULL CHECK (status IN ('OPEN', 'CONGESTED', 'CLOSED')),
  lat      REAL,
  lon      REAL
);

CREATE TABLE components (
  id                         TEXT PRIMARY KEY,
  name                       TEXT NOT NULL,
  category                   TEXT NOT NULL,
  criticality_level          TEXT NOT NULL CHECK (criticality_level IN ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW')),
  daily_stockout_penalty_usd REAL NOT NULL CHECK (daily_stockout_penalty_usd >= 0),
  target_coverage_days       REAL NOT NULL CHECK (target_coverage_days > 0),
  sort_order                 INTEGER NOT NULL
);

-- Stok durumu: hangi depoda ne kadar var. Yeniden sipariş noktası v_stock_status içinde hesaplanır.
CREATE TABLE stock_levels (
  component_id       TEXT NOT NULL REFERENCES components(id),
  location_id        TEXT NOT NULL REFERENCES ports(id),
  on_hand            REAL NOT NULL CHECK (on_hand >= 0),
  safety_stock       REAL NOT NULL CHECK (safety_stock >= 0),
  daily_consumption  REAL NOT NULL CHECK (daily_consumption >= 0),
  updated_at         TEXT NOT NULL,
  PRIMARY KEY (component_id, location_id)
);

CREATE TABLE suppliers (
  id                      TEXT PRIMARY KEY,
  name                    TEXT NOT NULL,
  region                  TEXT NOT NULL,
  route_mode              TEXT NOT NULL CHECK (route_mode IN ('SEA', 'AIR', 'ROAD', 'RAIL', 'MULTIMODAL')),
  status                  TEXT NOT NULL CHECK (status IN ('ACTIVE', 'DISRUPTED', 'INACTIVE')),
  lead_time_days          REAL NOT NULL CHECK (lead_time_days >= 0),
  reliability_score       REAL NOT NULL CHECK (reliability_score BETWEEN 0 AND 1),
  route_disruption_risk   REAL NOT NULL CHECK (route_disruption_risk BETWEEN 0 AND 1),
  fixed_shipping_cost_usd REAL NOT NULL CHECK (fixed_shipping_cost_usd >= 0),
  origin_port_id          TEXT REFERENCES ports(id),
  sort_order              INTEGER NOT NULL
);

-- Hangi tedarikçi hangi bileşeni hangi fiyat ve kapasiteyle verebilir
CREATE TABLE supplier_capabilities (
  supplier_id   TEXT NOT NULL REFERENCES suppliers(id),
  component_id  TEXT NOT NULL REFERENCES components(id),
  unit_cost_usd REAL NOT NULL CHECK (unit_cost_usd >= 0),
  max_capacity  REAL NOT NULL CHECK (max_capacity >= 0),
  PRIMARY KEY (supplier_id, component_id)
);

-- Kesinti olayları (DIS-PORT-01 gibi)
CREATE TABLE disruptions (
  id                   TEXT PRIMARY KEY,
  description          TEXT NOT NULL,
  port_id              TEXT REFERENCES ports(id),
  started_on           TEXT NOT NULL,
  expected_delay_days  REAL NOT NULL CHECK (expected_delay_days >= 0),
  affected_route_modes TEXT NOT NULL            -- virgülle ayrılmış, örn. 'SEA'
);

CREATE TABLE disruption_suppliers (
  disruption_id TEXT NOT NULL REFERENCES disruptions(id),
  supplier_id   TEXT NOT NULL REFERENCES suppliers(id),
  PRIMARY KEY (disruption_id, supplier_id)
);

CREATE TABLE vessels (
  id            TEXT PRIMARY KEY,
  name          TEXT NOT NULL,
  flag          TEXT NOT NULL,
  vessel_type   TEXT NOT NULL CHECK (vessel_type IN ('CONTAINER', 'FEEDER', 'RORO', 'GENERAL_CARGO')),
  capacity_teu  INTEGER NOT NULL CHECK (capacity_teu > 0),
  status        TEXT NOT NULL CHECK (status IN ('UNDERWAY', 'AT_ANCHOR', 'IN_PORT', 'MAINTENANCE'))
);

-- Sefer: gemi + rota + planlanan ve güncel varış
CREATE TABLE voyages (
  id                  TEXT PRIMARY KEY,
  vessel_id           TEXT NOT NULL REFERENCES vessels(id),
  supplier_id         TEXT REFERENCES suppliers(id),
  origin_port_id      TEXT NOT NULL REFERENCES ports(id),
  transit_port_id     TEXT REFERENCES ports(id),
  destination_port_id TEXT NOT NULL REFERENCES ports(id),
  departed_on         TEXT,
  eta_planned         TEXT NOT NULL,
  eta_revised         TEXT NOT NULL,
  status              TEXT NOT NULL CHECK (status IN ('PLANNED', 'UNDERWAY', 'HELD_AT_PORT', 'ARRIVED'))
);

-- Sipariş durumu. Yoldaki geciken sevkiyatlar yarışma verisinden gelir (in_transit_delayed),
-- teslim edilmiş geçmiş siparişler history.json dosyasından. Zamanında teslim: delivered_on <= due_on.
CREATE TABLE orders (
  order_code    TEXT PRIMARY KEY,
  component_id  TEXT NOT NULL REFERENCES components(id),
  supplier_id   TEXT NOT NULL REFERENCES suppliers(id),
  voyage_id     TEXT REFERENCES voyages(id),
  quantity      REAL NOT NULL CHECK (quantity > 0),
  status        TEXT NOT NULL CHECK (status IN ('PLANNED', 'IN_TRANSIT', 'DELAYED', 'DELIVERED', 'CANCELLED')),
  ordered_on    TEXT NOT NULL,
  due_on        TEXT NOT NULL,                  -- ilk söz verilen teslim
  expected_on   TEXT NOT NULL,                  -- güncel beklenen teslim (teslim edildiyse teslim günü)
  delivered_on  TEXT,                           -- yalnızca teslim edilmiş siparişte dolu
  unit_cost_usd REAL CHECK (unit_cost_usd >= 0), -- ödenen birim fiyat; yoldaki siparişte yarışma verisinde yok
  CHECK ((status = 'DELIVERED') = (delivered_on IS NOT NULL))
);

-- Stok hareketleri: devir (OPENING), teslim (RECEIPT, +) ve tüketim (CONSUMPTION, -). Bakiye v_stock_ledger içinde
-- birikimli toplamla hesaplanır. Aynı gün içinde sıra: devir, teslim, tüketim (id sırası).
CREATE TABLE stock_movements (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  component_id  TEXT NOT NULL REFERENCES components(id),
  location_id   TEXT NOT NULL REFERENCES ports(id),
  moved_on      TEXT NOT NULL,
  kind          TEXT NOT NULL CHECK (kind IN ('OPENING', 'RECEIPT', 'CONSUMPTION')),
  quantity      REAL NOT NULL,                  -- giriş artı, çıkış eksi
  order_code    TEXT REFERENCES orders(order_code),
  CHECK ((kind = 'CONSUMPTION' AND quantity <= 0) OR (kind <> 'CONSUMPTION' AND quantity >= 0)),
  CHECK ((kind = 'RECEIPT') = (order_code IS NOT NULL))
);

-- Karar motorunun önerdiği plan: bileşen başına seçilen aday (motorun o anki sonucu, What-If ile değişir)
CREATE TABLE plan_components (
  component_id           TEXT PRIMARY KEY REFERENCES components(id),
  plan_id                TEXT NOT NULL,
  strategy               TEXT NOT NULL,
  coverage               TEXT NOT NULL,
  cost_usd               REAL NOT NULL,
  expected_stockout_days REAL NOT NULL,
  expected_penalty_usd   REAL NOT NULL,
  authority_level        INTEGER NOT NULL CHECK (authority_level IN (0, 1, 2)),
  rule_ids               TEXT NOT NULL      -- virgülle ayrılmış, bileşene düşen kurallar
);

-- Plan satırları: tedarikçi, miktar, tutar ve satırın yetki seviyesi (0 Otonom, 1 Yönetici, 2 Kriz Masası)
CREATE TABLE plan_lines (
  component_id        TEXT NOT NULL REFERENCES plan_components(component_id),
  supplier_id         TEXT NOT NULL REFERENCES suppliers(id),
  plan_id             TEXT NOT NULL,
  quantity            REAL NOT NULL CHECK (quantity > 0),
  unit_cost_usd       REAL NOT NULL,
  cost_usd            REAL NOT NULL,      -- adet x birim fiyat + sabit nakliye
  lead_time_days      REAL NOT NULL,
  route_risk          REAL NOT NULL,
  price_deviation_pct REAL NOT NULL,
  split_reason        TEXT,               -- R-06: CAPACITY veya LEAD_TIME
  authority_level     INTEGER NOT NULL CHECK (authority_level IN (0, 1, 2)),
  base_level          INTEGER,            -- bileşen kuralı yukarı çekmeden önceki seviye
  rule_id             TEXT,               -- seviyeyi belirleyen satır kuralı (R-01/R-02/R-03)
  raised_by           TEXT,               -- satırı yukarı çeken bileşen kuralı (ör. R-04)
  PRIMARY KEY (component_id, supplier_id)
);

-- Karar kaydı (denetim izi): kullanıcı kararları (onay, geri alma, devir, parametre değişikliği) ve
-- sistemin otonom işlemleri. KPI-06 otonom karar isabeti bu tablodan hesaplanır (v_decision_kpis).
CREATE TABLE decision_log (
  seq                  INTEGER PRIMARY KEY AUTOINCREMENT,
  record_id            TEXT NOT NULL,
  recorded_at          TEXT NOT NULL,
  source               TEXT NOT NULL CHECK (source IN ('USER', 'SYSTEM')),
  event                TEXT NOT NULL CHECK (event IN ('RECOMMEND', 'AUTO_EXECUTE', 'APPROVE', 'OVERRIDE', 'PARAM_CHANGE', 'STRESS_TEST', 'REGIME_CHANGE', 'ESCALATE', 'POLICY_CHANGE')),
  target_id            TEXT NOT NULL,     -- satır 'CMP-105:SUP-02', bileşen 'CMP-101' veya 'PORTFOLIO'
  recommended_plan_id  TEXT,
  applied_plan_id      TEXT,
  authority_level      INTEGER CHECK (authority_level IN (0, 1, 2)),
  actor_role           TEXT NOT NULL,
  rule_ids             TEXT NOT NULL,
  no_response          TEXT CHECK (no_response IN ('APPLY', 'DEPUTY', 'CRISIS', 'HOLD')),
  handler              TEXT,
  reason               TEXT
);

-- Risk faktörü ağırlıkları (hava, liman sıkışıklığı, gecikme). Toplam 1 olmak zorunda değil; görünüm normalize eder.
CREATE TABLE risk_weights (
  factor  TEXT PRIMARY KEY CHECK (factor IN ('weather', 'congestion', 'delay')),
  weight  REAL NOT NULL CHECK (weight >= 0),
  label   TEXT NOT NULL
);

-- Sefer bazında risk gözlemleri, 0-100 puan. En son gözlem geçerlidir.
CREATE TABLE risk_assessments (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  voyage_id         TEXT NOT NULL REFERENCES voyages(id),
  assessed_at       TEXT NOT NULL,
  weather_score     REAL NOT NULL CHECK (weather_score BETWEEN 0 AND 100),
  congestion_score  REAL NOT NULL CHECK (congestion_score BETWEEN 0 AND 100),
  delay_score       REAL NOT NULL CHECK (delay_score BETWEEN 0 AND 100),
  note              TEXT
);

-- Yarışma paketinin hazır stres testleri (TEST-1A..1C); değişiklikler JSON metni olarak
CREATE TABLE stress_test_presets (
  id                 TEXT PRIMARY KEY,
  name               TEXT NOT NULL,
  changes_json       TEXT NOT NULL,
  expected_behavior  TEXT NOT NULL,
  sort_order         INTEGER NOT NULL
);

CREATE INDEX idx_orders_component ON orders(component_id);
CREATE INDEX idx_orders_voyage ON orders(voyage_id);
CREATE INDEX idx_risk_voyage ON risk_assessments(voyage_id, assessed_at);
CREATE INDEX idx_caps_component ON supplier_capabilities(component_id);
CREATE INDEX idx_orders_supplier ON orders(supplier_id, status);
CREATE INDEX idx_moves_component ON stock_movements(component_id, kind, moved_on);
CREATE INDEX idx_log_event ON decision_log(event, target_id);
