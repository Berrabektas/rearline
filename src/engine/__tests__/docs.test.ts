/** docs/ içindeki rakamlar motorla aynı mı? Kural, eşik ya da veri değişir de belge unutulursa bu test kırılır. */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { decisionStore } from '../../store/useDecisionStore';
import { governanceRules, noResponseDefaults, regimes, scenario1 } from '../data';
import { num, usd } from '../format';

const clean = (s: string) => s.replace(/[  ]/g, ' ');
const doc = (f: string) => clean(readFileSync(`docs/${f}`, 'utf8'));
const st = () => decisionStore.getState();
const m = (x: number) => clean(usd(x));
const kpi = (id: string) => st().kpis.find((k) => k.id === id)!.value;

describe('belgeler motorla aynı', () => {
  it('yetki matrisi: eşikler ve başlangıç planı', () => {
    st().reset();
    const t = doc('yetki-matrisi.md');
    const g = scenario1.governance_rules;
    for (const x of [m(g.auto_approve_budget_limit), m(g.manager_approve_budget_limit), num(g.max_acceptable_risk_for_auto, 2), num(governanceRules.params.crisis_risk_threshold, 2)]) expect(t).toContain(x);
    for (const r of governanceRules.rules) expect(t).toContain(r.id);
    for (const c of st().result.components) for (const l of c.chosen.lines) {
      const rule = st().result.authority.line_rule_ids![`${l.component_id}:${l.supplier_id}`];
      expect(t).toContain(`| ${c.component_id} | ${l.supplier_id} x${l.qty} | ${m(l.cost_usd)} | ${rule}`);
    }
  });
  it('As-Is / To-Be: maliyet, ceza, koruma bütçesi', () => {
    st().reset();
    const t = doc('as-is-to-be.md');
    const p = st().result.portfolio;
    const none = st().result.components.reduce((a, c) => a + c.candidates.find((x) => x.strategy === 'NONE')!.expected_penalty_usd, 0);
    for (const x of [p.total_cost_usd, p.expected_penalty_usd, p.objective_usd, p.protection_budget_usd!, p.extra_budget_needed_usd!, none, none - p.objective_usd]) expect(t).toContain(m(x));
  });
  it('KPI kartı: senaryo tablosu', () => {
    const t = doc('kpi-karti.md');
    const cols: (() => void)[] = [() => st().reset(), () => st().applyPreset('TEST-1A'), () => st().applyPreset('TEST-1B'), () => st().applyPreset('TEST-1C'), () => { st().reset(); st().setParam('governance_rules.total_emergency_budget_usd', 500000); }];
    const row = (label: string, id: string, digits: number) => {
      const v = cols.map((go) => { go(); const x = kpi(id); return num(x, x === 0 ? 0 : digits); });
      expect(t).toContain(`| ${label} | ${v.join(' | ')} |`);
    };
    row('KPI-01 (gün)', 'KPI-01', 2); row('KPI-02 (%)', 'KPI-02', 1); row('KPI-04 (%)', 'KPI-04', 1); row('KPI-05 (x)', 'KPI-05', 2);
    st().reset();
  });
  it('KPI hedefleri ve stres çarpanları belgelerdekiyle aynı; süre sınırı kalmadı', () => {
    const k = doc('kpi-karti.md'); const s = doc('kaynaklar.md');
    for (const x of st().kpis) expect(k).toContain(`| ${x.id} `);
    expect(k).toContain(`≤ %${num(st().kpis.find((x) => x.id === 'KPI-04')!.target, 0)}`);
    expect(k).toContain(`≥ %${num(st().kpis.find((x) => x.id === 'KPI-06')!.target, 0)}`);
    for (const r of regimes) for (const c of r.modifiers) expect(s).toContain(`x${num(c.factor, 2)}`);
    const p = doc('yetki-matrisi.md');
    for (const x of [m(noResponseDefaults.max_amount_usd), noResponseDefaults.manager_deputy, noResponseDefaults.crisis_deputy]) expect(p).toContain(x);
    for (const f of ['as-is-to-be.md', 'yetki-matrisi.md', 'sunum/konusma-metni.md']) expect(doc(f)).not.toMatch(/36-48|\d+ dakika(?=.{0,20}(onay|SLA))|\(SLA\)/);
  });
  it('belgelerde uzun tire yok', () => { for (const f of ['as-is-to-be.md', 'yetki-matrisi.md', 'kpi-karti.md', 'kaynaklar.md', 'sunum/konusma-metni.md']) expect(doc(f)).not.toMatch(/—/); });
});
