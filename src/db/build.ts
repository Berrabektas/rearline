/**
 * Veritabanını kurar: şema + görünümler + veri.
 * Saf fonksiyon: sql.js modülünü dışarıdan alır, böylece aynı kod tarayıcıda, Node betiğinde ve testte çalışır.
 * Bileşen, tedarikçi, stok, kesinti, yoldaki sevkiyat ve eşikler yarışma verisinden ve kural dosyasından gelir;
 * liman, gemi, sefer ve risk gözlemleri seed/maritime.json dosyasından.
 */
import type { Database, SqlJsStatic, SqlValue } from 'sql.js';
import type { GovernanceRuleFile, Scenario1Data } from '../types/contract';
import schemaSql from './schema.sql?raw';
import viewsSql from './views.sql?raw';
import maritimeSeed from './seed/maritime.json';

export type MaritimeSeed = typeof maritimeSeed;
export { schemaSql, viewsSql, maritimeSeed };

const addDays = (iso: string, days: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

/** Açık sipariş kodu: bileşen sırasına göre deterministik */
export const openOrderCode = (index: number) => `PO-2026-${1201 + index}`;

export function buildDatabase(SQL: SqlJsStatic, scenario: Scenario1Data, rules: GovernanceRuleFile, seed: MaritimeSeed = maritimeSeed): Database {
  const db = new SQL.Database();
  db.run(schemaSql);
  const ins = (table: string, row: Record<string, SqlValue>) => {
    const keys = Object.keys(row);
    db.run(`INSERT INTO ${table} (${keys.join(', ')}) VALUES (${keys.map(() => '?').join(', ')})`, keys.map((k) => row[k]));
  };
  const sim = scenario.simulation_date;

  db.run('BEGIN');
  ins('scenario', { id: scenario.scenario_id, title: scenario.title, simulation_date: sim, currency: scenario.currency });

  // Eşikler: senaryo alanları + kural dosyası parametreleri (motordaki effectiveParams ile aynı birleşim)
  for (const [key, v] of Object.entries(scenario.governance_rules)) {
    if (typeof v === 'number' || typeof v === 'boolean') ins('policy_params', { key, value: Number(v), source: 'scenario' });
  }
  for (const [key, v] of Object.entries(rules.params ?? {})) {
    if (typeof v !== 'number') continue;
    db.run('INSERT INTO policy_params (key, value, source) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, source = excluded.source', [key, v, 'rules']);
  }

  for (const p of seed.ports) ins('ports', { ...p });

  scenario.components.forEach((c, i) => {
    ins('components', { id: c.id, name: c.name, category: c.category, criticality_level: c.criticality_level, daily_stockout_penalty_usd: c.daily_stockout_penalty_usd, target_coverage_days: c.target_coverage_days, sort_order: i });
    ins('stock_levels', { component_id: c.id, location_id: seed.warehouse_id, on_hand: c.current_stock, safety_stock: c.safety_stock, daily_consumption: c.daily_consumption, updated_at: sim });
  });

  const origins = seed.supplier_origin_ports as Record<string, string>;
  scenario.suppliers.forEach((s, i) => {
    ins('suppliers', {
      id: s.id, name: s.name, region: s.region, route_mode: s.route_mode, status: s.status, lead_time_days: s.lead_time_days,
      reliability_score: s.reliability_score, route_disruption_risk: s.route_disruption_risk, fixed_shipping_cost_usd: s.fixed_shipping_cost_usd,
      origin_port_id: origins[s.id] ?? null, sort_order: i,
    });
    for (const [cid, cap] of Object.entries(s.capabilities)) ins('supplier_capabilities', { supplier_id: s.id, component_id: cid, unit_cost_usd: cap.unit_cost, max_capacity: cap.max_capacity });
  });

  const ev = scenario.disruption_event;
  ins('disruptions', { id: ev.event_id, description: ev.description, port_id: seed.disruption_port_id, started_on: sim, expected_delay_days: ev.expected_delay_days, affected_route_modes: ev.affected_route_modes.join(',') });
  for (const sid of ev.affected_supplier_ids) ins('disruption_suppliers', { disruption_id: ev.event_id, supplier_id: sid });

  for (const v of seed.vessels) ins('vessels', { ...v });
  for (const v of seed.voyages) {
    const { ordered_on: _o, ...row } = v as typeof v & { ordered_on?: string };
    // Kapanan limanda bekleyen gemi, kesinti süresi kadar gecikir (What-If'teki süreyi izler)
    if (v.status === 'HELD_AT_PORT' && v.transit_port_id === seed.disruption_port_id) row.eta_revised = addDays(v.eta_planned, ev.expected_delay_days);
    ins('voyages', row);
  }

  // Yoldaki geciken sevkiyatlar: yarışma verisinden, tedarikçinin açık seferine bağlanır
  const voyageBySupplier = seed.open_shipment_voyage_by_supplier as Record<string, string>;
  scenario.components.forEach((c, i) => {
    const t = c.in_transit_delayed;
    if (!t) return;
    const voyageId = voyageBySupplier[t.supplier_id] ?? null;
    const voyage = seed.voyages.find((v) => v.id === voyageId) as { ordered_on?: string } | undefined;
    ins('orders', {
      order_code: openOrderCode(i), component_id: c.id, supplier_id: t.supplier_id, voyage_id: voyageId, quantity: t.quantity,
      status: t.revised_eta_days > t.original_eta_days ? 'DELAYED' : 'IN_TRANSIT',
      ordered_on: voyage?.ordered_on ?? sim, due_on: addDays(sim, t.original_eta_days), expected_on: addDays(sim, t.revised_eta_days),
    });
  });
  for (const o of seed.history_orders) ins('orders', { ...o });

  for (const w of seed.risk_weights) ins('risk_weights', { ...w });
  for (const r of seed.risk_assessments) ins('risk_assessments', { ...r });

  scenario.stress_test_presets.forEach((p, i) => ins('stress_test_presets', { id: p.id, name: p.name, changes_json: JSON.stringify(p.changes), expected_behavior: p.expected_behavior, sort_order: i }));
  db.run('COMMIT');

  db.run(viewsSql);
  return db;
}
