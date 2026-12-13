/**
 * Veritabanını kurar: şema + görünümler + veri.
 * Saf fonksiyon: sql.js modülünü dışarıdan alır, böylece aynı kod tarayıcıda, Node betiğinde ve testte çalışır.
 * Bileşen, tedarikçi, stok, kesinti, yoldaki sevkiyat ve eşikler yarışma verisinden ve kural dosyasından gelir;
 * liman, gemi, sefer ve risk gözlemleri seed/maritime.json dosyasından; 365 günlük stok hareketi ve teslim edilmiş
 * siparişler seed/history.json dosyasından (yarışma verisinden türetilmiş sentetik geçmiş, bkz. history.ts).
 * Motor sonucu ve denetim kaydı verilirse plan satırları ve karar kaydı da yazılır (KPI'lar SQL ile hesaplanır).
 */
import type { Database, SqlJsStatic, SqlValue } from 'sql.js';
import type { AuditRecord, DecisionResult, Extensions, GovernanceRuleFile, Scenario1Data } from '../types/contract';
import type { HistorySeed } from './history';
import { all } from './queries';
import schemaSql from './schema.sql?raw';
import viewsSql from './views.sql?raw';
import maritimeSeed from './seed/maritime.json';
import historySeedJson from './seed/history.json';
import { extensions as defaultExtensions } from '../engine/data';

export type MaritimeSeed = typeof maritimeSeed;
export const historySeed = historySeedJson as HistorySeed;
export { schemaSql, viewsSql, maritimeSeed };

export interface BuildOptions {
  seed?: MaritimeSeed;
  history?: HistorySeed;
  extensions?: Extensions;
  /** Karar motorunun sonucu: plan_components ve plan_lines tablolarına yazılır */
  result?: DecisionResult | null;
  /** Kullanıcı kararları (useDecisionStore.audit) */
  audit?: AuditRecord[];
  /** Sistemin motor sonucundan türettiği kayıtlar (otonom satırlar, R-06 gerekçesi) */
  system?: AuditRecord[];
}

