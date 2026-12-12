/**
 * TEK DURUM DEPOSU
 * What-If parametreleri değişince motor yeniden çalışır, sonuç ve denetim izi burada tutulur.
 * Ekran bileşenleri hesap yapmaz, yalnızca buradan okur.
 */
import { createStore, useStore } from 'zustand';
import type { Scenario1Data, DecisionResult, AuditRecord, FallbackUsed, GovernanceRuleFile, StressTestPreset } from '../types/contract';
import { cloneScenario, applyChange, scenario1, extensions, governanceRules } from '../engine/data';
import { runEngine } from '../engine';
import { mostCriticalComponentId } from '../engine/selectors';

/** Ekrandaki tüm hazır senaryolar: yarışma paketinin TEST-1A/1B/1C'si + ek demo butonları (jüri sorusu) */
export const PRESETS: StressTestPreset[] = [...scenario1.stress_test_presets, ...(extensions.demo_presets ?? [])];

interface DecisionState {
  data: Scenario1Data;
  result: DecisionResult;
  previous: DecisionResult | null; // "Son değişiklikle ne oldu?" kartı için
  audit: AuditRecord[];
  regime: string;
  /** Kullanılan kural seti (B dosyası + yedek); yetki ağacı gösterimi için */
  rules: GovernanceRuleFile;
  /** Yedek kural/parametre listesi; ekranda "Yedek kurallar kullanılıyor: ..." uyarısı için */
  fallbackUsed: FallbackUsed;
  /** Seçili bileşen (plan karşılaştırması, yetki ağacı, What-If) */
  selectedComponentId: string;
  /** Son uygulanan hazır senaryo (TEST-1A, JURI...) ; elle değişiklikten sonra null */
  activePreset: string | null;
  /** En son uygulanan hazır senaryo; elle değişiklikten sonra da korunur (değişiklik şeridinde kaynak etiketi için) */
  lastPreset: string | null;
  setParam: (path: string, value: number) => void;
  applyPreset: (id: string) => void;
  /** Geriye uyumluluk: applyPreset ile aynı */
  applyStressTest: (id: string) => void;
  selectComponent: (id: string) => void;
  reset: () => void;
}

const initialData = cloneScenario();
const initialResult = runEngine(initialData);

/** Saf (React'siz) store nesnesi: testler ve motor dışı kullanım için */
export const decisionStore = createStore<DecisionState>()((set, get) => ({
  data: initialData,
  result: initialResult,
  previous: null,
  audit: [],
  regime: 'normal',
  rules: governanceRules,
  fallbackUsed: initialResult.fallback_used,
  selectedComponentId: mostCriticalComponentId(initialData, initialResult),
  activePreset: null,
  lastPreset: null,
  setParam: (path, value) => {
    if (!Number.isFinite(value)) return;
    const d = cloneScenario(get().data);
    applyChange(d, path, value);
    set({ data: d, previous: get().result, result: runEngine(d), activePreset: null });
  },
  applyPreset: (id) => {
    const t = PRESETS.find((p) => p.id === id);
    if (!t) return;
    const d = cloneScenario(); // hazır senaryolar her zaman paket verisinden başlar
    for (const [k, v] of Object.entries(t.changes)) applyChange(d, k, v);
    set({ data: d, previous: get().result, result: runEngine(d), activePreset: id, lastPreset: id });
  },
  applyStressTest: (id) => get().applyPreset(id),
  selectComponent: (id) => set({ selectedComponentId: id }),
  reset: () => {
    const d = cloneScenario();
    set({ data: d, previous: get().result, result: runEngine(d), activePreset: null, lastPreset: null });
  },
}));

/** React hook: useDecisionStore((s) => s.result). getState/setState/subscribe da üzerinde. */
export const useDecisionStore = Object.assign(
  <T = DecisionState>(selector: (s: DecisionState) => T = (s) => s as unknown as T): T => useStore(decisionStore, selector),
  decisionStore,
);
