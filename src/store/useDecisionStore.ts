/**
 * TEK DURUM DEPOSU
 * What-If parametreleri değişince motor yeniden çalışır, sonuç ve denetim izi burada tutulur.
 * Ekran bileşenleri hesap yapmaz, yalnızca buradan okur.
 */
import { createStore, useStore } from 'zustand';
import type { Scenario1Data, DecisionResult, AuditRecord, FallbackUsed, GovernanceRuleFile, StressTestPreset, KpiValue, AuthorityLevel, TueModel, StabilityResult, SupplierStatus, NoResponsePolicy } from '../types/contract';
import { cloneScenario, applyChange, scenario1, extensions, governanceRules, kpiDefinitions, regimes } from '../engine/data';
import { runEngine } from '../engine';
import { applyRegime, regimeChanges } from '../engine/globalStress';
import { createStabilityRun } from '../engine/stability';
import { mostCriticalComponentId, activeChanges, planSummary, decisionQueue, DELAY_PATH } from '../engine/selectors';
import { applyAuditKpis, decisionKey } from '../engine/kpi';
import { noResponseCases, policyChanges, type NoResponseCase } from '../engine/noResponse';
import { tornado, breakPoint, type SensitivityResult, type BreakPoint } from '../engine/sensitivity';

export type DecisionAction = 'APPROVE' | 'REJECT' | 'REVERT';
export interface DecideResult { ok: boolean; message?: string }

/** Saat (testte değiştirilebilir): tarayıcı saati */
export const clock = { now: () => Date.now() };

/** Ekrandaki tüm hazır senaryolar: yarışma paketinin TEST-1A/1B/1C'si + ek demo butonları (jüri sorusu) */
export const PRESETS: StressTestPreset[] = [...scenario1.stress_test_presets, ...(extensions.demo_presets ?? [])];

export type CenterTab = 'rules' | 'tue' | 'sens' | 'net';

interface DecisionState {
  data: Scenario1Data;
  result: DecisionResult;
  previous: DecisionResult | null; // "Son değişiklikle ne oldu?" kartı için
  audit: AuditRecord[];
  regime: string;
  /** Küresel stres rejimi seç: motor çarpılmış girdiyle yeniden çalışır, denetim izine tek kayıt */
  setRegime: (id: string) => void;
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
  /** KPI'lar: motor sonucu + denetim izine bağlı olan (KPI-06) */
  kpis: KpiValue[];
  /** Son parametre değişikliği / hazır senaryo zamanı (ms): sistem kayıtlarının saati */
  lastChangeAt: number;
  /** Plan kartında üzerine gelinen aday (stok grafiğinde hayalet çizgi) */
  hoveredPlanId: string | null;
  /** TUE panelinde gösterilen model (yalnızca gösterim; eşitlik bozucu motorda EW ile) */
  tueModel: TueModel;
  /** Orta sütun sekmesi: yetki kuralları, tedarikçi endeksi, duyarlılık */
  centerTab: CenterTab;
  setCenterTab: (t: CenterTab) => void;
  setTueModel: (m: TueModel) => void;
  setHoveredPlan: (id: string | null) => void;
  /** Duyarlılık analizi (butonla): sonuç, hangi veriyle hesaplandığı ve kırılma noktası */
  sensitivity: { result: SensitivityResult; forData: Scenario1Data; forRegime?: string } | null;
  breakPoint: BreakPoint | null;
  runSensitivity: () => void;
  computeBreakPoint: (paramId: string) => void;
  /** Tedarik ağı görünümü; 3B açılamazsa hata notu (2B'ye düşülür) */
  networkMode: '2d' | '3d';
  setNetworkMode: (m: '2d' | '3d') => void;
  network3dError: string | null;
  setNetwork3dError: (m: string | null) => void;
  /** Kararlılık testi: sonuç, hangi veri ve rejim için hesaplandığı; çalışırken ilerleme */
  stability: { result: StabilityResult; forData: Scenario1Data; forRegime: string } | null;
  stabilityProgress: { done: number; total: number } | null;
  runStability: () => Promise<void>;
  /** Satır kararı: Onayla (Yönetici/Kriz), Reddet (gerekçeli), Geri al (otonom ya da yanıtsızlık koşuluyla uygulanan, gerekçeli) */
  decide: (action: DecisionAction, lineKey: string, reason?: string) => DecideResult;
  /** Yanıt gelmedi: bekleyen kararlara şirketin koşullarını uygular; işlenen kararları döndürür */
  applyNoResponse: (policy: NoResponsePolicy, key?: string) => NoResponseCase[];
  /** Yanıtsızlık koşulu değişikliğini denetim izine yazar */
  logPolicyChange: (from: NoResponsePolicy, to: NoResponsePolicy, role: string) => void;
  setParam: (path: string, value: number) => void;
  /** Kesinti süresi (gün): olay süresi ve yoldaki sevkiyatların yeni varış günü birlikte güncellenir */
  setDisruptionDays: (days: number) => void;
  /** Tedarikçiyi What-If içinde aktif / kesintide yapar */
  setSupplierStatus: (id: string, status: SupplierStatus) => void;
  /** Hazırlanmış bir senaryo verisini (kayıtlı senaryo, kriz taslağı) tek denetim kaydıyla yükler */
  loadScenario: (d: Scenario1Data, name: string, regime?: string) => void;
  applyPreset: (id: string) => void;
  /** Geriye uyumluluk: applyPreset ile aynı */
  applyStressTest: (id: string) => void;
  selectComponent: (id: string) => void;
  reset: () => void;
}

