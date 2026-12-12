/**
 * Tedarikçi Uygunluk Endeksi (TUE) ve eşitlik bozucu.
 * Endeks kararın ana ölçütü değildir: yalnızca açıklama ve amaçları %2'den (extensions.tue_tiebreak_pct) yakın
 * planlar arasında eşitlik bozucu. Altın senaryolar (başlangıç, 500.000 $, TEST-1A/1B/1C, jüri sorusu) değişmez.
 */
import { describe, it, expect } from 'vitest';
import { scenario1, cloneScenario, applyChange, extensions, tueWeights } from '../data';
import { runEngine } from '..';
import { computeTue, spearman, planTue } from '../tue';
import { applyTieBreak } from '../portfolio';
import type { CandidatePlan } from '../../types/contract';
import weightsFile from '../../data/tue.weights.json';

const run = (changes: Record<string, number> = {}) => {
  const d = cloneScenario();
  for (const [k, v] of Object.entries(changes)) applyChange(d, k, v);
  return runEngine(d, undefined, { budgetCurve: false });
};

describe('TUE endeksi', () => {
  const tue = computeTue(scenario1, tueWeights);

  it('ağırlıklar tue.weights.json dosyasından okunur', () => {
    expect(tueWeights.EW.time).toBe(weightsFile.EW.time);
    expect(tueWeights.BAP.time).toBe(weightsFile.BAP.time);
    expect(tueWeights.BAP.cost).toBe(weightsFile.BAP.cost);
  });

  it('kesintideki tedarikçiler puansız, aktifler 0-100 arası; boyutlar 0-1', () => {
    for (const t of tue) {
      for (const s of t.scores) {
        const sup = scenario1.suppliers.find((x) => x.id === s.supplier_id)!;
        if (sup.status !== 'ACTIVE') {
          expect(s.active).toBe(false);
          expect(s.ew).toBeNull();
          expect(s.bap).toBeNull();
          expect(s.dims).toBeNull();
          expect(t.rank_ew).not.toContain(s.supplier_id);
        } else {
          expect(s.ew!).toBeGreaterThanOrEqual(0);
          expect(s.ew!).toBeLessThanOrEqual(100);
          for (const v of Object.values(s.dims!)) {
            expect(v).toBeGreaterThanOrEqual(0);
            expect(v).toBeLessThanOrEqual(1);
          }
        }
      }
    }
  });

  it('EW = boyutların ağırlıklı ortalaması x 100', () => {
    const s = tue[0].scores.find((x) => x.active)!;
    const w = tueWeights.EW;
    const expected = 100 * (s.dims!.cost * w.cost + s.dims!.time * w.time + s.dims!.risk * w.risk + s.dims!.capacity * w.capacity);
    expect(s.ew!).toBeCloseTo(expected / (w.cost + w.time + w.risk + w.capacity), 9);
  });

  it('min-max: her alt grupta en iyi aktif tedarikçi 1, en kötü 0 alır (CMP-104: SUP-04 her boyutta önde)', () => {
    const t = tue.find((x) => x.component_id === 'CMP-104')!;
    expect(t.rank_ew[0]).toBe('SUP-04');
    expect(t.scores.find((s) => s.supplier_id === 'SUP-04')!.ew).toBeCloseTo(100, 6);
  });

  it('Spearman: aynı sıra 1, ters sıra -1; EW/BAP öneri değişimi işaretlenir', () => {
    expect(spearman([1, 2, 3], [10, 20, 30])).toBeCloseTo(1, 12);
    expect(spearman([1, 2, 3], [3, 2, 1])).toBeCloseTo(-1, 12);
    for (const t of tue) {
      expect(t.top_changed).toBe(t.rank_ew[0] !== t.rank_bap[0]);
      if (t.spearman !== null) expect(Math.abs(t.spearman)).toBeLessThanOrEqual(1 + 1e-12);
    }
    // Paket verisinde CMP-101 ve CMP-102'de birinci sıra BAP'ta değişir (zaman ağırlığı 0,40)
    expect(tue.find((t) => t.component_id === 'CMP-101')!.top_changed).toBe(true);
    expect(tue.find((t) => t.component_id === 'CMP-103')!.top_changed).toBe(false);
  });

  it('runEngine sonucu TUE taşır; tüm tedarikçiler kesintide olsa da çökmez', () => {
    expect(run().tue).toHaveLength(scenario1.components.length);
    const d = cloneScenario();
    for (const s of d.suppliers) (s as any).status = 'DISRUPTED';
    const r = runEngine(d, undefined, { budgetCurve: false });
    for (const t of r.tue!) {
      expect(t.rank_ew).toEqual([]);
      expect(t.spearman).toBeNull();
      expect(t.top_changed).toBe(false);
    }
  });
});

