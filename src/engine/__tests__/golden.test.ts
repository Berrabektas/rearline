/**
 * ALTIN TESTLER
 * Beklenen değerler Python prototipinden (prototip/s1_karar_motoru_prototip.py) alındı.
 * TypeScript motoru bitince it.todo'lar gerçek teste çevrilir.
 */
import { describe, it, expect } from 'vitest';
import { scenario1 } from '../data';
import { needLevels } from '../candidates';
import { daysOfSupply } from '../projection';
import { cloneScenario, applyChange } from '../data';
import { runEngine } from '..';
import type { DecisionResult } from '../../types/contract';

describe('Başlangıç durumu (bölüm 2.1)', () => {
  it('stok ömrü ve köprü ihtiyaçları', () => {
    const exp: Record<string, { dos: number; bridge: number; full: number }> = {
      'CMP-101': { dos: 4.0, bridge: 90, full: 108 },
      'CMP-102': { dos: 5.5, bridge: 85, full: 105 },
      'CMP-103': { dos: 7.0, bridge: 140, full: 180 },
      'CMP-104': { dos: 12.0, bridge: 16, full: 32 },
      'CMP-105': { dos: 3.0, bridge: 77, full: 91 },
    };
    for (const c of scenario1.components) {
      expect(daysOfSupply(c)).toBeCloseTo(exp[c.id].dos, 1);
      expect(needLevels(c, 14)).toEqual({ bridge: exp[c.id].bridge, full: exp[c.id].full });
    }
  });
});

describe('Portföy ve yetki (prototip çıktıları, toplamlar ±1 $)', () => {
  const run = (changes: Record<string, number> = {}) => {
    const d = cloneScenario();
    for (const [k, v] of Object.entries(changes)) applyChange(d, k, v);
    return runEngine(d);
  };
  const preset = (id: string) => scenario1.stress_test_presets.find((p) => p.id === id)!.changes;
  const comp = (r: DecisionResult, id: string) => r.components.find((c) => c.component_id === id)!;
  const lines = (r: DecisionResult, id: string) => comp(r, id).chosen.lines.map((l) => [l.supplier_id, l.qty]);
  const ruleIds = (r: DecisionResult, target: string) => r.authority.hits.filter((h) => h.target_id === target).map((h) => h.rule_id);
  const usd = (a: number, b: number) => expect(Math.abs(a - b)).toBeLessThanOrEqual(1);

  it('BAŞLANGIÇ: toplam 349.930 $, beklenen ceza 480.976 $, koruma bütçesi 482.300 $ -> R-05; 101 siparişsiz (R-04); 103 SUP-04 x140 OTONOM; 105 SUP-02 x40 + SUP-04 x25 + SUP-06 x12 YÖNETİCİ', () => {
    const r = run();
    usd(r.portfolio.total_cost_usd, 349930);
    usd(r.portfolio.expected_penalty_usd, 480976);
    usd(r.portfolio.protection_budget_usd!, 482300);
    expect(r.portfolio.critical_protected).toBe(false);
    expect(ruleIds(r, 'PORTFOLIO')).toContain('R-05');
    expect(comp(r, 'CMP-101').chosen.strategy).toBe('NONE');
    expect(ruleIds(r, 'CMP-101')).toContain('R-04');
    expect(r.authority.component_levels['CMP-101']).toBe(2);
    expect(lines(r, 'CMP-103')).toEqual([['SUP-04', 140]]);
    expect(r.authority.line_levels['CMP-103:SUP-04']).toBe(0);
    expect(r.authority.line_rule_ids!['CMP-103:SUP-04']).toBe('R-01');
    expect(lines(r, 'CMP-105')).toEqual([['SUP-02', 40], ['SUP-04', 25], ['SUP-06', 12]]);
    usd(comp(r, 'CMP-105').chosen.cost_usd, 203250);
    for (const s of ['SUP-02', 'SUP-04', 'SUP-06']) expect(r.authority.line_levels[`CMP-105:${s}`]).toBe(1);
    expect(r.authority.line_levels['CMP-102:SUP-03']).toBe(1);
    expect(r.authority.portfolio_level).toBe(2);
  });

  it('TEST-1A: toplam 348.060 $, koruma bütçesi 660.890 $; 105 SUP-06 x70 + SUP-04 x20, E[SO] 3.83 -> R-04 KRİZ MASASI', () => {
    const r = run(preset('TEST-1A'));
    usd(r.portfolio.total_cost_usd, 348060);
    usd(r.portfolio.protection_budget_usd!, 660890);
    expect(lines(r, 'CMP-105')).toEqual([['SUP-06', 70], ['SUP-04', 20]]);
    expect(comp(r, 'CMP-105').chosen.expected_stockout_days).toBeCloseTo(3.83, 2);
    expect(ruleIds(r, 'CMP-105')).toContain('R-04');
    expect(r.authority.component_levels['CMP-105']).toBe(2);
    // SUP-04 satırı kendi başına OTONOM (47.400 $), R-04 onu Kriz Masası'na çeker
    expect(r.authority.line_base_levels!['CMP-105:SUP-04']).toBe(0);
    expect(r.authority.line_levels['CMP-105:SUP-04']).toBe(2);
    expect(r.authority.line_raised_by!['CMP-105:SUP-04']).toBe('R-04');
  });

  it('TEST-1B: toplam 338.710 $, kritik koruma bu kapasitelerle MÜMKÜN DEĞİL -> R-05; 103 siparişsiz', () => {
    const r = run(preset('TEST-1B'));
    usd(r.portfolio.total_cost_usd, 338710);
    expect(r.portfolio.protection_budget_usd).toBeNull();
    expect(ruleIds(r, 'PORTFOLIO')).toContain('R-05');
    expect(comp(r, 'CMP-103').chosen.strategy).toBe('NONE');
    expect(lines(r, 'CMP-105')).toEqual([['SUP-02', 40], ['SUP-04', 25], ['SUP-06', 12]]);
  });

  it('TEST-1C: 103 satırı (43.700 $) OTONOM -> YÖNETİCİ, diğer her şey başlangıçla aynı', () => {
    const base = run();
    const r = run(preset('TEST-1C'));
    expect(base.authority.line_levels['CMP-103:SUP-04']).toBe(0);
    expect(r.authority.line_levels['CMP-103:SUP-04']).toBe(1);
    expect(r.authority.line_rule_ids!['CMP-103:SUP-04']).toBe('R-02');
    expect(r.components.map((c) => c.chosen.id)).toEqual(base.components.map((c) => c.chosen.id));
    usd(r.portfolio.total_cost_usd, base.portfolio.total_cost_usd);
    const others = (x: DecisionResult) => Object.entries(x.authority.line_levels).filter(([k]) => k !== 'CMP-103:SUP-04');
    expect(others(r)).toEqual(others(base));
  });

  it('Bütçe 500.000 $: koruma bütçesi (482.300 $) sığıyor -> kritik koruma zorunlu kısıt, R-05 kalkar, toplam 492.060 $', () => {
    const r = run({ 'governance_rules.total_emergency_budget_usd': 500000 });
    expect(r.portfolio.protection_enforced).toBe(true);
    expect(r.portfolio.critical_protected).toBe(true);
    expect(ruleIds(r, 'PORTFOLIO')).not.toContain('R-05');
    usd(r.portfolio.total_cost_usd, 492060);
    for (const c of r.components) {
      const crit = scenario1.components.find((x) => x.id === c.component_id)!.criticality_level === 'CRITICAL';
      if (crit) expect(c.chosen.expected_stockout_days).toBeLessThan(1);
    }
  });
});