const initialData = cloneScenario();
function initialTab(): CenterTab {
  const t = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('tab') : null;
  return t === 'tue' || t === 'sens' || t === 'net' ? t : 'rules';
}

/** Motorun gördüğü veri: What-If verisi + küresel stres çarpanları */
export const effective = (d: Scenario1Data, regimeId: string) => applyRegime(d, regimes.find((r) => r.id === regimeId));
export const REGIMES = regimes;
const effCache = new WeakMap<Scenario1Data, Map<string, Scenario1Data>>();
/** Seçici: motorun gördüğü veri (aynı veri + rejim için aynı nesne döner, gereksiz çizim olmaz) */
export const effectiveData = (s: { data: Scenario1Data; regime: string }): Scenario1Data => {
  let m = effCache.get(s.data);
  if (!m) effCache.set(s.data, (m = new Map()));
  let d = m.get(s.regime);
  if (!d) m.set(s.regime, (d = effective(s.data, s.regime)));
  return d;
};

/**
 * Oturum kaydı: sayfa yenilenince What-If ve karar geçmişi korunur, sekme kapanınca silinir (sessionStorage).
 * Sonuç saklanmaz, veriden yeniden hesaplanır.
 */
const SESSION_KEY = 'rearline.session.v1';
export interface SavedSession { data: Scenario1Data; regime: string; audit: AuditRecord[]; lastChangeAt: number; activePreset: string | null; lastPreset: string | null }
export function parseSession(raw: string | null): SavedSession | null {
  if (!raw) return null;
  try {
    const x = JSON.parse(raw) as SavedSession;
    const ids = (a: { id: string }[]) => a.map((v) => v.id).join();
    if (ids(x.data.components) !== ids(scenario1.components) || ids(x.data.suppliers) !== ids(scenario1.suppliers)) return null;
    if (!Array.isArray(x.audit) || !regimes.some((r) => r.id === x.regime) || !Number.isFinite(x.lastChangeAt)) return null;
    runEngine(effective(x.data, x.regime)); // bozuk veri motoru düşürüyorsa kayıt kullanılmaz
    return x;
  } catch { return null; }
}
function readSession(): SavedSession | null {
  try { return typeof window === 'undefined' ? null : parseSession(window.sessionStorage.getItem(SESSION_KEY)); } catch { return null; }
}
const saved = readSession();
const initialResult = runEngine(saved ? effective(saved.data, saved.regime) : initialData);

