/**
 * Veritabanı katmanı: şema, görünümler ve motorla tutarlılık.
 * Altın kural: veritabanından geri üretilen motor girdisi yarışma dosyasıyla birebir aynıdır
 * ve motor bu girdiyle aynı planı, maliyeti ve yetkiyi verir.
 * Geçmiş (history.json) yarışma verisiyle tutarlıdır; karar KPI'ları SQL ile motorla aynı çıkar.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import initSqlJs, { type Database, type SqlJsStatic } from 'sql.js';
import { buildDatabase, historySeed, writeDecisionData } from '../build';
import { generateHistory } from '../history';
import {
  actions, all, consumptionStats, costBaseline, dashboardKpis, decisionKpis, decisionLog, exportScenario, orderStatus, readOnlyQuery, recentDeliveries,
  stockBalanceSeries, stockStatus, supplierPerformance, tableCounts, viewNames, voyageRisk,
} from '../queries';
import { cloneScenario, extensions, governanceRules, kpiDefinitions, scenario1 } from '../../engine/data';
import { runEngine } from '../../engine';
import { applyAuditKpis } from '../../engine/kpi';
import type { AuditRecord, DecisionResult } from '../../types/contract';

let SQL: SqlJsStatic;
let db: Database;
let result: DecisionResult;
beforeAll(async () => {
  SQL = await initSqlJs();
  result = runEngine(scenario1);
  db = buildDatabase(SQL, scenario1, governanceRules, { result });
});

describe('Şema ve veri', () => {
  it('bütün tablolar ve görünümler kuruluyor, yabancı anahtarlar tutarlı', () => {
    const counts = Object.fromEntries(tableCounts(db).map((t) => [t.name, t.rows]));
    expect(counts.components).toBe(5);
    expect(counts.suppliers).toBe(6);
    expect(counts.stock_levels).toBe(5);
    expect(counts.orders).toBe(4 + historySeed.orders.length); // 4 yoldaki geciken + teslim edilmiş geçmiş
    expect(counts.stock_movements).toBe(5 * (historySeed.generator.days + 1) + historySeed.orders.length); // devir + günlük tüketim + teslim
    expect(counts.voyages).toBe(4);
    expect(viewNames(db)).toEqual(expect.arrayContaining(['v_stock_status', 'v_voyage_risk', 'v_order_status', 'v_action_recommendations', 'v_dashboard_kpis',
      'v_stock_ledger', 'v_consumption_stats', 'v_supplier_performance', 'v_cost_baseline', 'v_decision_kpis']));
    expect(all(db, 'PRAGMA foreign_key_check')).toEqual([]);
  });

  it('eşikler senaryo verisinden ve kural dosyasından geliyor', () => {
    const p = Object.fromEntries(all<{ key: string; value: number }>(db, 'SELECT key, value FROM policy_params').map((r) => [r.key, r.value]));
    expect(p.critical_days_of_supply_threshold).toBe(scenario1.governance_rules.critical_days_of_supply_threshold);
    expect(p.max_acceptable_risk_for_auto).toBe(scenario1.governance_rules.max_acceptable_risk_for_auto);
    expect(p.crisis_risk_threshold).toBe(governanceRules.params.crisis_risk_threshold);
    expect(p.mc_consumption_pct).toBe(extensions.stability!.consumption_pct);
  });
});

describe('Motorla tutarlılık', () => {
  it('veritabanından geri üretilen girdi yarışma dosyasıyla birebir aynı', () => {
    expect(exportScenario(db)).toEqual(scenario1);
  });

  it('motor veritabanı girdisiyle altın sonuçları veriyor', () => {
    const r = runEngine(exportScenario(db));
    expect(Math.abs(r.portfolio.total_cost_usd - 349930)).toBeLessThanOrEqual(1);
    expect(Math.abs(r.portfolio.expected_penalty_usd - 480976)).toBeLessThanOrEqual(1);
    expect(Math.abs(r.portfolio.protection_budget_usd! - 482300)).toBeLessThanOrEqual(1);
    expect(r.authority.portfolio_level).toBe(2);
  });

  it('stok durumu motorun stok durumuyla aynı', () => {
    const r = runEngine(cloneScenario());
    const map = { KRITIK: 'CRITICAL', UYARI: 'WARNING', NORMAL: 'OK' } as const;
    for (const s of stockStatus(db)) {
      const c = r.components.find((x) => x.component_id === s.component_id)!;
      expect(s.stock_status).toBe(map[c.status]);
      expect(s.days_of_supply).toBeCloseTo(c.dos_days, 6);
    }
  });

  it('kesintideki seferlerin ağırlıklı riski tedarikçinin rota riskine eşit', () => {
    for (const v of voyageRisk(db).filter((x) => x.status === 'HELD_AT_PORT')) {
      expect(v.risk_score).toBeCloseTo(v.supplier_route_risk!, 3);
      expect(v.delay_days).toBe(scenario1.disruption_event.expected_delay_days);
    }
  });
});

describe('Görünümler', () => {
  it('kritik risk ve düşük stok senaryosu aksiyon üretiyor', () => {
    const a = actions(db);
    const has = (code: string, id: string) => a.some((x) => x.action_code === code && x.target_id === id);
    expect(has('ACIL_TEDARIK', 'CMP-101')).toBe(true);
    expect(has('ACIL_TEDARIK', 'CMP-105')).toBe(true);
    expect(has('ROTA_RISKI', 'VOY-2611')).toBe(true);
    expect(has('ROTA_RISKI', 'VOY-2612')).toBe(true);
    expect(has('TEDARIKCI_KESINTI', 'SUP-01')).toBe(true);
    expect(has('IZLE', 'VOY-2613')).toBe(true);
    expect(a.filter((x) => x.target_id === 'VOY-2598')).toEqual([]); // tamamlanmış sefer
    expect(a.find((x) => x.target_id === 'CMP-101')!.action).toContain('SUP-02');
    for (const x of a) expect(x.reason.replace(/\d{2}\.\d{2}\.\d{4}/g, '')).not.toMatch(/\d\.\d/); // ondalık ayırıcı virgül
    expect(a.find((x) => x.target_id === 'CMP-101')!.reason).toContain('20.12.2026');
  });

  it('sipariş durumu gecikmeyi ve sefer riskini gösteriyor', () => {
    const o = orderStatus(db).find((x) => x.component_id === 'CMP-101' && x.status === 'DELAYED')!;
    expect(o.voyage_id).toBe('VOY-2611');
    expect(o.delay_days).toBe(12);
    expect(o.expected_on).toBe('2026-12-20');
    expect(o.risk_level).toBe('CRITICAL');
  });

  it('gösterge özeti', () => {
    const k = dashboardKpis(db);
    expect(k).toMatchObject({ component_count: 5, critical_stock_count: 2, warning_stock_count: 2, delayed_orders: 4, delayed_qty: 440, critical_voyages: 2 });
    expect(k.urgent_action_count).toBeGreaterThan(0);
  });

  it('eşik değişince sonuç değişiyor (görünümde sabit eşik yok)', () => {
    const d = buildDatabase(SQL, scenario1, governanceRules);
    d.run("UPDATE policy_params SET value = 3.5 WHERE key = 'critical_days_of_supply_threshold'");
    expect(stockStatus(d).find((s) => s.component_id === 'CMP-101')!.stock_status).toBe('WARNING');
    d.run("UPDATE policy_params SET value = 0.9 WHERE key = 'crisis_risk_threshold'");
    expect(voyageRisk(d).find((v) => v.voyage_id === 'VOY-2611')!.risk_level).toBe('ELEVATED');
    d.close();
  });

  it('kesinti süresi değişince bekleyen gemilerin gecikmesi de değişiyor', () => {
    const held = (x: Database) => voyageRisk(x).filter((v) => v.status === 'HELD_AT_PORT').map((v) => v.delay_days);
    expect(held(db)).toEqual([12, 12]);
    const d = cloneScenario(); d.disruption_event.expected_delay_days = 5;
    expect(held(buildDatabase(SQL, d, governanceRules))).toEqual([5, 5]);
  });

  it('uç durum: bütün tedarikçiler kesintide, çökme yok', () => {
    const s = cloneScenario();
    for (const x of s.suppliers) x.status = 'DISRUPTED';
    const d = buildDatabase(SQL, s, governanceRules);
    const a = actions(d).filter((x) => x.action_code === 'ACIL_TEDARIK');
    expect(a.length).toBeGreaterThan(0);
    for (const x of a) expect(x.action).toContain('aktif tedarikçi yok');
    d.close();
  });
});

describe('Geçmiş: stok hareketi ve tüketim (A)', () => {
  it('saklanan geçmiş dosyası üreticinin çıktısıyla aynı (deterministik)', () => {
    expect(JSON.parse(JSON.stringify(generateHistory(scenario1)))).toEqual(historySeed);
  });

  it('geçmiş ortalama tüketim yarışma verisine eşit, defter bakiyesi bugünkü stoğa eşit, stok hiç eksiye düşmüyor', () => {
    const rows = consumptionStats(db);
    expect(rows).toHaveLength(5);
    for (const c of scenario1.components) {
      const x = rows.find((r) => r.component_id === c.id)!;
      expect(x.history_days).toBe(historySeed.generator.days);
      expect(x.hist_mean).toBe(c.daily_consumption);
      expect(x.assumption_vs_hist_pct).toBe(0);
      expect(x.ledger_balance).toBe(c.current_stock);
      expect(x.ledger_gap).toBe(0);
      expect(x.min_balance).toBeGreaterThanOrEqual(0);
      expect(x.stockout_days).toBe(0);
      expect(x.window_days).toBe(c.target_coverage_days);
    }
  });

  it('Monte Carlo tüketim bandı geçmiş dalgalanmayı kapsıyor', () => {
    for (const x of consumptionStats(db)) {
      expect(x.mc_consumption_pct).toBe(extensions.stability!.consumption_pct);
      expect(x.max_window_dev_pct!).toBeGreaterThan(0);
      expect(x.max_window_dev_pct!).toBeLessThanOrEqual(x.mc_consumption_pct!);
      expect(x.band_covers_history).toBe(1);
      expect(x.assumption_in_band).toBe(1);
    }
  });

  it('What-If tüketimi geçmişten ayrılınca bant dışı görünür, geçmiş değişmez', () => {
    const s = cloneScenario();
    s.components[0].daily_consumption *= 1.2;
    const d = buildDatabase(SQL, s, governanceRules);
    const x = consumptionStats(d).find((r) => r.component_id === s.components[0].id)!;
    expect(x.hist_mean).toBe(scenario1.components[0].daily_consumption);
    expect(x.assumption_vs_hist_pct).toBeCloseTo(20, 6);
    expect(x.assumption_in_band).toBe(0);
    expect(x.ledger_gap).toBe(0);
    d.close();
  });

  it('teslim hareketleri teslim edilmiş siparişlere bağlı, bakiye serisi gün gün', () => {
    const rec = all<{ n: number; q: number }>(db, "SELECT COUNT(*) AS n, SUM(quantity) AS q FROM stock_movements WHERE kind = 'RECEIPT'")[0];
    const del = all<{ n: number; q: number }>(db, "SELECT COUNT(*) AS n, SUM(quantity) AS q FROM orders WHERE status = 'DELIVERED'")[0];
    expect(rec).toEqual(del);
    const series = stockBalanceSeries(db, 90);
    expect(series['CMP-101']).toHaveLength(90);
    expect(series['CMP-101'][series['CMP-101'].length - 1]).toEqual({ moved_on: '2026-12-04', balance: 36 });
    expect(dashboardKpis(db)).toMatchObject({ delivered_orders: historySeed.orders.length, history_days: historySeed.generator.days });
  });
});

describe('Geçmiş: tedarikçi performansı ve maliyet tabanı (B)', () => {
  it('ölçülen zamanında teslim oranı güvenilirlik puanına eşit (yuvarlama payı içinde)', () => {
    const rows = supplierPerformance(db);
    expect(rows).toHaveLength(6);
    for (const s of scenario1.suppliers) {
      const x = rows.find((r) => r.supplier_id === s.id)!;
      expect(x.delivered_orders).toBeGreaterThanOrEqual(10);
      expect(Math.abs(x.on_time_rate! - s.reliability_score)).toBeLessThanOrEqual(0.5 / x.delivered_orders + 1e-9);
      expect(x.avg_actual_lead_days!).toBeGreaterThanOrEqual(s.lead_time_days);
      expect(x.on_time_orders).toBe(Math.round(s.reliability_score * x.delivered_orders));
    }
  });

  it('geçmiş birim fiyat güncel teklife yakın; plan farkı ve darboğaz payı görünür', () => {
    const rows = costBaseline(db);
    const by = (id: string) => rows.find((r) => r.component_id === id)!;
    for (const o of historySeed.orders) {
      const cap = scenario1.suppliers.find((s) => s.id === o.supplier_id)!.capabilities[o.component_id];
      expect(Math.abs(o.unit_cost_usd / cap.unit_cost - 1)).toBeLessThanOrEqual(historySeed.generator.price_noise_pct / 100 + 0.005);
    }
    // Darboğaz: kesintideki deniz yolu tedarikçileri geçmiş alımların çoğunu taşıyordu
    for (const id of ['CMP-101', 'CMP-102', 'CMP-103', 'CMP-105']) expect(by(id).hist_disrupted_share_pct!).toBeGreaterThan(50);
    expect(by('CMP-104').hist_disrupted_share_pct).toBe(0);
    // Plan motordan: CMP-103 SUP-04 x140 = 43.700 $, CMP-101 siparişsiz
    expect(by('CMP-103')).toMatchObject({ plan_qty: 140, plan_unit_cost: 295, plan_cost_usd: 43700 });
    expect(by('CMP-101')).toMatchObject({ plan_qty: 0, plan_unit_cost: null, plan_vs_hist_pct: null });
    expect(rows.reduce((a, r) => a + r.plan_cost_usd, 0)).toBeCloseTo(349930, 0);
  });

  it('son teslimler en yeniden eskiye, açık sipariş listesinde teslim edilmiş yok', () => {
    const d = recentDeliveries(db, 5);
    expect(d).toHaveLength(5);
    expect(d[0].delivered_on! >= d[4].delivered_on!).toBe(true);
    expect(orderStatus(db).every((o) => o.status !== 'DELIVERED')).toBe(true);
  });
});

describe('Karar kaydı ve KPI (C)', () => {
  const lineKeys = (r: DecisionResult) => r.components.flatMap((c) => c.chosen.lines.map((l) => ({ key: `${l.component_id}:${l.supplier_id}`, plan: c.chosen.id })));
  const rec = (x: Partial<AuditRecord> & Pick<AuditRecord, 'id' | 'event' | 'target_id'>): AuditRecord => ({ timestamp: '2026-12-05T09:00:00.000Z', rule_ids: [], actor_role: 'Operatör', ...x });

  it('plan tabloları motorun planı ve yetki seviyeleriyle aynı', () => {
    const k = decisionKpis(db);
    const keys = lineKeys(result);
    expect(k.plan_lines).toBe(keys.length);
    expect(k.auto_lines).toBe(keys.filter((x) => (result.authority.line_levels[x.key] ?? 0) === 0).length);
    expect(k.plan_cost_usd).toBeCloseTo(result.portfolio.total_cost_usd, 6);
    expect(k.budget_usd).toBe(scenario1.governance_rules.total_emergency_budget_usd);
    const l = all<{ authority_level: number; split_reason: string | null }>(db, "SELECT authority_level, split_reason FROM plan_lines WHERE component_id = 'CMP-105' AND supplier_id = 'SUP-02'")[0];
    expect(l.authority_level).toBe(result.authority.line_levels['CMP-105:SUP-02']);
    expect(k.human_decisions).toBe(0);
    expect(k.auto_accuracy_pct).toBeNull();
  });

  it('KPI-06 otonom karar isabeti SQL ile motorla aynı', () => {
    const auto = lineKeys(result).filter((x) => (result.authority.line_levels[x.key] ?? 0) === 0);
    const manager = lineKeys(result).find((x) => result.authority.line_levels[x.key] === 1)!;
    expect(auto.length).toBeGreaterThan(0);
    const audit: AuditRecord[] = [
      rec({ id: 'A-1', event: 'OVERRIDE', target_id: auto[0].key, recommended_plan_id: auto[0].plan, level: 0, reason: 'Fiyat teyit edilmedi' }),
      rec({ id: 'A-2', event: 'APPROVE', target_id: manager.key, recommended_plan_id: manager.plan, applied_plan_id: manager.plan, level: 1 }),
      rec({ id: 'A-3', event: 'APPROVE', target_id: manager.key, recommended_plan_id: manager.plan, level: 1, no_response: 'APPLY' }),
      rec({ id: 'A-4', event: 'PARAM_CHANGE', target_id: 'PORTFOLIO' }),
    ];
    const d = buildDatabase(SQL, scenario1, governanceRules, { result, audit });
    const k = decisionKpis(d);
    const engine = applyAuditKpis(result.kpis, kpiDefinitions, audit, result, extensions).find((x) => x.id === 'KPI-06')!;
    expect(engine.basis).toBe('measured');
    expect(k.auto_accuracy_pct).toBeCloseTo(engine.value, 9);
    expect(k).toMatchObject({ human_decisions: 2, approvals: 1, overrides: 1, reverted_auto: 1, system_applied: 1, override_rate_pct: 50 });
    expect(decisionLog(d)).toHaveLength(4);
    // Yalnızca karar değişince tablolar yeniden yazılır, geçmiş ve stok aynı kalır
    writeDecisionData(d, { result, audit: [] });
    expect(decisionKpis(d).auto_accuracy_pct).toBeNull();
    expect(decisionLog(d)).toHaveLength(0);
    expect(consumptionStats(d)).toEqual(consumptionStats(db));
    d.close();
  });

  it('sistem kayıtları ayrı kaynakla yazılır ve isabete girmez', () => {
    const auto = lineKeys(result).find((x) => (result.authority.line_levels[x.key] ?? 0) === 0)!;
    const system = [rec({ id: 'S-1', event: 'AUTO_EXECUTE', target_id: auto.key, recommended_plan_id: auto.plan, level: 0 })];
    const d = buildDatabase(SQL, scenario1, governanceRules, { result, system });
    expect(decisionLog(d)[0].source).toBe('SYSTEM');
    expect(decisionKpis(d)).toMatchObject({ auto_executed: 1, human_decisions: 0, auto_accuracy_pct: null });
    d.close();
  });
});

describe('Okuma sorgusu', () => {
  it('yalnızca SELECT ve WITH çalışır', () => {
    expect(readOnlyQuery(db, 'SELECT id FROM components ORDER BY id').rows).toHaveLength(5);
    expect(() => readOnlyQuery(db, 'DELETE FROM orders')).toThrow();
    expect(() => readOnlyQuery(db, 'SELECT 1; DROP TABLE orders')).toThrow();
    expect(readOnlyQuery(db, 'SELECT * FROM orders', 2).truncated).toBe(true);
  });
});
