/**
 * TEDARİKÇİ UYGUNLUK ENDEKSİ (TUE) - TÜBİTAK 2209-A yönteminin uyarlaması
 * OECD (2008) bileşik endeks: 4 boyut -> 8 alt grup (değişken). Hepsi paket verisinden ya da ondan türetilir:
 *   Maliyet   B1a birim fiyat (düşük iyi)            B1b sabit nakliyenin sipariş tutarındaki payı (düşük iyi)
 *   Zaman     B2a teslim süresi (düşük iyi)          B2b stok ömrü - teslim süresi, yani stok bitmeden yetişme payı (yüksek iyi)
 *   Risk      B3a rota kesinti riski (düşük iyi)     B3b tedarikçi güvenilirliği (yüksek iyi)
 *   Kapasite  B4a kapasite / köprü ihtiyacı, en çok 1 (yüksek iyi)   B4b karşılayabildiği bileşen sayısı (yüksek iyi)
 * Normalizasyon: aynı bileşenin AKTİF tedarikçileri arasında min-max, "yüksek = uygun". Herkes eşitse 1.
 * Boyut = iki alt grubun ortalaması. Endeks = 100 x Σ ağırlık x boyut. EW ana model, BAP duyarlılık modeli (tue.weights.json).
 * Kesintideki tedarikçiler puanlanmaz (null).
 * Tutarlılık: EW ve BAP sıralamaları arasında Spearman korelasyonu + öneri değişimi (birinci sıradaki tedarikçi değişiyor mu).
 * Percentile sınıflandırma KULLANILMAZ (5 bileşen, 6 tedarikçi).
 * Endeks kararın ana ölçütü değildir: açıklama ve eşitlik bozucu (portföy amaçları %2'den yakınsa) olarak kullanılır.
 */
import type { Scenario1Data, Component, Supplier, CandidatePlan, TueDim, TueWeights, TueWeightFile, TueScore, TueComponentResult } from '../types/contract';
import { daysOfSupply, horizonOf } from './projection';
import { needLevels } from './candidates';

export type { TueDim, TueWeights, TueWeightFile, TueScore, TueComponentResult };

const DIMS: TueDim[] = ['cost', 'time', 'risk', 'capacity'];

/** min-max; yüksek = uygun. lowerBetter ise ters çevrilir. Herkes eşitse 1. */
function norm(xs: number[], lowerBetter: boolean): number[] {
  const lo = Math.min(...xs), hi = Math.max(...xs);
  if (!(hi - lo > 1e-12)) return xs.map(() => 1);
  return xs.map((x) => (lowerBetter ? (hi - x) / (hi - lo) : (x - lo) / (hi - lo)));
}

const index = (dims: Record<TueDim, number>, w: TueWeights) => {
  const sw = DIMS.reduce((a, k) => a + (w[k] ?? 0), 0) || 1;
  return (100 * DIMS.reduce((a, k) => a + dims[k] * (w[k] ?? 0), 0)) / sw;
};

/** Ortalama sıra (eşitlikte ortalama) ile Spearman korelasyonu */
export function spearman(a: number[], b: number[]): number {
  const n = a.length;
  if (n < 2) return 1;
  const rank = (x: number[]) => {
    const idx = x.map((v, i) => [v, i] as const).sort((p, q) => p[0] - q[0]);
    const r = new Array<number>(n);
    for (let k = 0; k < n; ) {
      let j = k;
      while (j + 1 < n && Math.abs(idx[j + 1][0] - idx[k][0]) < 1e-12) j++;
      for (let m = k; m <= j; m++) r[idx[m][1]] = (k + j) / 2 + 1;
      k = j + 1;
    }
    return r;
  };
  const ra = rank(a), rb = rank(b);
  const ma = ra.reduce((s, v) => s + v, 0) / n, mb = rb.reduce((s, v) => s + v, 0) / n;
  let num = 0, da = 0, db = 0;
  for (let i = 0; i < n; i++) { num += (ra[i] - ma) * (rb[i] - mb); da += (ra[i] - ma) ** 2; db += (rb[i] - mb) ** 2; }
  return da > 0 && db > 0 ? num / Math.sqrt(da * db) : 1;
}