let seq = Math.max(0, ...(saved?.audit ?? []).map((a) => Number(a.id.slice(2)) || 0));
const newId = () => `A-${String(++seq).padStart(4, '0')}`;
const iso = (ms: number) => new Date(ms).toISOString();
const kpisFor = (r: DecisionResult, audit: AuditRecord[]) => applyAuditKpis(r.kpis, kpiDefinitions, audit, r, extensions);
const kpiMap = (k: KpiValue[]) => Object.fromEntries(k.filter((x) => Number.isFinite(x.value)).map((x) => [x.id, x.value]));
/** Senaryo menüsü (extensions.scenario_menu); denetim izinde iş dilindeki ad + paket kodu */
export const SCENARIOS = extensions.scenario_menu ?? [];
const presetLabel = (p: StressTestPreset) => {
  const m = SCENARIOS.find((x) => x.preset === p.id);
  return m ? `${m.label} (${m.code})` : p.id;
};

/** Kesinti süresini veriye uygular: olayın süresi + etkilenen yoldaki sevkiyatlar (yeni varış = ilk varış + gecikme) */
export function withDisruptionDays(d: Scenario1Data, days: number): Scenario1Data {
  const x = cloneScenario(d);
  x.disruption_event.expected_delay_days = days;
  for (const c of x.components) {
    if (c.in_transit_delayed) c.in_transit_delayed.revised_eta_days = c.in_transit_delayed.original_eta_days + days;
  }
  return x;
}

/** Tek parametre değişikliği: motoru çalıştırır; aynı parametredeki art arda değişiklikler (kaydırıcı) tek kayıtta birleşir */
function commitChange(set: (p: Partial<DecisionState>) => void, st: DecisionState, d: Scenario1Data, path: string): void {
  const result = runEngine(effective(d, st.regime));
  const now = clock.now();
  const ch = activeChanges(d, st.data).find((c) => c.path === path);
  let audit = st.audit;
  const last = audit[audit.length - 1];
  if (ch) {
    if (last && last.event === 'PARAM_CHANGE' && last.changes?.length === 1 && last.changes[0].path === path) {
      audit = [...audit.slice(0, -1), { ...last, timestamp: iso(now), changes: [{ ...last.changes[0], to: ch.to }], kpi_after: kpiMap(result.kpis) }];
    } else {
      audit = [...audit, {
        id: newId(), timestamp: iso(now), event: 'PARAM_CHANGE', target_id: path, rule_ids: [], actor_role: 'Analist',
        changes: [ch], kpi_before: kpiMap(st.kpis), kpi_after: kpiMap(result.kpis),
      }];
    }
  }
  set({ data: d, previous: st.result, result, activePreset: null, audit, kpis: kpisFor(result, audit), lastChangeAt: now });
}