const addDays = (iso: string, days: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

/** Açık sipariş kodu: bileşen sırasına göre deterministik */
export const openOrderCode = (index: number) => `PO-2026-${1201 + index}`;

export function buildDatabase(SQL: SqlJsStatic, scenario: Scenario1Data, rules: GovernanceRuleFile, opts: BuildOptions = {}): Database {
  const { seed = maritimeSeed, history = historySeed, extensions = defaultExtensions, result = null, audit = [], system = [] } = opts;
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
  // Monte Carlo kararlılık bandı (extensions.stability): geçmiş tüketim bu bantla karşılaştırılır
  if (extensions.stability) ins('policy_params', { key: 'mc_consumption_pct', value: extensions.stability.consumption_pct, source: 'extensions' });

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

  // Geçmiş: teslim edilmiş siparişler ve gün gün stok hareketi (yalnızca senaryoda olan bileşen ve tedarikçiler)
  const compIds = new Set(scenario.components.map((c) => c.id));
  const supIds = new Set(scenario.suppliers.map((s) => s.id));
  const delivered = history.orders.filter((o) => compIds.has(o.component_id) && supIds.has(o.supplier_id));
  for (const o of delivered) ins('orders', { ...o, voyage_id: null, status: 'DELIVERED', expected_on: o.delivered_on });
  const mv = db.prepare('INSERT INTO stock_movements (component_id, location_id, moved_on, kind, quantity, order_code) VALUES (?, ?, ?, ?, ?, ?)');
  try {
    for (const c of scenario.components) {
      const q = history.consumption[c.id];
      if (!q) continue;
      mv.run([c.id, seed.warehouse_id, history.start_on, 'OPENING', history.opening[c.id] ?? 0, null]);
      const byDay = new Map<string, typeof delivered>();
      for (const o of delivered) if (o.component_id === c.id) byDay.set(o.delivered_on, [...(byDay.get(o.delivered_on) ?? []), o]);
      q.forEach((qty, i) => {
        const day = addDays(history.start_on, i);
        for (const o of byDay.get(day) ?? []) mv.run([c.id, seed.warehouse_id, day, 'RECEIPT', o.quantity, o.order_code]);
        mv.run([c.id, seed.warehouse_id, day, 'CONSUMPTION', -qty, null]);
      });
    }
  } finally {
    mv.free();
  }

  for (const w of seed.risk_weights) ins('risk_weights', { ...w });
  for (const r of seed.risk_assessments) ins('risk_assessments', { ...r });

  scenario.stress_test_presets.forEach((p, i) => ins('stress_test_presets', { id: p.id, name: p.name, changes_json: JSON.stringify(p.changes), expected_behavior: p.expected_behavior, sort_order: i }));

  db.run('COMMIT');

  db.run(viewsSql);
  writeDecisionData(db, { result, audit, system });
  return db;
}

/**
 * Plan ve karar kaydı tablolarını yeniden yazar. Yalnızca karar değiştiğinde (onay, geri alma, yeni plan)
 * bütün veritabanını kurmak gerekmez; useDbStore bunu doğrudan çağırır.
 */
export function writeDecisionData(db: Database, { result = null, audit = [], system = [] }: Pick<BuildOptions, 'result' | 'audit' | 'system'>) {
  const ins = (table: string, row: Record<string, SqlValue>) => {
    const keys = Object.keys(row);
    db.run(`INSERT INTO ${table} (${keys.join(', ')}) VALUES (${keys.map(() => '?').join(', ')})`, keys.map((k) => row[k]));
  };
  const compIds = new Set(all<{ id: string }>(db, 'SELECT id FROM components').map((r) => r.id));
  db.run('BEGIN');
  try {
    db.run('DELETE FROM plan_lines; DELETE FROM plan_components; DELETE FROM decision_log;');
    // Karar motorunun planı ve satır yetki seviyeleri
    if (result) {
      const a = result.authority;
      for (const c of result.components) {
        if (!compIds.has(c.component_id)) continue;
        const p = c.chosen;
        const rulesFor = [...new Set(a.hits.filter((h) => h.target_id === c.component_id).map((h) => h.rule_id))];
        ins('plan_components', {
          component_id: c.component_id, plan_id: p.id, strategy: p.strategy, coverage: String(p.coverage), cost_usd: p.cost_usd,
          expected_stockout_days: p.expected_stockout_days, expected_penalty_usd: p.expected_penalty_usd,
          authority_level: a.component_levels[c.component_id] ?? 0, rule_ids: rulesFor.join(','),
        });
        for (const l of p.lines) {
          const key = `${l.component_id}:${l.supplier_id}`;
          ins('plan_lines', {
            component_id: l.component_id, supplier_id: l.supplier_id, plan_id: p.id, quantity: l.qty, unit_cost_usd: l.unit_cost, cost_usd: l.cost_usd,
            lead_time_days: l.lead_time_days, route_risk: l.route_risk, price_deviation_pct: l.price_deviation_pct, split_reason: l.split_reason ?? null,
            authority_level: a.line_levels[key] ?? 0, base_level: a.line_base_levels?.[key] ?? null, rule_id: a.line_rule_ids?.[key] ?? null, raised_by: a.line_raised_by?.[key] ?? null,
          });
        }
      }
    }

    // Karar kaydı: önce kullanıcı kararları, sonra sistem kayıtları (zaman sırası recorded_at ile)
    const log = (rec: AuditRecord, source: 'USER' | 'SYSTEM') => ins('decision_log', {
      record_id: rec.id, recorded_at: rec.timestamp, source, event: rec.event, target_id: rec.target_id,
      recommended_plan_id: rec.recommended_plan_id ?? null, applied_plan_id: rec.applied_plan_id ?? null, authority_level: rec.level ?? null,
      actor_role: rec.actor_role, rule_ids: rec.rule_ids.join(','), no_response: rec.no_response ?? null, handler: rec.handler ?? null, reason: rec.reason ?? null,
    });
    for (const rec of audit) log(rec, 'USER');
    for (const rec of system) log(rec, 'SYSTEM');
    db.run('COMMIT');
  } catch (e) {
    db.run('ROLLBACK');
    throw e;
  }
}
