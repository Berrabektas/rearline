/**
 * DUYARLILIK ANALİZİ: 8 parametre x 4 şok, toplam süre loglanır.
 */
import { describe, it, expect } from 'vitest';
import { extensions, cloneScenario } from '../data';
import { tornado, applyShock, breakPoint, swing } from '../sensitivity';
import { runEngine } from '..';

describe('tornado', () => {
  it('8 parametre x 4 şok = 32 koşu (+1 temel), sıralı, süre loglanır', () => {
    const r = tornado();
    console.log(`[duyarlılık] ${r.runs} motor koşusu, toplam ${r.elapsed_ms.toFixed(1)} ms`);
    for (const b of r.bars) {
      console.log(`  ${b.label.padEnd(22)} -%25: ${Math.round(b.kpi_low)}  +%25: ${Math.round(b.kpi_high)}  plan:${b.plan_changed ? 'değişir' : '-'}  yetki:${b.authority_changed ? 'değişir' : '-'}  kırılma: ${b.break_pct ?? '-'}`);
    }
    expect(r.bars).toHaveLength(8);
    expect(r.runs).toBe(33);
    for (const b of r.bars) expect(b.shocks).toHaveLength(4);
    const sw = r.bars.map(swing);
    for (let i = 1; i < sw.length; i++) expect(sw[i]).toBeLessThanOrEqual(sw[i - 1]);
    expect(r.base_objective_usd).toBeCloseTo(runEngine(cloneScenario()).portfolio.objective_usd, 6);
  });

  it('tüketim artışı amaç değerini artırır; acil bütçe artışı azaltır (veya değiştirmez)', () => {
    const bars = Object.fromEntries(tornado().bars.map((b) => [b.param, b]));
    expect(bars['COMPONENT.daily_consumption'].kpi_high).toBeGreaterThan(bars['COMPONENT.daily_consumption'].kpi_low);
    expect(bars['GOVERNANCE.total_emergency_budget_usd'].kpi_high).toBeLessThanOrEqual(bars['GOVERNANCE.total_emergency_budget_usd'].kpi_low);
  });

  it('otonom limit şoku planı değiştirmez ama yetkiyi değiştirir (kural yalnızca onayı etkiler)', () => {
    const b = tornado().bars.find((x) => x.param === 'GOVERNANCE.auto_approve_budget_limit')!;
    expect(b.plan_changed).toBe(false);
    expect(b.authority_changed).toBe(true);
  });

  it('applyShock: kapasite tam sayı kalır, risk 1\'i geçmez, orijinal veri değişmez', () => {
    const d = cloneScenario();
    const cfg = extensions.sensitivity!.params;
    const cap = applyShock(d, cfg.find((p) => p.field === 'max_capacity')!, -10);
    expect(cap.suppliers.find((s) => s.id === 'SUP-02')!.capabilities['CMP-105'].max_capacity).toBe(36);
    const risk = applyShock(d, cfg.find((p) => p.field === 'route_disruption_risk')!, 25);
    expect(Math.max(...risk.suppliers.map((s) => s.route_disruption_risk))).toBeLessThanOrEqual(1);
    expect(d.suppliers.find((s) => s.id === 'SUP-02')!.capabilities['CMP-105'].max_capacity).toBe(40);
  });
});

describe('kırılma noktası (ikiye bölme)', () => {
  it('otonom limit: CMP-103 satırı (43.700 $) limit %12,6 düşünce Yönetici olur; artışta değişmez', () => {
    const bp = breakPoint(cloneScenario(), 'GOVERNANCE.auto_approve_budget_limit', 'CMP-103')!;
    // 50.000 x (1 - x) < 43.700  =>  x > %12,6
    expect(bp.down.pct!).toBeLessThanOrEqual(-12.6);
    expect(bp.down.pct!).toBeGreaterThan(-12.6 - bp.tolerance_pct - 1e-9);
    expect(bp.down.what).toBe('AUTHORITY');
    expect(bp.down.level_after).toBe(1);
    expect(bp.up.pct).toBeNull();
    console.log(`[kırılma] ${bp.runs} koşu, ${bp.elapsed_ms.toFixed(0)} ms`);
  });
  it('bilinmeyen parametre: null, çökme yok', () => {
    expect(breakPoint(cloneScenario(), 'YOK', 'CMP-101')).toBeNull();
  });
});