describe('TUE eşitlik bozucu (amaç farkı < %2)', () => {
  it('eşik extensions.json dosyasından okunur', () => {
    expect(run().portfolio.tie_break!.pct).toBe(extensions.tue_tiebreak_pct);
  });

  it('altın senaryolarda seçimi değiştirmez (başlangıç, 500.000 $)', () => {
    for (const b of [350000, 500000]) {
      const r = run({ 'governance_rules.total_emergency_budget_usd': b });
      expect(r.portfolio.tie_break!.changed).toBe(false);
    }
  });

  it('bütçe 300.000 $: CMP-102 için 310 $ daha pahalı ama TUE\'si yüksek SUP-04 planı seçilir', () => {
    const r = run({ 'governance_rules.total_emergency_budget_usd': 300000 });
    const tb = r.portfolio.tie_break!;
    expect(tb.changed).toBe(true);
    const c = r.components.find((x) => x.component_id === 'CMP-102')!;
    const pureId = tb.pure_plan_ids[1];
    expect(pureId).not.toBe(c.chosen.id);
    expect(c.chosen.lines.map((l) => l.supplier_id)).toEqual(['SUP-04']);
    // amaç bandı içinde ve bütçe içinde
    expect(r.portfolio.objective_usd).toBeLessThanOrEqual(tb.pure_objective_usd * (1 + tb.pct / 100));
    expect(r.portfolio.objective_usd - tb.pure_objective_usd).toBeCloseTo(310, 0);
    expect(r.portfolio.total_cost_usd).toBeLessThanOrEqual(300000);
    // seçilen planın TUE'si saf plandan yüksek
    const t = r.tue![1];
    const pure = c.candidates.find((p) => p.id === pureId)!;
    expect(planTue(c.chosen, t)!).toBeGreaterThan(planTue(pure, t)!);
  });

  const mk = (id: string, cost: number, pen: number, sup: string | null): CandidatePlan =>
    ({
      id, component_id: 'X', strategy: sup ? 'FAST' : 'NONE', coverage: 'BRIDGE', cost_usd: cost, expected_penalty_usd: pen,
      expected_stockout_days: 0, lines: sup ? [{ supplier_id: sup, component_id: 'X', qty: 1, unit_cost: cost, cost_usd: cost, lead_time_days: 1, route_risk: 0, price_deviation_pct: 0 }] : [],
    }) as unknown as CandidatePlan;
  const score: Record<string, number> = { A: 40, B: 90, C: 99 };
  const tb = (pct: number) => ({ pct, score: (_: number, p: CandidatePlan) => (p.lines.length ? score[p.lines[0].supplier_id] : null) });

  it('bant içindeki daha yüksek TUE seçilir, bant dışındaki seçilmez', () => {
    const pure = mk('p', 1000, 0, 'A');
    const near = mk('n', 1015, 0, 'B'); // %1,5 pahalı
    const far = mk('f', 1030, 0, 'C'); // %3 pahalı
    const r = applyTieBreak([[pure, near, far]], [pure], 10000, tb(2));
    expect(r.chosen[0].id).toBe('n');
    expect(r.info.changed).toBe(true);
    const r0 = applyTieBreak([[pure, near, far]], [pure], 10000, tb(0));
    expect(r0.chosen[0].id).toBe('p');
  });

  it('bütçeyi aşan plan seçilmez; sipariş hiçbir zaman iptal edilmez ya da yeni açılmaz', () => {
    const pure = mk('p', 1000, 0, 'A');
    const near = mk('n', 1015, 0, 'B');
    expect(applyTieBreak([[pure, near]], [pure], 1010, tb(2)).chosen[0].id).toBe('p');
    const none = mk('none', 0, 1000, null);
    const ordered = mk('o', 1005, 0, 'C');
    expect(applyTieBreak([[none, ordered]], [none], 10000, tb(2)).chosen[0].id).toBe('none');
    const r = applyTieBreak([[pure, none]], [pure], 10000, tb(50));
    expect(r.chosen[0].id).toBe('p');
  });
});
