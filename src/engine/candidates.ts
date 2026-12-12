/**
 * ADAY PLAN ÜRETİMİ
 * İhtiyaç seviyeleri: köprünün %50, %75, %100'ü ve TAM (köprü + güvenlik stoğu). Miktarlar Math.ceil ile yukarı yuvarlanır.
 * Ufuk: bileşenin target_coverage_days alanı.
 * Köprü = günlük tüketim x min(gecikmeli sevkiyatın yeni ETA'sı, ufuk) - mevcut stok.
 * Stratejiler: FAST (teslim süresi), ECONOMIC (birim fiyat), SAFE (rota riski) sırasıyla doldur.
 * Kapasite dolunca sıradaki tedarikçiye geç -> bölünmüş sipariş, split_reason = 'CAPACITY'.
 * 'Sipariş yok' da her zaman bir aday.
 * Fiyat sapması: referans = aynı bileşen için ACTIVE tedarikçilerin en düşük birim fiyatı.
 * Altın referans: prototip -> candidates()
 *
 * Prototiple birebir sıra: önce "sipariş yok", sonra her seviye için FAST, ECONOMIC, SAFE.
 * Aynı satır kümesini (tedarikçi, miktar) veren adaylar tekilleştirilir, ilk gelen kalır.
 * Parasal değerler ve E[SO] motor içinde YUVARLANMAZ; yalnızca ekranda gösterirken yuvarlanır.
 */
import type { Scenario1Data, Component, Supplier, CandidatePlan, Extensions, OrderLine, StrategyLabel } from '../types/contract';
import { horizonOf } from './projection';
import { expectedStockoutDays } from './risk';

export function needLevels(c: Component, horizonDays: number): { bridge: number; full: number } {
  const T = c.in_transit_delayed ? Math.min(c.in_transit_delayed.revised_eta_days, horizonDays) : horizonDays;
  const bridge = Math.max(0, Math.ceil(c.daily_consumption * T - c.current_stock - 1e-9));
  const full = Math.max(0, Math.ceil(c.daily_consumption * T + c.safety_stock - c.current_stock - 1e-9));
  return { bridge, full };
}

type Strategy = Exclude<StrategyLabel, 'NONE'>;

/** Strateji sıralama anahtarları (prototipteki tuple karşılaştırması). */
const SORT_KEYS: Record<Strategy, (s: Supplier, cid: string) => [number, number]> = {
  FAST: (s, cid) => [s.lead_time_days, s.capabilities[cid].unit_cost],
  ECONOMIC: (s, cid) => [s.capabilities[cid].unit_cost, s.lead_time_days],
  SAFE: (s) => [s.route_disruption_risk, s.lead_time_days],
};

/** Kapsama seviyesinin kimlikteki adı: 0.5 -> B50, 0.75 -> B75, 1 -> BRIDGE, FULL -> FULL */
export function coverageKey(level: number | 'FULL'): string {
  if (level === 'FULL') return 'FULL';
  return level === 1 ? 'BRIDGE' : `B${Math.round(level * 100)}`;
}

/** Uygun tedarikçiler: ACTIVE ve bileşeni üretebilen, veri sırasıyla. */
export function qualifiedSuppliers(d: Scenario1Data, componentId: string): Supplier[] {
  return d.suppliers.filter((s) => s.status === 'ACTIVE' && componentId in s.capabilities);
}

/** Fiyat sapması referansı: ACTIVE tedarikçilerin en düşük birim fiyatı (sabit nakliye hariç). Yoksa null. */
export function referencePrice(d: Scenario1Data, componentId: string): number | null {
  const sups = qualifiedSuppliers(d, componentId);
  return sups.length ? Math.min(...sups.map((s) => s.capabilities[componentId].unit_cost)) : null;
}

export function generateCandidates(d: Scenario1Data, c: Component, ext: Extensions): CandidatePlan[] {
  const H = horizonOf(c, ext.planning_horizon_fallback_days);
  const step = ext.sim_step_days;
  const mult = ext.risk_model.delay_multiplier;
  const { bridge, full } = needLevels(c, H);
  const sups = qualifiedSuppliers(d, c.id);
  const ref = referencePrice(d, c.id);

  type Raw = { id: string; strategy: StrategyLabel; coverage: number | 'FULL' | 0; lines: { supplier: Supplier; qty: number }[] };
  const raw: Raw[] = [{ id: `${c.id}|NONE`, strategy: 'NONE', coverage: 0, lines: [] }];

  for (const level of ext.coverage_levels) {
    const Q = level === 'FULL' ? full : level === 1 ? bridge : Math.ceil(bridge * level);
    if (Q <= 0) continue;
    for (const strategy of ext.strategies) {
      const key = SORT_KEYS[strategy];
      const ordered = [...sups].sort((a, b) => {
        const ka = key(a, c.id), kb = key(b, c.id);
        return ka[0] - kb[0] || ka[1] - kb[1];
      });
      let rem = Q;
      const lines: Raw['lines'] = [];
      for (const s of ordered) {
        const q = Math.min(rem, s.capabilities[c.id].max_capacity);
        if (q > 0) {
          lines.push({ supplier: s, qty: q });
          rem -= q;
        }
        if (rem === 0) break;
      }
      if (rem === 0) raw.push({ id: `${c.id}|${strategy}|${coverageKey(level)}`, strategy, coverage: level, lines });
    }
  }

  const seen = new Map<string, CandidatePlan>();
  const out: CandidatePlan[] = [];
  for (const o of raw) {
    const sig = o.lines.map((l) => `${l.supplier.id}:${l.qty}`).join(',');
    const dup = seen.get(sig);
    if (dup) {
      (dup.aliases ??= []).push(o.id); // aynı satırları veren strateji/seviye: karşılaştırma ekranı için
      continue;
    }

    const split = o.lines.length > 1;
    const lines: OrderLine[] = o.lines.map(({ supplier: s, qty }) => {
      const unit = s.capabilities[c.id].unit_cost;
      return {
        supplier_id: s.id,
        component_id: c.id,
        qty,
        unit_cost: unit,
        cost_usd: qty * unit + s.fixed_shipping_cost_usd,
        lead_time_days: s.lead_time_days,
        route_risk: s.route_disruption_risk,
        price_deviation_pct: ref ? 100 * (unit / ref - 1) : 0,
        ...(split ? { split_reason: 'CAPACITY' as const } : {}),
      };
    });
    let cost = 0;
    for (const l of lines) cost += l.cost_usd;
    const so = expectedStockoutDays(c, o.lines, H, mult, step);
    const plan: CandidatePlan = {
      id: o.id,
      component_id: c.id,
      strategy: o.strategy,
      coverage: o.coverage,
      lines,
      cost_usd: cost,
      // Yuvarlama yok: motor ham değeri taşır, yuvarlama yalnızca ekranda yapılır
      expected_stockout_days: so,
      expected_penalty_usd: so * c.daily_stockout_penalty_usd,
      max_route_risk: lines.reduce((m, l) => Math.max(m, l.route_risk), 0),
    };
    seen.set(sig, plan);
    out.push(plan);
  }
  return out;
}
