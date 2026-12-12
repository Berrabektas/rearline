/**
 * VARSAYILAN KURALLAR
 * B'nin dosyası eksik/boş olsa da motor aynı formatta R-01..R-07 ile çalışmalı.
 */
import { describe, it, expect } from 'vitest';
import rawRules from '../../data/governance.rules.json';
import { scenario1, extensions, governanceRules } from '../data';
import { buildDefaultRules, resolveRules } from '../defaultRules';
import type { GovernanceRuleFile } from '../../types/contract';

const bFile = rawRules as unknown as GovernanceRuleFile;
const ids = (f: GovernanceRuleFile) => f.rules.map((r) => r.id);

describe('defaultRules', () => {
  it('R-01..R-07 üretir; yapı B taslağıyla birebir aynı (koşul, seviye, bayrak)', () => {
    const def = buildDefaultRules(scenario1.governance_rules, extensions);
    expect(ids(def)).toEqual(['R-01', 'R-02', 'R-03', 'R-04', 'R-05', 'R-06', 'R-07']);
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
      expect(ids(r)).toHaveLength(7);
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
    expect(ids(r)).toEqual(['R-01', 'R-02', 'R-03', 'R-04', 'R-05', 'R-06', 'R-07']);
    expect(r.rules[0].result.label).toBe('B etiketi');
    expect(r.params.crisis_risk_threshold).toBe(0.6); // B'nin değeri fallback'i ezer
    expect(r.params.threshold_proximity_percent).toBe(extensions.governance_fallback_params!.threshold_proximity_percent);
    expect(r.version).toBe('B-kismi');
  });

  it('motorun kullandığı kural seti (data.ts) bugünkü B dosyasıyla aynı', () => {
    expect(governanceRules.params).toEqual(bFile.params);
    expect(ids(governanceRules)).toEqual(ids(bFile));
  });
});
