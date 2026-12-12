import { describe, it, expect } from 'vitest';
import { scenario1, extensions } from '../data';
import { createStabilityRun, stabilityTest, mulberry32 } from '../stability';

const small = { ...extensions, stability: { ...extensions.stability!, runs: 60 } };

describe('kararlılık testi', () => {
  it('tohumlu üreteç deterministik', () => {
    const a = mulberry32(42), b = mulberry32(42);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });
  it('aynı tohumla aynı sonuç (süre hariç)', () => {
    const x = stabilityTest(scenario1, undefined, small);
    const y = stabilityTest(scenario1, undefined, small);
    expect({ ...x, elapsed_ms: 0 }).toEqual({ ...y, elapsed_ms: 0 });
  });
  it('ayarlar extensions.json dosyasından gelir', () => {
    const x = stabilityTest(scenario1, undefined, small);
    expect(x.runs).toBe(60);
    expect(x.seed).toBe(extensions.stability!.seed);
    expect(x.ranges.consumption_pct).toBe(extensions.stability!.consumption_pct);
    expect(x.sensitive_below_pct).toBe(extensions.stability!.sensitive_below_pct);
  });
  it('yüzdeler 0-100, beş bileşen, duyarlılık eşiğe göre', () => {
    const x = stabilityTest(scenario1, undefined, small);
    expect(x.components).toHaveLength(5);
    expect(x.same_portfolio_pct).toBeGreaterThanOrEqual(0);
    expect(x.same_portfolio_pct).toBeLessThanOrEqual(100);
    for (const c of x.components) {
      expect(c.sensitive).toBe(c.same_plan_pct < x.sensitive_below_pct);
      expect(c.same_plan_pct).toBeGreaterThanOrEqual(x.same_portfolio_pct - 1e-9);
    }
  });
  it('parça parça çalıştırma tek seferle aynı', () => {
    const run = createStabilityRun(scenario1, undefined, small);
    while (!run.step(7)) { /* */ }
    const a = run.result();
    const b = stabilityTest(scenario1, undefined, small);
    expect({ ...a, elapsed_ms: 0 }).toEqual({ ...b, elapsed_ms: 0 });
  });
});