/** Saf (React'siz) store nesnesi: testler ve motor dışı kullanım için */
export const decisionStore = createStore<DecisionState>()((set, get) => ({
  data: saved?.data ?? initialData,
  result: initialResult,
  previous: null,
  audit: saved?.audit ?? [],
  regime: saved?.regime ?? 'normal',
  rules: governanceRules,
  fallbackUsed: initialResult.fallback_used,
  selectedComponentId: mostCriticalComponentId(saved?.data ?? initialData, initialResult),
  activePreset: saved?.activePreset ?? null,
  lastPreset: saved?.lastPreset ?? null,
  kpis: kpisFor(initialResult, saved?.audit ?? []),
  lastChangeAt: saved?.lastChangeAt ?? clock.now(),
  hoveredPlanId: null,
  tueModel: 'EW',
  // ?tab=net gibi adres parametresiyle açılış sekmesi (sunum ve ekran görüntüsü için)
  centerTab: initialTab(),
  setCenterTab: (t) => set({ centerTab: t }),
  setTueModel: (m) => set({ tueModel: m }),
  setHoveredPlan: (id) => set({ hoveredPlanId: id }),
  sensitivity: null,
  stability: null,
  networkMode: typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('net') === '3d' ? '3d' : '2d',
  setNetworkMode: (m) => set({ networkMode: m }),
  network3dError: null,
  setNetwork3dError: (m) => set({ network3dError: m }),
  stabilityProgress: null,
  runStability: () =>
    new Promise<void>((resolve) => {
      const st = get();
      if (st.stabilityProgress) return resolve();
      const forData = st.data;
      const forRegime = st.regime;
      const run = createStabilityRun(effective(forData, forRegime), st.rules);
      set({ stabilityProgress: { done: 0, total: run.total } });
      // parça parça: her parçadan sonra ekran ilerlemeyi çizebilsin
      const tick = () => {
        const finished = run.step(run.chunk);
        if (finished) {
          set({ stability: { result: run.result(), forData, forRegime }, stabilityProgress: null });
          resolve();
        } else {
          set({ stabilityProgress: { done: run.progress(), total: run.total } });
          setTimeout(tick, 0);
        }
      };
      setTimeout(tick, 0);
    }),
  breakPoint: null,
  runSensitivity: () => {
    const st = get();
    const result = tornado(effective(st.data, st.regime), st.rules);
    const top = result.bars[0];
    set({
      sensitivity: { result, forData: st.data, forRegime: st.regime },
      breakPoint: top ? breakPoint(effective(st.data, st.regime), top.param, st.selectedComponentId, {}, st.rules) : null,
    });
  },
  computeBreakPoint: (paramId) => {
    const st = get();
    set({ breakPoint: breakPoint(effective(st.data, st.regime), paramId, st.selectedComponentId, {}, st.rules) });
  },
  setParam: (path, value) => {
    if (!Number.isFinite(value)) return;
    const st = get();
    const d = cloneScenario(st.data);
    applyChange(d, path, value);
    commitChange(set, st, d, path);
  },
  setDisruptionDays: (days) => {
    if (!Number.isFinite(days) || days < 0) return;
    const st = get();
    commitChange(set, st, withDisruptionDays(st.data, days), DELAY_PATH);
  },
  setSupplierStatus: (id, status) => {
    const st = get();
    const d = cloneScenario(st.data);
    const s = d.suppliers.find((x) => x.id === id);
    if (!s || s.status === status) return;
    s.status = status;
    commitChange(set, st, d, `${id}.status`);
  },
  loadScenario: (src, name, regime) => {
    const st = get();
    const d = cloneScenario(src);
    const reg = regime && regimes.some((r) => r.id === regime) ? regime : st.regime;
    const result = runEngine(effective(d, reg));
    const now = clock.now();
    const changes = activeChanges(d, scenario1).map(({ path, label, from, to }) => ({ path, label, from, to }));
    const audit: AuditRecord[] = [...st.audit, {
      id: newId(), timestamp: iso(now), event: 'PARAM_CHANGE', target_id: 'SCENARIO', rule_ids: [], actor_role: 'Analist',
      preset_name: name, changes, kpi_before: kpiMap(st.kpis), kpi_after: kpiMap(result.kpis),
    }];
    set({ data: d, regime: reg, previous: st.result, result, activePreset: null, lastPreset: null, audit, kpis: kpisFor(result, audit), lastChangeAt: now });
  },
  applyPreset: (id) => {
    const t = PRESETS.find((p) => p.id === id);
    if (!t) return;
    const st = get();
    const d = cloneScenario(); // hazır senaryolar her zaman paket verisinden başlar
    for (const [k, v] of Object.entries(t.changes)) applyChange(d, k, v);
    const result = runEngine(effective(d, st.regime));
    const now = clock.now();
    // Stres testi / jüri butonu denetim izine TEK kayıt olarak düşer; değişen parametreler kaydın içinde
    const changes = activeChanges(d, scenario1, t).map(({ path, label, from, to }) => ({ path, label, from, to }));
    const audit: AuditRecord[] = [...st.audit, {
      id: newId(), timestamp: iso(now), event: 'STRESS_TEST', target_id: id, rule_ids: [], actor_role: 'Analist',
      preset_name: `${presetLabel(t)}: ${t.name}`, changes, kpi_before: kpiMap(st.kpis), kpi_after: kpiMap(result.kpis),
    }];
    set({ data: d, previous: st.result, result, activePreset: id, lastPreset: id, audit, kpis: kpisFor(result, audit), lastChangeAt: now });
  },
  decide: (action, lineKey, reason) => {
    const st = get();
    const r = st.result;
    // satır, bileşen (R-04 siparişsiz) ya da portföy (R-05) kararı: tek kaynak decisionQueue
    const item = decisionQueue(r, st.audit).find((i) => i.key === lineKey);
    if (!item) return { ok: false, message: 'Bu karar güncel planda yok.' };
    const comp = item.component_id ? r.components.find((c) => c.component_id === item.component_id) : undefined;
    const planId = item.plan_id;
    const level = item.level as AuthorityLevel;
    const bySystem = item.record?.no_response === 'APPLY' && item.record.event === 'APPROVE';
    if (item.record && !(bySystem && action === 'REVERT')) return { ok: false, message: 'Bu karar zaten işlendi.' };
    const now = clock.now();
    const why = (reason ?? '').trim();
    const needReason = st.data.governance_rules.override_requires_reason;
    if (action === 'APPROVE' && level === 0) return { ok: false, message: 'Otonom satır onay beklemez; gerekirse geri alınır.' };
    if (action === 'REJECT' && level === 0) return { ok: false, message: 'Otonom satır reddedilmez; Geri al kullanılır.' };
    if (action === 'REVERT' && level > 0 && !bySystem) return { ok: false, message: 'Geri al yalnızca sistemin uyguladığı kararlar içindir.' };
    if (action !== 'APPROVE' && needReason && why === '') return { ok: false, message: 'Gerekçe zorunlu: kararı geri almak veya reddetmek için gerekçe yazın.' };
    const ruleIds = item.rule_ids;
    const owner = item.escalation?.handler ?? item.owner;
    const rec: AuditRecord = {
      id: newId(), timestamp: iso(now), event: action === 'APPROVE' ? 'APPROVE' : 'OVERRIDE', target_id: lineKey,
      recommended_plan_id: planId, applied_plan_id: action === 'APPROVE' ? planId : undefined, rule_ids: ruleIds,
      actor_role: action === 'REVERT' ? 'Operatör' : owner, reason: why || undefined, level,
      no_response: bySystem ? 'APPLY' : undefined,
      alternative_summary: action === 'REJECT' ? (item.kind === 'PORTFOLIO' ? 'Ek bütçe yok: mevcut bütçe içindeki en iyi plan uygulanır' : comp?.runner_up ? planSummary(comp.runner_up).replace(/ /g, ' ') : 'Bütçe içinde başka uygulanabilir plan yok') : undefined,
      kpi_before: kpiMap(st.kpis),
    };
    const audit = [...st.audit, rec];
    const kpis = kpisFor(r, audit);
    rec.kpi_after = kpiMap(kpis);
    set({ audit, kpis });
    return { ok: true };
  },
  applyNoResponse: (policy, only) => {
    const st = get();
    // Aynı sonuç ve aynı sorumlu ikinci kez yazılmaz
    const todo = noResponseCases(st.result, st.audit, policy).filter((c) => (!only || c.key === only) && !(c.last && c.last.no_response === c.action && c.last.handler === c.handler));
    if (todo.length === 0) return [];
    const timestamp = iso(clock.now());
    const before = kpiMap(st.kpis);
    const recs = todo.flatMap((c): AuditRecord[] => {
      const common = { timestamp, recommended_plan_id: c.plan_id, actor_role: 'Sistem', reason: `Yanıt gelmedi. ${c.reason}`, no_response: c.action, handler: c.handler, kpi_before: before };
      if (c.action === 'APPLY') return c.items.map((i) => ({ ...common, id: newId(), event: 'APPROVE' as const, target_id: i.key, applied_plan_id: c.plan_id, rule_ids: i.rule_ids, level: i.level as AuthorityLevel }));
      return [{ ...common, id: newId(), event: 'ESCALATE' as const, target_id: c.key, rule_ids: [...new Set(c.items.flatMap((i) => i.rule_ids))], level: (c.action === 'CRISIS' ? 2 : c.level) as AuthorityLevel }];
    });
    const audit = [...st.audit, ...recs];
    set({ audit, kpis: kpisFor(st.result, audit) });
    return todo;
  },
  logPolicyChange: (from, to, role) => {
    const changes = policyChanges(from, to);
    if (changes.length === 0) return;
    set({ audit: [...get().audit, { id: newId(), timestamp: iso(clock.now()), event: 'POLICY_CHANGE', target_id: 'NO_RESPONSE', rule_ids: [], actor_role: role, changes }] });
  },
  applyStressTest: (id) => get().applyPreset(id),
  setRegime: (id) => {
    const st = get();
    const reg = regimes.find((r) => r.id === id);
    if (!reg || id === st.regime) return;
    const result = runEngine(effective(st.data, id));
    const now = clock.now();
    // Rejim değişimi denetim izine TEK kayıt: hangi çarpanlar uygulandı
    const audit: AuditRecord[] = [...st.audit, {
      id: newId(), timestamp: iso(now), event: 'REGIME_CHANGE', target_id: id, rule_ids: [], actor_role: 'Analist',
      preset_name: `Küresel stres: ${regimes.find((r) => r.id === st.regime)?.label ?? st.regime} → ${reg.label}${reg._taslak ? ' (taslak çarpanlar)' : ''}`,
      changes: regimeChanges(reg), kpi_before: kpiMap(st.kpis), kpi_after: kpiMap(result.kpis),
    }];
    set({ regime: id, previous: st.result, result, audit, kpis: kpisFor(result, audit), lastChangeAt: now });
  },
  selectComponent: (id) => set({ selectedComponentId: id }),
  reset: () => {
    // Başlangıç her şeyi sıfırlar: What-If, hazır senaryo ve küresel stres rejimi
    const st = get();
    const d = cloneScenario();
    const result = runEngine(d);
    const undone = activeChanges(st.data, scenario1).map(({ path, label, from, to }) => ({ path, label, from: to, to: from }));
    // Gerçekten geri alınan bir şey varsa denetim izine tek kayıt
    const audit: AuditRecord[] = undone.length === 0 && st.regime === 'normal' ? st.audit : [...st.audit, {
      id: newId(), timestamp: iso(clock.now()), event: 'PARAM_CHANGE', target_id: 'RESET', rule_ids: [], actor_role: 'Analist',
      preset_name: 'Başlangıç verisine dönüldü', changes: undone, kpi_before: kpiMap(st.kpis), kpi_after: kpiMap(result.kpis),
    }];
    set({ regime: 'normal', data: d, previous: st.result, result, activePreset: null, lastPreset: null, audit, kpis: kpisFor(result, audit), lastChangeAt: clock.now(), hoveredPlanId: null });
  },
}));

if (typeof window !== 'undefined') {
  decisionStore.subscribe((s, p) => {
    if (s.data === p.data && s.audit === p.audit && s.regime === p.regime) return;
    const x: SavedSession = { data: s.data, regime: s.regime, audit: s.audit, lastChangeAt: s.lastChangeAt, activePreset: s.activePreset, lastPreset: s.lastPreset };
    try { window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(x)); } catch { /* depolama kapalıysa oturum yalnızca bellekte */ }
  });
}

/** React hook: useDecisionStore((s) => s.result). getState/setState/subscribe da üzerinde. */
export const useDecisionStore = Object.assign(
  <T = DecisionState>(selector: (s: DecisionState) => T = (s) => s as unknown as T): T => useStore(decisionStore, selector),
  decisionStore,
);
