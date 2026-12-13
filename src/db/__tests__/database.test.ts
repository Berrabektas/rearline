/**
 * Veritabanı katmanı: şema, görünümler ve motorla tutarlılık.
 * Altın kural: veritabanından geri üretilen motor girdisi yarışma dosyasıyla birebir aynıdır
 * ve motor bu girdiyle aynı planı, maliyeti ve yetkiyi verir.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import initSqlJs, { type Database, type SqlJsStatic } from 'sql.js';
import { buildDatabase } from '../build';
import { actions, all, dashboardKpis, exportScenario, orderStatus, readOnlyQuery, stockStatus, tableCounts, viewNames, voyageRisk } from '../queries';
import { cloneScenario, governanceRules, scenario1 } from '../../engine/data';
import { runEngine } from '../../engine';

let SQL: SqlJsStatic;
let db: Database;
beforeAll(async () => {
  SQL = await initSqlJs();
  db = buildDatabase(SQL, scenario1, governanceRules);
});

describe('Şema ve veri', () => {
  it('bütün tablolar ve görünümler kuruluyor, yabancı anahtarlar tutarlı', () => {
    const counts = Object.fromEntries(tableCounts(db).map((t) => [t.name, t.rows]));
    expect(counts.components).toBe(5);
    expect(counts.suppliers).toBe(6);
    expect(counts.stock_levels).toBe(5);
    expect(counts.orders).toBe(6); // 4 yoldaki geciken + 2 geçmiş
    expect(counts.voyages).toBe(4);
    expect(viewNames(db)).toEqual(expect.arrayContaining(['v_stock_status', 'v_voyage_risk', 'v_order_status', 'v_action_recommendations', 'v_dashboard_kpis']));
    expect(all(db, 'PRAGMA foreign_key_check')).toEqual([]);
  });

  it('eşikler senaryo verisinden ve kural dosyasından geliyor', () => {
    const p = Object.fromEntries(all<{ key: string; value: number }>(db, 'SELECT key, value FROM policy_params').map((r) => [r.key, r.value]));
    expect(p.critical_days_of_supply_threshold).toBe(scenario1.governance_rules.critical_days_of_supply_threshold);
    expect(p.max_acceptable_risk_for_auto).toBe(scenario1.governance_rules.max_acceptable_risk_for_auto);
    expect(p.crisis_risk_threshold).toBe(governanceRules.params.crisis_risk_threshold);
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

describe('Okuma sorgusu', () => {
  it('yalnızca SELECT ve WITH çalışır', () => {
    expect(readOnlyQuery(db, 'SELECT id FROM components ORDER BY id').rows).toHaveLength(5);
    expect(() => readOnlyQuery(db, 'DELETE FROM orders')).toThrow();
    expect(() => readOnlyQuery(db, 'SELECT 1; DROP TABLE orders')).toThrow();
    expect(readOnlyQuery(db, 'SELECT * FROM orders', 2).truncated).toBe(true);
  });
});
