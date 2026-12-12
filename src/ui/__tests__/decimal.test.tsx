/**
 * Ekrandaki hiçbir metinde ondalık nokta kalmamalı (tr-TR: 0,25). Binlik ayırıcı nokta ("43.700") serbest.
 * Başlangıç, tüm hazır senaryolar ve her bileşen seçimi taranır; açıklama metinleri (title dahil) kontrol edilir.
 */
import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import App from '../../App';
import { useDecisionStore, decisionStore, PRESETS } from '../../store/useDecisionStore';

(decisionStore as unknown as { getServerState: () => unknown }).getServerState = () => decisionStore.getState();

/** Ondalık nokta: rakam . 1-2 rakam (ardından rakam yok) ya da rakam . 4+ rakam. "v0.1" sürüm etiketi hariç. */
const DECIMAL_DOT = /(?<![\dv.])\d+\.(?:\d{1,2}|\d{4,})(?![\d])/g;

function visibleText(html: string): string {
  const attrs = [...html.matchAll(/(?:title|aria-label|placeholder)="([^"]*)"/g)].map((m) => m[1]);
  const text = html.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ');
  return [text, ...attrs].join(' ').replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&');
}

function offenders(): string[] {
  const t = visibleText(renderToString(<App />));
  return [...t.matchAll(DECIMAL_DOT)].map((m) => t.slice(Math.max(0, m.index! - 50), m.index! + 20));
}

describe('ekranda ondalık nokta yok', () => {
  const states: Array<[string, () => void]> = [
    ['başlangıç', () => useDecisionStore.getState().reset()],
    ...PRESETS.map((p): [string, () => void] => [p.id, () => useDecisionStore.getState().applyPreset(p.id)]),
    ['bütçe 500.000', () => useDecisionStore.getState().setParam('governance_rules.total_emergency_budget_usd', 500000)],
    ['bütçe 0', () => useDecisionStore.getState().setParam('governance_rules.total_emergency_budget_usd', 0)],
    ['R-07 eşik sınırında (otonom limit 44.000)', () => { useDecisionStore.getState().reset(); useDecisionStore.getState().setParam('governance_rules.auto_approve_budget_limit', 44000); }],
    ['R-03 risk (SUP-06 rota riski 0,6)', () => { useDecisionStore.getState().reset(); useDecisionStore.getState().setParam('SUP-06.route_disruption_risk', 0.6); }],
    ...['jeopolitik', 'pandemi', 'finansal'].map((id): [string, () => void] => [`rejim ${id}`, () => { useDecisionStore.getState().reset(); useDecisionStore.getState().setRegime(id); }]),
    ['ondalıklı girişler', () => {
      const s = useDecisionStore.getState();
      s.reset(); s.setParam('CMP-105.daily_consumption', 7.5); s.setParam('SUP-04.lead_time_days', 3.5);
      s.setParam('governance_rules.max_acceptable_risk_for_auto', 0.275); s.setParam('governance_rules.max_budget_overrun_percent_for_auto', 12.5);
    }],
  ];
  for (const [name, setup] of states) {
    it(name, () => {
      setup();
      const bad: string[] = [];
      for (const id of ['CMP-101', 'CMP-102', 'CMP-103', 'CMP-104', 'CMP-105']) {
        useDecisionStore.getState().selectComponent(id);
        bad.push(...offenders().map((o) => `${id}: ${o}`));
      }
      expect(bad).toEqual([]);
    });
  }
});
