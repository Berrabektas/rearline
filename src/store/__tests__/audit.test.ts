/**
 * K-10 ve denetim izi: override gerekçe zorunlu, kayıtlar denetim izine düşer, İsabet Oranı KPI'ı değişir.
 * Stres testi tek kayıt, art arda aynı parametre değişikliği tek kayıt, KPI-03 ölçülen süre.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { decisionStore, clock } from '../useDecisionStore';

const st = () => decisionStore.getState();
const kpi = (id: string) => st().kpis.find((k) => k.id === id)!;
let t = Date.UTC(2026, 11, 12, 12, 0, 0);

beforeEach(() => {
  t = Date.UTC(2026, 11, 12, 12, 0, 0);
  clock.now = () => t;
  st().reset();
  decisionStore.setState({ audit: [], previous: null });
  st().reset();
  decisionStore.setState({ audit: [] });
});

describe('K-10 override', () => {
  it('103 otonom kararı gerekçesiz geri alınamaz; gerekçeyle denetim izine düşer, İsabet Oranı değişir', () => {
    expect(kpi('KPI-06').basis).toBe('no_data');
    const bad = st().decide('REVERT', 'CMP-103:SUP-04', '  ');
    expect(bad.ok).toBe(false);
    expect(bad.message).toContain('Gerekçe zorunlu');
    expect(st().audit).toHaveLength(0);

    const ok = st().decide('REVERT', 'CMP-103:SUP-04', 'Tedarikçi teyidi alınamadı');
    expect(ok.ok).toBe(true);
    const rec = st().audit.slice(-1)[0]!;
    expect(rec.event).toBe('OVERRIDE');
    expect(rec.target_id).toBe('CMP-103:SUP-04');
    expect(rec.reason).toBe('Tedarikçi teyidi alınamadı');
    expect(rec.rule_ids).toContain('R-01');
    expect(rec.level).toBe(0);
    // otonom satırlar 103 ve 104; biri geri alındı -> %50
    expect(kpi('KPI-06').basis).toBe('measured');
    expect(kpi('KPI-06').value).toBeCloseTo(50, 9);
    expect(rec.kpi_after?.['KPI-06']).toBeCloseTo(50, 9);
    // aynı karar ikinci kez işlenmez; plan değişmez
    expect(st().decide('REVERT', 'CMP-103:SUP-04', 'tekrar').ok).toBe(false);
    expect(st().result.components.find((c) => c.component_id === 'CMP-103')!.chosen.lines[0].qty).toBe(140);
  });

  it('geri alma penceresi dolunca otonom karar geri alınamaz', () => {
    t += 31 * 60000;
    const r = st().decide('REVERT', 'CMP-103:SUP-04', 'geç kaldık');
    expect(r.ok).toBe(false);
    expect(r.message).toContain('30 dk');
  });

  it('Yönetici satırı: Reddet gerekçe ister, plan değişmez, kartta ikinci en iyi plan özeti', () => {
    expect(st().decide('REJECT', 'CMP-102:SUP-03').ok).toBe(false);
    expect(st().decide('REJECT', 'CMP-102:SUP-03', 'Fiyat pazarlığı gerekli').ok).toBe(true);
    const rec = st().audit.slice(-1)[0]!;
    expect(rec.event).toBe('OVERRIDE');
    expect(rec.alternative_summary).toMatch(/^SUP-03 x\d+ · [\d.]+ \$$/);
    expect(st().result.components.find((c) => c.component_id === 'CMP-102')!.chosen.lines[0].qty).toBe(85);
    expect(st().decide('APPROVE', 'CMP-103:SUP-04').ok).toBe(false); // otonom satır onay beklemez
  });

  it('KPI-03: Onayla kaydı yoksa tahmini (SLA), varsa son değişiklikten onaya ölçülen süre; As-Is karşılaştırması', () => {
    expect(kpi('KPI-03').basis).toBe('estimated');
    expect(kpi('KPI-03').value).toBe(30);
    expect(kpi('KPI-03').baseline).toBe('As-Is: 36-48 saat');
    st().applyPreset('TEST-1C');
    t += 4.5 * 60000;
    expect(st().decide('APPROVE', 'CMP-103:SUP-04').ok).toBe(true);
    expect(st().audit.slice(-1)[0]!.decision_minutes).toBeCloseTo(4.5, 9);
    expect(kpi('KPI-03').basis).toBe('measured');
    expect(kpi('KPI-03').value).toBeCloseTo(4.5, 9);
    expect(kpi('KPI-03').status).toBe('OK');
  });
});

describe('denetim izi olayları', () => {
  it('stres testi ve jüri butonu tek STRESS_TEST kaydı; değişen parametreler kaydın içinde', () => {
    st().applyPreset('TEST-1B');
    st().applyPreset('JURI');
    expect(st().audit.map((a) => a.event)).toEqual(['STRESS_TEST', 'STRESS_TEST']);
    const b = st().audit[0];
    expect(b.target_id).toBe('TEST-1B');
    expect(b.changes!.map((c) => c.path).sort()).toEqual(['SUP-02.capabilities.CMP-101.max_capacity', 'SUP-03.lead_time_days']);
    const j = st().audit[1];
    expect(j.preset_name).toContain('Jüri sorusu');
    expect(j.changes!.find((c) => c.path === 'governance_rules.auto_approve_budget_limit')!.to).toBe('40.000 $');
  });

  it('aynı parametredeki art arda değişiklikler tek kayıtta birleşir', () => {
    st().setParam('governance_rules.auto_approve_budget_limit', 45000);
    st().setParam('governance_rules.auto_approve_budget_limit', 40000);
    st().setParam('governance_rules.auto_approve_budget_limit', 30000);
    expect(st().audit).toHaveLength(1);
    expect(st().audit[0].changes![0]).toMatchObject({ from: '50.000 $', to: '30.000 $' });
    st().setParam('CMP-101.daily_consumption', 12);
    expect(st().audit).toHaveLength(2);
  });
});
