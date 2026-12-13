/**
 * VARSAYILAN KURALLAR
 * B'nin dosyası eksik/boş olsa da motor aynı formatta R-01..R-10 ile çalışmalı.
 */
import { describe, it, expect } from 'vitest';
import rawRules from '../../data/governance.rules.json';
import { scenario1, extensions, governanceRules } from '../data';
import { buildDefaultRules, resolveRules, activeRules } from '../defaultRules';
import { runEngine } from '..';
import type { GovernanceRuleFile } from '../../types/contract';

const bFile = rawRules as unknown as GovernanceRuleFile;
const ids = (f: GovernanceRuleFile) => f.rules.map((r) => r.id);

describe('defaultRules', () => {
  it('R-01..R-10 üretir; yapı B taslağıyla birebir aynı (koşul, seviye, bayrak)', () => {
    const def = buildDefaultRules(scenario1.governance_rules, extensions);
    expect(ids(def)).toEqual(['R-01', 'R-02', 'R-03', 'R-04', 'R-05', 'R-06', 'R-07', 'R-08', 'R-09', 'R-10']);
    for (const r of def.rules) {
      const b = bFile.rules.find((x) => x.id === r.id)!;
      expect(r.scope).toBe(b.scope);
      expect(r.when).toEqual(b.when);
      expect(r.result.level).toBe(b.result.level);
      expect(r.result.flag).toBe(b.result.flag);
    }
  });

  it('ek eşikler extensions fallback değerlerinden gelir ve B dosyasıyla aynı', () => {
    const def = buildDefaultRules(scenario1.governance_rules, extensions);
    expect(def.params).toEqual(bFile.params);
  });

  it('senaryo eşikleri kural dosyasında tutulmaz (anahtar çakışması yok)', () => {
    const def = buildDefaultRules(scenario1.governance_rules, extensions);
    for (const k of Object.keys(def.params)) expect(k in scenario1.governance_rules).toBe(false);
  });

  it('kural koşullarındaki her parametre adı senaryoda veya ek eşiklerde tanımlı', () => {
    const def = buildDefaultRules(scenario1.governance_rules, extensions);
    for (const r of def.rules) {
      for (const c of [...(r.when.all ?? []), ...(r.when.any ?? [])]) {
        if (c.param) expect(c.param in scenario1.governance_rules || c.param in def.params, `${r.id}:${c.param}`).toBe(true);
      }
    }
  });

  it('dosya yok / boş / kuralsız -> tamamen varsayılan, çökmez', () => {
    for (const f of [null, undefined, {}, { rules: [] }, { version: 'x', params: {}, rules: [] }]) {
      const r = resolveRules(f as never, scenario1.governance_rules, extensions);
      expect(ids(r)).toHaveLength(10);
      expect(r.params.crisis_risk_threshold).toBe(extensions.governance_fallback_params!.crisis_risk_threshold);
    }
  });

  it('kısmi dosya: B\'nin kuralları ve değerleri korunur, eksikler tamamlanır', () => {
    const partial: Partial<GovernanceRuleFile> = {
      version: 'B-kismi',
      params: { crisis_risk_threshold: 0.6 },
      rules: [{ ...bFile.rules[0], result: { ...bFile.rules[0].result, label: 'B etiketi' } }],
    };
    const r = resolveRules(partial, scenario1.governance_rules, extensions);
    expect(ids(r)).toEqual(['R-01', 'R-02', 'R-03', 'R-04', 'R-05', 'R-06', 'R-07', 'R-08', 'R-09', 'R-10']);
    expect(r.rules[0].result.label).toBe('B etiketi');
    expect(r.params.crisis_risk_threshold).toBe(0.6); // B'nin değeri fallback'i ezer
    expect(r.params.threshold_proximity_percent).toBe(extensions.governance_fallback_params!.threshold_proximity_percent);
    expect(r.version).toBe('B-kismi');
  });

  it('motorun kullandığı kural seti (data.ts) bugünkü B dosyasıyla aynı', () => {
    expect(governanceRules.params).toEqual(bFile.params);
    expect(ids(governanceRules)).toEqual(ids(bFile));
  });

  it('YEDEK SENKRON: governance_fallback_params, governance.rules.json params ile birebir aynı', () => {
    // B kural dosyasında bir eşiği değiştirip yedeği güncellemezse bu test kırmızıya düşer.
    const fb = extensions.governance_fallback_params ?? {};
    const diffs = Object.keys({ ...fb, ...bFile.params })
      .filter((k) => fb[k] !== bFile.params[k])
      .map((k) => `${k}: kural dosyası=${bFile.params[k]} yedek=${fb[k]}`);
    expect(diffs, 'extensions.json governance_fallback_params güncellenmeli').toEqual([]);
  });

  it('fallback_used: bugünkü B dosyası tam, yedek kullanılmıyor', () => {
    expect(governanceRules.fallback_used).toEqual({ rules: [], params: [] });
  });

  it('fallback_used: eksik kural ve parametreler listelenir', () => {
    const partial: Partial<GovernanceRuleFile> = {
      params: { crisis_risk_threshold: 0.55 },
      rules: bFile.rules.filter((r) => r.id !== 'R-07'),
    };
    const r = resolveRules(partial, scenario1.governance_rules, extensions);
    expect(r.fallback_used).toEqual({
      rules: ['R-07'],
      params: ['threshold_proximity_percent', 'critical_max_expected_stockout_days', 'high_max_expected_stockout_days'],
    });
    const none = resolveRules(null, scenario1.governance_rules, extensions);
    expect(none.fallback_used!.rules).toHaveLength(10);
    expect(none.fallback_used!.params).toHaveLength(4);
  });

  it('disabled kural yedekten geri eklenmez ve değerlendirmeye girmez', () => {
    const partial: Partial<GovernanceRuleFile> = {
      params: bFile.params,
      rules: bFile.rules.map((r) => (r.id === 'R-07' ? { ...r, disabled: true } : r)),
    };
    const r = resolveRules(partial, scenario1.governance_rules, extensions);
    expect(r.fallback_used!.rules).toEqual([]);
    expect(r.rules.find((x) => x.id === 'R-07')!.disabled).toBe(true);
    expect(activeRules(r).map((x) => x.id)).not.toContain('R-07');
    expect(activeRules(r)).toHaveLength(9);
  });

  it('fallback_used DecisionResult içinde taşınır', () => {
    const r = resolveRules({ rules: [] }, scenario1.governance_rules, extensions);
    expect(runEngine(structuredClone(scenario1), r).fallback_used.rules).toHaveLength(10);
    expect(runEngine(structuredClone(scenario1)).fallback_used).toEqual({ rules: [], params: [] });
  });
});
