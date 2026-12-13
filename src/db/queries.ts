/**
 * Sorgu katmanı: görünümleri tipli satırlara çevirir ve veritabanından motor girdisini geri üretir.
 * Ekran ve betikler SQL yazmaz; buradaki fonksiyonları çağırır.
 */
import type { Database, SqlValue } from 'sql.js';
import type { Capability, Component, Criticality, RouteMode, Scenario1Data, Supplier, SupplierStatus } from '../types/contract';

export type Row = Record<string, SqlValue>;

export function all<T = Row>(db: Database, sql: string, params: SqlValue[] = []): T[] {
  const st = db.prepare(sql);
  try {
    st.bind(params);
    const out: T[] = [];
    while (st.step()) out.push(st.getAsObject() as T);
    return out;
  } finally {
    st.free();
  }
}
const one = <T = Row>(db: Database, sql: string, params: SqlValue[] = []) => all<T>(db, sql, params)[0];

export type StockStatusCode = 'CRITICAL' | 'WARNING' | 'OK';
export type RiskLevel = 'LOW' | 'ELEVATED' | 'CRITICAL' | 'UNKNOWN';

export interface StockStatusRow {
  component_id: string; component_name: string; criticality_level: Criticality; location_id: string; location_name: string;
  on_hand: number; safety_stock: number; daily_consumption: number; days_of_supply: number | null;
  min_active_lead_days: number | null; reorder_point: number | null; below_reorder_point: 0 | 1; below_safety_stock: 0 | 1;
  inbound_qty: number; delayed_qty: number; next_expected_on: string | null; stockout_on: string | null; covered_before_stockout: 0 | 1;
  stock_status: StockStatusCode;
}
export interface VoyageRiskRow {
  voyage_id: string; vessel_id: string; vessel_name: string; supplier_id: string | null; status: string;
  origin_name: string; transit_name: string | null; transit_status: string | null; destination_name: string;
  departed_on: string | null; eta_planned: string; eta_revised: string; delay_days: number;
  assessed_at: string | null; weather_score: number | null; congestion_score: number | null; delay_score: number | null;
  risk_score: number | null; risk_level: RiskLevel; supplier_route_risk: number | null; open_orders: number;
}
export interface OrderStatusRow {
  order_code: string; component_id: string; component_name: string; supplier_id: string; supplier_name: string;
  voyage_id: string | null; vessel_name: string | null; quantity: number; status: string;
  ordered_on: string; due_on: string; expected_on: string; delay_days: number; days_until_expected: number;
  risk_score: number | null; risk_level: RiskLevel; transit_name: string | null;
}
export interface ActionRow {
  priority: 1 | 2 | 3; action_code: string; target_type: 'COMPONENT' | 'VOYAGE' | 'SUPPLIER'; target_id: string;
  action: string; reason: string; metric: number | null;
}
export interface DashboardKpis {
  component_count: number; critical_stock_count: number; warning_stock_count: number; below_reorder_count: number;
  open_orders: number; delayed_orders: number; delayed_qty: number; active_voyages: number; critical_voyages: number;
  avg_active_risk: number | null; action_count: number; urgent_action_count: number;
}
export interface RiskWeightRow { factor: 'weather' | 'congestion' | 'delay'; weight: number; label: string }
export interface TableCount { name: string; rows: number }

export const stockStatus = (db: Database) => all<StockStatusRow>(db, 'SELECT * FROM v_stock_status ORDER BY sort_order');
export const voyageRisk = (db: Database) => all<VoyageRiskRow>(db, "SELECT * FROM v_voyage_risk ORDER BY CASE risk_level WHEN 'CRITICAL' THEN 0 WHEN 'ELEVATED' THEN 1 WHEN 'LOW' THEN 2 ELSE 3 END, risk_score DESC, voyage_id");
export const orderStatus = (db: Database) => all<OrderStatusRow>(db, "SELECT * FROM v_order_status ORDER BY CASE status WHEN 'DELAYED' THEN 0 WHEN 'IN_TRANSIT' THEN 1 WHEN 'PLANNED' THEN 2 ELSE 3 END, expected_on, order_code");
export const actions = (db: Database) => all<ActionRow>(db, 'SELECT * FROM v_action_recommendations ORDER BY priority, target_type, target_id');
export const dashboardKpis = (db: Database) => one<DashboardKpis>(db, 'SELECT * FROM v_dashboard_kpis')!;
export const riskWeights = (db: Database) => all<RiskWeightRow>(db, 'SELECT factor, weight, label FROM risk_weights ORDER BY weight DESC');

/** Tablolar ve satır sayıları (görünümler hariç) */
export function tableCounts(db: Database): TableCount[] {
  const names = all<{ name: string }>(db, "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY rowid");
  return names.map(({ name }) => ({ name, rows: Number(one<{ n: number }>(db, `SELECT COUNT(*) AS n FROM "${name}"`)?.n ?? 0) }));
}
export const viewNames = (db: Database) => all<{ name: string }>(db, "SELECT name FROM sqlite_master WHERE type = 'view' ORDER BY rowid").map((r) => r.name);

