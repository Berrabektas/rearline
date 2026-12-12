/**
 * KARARLILIK TESTİ (Monte Carlo)
 * Her koşuda: bileşen tüketimi, tedarikçi teslim süresi ve rota riski extensions.stability yüzdeleri içinde
 * düzgün dağılımla oynatılır (sabit tohumlu PRNG, deterministik). Motor hafif modda yeniden çalışır.
 * "Aynı plan" = bileşende aynı tedarikçi kümesi (miktar tüketimle doğal olarak değişir); siparişsiz de bir plandır.
 * Çıktı: önerilen planın koşuların yüzde kaçında aynı kaldığı ve duyarlı bileşenler.
 */
import type { Scenario1Data, GovernanceRuleFile, DecisionResult, StabilityResult, Extensions } from '../types/contract';
import { runEngine } from './index';
import { governanceRules, extensions } from './data';

export function mulberry32(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Cfg = NonNullable<Extensions['stability']>;
const DEFAULT_CFG: Cfg = { runs: 500, seed: 42, consumption_pct: 30, lead_time_pct: 50, risk_pct: 30, sensitive_below_pct: 80, chunk: 25 };

const planKey = (r: DecisionResult, i: number) => {
  const ids = r.components[i].chosen.lines.map((l) => l.supplier_id).sort();
  return ids.length ? ids.join(' + ') : 'Sipariş yok';
};

/** Tek koşunun girdisi: temel verinin oynatılmış kopyası */
function perturb(d: Scenario1Data, rnd: () => number, cfg: Cfg): Scenario1Data {
  const f = (pct: number) => 1 + (2 * rnd() - 1) * (pct / 100);
  const x = structuredClone(d);
  for (const c of x.components) c.daily_consumption = c.daily_consumption * f(cfg.consumption_pct);
  for (const s of x.suppliers) {
    s.lead_time_days = s.lead_time_days * f(cfg.lead_time_pct);
    s.route_disruption_risk = Math.min(1, Math.max(0, s.route_disruption_risk * f(cfg.risk_pct)));
  }
  return x;
}

/**
 * Parça parça çalışan test (ekran donmasın diye): step(n) n koşu yapar, bitince true döner; result() özeti verir.
 */
export function createStabilityRun(d: Scenario1Data, rules: GovernanceRuleFile = governanceRules, ext: Extensions = extensions) {
  const cfg: Cfg = { ...DEFAULT_CFG, ...(ext.stability ?? {}) };
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const base = runEngine(d, rules, { lite: true });
  const n = base.components.length;
  const baseKeys = base.components.map((_, i) => planKey(base, i));
  const baseLevels = base.components.map((c) => base.authority.component_levels[c.component_id] ?? 0);
  const rnd = mulberry32(cfg.seed);
  const samePlan = new Array(n).fill(0);
  const sameLevel = new Array(n).fill(0);
  const alts: Map<string, number>[] = base.components.map(() => new Map());
  let samePortfolio = 0;
  let samePortfolioLevel = 0;
  let done = 0;

  const step = (k: number): boolean => {
    const end = Math.min(cfg.runs, done + k);
    for (; done < end; done++) {
      const r = runEngine(perturb(d, rnd, cfg), rules, { lite: true });
      let all = true;
      for (let i = 0; i < n; i++) {
        const key = planKey(r, i);
        if (key === baseKeys[i]) samePlan[i]++;
        else {
          all = false;
          alts[i].set(key, (alts[i].get(key) ?? 0) + 1);
        }
        if ((r.authority.component_levels[r.components[i].component_id] ?? 0) === baseLevels[i]) sameLevel[i]++;
      }
      if (all) samePortfolio++;
      if (r.authority.portfolio_level === base.authority.portfolio_level) samePortfolioLevel++;
    }
    return done >= cfg.runs;
  };

  const result = (): StabilityResult => {
    const pct = (x: number) => (done > 0 ? (100 * x) / done : 0);
    return {
      runs: done,
      seed: cfg.seed,
      same_portfolio_pct: pct(samePortfolio),
      same_portfolio_level_pct: pct(samePortfolioLevel),
      components: base.components.map((c, i) => {
        const top = [...alts[i].entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
        const same = pct(samePlan[i]);
        return {
          component_id: c.component_id,
          same_plan_pct: same,
          same_level_pct: pct(sameLevel[i]),
          base_plan: baseKeys[i],
          top_alternative: top ? { plan: top[0], pct: pct(top[1]) } : null,
          sensitive: same < cfg.sensitive_below_pct,
        };
      }),
      ranges: { consumption_pct: cfg.consumption_pct, lead_time_pct: cfg.lead_time_pct, risk_pct: cfg.risk_pct },
      sensitive_below_pct: cfg.sensitive_below_pct,
      elapsed_ms: (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0,
    };
  };

  return { step, result, total: cfg.runs, chunk: cfg.chunk ?? 25, progress: () => done };
}

/** Tek seferde tüm koşular (testler ve betikler için) */
export function stabilityTest(d: Scenario1Data, rules: GovernanceRuleFile = governanceRules, ext: Extensions = extensions): StabilityResult {
  const run = createStabilityRun(d, rules, ext);
  run.step(run.total);
  return run.result();
}
