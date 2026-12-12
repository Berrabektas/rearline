/**
 * ARAYÜZ OTURUMU (demo): giriş durumu, rol, tercihler, kayıtlı senaryolar, kriz ve bütçe taslakları, bildirim okundu bilgisi.
 * Karar verisi burada tutulmaz; o yalnızca useDecisionStore'dadır. Hiçbir bilgi dışarı gönderilmez, tarayıcıda saklanır.
 */
import { create } from 'zustand';
import type { NoResponsePolicy, Scenario1Data } from '../types/contract';
import { noResponseDefaults } from '../engine/data';
import { resolvePolicy } from '../engine/noResponse';
import { decisionStore } from './useDecisionStore';

export type Role = 'Yönetici' | 'Kriz Masası' | 'Analist' | 'Gözlemci';
export const ROLES: Role[] = ['Yönetici', 'Kriz Masası', 'Analist', 'Gözlemci'];
/** Rolün onaylayabildiği en yüksek yetki seviyesi (demo rol kapsamı) */
export const ROLE_LEVEL: Record<Role, number> = { 'Kriz Masası': 2, Yönetici: 1, Analist: -1, Gözlemci: -1 };

export interface Workspace { id: string; name: string; detail: string; hasData: boolean }
export const WORKSPACES: Workspace[] = [
  { id: 'merkez', name: 'Merkez operasyon', detail: 'Tedarik planlama', hasData: true },
  { id: 'marmara', name: 'Marmara tesisi', detail: 'Satın alma · veri bağlı değil', hasData: false },
];

export interface SavedScenario { id: string; name: string; savedAt: number; data: Scenario1Data; regime: string }
export interface CrisisDraft { id: string; name: string; type: string; scope: string; start: string; days: number; suppliers: string[]; note: string; createdAt: number }
export interface BudgetRequest { id: string; amount: number; target: number; reason: string; createdAt: number; event: string }
export interface Profile { first: string; last: string; role: Role }
export interface Prefs { critical: boolean; approvals: boolean; daily: boolean; twoStep: boolean }

interface UiState {
  session: 'out' | 'in' | 'expired';
  workspace: string;
  profile: Profile;
  prefs: Prefs;
  /** Verinin belleğe son okunduğu an */
  loadedAt: number;
  online: boolean;
  read: string[];
  saved: SavedScenario[];
  crises: CrisisDraft[];
  budgetRequests: BudgetRequest[];
  /** Şirketin yanıtsızlık koşulları; kurulumda onaylanana kadar başlangıç önerisi geçerlidir */
  noResponse: NoResponsePolicy;
  setupDone: boolean;
  /** Koşulları kaydeder, kurulumu tamamlar ve farkı denetim izine yazar */
  saveNoResponse: (p: NoResponsePolicy) => void;
  signIn: (workspace?: string) => void;
  signOut: () => void;
  expire: () => void;
  patch: (p: Partial<Pick<UiState, 'workspace' | 'loadedAt' | 'online'>>) => void;
  setProfile: (p: Partial<Profile>) => void;
  setPrefs: (p: Partial<Prefs>) => void;
  markRead: (ids: string[]) => void;
  saveScenario: (name: string, data: Scenario1Data, regime: string) => void;
  removeScenario: (id: string) => void;
  addCrisis: (c: Omit<CrisisDraft, 'id' | 'createdAt'>) => string;
  removeCrisis: (id: string) => void;
  addBudgetRequest: (r: Omit<BudgetRequest, 'id' | 'createdAt'>) => void;
}

const KEY = 'rearline.ui.v1';
type Persisted = Pick<UiState, 'session' | 'workspace' | 'profile' | 'prefs' | 'read' | 'saved' | 'crises' | 'budgetRequests' | 'noResponse' | 'setupDone'>;

function load(): Partial<Persisted> {
  try {
    return typeof localStorage === 'undefined' ? {} : (JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Persisted>);
  } catch { return {}; }
}
const stored = load();

export const useUiStore = create<UiState>()((set, get) => ({
  session: 'out',
  workspace: 'merkez',
  profile: { first: 'İrem', last: 'Demir', role: 'Yönetici' },
  prefs: { critical: true, approvals: true, daily: false, twoStep: true },
  read: [],
  saved: [],
  crises: [],
  budgetRequests: [],
  setupDone: false,
  ...stored,
  noResponse: resolvePolicy(stored.noResponse, noResponseDefaults),
  saveNoResponse: (p) => {
    decisionStore.getState().logPolicyChange(get().noResponse, p, get().profile.role);
    set({ noResponse: p, setupDone: true });
  },
  loadedAt: Date.now(),
  online: typeof navigator === 'undefined' ? true : navigator.onLine !== false,
  signIn: (workspace) => set({ session: 'in', workspace: workspace ?? get().workspace, loadedAt: Date.now() }),
  signOut: () => set({ session: 'out' }),
  expire: () => set({ session: 'expired' }),
  patch: (p) => set(p),
  setProfile: (p) => set({ profile: { ...get().profile, ...p } }),
  setPrefs: (p) => set({ prefs: { ...get().prefs, ...p } }),
  markRead: (ids) => set({ read: [...new Set([...get().read, ...ids])].slice(-300) }),
  saveScenario: (name, data, regime) => set({ saved: [{ id: `S-${Date.now().toString(36)}`, name, savedAt: Date.now(), data: structuredClone(data), regime }, ...get().saved] }),
  removeScenario: (id) => set({ saved: get().saved.filter((s) => s.id !== id) }),
  addCrisis: (c) => {
    const id = `TASLAK-${String(get().crises.length + 1).padStart(2, '0')}`;
    set({ crises: [{ ...c, id, createdAt: Date.now() }, ...get().crises] });
    return id;
  },
  removeCrisis: (id) => set({ crises: get().crises.filter((c) => c.id !== id) }),
  addBudgetRequest: (r) => set({ budgetRequests: [{ ...r, id: `EB-${String(get().budgetRequests.length + 1).padStart(2, '0')}`, createdAt: Date.now() }, ...get().budgetRequests] }),
}));

useUiStore.subscribe((s) => {
  if (typeof localStorage === 'undefined') return;
  const { session, workspace, profile, prefs, read, saved, crises, budgetRequests, noResponse, setupDone } = s;
  try { localStorage.setItem(KEY, JSON.stringify({ session, workspace, profile, prefs, read, saved, crises, budgetRequests, noResponse, setupDone })); } catch { /* depolama kapalıysa oturum bellekte kalır */ }
});