/** Kullanıcının yazdığı sorgu: yalnızca okuma (SELECT / WITH), tek ifade, satır sınırı */
export interface QueryResult { columns: string[]; rows: SqlValue[][]; truncated: boolean }
export function readOnlyQuery(db: Database, sql: string, limit = 200): QueryResult {
  const text = sql.trim().replace(/;+\s*$/, '');
  if (!/^(select|with)\b/i.test(text)) throw new Error('Yalnızca SELECT veya WITH ile başlayan okuma sorguları çalıştırılır.');
  if (text.includes(';')) throw new Error('Tek seferde bir sorgu çalıştırılır.');
  const st = db.prepare(text);
  try {
    const columns = st.getColumnNames();
    const rows: SqlValue[][] = [];
    let truncated = false;
    while (st.step()) {
      if (rows.length >= limit) { truncated = true; break; }
      rows.push(st.get());
    }
    return { columns, rows, truncated };
  } finally {
    st.free();
  }
}

/**
 * Veritabanından yarışma verisi biçiminde motor girdisini geri üretir.
 * Test, bunun yarışma dosyasıyla birebir aynı olduğunu ve motorun aynı sonucu verdiğini denetler.
 */
export function exportScenario(db: Database): Scenario1Data {
  const sc = one<{ id: string; title: string; simulation_date: string; currency: string }>(db, 'SELECT * FROM scenario')!;
  const gov: Record<string, number | boolean> = {};
  for (const p of all<{ key: string; value: number }>(db, "SELECT key, value FROM policy_params WHERE source = 'scenario' ORDER BY rowid")) {
    gov[p.key] = p.key === 'override_requires_reason' ? p.value !== 0 : p.value;
  }
  const ev = one<{ id: string; description: string; expected_delay_days: number; affected_route_modes: string }>(db, 'SELECT * FROM disruptions LIMIT 1')!;
  const affected = all<{ supplier_id: string }>(db, 'SELECT supplier_id FROM disruption_suppliers WHERE disruption_id = ? ORDER BY rowid', [ev.id]).map((r) => r.supplier_id);

  const comps = all<Row>(db, `
    SELECT c.*, s.on_hand, s.safety_stock, s.daily_consumption,
      o.supplier_id AS t_supplier, o.quantity AS t_qty,
      CAST(ROUND(julianday(o.due_on) - julianday(sc.simulation_date)) AS INTEGER) AS t_orig,
      CAST(ROUND(julianday(o.expected_on) - julianday(sc.simulation_date)) AS INTEGER) AS t_rev
    FROM components c
    JOIN stock_levels s ON s.component_id = c.id
    CROSS JOIN scenario sc
    LEFT JOIN orders o ON o.component_id = c.id AND o.status IN ('IN_TRANSIT', 'DELAYED')
    ORDER BY c.sort_order`);
  const components: Component[] = comps.map((r) => ({
    id: String(r.id), name: String(r.name), category: String(r.category), current_stock: Number(r.on_hand), daily_consumption: Number(r.daily_consumption),
    safety_stock: Number(r.safety_stock), target_coverage_days: Number(r.target_coverage_days), criticality_level: r.criticality_level as Criticality,
    daily_stockout_penalty_usd: Number(r.daily_stockout_penalty_usd),
    in_transit_delayed: r.t_supplier == null ? null : { supplier_id: String(r.t_supplier), quantity: Number(r.t_qty), original_eta_days: Number(r.t_orig), revised_eta_days: Number(r.t_rev) },
  }));

  const caps = all<{ supplier_id: string; component_id: string; unit_cost_usd: number; max_capacity: number }>(db, 'SELECT * FROM supplier_capabilities ORDER BY rowid');
  const suppliers: Supplier[] = all<Row>(db, 'SELECT * FROM suppliers ORDER BY sort_order').map((r) => ({
    id: String(r.id), name: String(r.name), region: String(r.region), route_mode: r.route_mode as RouteMode, status: r.status as SupplierStatus,
    lead_time_days: Number(r.lead_time_days), reliability_score: Number(r.reliability_score), route_disruption_risk: Number(r.route_disruption_risk),
    fixed_shipping_cost_usd: Number(r.fixed_shipping_cost_usd),
    capabilities: Object.fromEntries(caps.filter((c) => c.supplier_id === r.id).map((c) => [c.component_id, { unit_cost: c.unit_cost_usd, max_capacity: c.max_capacity } satisfies Capability])),
  }));

  const presets = all<{ id: string; name: string; changes_json: string; expected_behavior: string }>(db, 'SELECT * FROM stress_test_presets ORDER BY sort_order')
    .map((p) => ({ id: p.id, name: p.name, changes: JSON.parse(p.changes_json) as Record<string, number>, expected_behavior: p.expected_behavior }));

  return {
    scenario_id: sc.id, title: sc.title, simulation_date: sc.simulation_date, currency: sc.currency,
    disruption_event: { event_id: ev.id, description: ev.description, affected_route_modes: ev.affected_route_modes.split(','), affected_supplier_ids: affected, expected_delay_days: ev.expected_delay_days },
    governance_rules: gov as unknown as Scenario1Data['governance_rules'],
    components, suppliers, stress_test_presets: presets,
  };
}
