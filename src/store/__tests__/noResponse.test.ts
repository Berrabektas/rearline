/** Yanıtsızlık koşulları: sonuçlar, korumalar, denetim izi, geri alma, plan değişince geçersizlik. */
import { beforeEach, describe, expect, it } from 'vitest';
import { decisionStore } from '../useDecisionStore';
import { useUiStore } from '../useUiStore';
import { noResponseCases, resolvePolicy } from '../../engine/noResponse';
import { governanceRules, noResponseDefaults as D } from '../../engine/data';
import { decisionQueue } from '../../engine/selectors';
import type { NoResponsePolicy } from '../../types/contract';

const st = () => decisionStore.getState();
const cases = (p: Partial<NoResponsePolicy> = {}) => Object.fromEntries(noResponseCases(st().result, st().audit, { ...D, ...p }).map((c) => [c.key, c]));
const act = (p: Partial<NoResponsePolicy> = {}) => Object.fromEntries(Object.entries(cases(p)).map(([k, c]) => [k, c.action]));
const item = (key: string) => decisionQueue(st().result, st().audit).find((i) => i.key === key)!;
beforeEach(() => { st().reset(); decisionStore.setState({ audit: [] }); });

describe('koşulların sonucu', () => {
  it('başlangıç önerisi: 102 sistem, 105 Kriz Masası, 101 ve ek bütçe vekil', () => {
    expect(act()).toEqual({ 'CMP-101': 'DEPUTY', 'CMP-102': 'APPLY', 'CMP-105': 'CRISIS', PORTFOLIO: 'DEPUTY' });
  });
  it('bölünmüş siparişte toplam tutara bakılır: satırlar tek tek sınırın altında olsa da geçmez', () => {
    const c = cases({ max_amount_usd: 150000, max_route_risk: 1, max_price_deviation_pct: 100 })['CMP-105'];
    expect(c.items.length).toBe(3);
    expect(c.action).toBe('CRISIS');
    expect(c.reason).toContain('203.250 $ > 150.000 $');
  });
  it('Kriz Masası kararı ve ek bütçe hiçbir ayarda sistemce uygulanmaz', () => {
    const a = act({ max_amount_usd: 1e9, max_route_risk: 1, max_price_deviation_pct: 1000, wait_if_slack_over_days: 999, crisis_else: 'HOLD' });
    expect(a['CMP-101']).toBe('HOLD');
    expect(a.PORTFOLIO).toBe('HOLD');
  });
  it('stok beklemeye yetiyorsa karar bekletilir; sistem uygulaması kapalıysa diğer seçenek geçerli', () => {
    expect(act({ wait_if_slack_over_days: 1 })['CMP-102']).toBe('HOLD'); // stok 5,5 gün, teslim 4 gün
    expect(act({ auto_enabled: false, manager_else: 'DEPUTY' })['CMP-102']).toBe('DEPUTY');
  });
  it('bozuk kayıt başlangıç önerisine düşer', () => {
    expect(resolvePolicy({ max_amount_usd: 'x', max_route_risk: 7, crisis_else: 'APPLY' }, D)).toEqual(D);
    expect(resolvePolicy(null, D)).toEqual(D);
  });
});

describe('uygulama ve denetim izi', () => {
  it('plan değişmez; sistem onayı ve devirler gerekçesiyle yazılır; ikinci kez işlenmez', () => {
    const total = st().result.portfolio.total_cost_usd;
    expect(st().applyNoResponse(D)).toHaveLength(4);
    expect(st().result.portfolio.total_cost_usd).toBe(total);
    const a = st().audit;
    expect(a.filter((x) => x.event === 'APPROVE').map((x) => x.target_id)).toEqual(['CMP-102:SUP-03']);
    expect(a.filter((x) => x.event === 'ESCALATE').map((x) => [x.target_id, x.handler]).sort()).toEqual([['CMP-101', D.crisis_deputy], ['CMP-105', 'Kriz Masası'], ['PORTFOLIO', D.crisis_deputy]]);
    for (const x of a) { expect(x.reason).toContain('Yanıt gelmedi'); expect(x.decision_minutes).toBeUndefined(); }
    expect(st().kpis.find((k) => k.id === 'KPI-06')!.basis).toBe('no_data'); // insan geri bildirimi sayılmaz
    // Kriz Masası'na çıkan 105 için Kriz Masası da yanıt vermezse vekile geçer, sonra yeni kayıt oluşmaz
    expect(st().applyNoResponse(D).map((c) => [c.key, c.action])).toEqual([['CMP-105', 'DEPUTY']]);
    expect(st().applyNoResponse(D)).toEqual([]);
  });
  it('sistemin uyguladığı karar gerekçeyle geri alınır; insan onayı geri alınamaz', () => {
    st().applyNoResponse(D);
    expect(st().decide('REVERT', 'CMP-102:SUP-03', ' ').ok).toBe(false);
    expect(st().decide('REVERT', 'CMP-102:SUP-03', 'Fiyat yeniden görüşülecek').ok).toBe(true);
    expect(item('CMP-102:SUP-03').record!.event).toBe('OVERRIDE');
    expect(st().decide('APPROVE', 'CMP-101').ok).toBe(true);
    expect(st().audit.slice(-1)[0].actor_role).toBe(D.crisis_deputy);
    expect(st().decide('REVERT', 'CMP-101', 'x').ok).toBe(false);
  });
  it('plan değişince eski uygulama ve devir geçersizleşir', () => {
    st().applyNoResponse(D);
    st().setParam('governance_rules.total_emergency_budget_usd', 400000);
    expect(decisionQueue(st().result, st().audit).find((i) => i.kind === 'PORTFOLIO')!.escalation).toBeNull();
  });
  it('koşul değişikliği eski ve yeni değeriyle kaydedilir', () => {
    useUiStore.getState().saveNoResponse({ ...D, max_amount_usd: 50000, manager_else: 'DEPUTY' });
    const r = st().audit.slice(-1)[0];
    expect(r.event).toBe('POLICY_CHANGE');
    expect(r.changes).toEqual([{ path: 'no_response.max_amount_usd', label: 'En yüksek tutar', from: '100.000 $', to: '50.000 $' }, { path: 'no_response.manager_else', label: 'Yönetici yanıt vermezse', from: 'Kriz Masası’na çıkar', to: 'Vekile geçer' }]);
    expect(useUiStore.getState().setupDone).toBe(true);
    useUiStore.getState().saveNoResponse(D);
  });
  it('kurallarda süre sınırı kalmadı', () => {
    expect(JSON.stringify(governanceRules)).not.toContain('sla');
    expect(st().result.authority.hits.every((h) => h.sla_minutes === undefined && !/SLA| dk/.test(h.explanation))).toBe(true);
  });
});
