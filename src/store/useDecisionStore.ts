/**
 * TEK DURUM DEPOSU
 * What-If parametreleri değişince motor yeniden çalışır, sonuç ve denetim izi burada tutulur.
 * Ekran bileşenleri hesap yapmaz, yalnızca buradan okur.
 */
import { create } from 'zustand';
import type { Scenario1Data, DecisionResult, AuditRecord, FallbackUsed } from '../types/contract';
import { cloneScenario, applyChange, scenario1 } from '../engine/data';
import { runEngine } from '../engine';

interface DecisionState {
  data: Scenario1Data;
  result: DecisionResult;
  previous: DecisionResult | null; // "Son değişiklikle ne oldu?" kartı için
  audit: AuditRecord[];
  regime: string;
  /** Yedek kural/parametre listesi; ekranda "Yedek kurallar kullanılıyor: ..." uyarısı için */
  fallbackUsed: FallbackUsed;
  setParam: (path: string, value: number) => void;
  applyStressTest: (id: string) => void;
  reset: () => void;
}

const initialResult = runEngine(cloneScenario());

export const useDecisionStore = create<DecisionState>((set, get) => ({
  data: cloneScenario(),
  result: initialResult,
  fallbackUsed: initialResult.fallback_used,
  previous: null,
  audit: [],
  regime: 'normal',
  setParam: (path, value) => {
    const d = cloneScenario(get().data);
    applyChange(d, path, value);
    set({ data: d, previous: get().result, result: runEngine(d) });
  },
  applyStressTest: (id) => {
    const t = scenario1.stress_test_presets.find((p) => p.id === id);
    if (!t) return;
    const d = cloneScenario();
    for (const [k, v] of Object.entries(t.changes)) applyChange(d, k, v);
    set({ data: d, previous: get().result, result: runEngine(d) });
  },
  reset: () => set({ data: cloneScenario(), previous: null, result: runEngine(cloneScenario()) }),
}));
