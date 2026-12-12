import { describe, it, expect } from 'vitest';
import { int, usd, num, pct, days, parseTr, editable } from '../format';
import { runEngine } from '../index';
import { cloneScenario, applyChange, scenario1 } from '../data';
import { activeChanges } from '../selectors';

describe('tr-TR biçim (tek kaynak)', () => {
  it('sayılar virgüllü, binlikler noktalı', () => {
    expect(int(43700)).toBe('43.700');
    expect(usd(43700)).toBe('43.700 $');
    expect(num(0.08)).toBe('0,08');
    expect(num(3.8333)).toBe('3,83');
    expect(pct(5.357)).toBe('%5,4');
    expect(days(3.8333)).toBe('3,83 gün');
    expect(days(14)).toBe('14 gün');
    expect(usd(Infinity)).toBe('sınırsız');
    expect(num(NaN)).toBe('-');
  });
  it('kullanıcı girdisini ayrıştırır', () => {
    expect(parseTr('0,08')).toBe(0.08);
    expect(parseTr('50.000')).toBe(50000);
    expect(parseTr('1.234,5')).toBe(1234.5);
    expect(parseTr('30000')).toBe(30000);
    expect(parseTr('abc')).toBeNull();
    expect(parseTr('')).toBeNull();
    expect(editable(0.08)).toBe('0,08');
    expect(editable(50000)).toBe('50000');
  });
});

describe('açıklama: sağlanmayan koşul somut değerle', () => {
  it('TEST-1C: CMP-103 satırı R-01 tutar koşulunu sağlamaz, R-02 Yönetici', () => {
    const d = cloneScenario();
    applyChange(d, 'governance_rules.auto_approve_budget_limit', 30000);
    const r = runEngine(d);
    const h = r.authority.hits.find((x) => x.target_id === 'CMP-103:SUP-04' && x.rule_id === 'R-02')!;
    expect(h.explanation).toContain('R-01 sağlanmadı: tutar 43.700 $ > otonom limit 30.000 $');
    expect(h.explanation).toContain('Bu yüzden R-02 Yönetici Onayı (SLA 30 dk)');
  });
  it('CMP-105 SUP-06: R-01 risk koşulu sağlanmaz', () => {
    const r = runEngine(cloneScenario());
    const h = r.authority.hits.find((x) => x.target_id === 'CMP-105:SUP-06' && x.rule_id === 'R-02')!;
    expect(h.explanation).toContain('rota riski 0,31 > otonom risk eşiği 0,25');
  });
  it('Kriz Masası satırında R-02 nedeni yazılır', () => {
    const d = cloneScenario();
    applyChange(d, 'governance_rules.manager_approve_budget_limit', 50000);
    const r = runEngine(d);
    const h = r.authority.hits.find((x) => x.rule_id === 'R-03' && x.scope === 'line')!;
    expect(h.explanation).toMatch(/R-02 sağlanmadı: tutar [\d.]+ \$ > yönetici limiti 50\.000 \$/);
  });
});

describe('aktif değişiklikler', () => {
  it('paket verisinde değişiklik yok', () => {
    expect(activeChanges(cloneScenario(), scenario1)).toEqual([]);
  });
  it('TEST-1C şeridi', () => {
    const d = cloneScenario();
    applyChange(d, 'governance_rules.auto_approve_budget_limit', 30000);
    const pr = scenario1.stress_test_presets.find((p) => p.id === 'TEST-1C')!;
    const ch = activeChanges(d, scenario1, pr);
    expect(ch).toEqual([{ path: 'governance_rules.auto_approve_budget_limit', label: 'Otonom limit', from: '50.000 $', to: '30.000 $', preset: 'TEST-1C' }]);
  });
  it('TEST-1B: kapasite ve teslim süresi', () => {
    const d = cloneScenario();
    const pr = scenario1.stress_test_presets.find((p) => p.id === 'TEST-1B')!;
    for (const [k, v] of Object.entries(pr.changes)) applyChange(d, k, v);
    const ch = activeChanges(d, scenario1, pr).map((c) => `${c.label} ${c.from} → ${c.to}`);
    expect(ch.some((x) => x.startsWith('SUP-02 CMP-101 kapasite') && x.endsWith('→ 20'))).toBe(true);
    expect(ch.some((x) => x.startsWith('SUP-03 teslim süresi') && x.endsWith('→ 7 gün'))).toBe(true);
  });
});
