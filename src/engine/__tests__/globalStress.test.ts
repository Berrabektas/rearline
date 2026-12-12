/**
 * Küresel stres rejimleri: regimes.json çarpanları motor girdisini değiştirir; Normal girdiyi değiştirmez.
 */
import { describe, it, expect } from 'vitest';
import { scenario1, cloneScenario, regimes } from '../data';
import { applyRegime, regimeChanges } from '../globalStress';
import { runEngine } from '..';
import { decisionStore } from '../../store/useDecisionStore';

const reg = (id: string) => regimes.find((r) => r.id === id)!;
const sup = (d: typeof scenario1, id: string) => d.suppliers.find((s) => s.id === id)!;

describe('applyRegime', () => {
  it('rejimler regimes.json dosyasından gelir; Normal ilk sırada ve çarpansız', () => {
    expect(regimes.map((r) => r.id)).toEqual(['normal', 'jeopolitik', 'pandemi', 'finansal']);
    expect(reg('normal').modifiers).toEqual([]);
    for (const r of regimes.slice(1)) expect(r.rationale).toMatch(/WEF|GSCPI|GPR|VIX/);
  });

  it('Normal: girdi aynen kalır, motor sonucu altın değerle aynı (349.930 $)', () => {
    const d = cloneScenario();
    expect(applyRegime(d, reg('normal'))).toBe(d);
    expect(runEngine(applyRegime(d, reg('normal'))).portfolio.total_cost_usd).toBe(349930);
  });

  it('Jeopolitik: yalnız SEA ve MULTIMODAL rota riski x1,3 (en çok 1), sabit nakliye herkese x1,2', () => {
    const d = applyRegime(cloneScenario(), reg('jeopolitik'));
    for (const s of scenario1.suppliers) {
      const x = sup(d, s.id);
      const sea = s.route_mode === 'SEA' || s.route_mode === 'MULTIMODAL';
      expect(x.route_disruption_risk).toBeCloseTo(sea ? Math.min(1, s.route_disruption_risk * 1.3) : s.route_disruption_risk, 12);
      expect(x.fixed_shipping_cost_usd).toBeCloseTo(s.fixed_shipping_cost_usd * 1.2, 9);
    }
  });

  it('Pandemi: tüketim x1,15; kapasiteler x0,85 aşağı yuvarlanır (tam sayı)', () => {
    const d = applyRegime(cloneScenario(), reg('pandemi'));
    d.components.forEach((c, i) => expect(c.daily_consumption).toBeCloseTo(scenario1.components[i].daily_consumption * 1.15, 12));
    for (const s of scenario1.suppliers) {
      for (const [cid, cap] of Object.entries(s.capabilities)) {
        expect(sup(d, s.id).capabilities[cid].max_capacity).toBe(Math.floor(cap.max_capacity * 0.85 + 1e-9));
      }
    }
  });

  it('Finansal: yurt dışı birim fiyat x1,10, yurt içi değişmez; sabit nakliye x1,15', () => {
    const d = applyRegime(cloneScenario(), reg('finansal'));
    for (const s of scenario1.suppliers) {
      const domestic = s.region.startsWith('Yurt İçi');
      for (const [cid, cap] of Object.entries(s.capabilities)) {
        expect(sup(d, s.id).capabilities[cid].unit_cost).toBeCloseTo(domestic ? cap.unit_cost : cap.unit_cost * 1.1, 9);
      }
      expect(sup(d, s.id).fixed_shipping_cost_usd).toBeCloseTo(s.fixed_shipping_cost_usd * 1.15, 9);
    }
  });

  it('orijinal veri değişmez; her rejimde motor çökmeden sonuç verir', () => {
    const before = JSON.stringify(scenario1);
    for (const r of regimes) {
      const out = runEngine(applyRegime(cloneScenario(), r), undefined, { budgetCurve: false });
      expect(out.components).toHaveLength(5);
    }
    expect(JSON.stringify(scenario1)).toBe(before);
    expect(regimeChanges(reg('pandemi'))[0].to).toBe('x1,15');
  });
});

describe('store: rejim seçimi', () => {
  it('rejim değişimi denetim izine tek kayıt; What-If verisi değişmez; Başlangıç rejimi sıfırlar', () => {
    const s = decisionStore.getState();
    s.reset();
    const n = decisionStore.getState().audit.length;
    const dataBefore = decisionStore.getState().data;
    s.setRegime('pandemi');
    const st = decisionStore.getState();
    expect(st.regime).toBe('pandemi');
    expect(st.data).toBe(dataBefore); // ekrandaki ham değerler aynı
    expect(st.audit.length).toBe(n + 1);
    const rec = st.audit[st.audit.length - 1];
    expect(rec.event).toBe('REGIME_CHANGE');
    expect(rec.preset_name).toContain('Pandemi');
    expect(rec.changes!.map((c) => c.label)).toEqual(['Günlük tüketim x1,15', 'Tedarikçi kapasiteleri x0,85']);
    // tüketim arttı: motor çarpılmış girdiyle çalıştı
    expect(st.result.portfolio.objective_usd).not.toBe(runEngine(cloneScenario()).portfolio.objective_usd);
    // aynı rejimi yeniden seçmek kayıt üretmez
    s.setRegime('pandemi');
    expect(decisionStore.getState().audit.length).toBe(n + 1);
    // What-If değişikliği rejim altında hesaplanır
    s.setParam('governance_rules.total_emergency_budget_usd', 360000);
    expect(decisionStore.getState().regime).toBe('pandemi');
    s.reset();
    expect(decisionStore.getState().regime).toBe('normal');
    expect(decisionStore.getState().result.portfolio.total_cost_usd).toBe(349930);
  });
});
