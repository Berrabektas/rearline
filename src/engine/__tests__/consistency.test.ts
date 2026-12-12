import { describe, it, expect } from 'vitest';
import { runEngine } from '../index';
import { scenario1 } from '../data';
import { decisionQueue, statusSummary } from '../selectors';
import type { DecisionResult, Scenario1Data } from '../../types/contract';

const clone = (): Scenario1Data => structuredClone(scenario1);

/** Dört yer aynı kaynaktan: durum özeti, portföy rozeti, bileşen kartları, karar kuyruğu */
function check(r: DecisionResult) {
  const q = decisionQueue(r, []);
  const s = statusSummary(r, []);
  // durum özeti = kuyruktaki insan kararları
  const human = q.filter((i) => i.level > 0);
  expect(s.pending).toBe(human.length);
  expect(s.pending_by_level[1]).toBe(human.filter((i) => i.level === 1).length);
  expect(s.pending_by_level[2]).toBe(human.filter((i) => i.level === 2).length);
  expect(s.autonomous).toBe(q.filter((i) => i.level === 0).length);
  // portföy rozeti = kuyruktaki en yüksek seviye
  expect(Math.max(0, ...q.map((i) => i.level))).toBe(r.authority.portfolio_level);
  // bileşen kartı rozeti = o bileşenin kuyruk kalemlerinin en yüksek seviyesi
  for (const c of r.components) {
    const own = q.filter((i) => i.component_id === c.component_id);
    expect(Math.max(0, ...own.map((i) => i.level)), c.component_id).toBe(r.authority.component_levels[c.component_id] ?? 0);
  }
  return s;
}

describe('tutarlılık: durum özeti, portföy rozeti, bileşen kartları, karar kuyruğu', () => {
  it('başlangıç: 4 Yönetici · 2 Kriz Masası (CMP-101 R-04 ve R-05 ek bütçe talebi)', () => {
    const r = runEngine(clone());
    const s = check(r);
    expect(s.pending_by_level).toEqual({ 1: 4, 2: 2 });
    expect(s.pending_items.filter((i) => i.level === 2).map((i) => i.key).sort()).toEqual(['CMP-101', 'PORTFOLIO']);
    expect(r.authority.portfolio_level).toBe(2);
  });
  it('bütçe 500.000 $, TEST-1A, TEST-1B, TEST-1C, bütçe 0, tüm tedarikçiler kesintide', () => {
    const variants: Array<(d: Scenario1Data) => void> = [
      (d) => { d.governance_rules.total_emergency_budget_usd = 500000; },
      (d) => { d.governance_rules.total_emergency_budget_usd = 0; },
      (d) => { d.governance_rules.auto_approve_budget_limit = 30000; },
      (d) => { for (const c of d.components) c.daily_consumption *= 1.4; },
      (d) => { for (const s of d.suppliers) s.status = 'DISRUPTED'; },
    ];
    for (const v of variants) { const d = clone(); v(d); check(runEngine(d)); }
  });
});
