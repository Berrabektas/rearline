/** Süre ölçümü: tek runEngine (What-If'te her değişiklikte çalışan yol) ve tek portföy çözümü loglanır. */
import { it, expect } from 'vitest';
import { cloneScenario, applyChange, scenario1 } from '../data';
import { runEngine } from '..';

it('runEngine (aday + portföy + yetki + bütçe eğrisi) What-If için yeterince hızlı', () => {
  runEngine(cloneScenario()); // ısınma
  const cases: Record<string, Record<string, number>> = { BASLANGIC: {} };
  for (const p of scenario1.stress_test_presets) cases[p.id] = p.changes;
  for (const [name, ch] of Object.entries(cases)) {
    const d = cloneScenario();
    for (const [k, v] of Object.entries(ch)) applyChange(d, k, v);
    const t0 = performance.now();
    const r = runEngine(d);
    const ms = performance.now() - t0;
    console.log(`[motor] ${name}: runEngine ${ms.toFixed(1)} ms, tek portföy çözümü ${r.portfolio.solve_ms!.toFixed(2)} ms`);
    expect(r.portfolio.solve_ms!).toBeLessThan(50);
    expect(ms).toBeLessThan(200);
  }
});