export function componentTue(d: Scenario1Data, c: Component, w: TueWeightFile, horizonFallback = 14): TueComponentResult {
  const sups = d.suppliers.filter((s) => c.id in s.capabilities);
  const need = Math.max(1, needLevels(c, horizonOf(c, horizonFallback)).bridge);
  const dos = daysOfSupply(c);
  const rawOf = (s: Supplier): TueScore['raw'] => {
    const cap = s.capabilities[c.id];
    const orderValue = need * cap.unit_cost + s.fixed_shipping_cost_usd;
    return {
      unit_cost: cap.unit_cost,
      fixed_share: orderValue > 0 ? s.fixed_shipping_cost_usd / orderValue : 0,
      lead_time: s.lead_time_days,
      slack_days: (Number.isFinite(dos) ? dos : horizonFallback) - s.lead_time_days,
      risk: s.route_disruption_risk,
      reliability: s.reliability_score,
      coverage: Math.min(1, cap.max_capacity / need),
      breadth: Object.keys(s.capabilities).length,
    };
  };
  const active = sups.filter((s) => s.status === 'ACTIVE');
  const raws = active.map(rawOf);
  const col = (k: keyof TueScore['raw'], lower: boolean) => norm(raws.map((r) => r[k]), lower);
  const n = {
    unit_cost: col('unit_cost', true), fixed_share: col('fixed_share', true),
    lead_time: col('lead_time', true), slack_days: col('slack_days', false),
    risk: col('risk', true), reliability: col('reliability', false),
    coverage: col('coverage', false), breadth: col('breadth', false),
  };
  const scores: TueScore[] = sups.map((s) => {
    const i = active.indexOf(s);
    if (i < 0) return { supplier_id: s.id, component_id: c.id, active: false, raw: rawOf(s), dims: null, ew: null, bap: null };
    const dims: Record<TueDim, number> = {
      cost: (n.unit_cost[i] + n.fixed_share[i]) / 2,
      time: (n.lead_time[i] + n.slack_days[i]) / 2,
      risk: (n.risk[i] + n.reliability[i]) / 2,
      capacity: (n.coverage[i] + n.breadth[i]) / 2,
    };
    return { supplier_id: s.id, component_id: c.id, active: true, raw: raws[i], dims, ew: index(dims, w.EW), bap: index(dims, w.BAP) };
  });
  const act = scores.filter((s) => s.active);
  const order = (k: 'ew' | 'bap') => [...act].sort((a, b) => (b[k]! - a[k]!) || a.supplier_id.localeCompare(b.supplier_id)).map((s) => s.supplier_id);
  const rank_ew = order('ew');
  const rank_bap = order('bap');
  return {
    component_id: c.id,
    scores,
    rank_ew,
    rank_bap,
    spearman: act.length >= 2 ? spearman(act.map((s) => s.ew!), act.map((s) => s.bap!)) : null,
    top_changed: rank_ew[0] !== undefined && rank_ew[0] !== rank_bap[0],
  };
}

export function computeTue(d: Scenario1Data, w: TueWeightFile, horizonFallback = 14): TueComponentResult[] {
  return d.components.map((c) => componentTue(d, c, w, horizonFallback));
}

/** Planın TUE değeri (seçili model, varsayılan EW): satırlardaki tedarikçi puanlarının miktar ağırlıklı ortalaması; siparişsiz plan null */
export function planTue(p: CandidatePlan, t: TueComponentResult, model: 'ew' | 'bap' = 'ew'): number | null {
  const q = p.lines.reduce((a, l) => a + l.qty, 0);
  if (q === 0) return null;
  let s = 0;
  for (const l of p.lines) s += l.qty * (t.scores.find((x) => x.supplier_id === l.supplier_id)?.[model] ?? 0);
  return s / q;
}
