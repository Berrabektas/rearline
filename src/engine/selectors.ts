/**
 * EKRAN İÇİN HAZIR SEÇİMLER (saf fonksiyonlar)
 * Ekran hesap yapmaz: karşılaştırma planlarının seçimi ve varsayılan bileşen burada belirlenir.
 */
import type { AuditRecord, CandidatePlan, Scenario1Data, DecisionResult, StressTestPreset, TueModel, TueScore, TueWeights } from '../types/contract';
import { tueWeights } from './data';
import { planTue } from './tue';
import { decisionKey } from './kpi';
import { usd, numAuto, days, int, pct, PARAM_LABEL } from './format';
import { coverageKey } from './candidates';

const STRATEGIES = ['FAST', 'ECONOMIC', 'SAFE'] as const;

function hasId(p: CandidatePlan, id: string): boolean {
  return p.id === id || (p.aliases ?? []).includes(id);
}

/**
 * Strateji başına karşılaştırma planı: seçilen planın kapsama seviyesinde (sipariş yoksa köprü seviyesi = 1).
 * O seviyede strateji kapasiteyle dolamıyorsa daha düşük seviyelere inilir; hiçbiri yoksa null.
 */
export function strategyPlans(
  componentId: string,
  candidates: CandidatePlan[],
  chosen: CandidatePlan,
  coverageLevels: Array<number | 'FULL'>,
): Record<(typeof STRATEGIES)[number], CandidatePlan | null> {
  const target: number | 'FULL' = chosen.strategy === 'NONE' || chosen.coverage === 0 ? 1 : chosen.coverage;
  const idx = coverageLevels.indexOf(target);
  const order = [...coverageLevels.slice(0, idx + 1)].reverse(); // hedef seviye, sonra daha düşükler
  const out = {} as Record<(typeof STRATEGIES)[number], CandidatePlan | null>;
  for (const s of STRATEGIES) {
    out[s] = null;
    for (const lv of order) {
      const id = `${componentId}|${s}|${coverageKey(lv)}`;
      const p = candidates.find((c) => hasId(c, id));
      if (p) { out[s] = p; break; }
    }
  }
  return out;
}

/** Varsayılan seçili bileşen: kritik bileşenler arasında stok ömrü en kısa olan (yoksa tüm bileşenlerde). */
export function mostCriticalComponentId(d: Scenario1Data, r: DecisionResult): string {
  const crit = new Set(d.components.filter((c) => c.criticality_level === 'CRITICAL').map((c) => c.id));
  const pool = r.components.filter((c) => crit.has(c.component_id));
  const list = pool.length ? pool : r.components;
  return [...list].sort((a, b) => a.dos_days - b.dos_days)[0]?.component_id ?? d.components[0]?.id ?? '';
}

// ---------------------------------------------------------------------------
// AKTİF DEĞİŞİKLİKLER: paket verisine göre farklı olan her parametre (ekrandaki değişiklik şeridi için)
// ---------------------------------------------------------------------------

export interface ActiveChange {
  path: string;
  label: string;
  from: string;
  to: string;
  /** Bu değeri getiren hazır senaryo (TEST-1C, JURI...) ; elle değiştirildiyse yok */
  preset?: string;
}

const cap = (s: string) => s.charAt(0).toLocaleUpperCase('tr-TR') + s.slice(1);

function fmtByKey(key: string, v: number): string {
  if (key.endsWith('_usd') || key.endsWith('_limit') || key === 'unit_cost') return usd(v);
  if (key.endsWith('percent_for_auto')) return pct(v, 1);
  if (key.endsWith('_days')) return days(v);
  if (key === 'max_capacity' || key === 'current_stock') return int(v);
  return numAuto(v, 2);
}

const COMPONENT_LABEL: Record<string, string> = { daily_consumption: 'günlük tüketim', current_stock: 'mevcut stok', safety_stock: 'güvenlik stoğu' };
const SUPPLIER_LABEL: Record<string, string> = {
  lead_time_days: 'teslim süresi', route_disruption_risk: 'rota riski', fixed_shipping_cost_usd: 'sabit nakliye',
  reliability_score: 'güvenilirlik', max_capacity: 'kapasite', unit_cost: 'birim fiyat',
};

/** Kesinti süresi parametresinin yolu (yalnızca gösterim ve denetim kaydı için) */
export const DELAY_PATH = 'disruption_event.expected_delay_days';
const STATUS_LABEL: Record<string, string> = { ACTIVE: 'Aktif', DISRUPTED: 'Kesintide', INACTIVE: 'Pasif' };

export function activeChanges(d: Scenario1Data, base: Scenario1Data, preset?: StressTestPreset | null): ActiveChange[] {
  const out: ActiveChange[] = [];
  const push = (path: string, label: string, key: string, a: unknown, b: unknown) => {
    if (typeof a !== 'number' || typeof b !== 'number' || Math.abs(a - b) <= 1e-9) return;
    const pv = preset?.changes[path];
    out.push({ path, label, from: fmtByKey(key, a), to: fmtByKey(key, b), preset: pv !== undefined && Math.abs(pv - b) <= 1e-9 ? preset!.id : undefined });
  };
  for (const [k, v] of Object.entries(d.governance_rules)) {
    push(`governance_rules.${k}`, cap(PARAM_LABEL[k] ?? k), k, (base.governance_rules as unknown as Record<string, unknown>)[k], v);
  }
  // Kesinti süresi yoldaki sevkiyatların varış gününü birlikte kaydırır; tek satır olarak gösterilir
  push(DELAY_PATH, 'Kesinti süresi', 'expected_delay_days', base.disruption_event.expected_delay_days, d.disruption_event.expected_delay_days);
  for (const c of d.components) {
    const c0 = base.components.find((x) => x.id === c.id);
    if (!c0) continue;
    for (const [k, v] of Object.entries(c)) push(`${c.id}.${k}`, `${c.id} ${COMPONENT_LABEL[k] ?? k}`, k, (c0 as unknown as Record<string, unknown>)[k], v);
  }
  for (const s of d.suppliers) {
    const s0 = base.suppliers.find((x) => x.id === s.id);
    if (!s0) continue;
    if (s.status !== s0.status) out.push({ path: `${s.id}.status`, label: `${s.id} durumu`, from: STATUS_LABEL[s0.status] ?? s0.status, to: STATUS_LABEL[s.status] ?? s.status });
    for (const [k, v] of Object.entries(s)) push(`${s.id}.${k}`, `${s.id} ${SUPPLIER_LABEL[k] ?? k}`, k, (s0 as unknown as Record<string, unknown>)[k], v);
    for (const [cid, cp] of Object.entries(s.capabilities)) {
      const cp0 = s0.capabilities[cid];
      if (!cp0) continue;
      for (const [k, v] of Object.entries(cp)) {
        push(`${s.id}.capabilities.${cid}.${k}`, `${s.id} ${cid} ${SUPPLIER_LABEL[k] ?? k}`, k, (cp0 as unknown as Record<string, unknown>)[k], v);
      }
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// PLAN ÖZETİ ve SONUÇ KARŞILAŞTIRMASI (ChangeSummary)
// ---------------------------------------------------------------------------

/** "SUP-02 x40 + SUP-06 x37 · 203.250 $" ; siparişsiz plan "Sipariş yok" */
export function planSummary(p: CandidatePlan | null | undefined, withCost = true): string {
  if (!p) return '-';
  if (p.lines.length === 0) return 'Sipariş yok';
  const lines = p.lines.map((l) => `${l.supplier_id} x${l.qty}`).join(' + ');
  return withCost ? `${lines} · ${usd(p.cost_usd)}` : lines;
}

export interface ResultDiff {
  plans: Array<{ component_id: string; from: string; to: string }>;
  levels: Array<{ target: string; from: number; to: number }>;
  portfolio_level: { from: number; to: number } | null;
  cost_delta: number;
  penalty_delta: number;
  objective_delta: number;
  r05: { from: boolean; to: boolean } | null;
  any: boolean;
}

/** Önceki ve yeni sonuç arasındaki farklar; ekran yalnızca gösterir */
export function diffResults(prev: DecisionResult, cur: DecisionResult): ResultDiff {
  const plans: ResultDiff['plans'] = [];
  const levels: ResultDiff['levels'] = [];
  for (const c of cur.components) {
    const p = prev.components.find((x) => x.component_id === c.component_id);
    if (!p) continue;
    const a = planSummary(p.chosen, false);
    const b = planSummary(c.chosen, false);
    if (a !== b) plans.push({ component_id: c.component_id, from: a, to: b });
  }
  const keys = new Set([...Object.keys(prev.authority.line_levels), ...Object.keys(cur.authority.line_levels)]);
  for (const k of keys) {
    const a = prev.authority.line_levels[k];
    const b = cur.authority.line_levels[k];
    if (a !== undefined && b !== undefined && a !== b) levels.push({ target: k, from: a, to: b });
  }
  const pl = prev.authority.portfolio_level !== cur.authority.portfolio_level
    ? { from: prev.authority.portfolio_level, to: cur.authority.portfolio_level } : null;
  const r05a = prev.authority.hits.some((h) => h.rule_id === 'R-05');
  const r05b = cur.authority.hits.some((h) => h.rule_id === 'R-05');
  const cost_delta = cur.portfolio.total_cost_usd - prev.portfolio.total_cost_usd;
  const penalty_delta = cur.portfolio.expected_penalty_usd - prev.portfolio.expected_penalty_usd;
  const objective_delta = cur.portfolio.objective_usd - prev.portfolio.objective_usd;
  const r05 = r05a !== r05b ? { from: r05a, to: r05b } : null;
  const any = plans.length > 0 || levels.length > 0 || pl !== null || r05 !== null || Math.abs(cost_delta) > 0.5 || Math.abs(penalty_delta) > 0.5;
  return { plans, levels, portfolio_level: pl, cost_delta, penalty_delta, objective_delta, r05, any };
}

// ---- TUE paneli ----
export interface TueRow {
  rank: number | null; // kesintideyse null
  score: TueScore;
  name: string;
  value: number | null; // seçili modeldeki endeks
  in_plan: boolean; // seçilen planın satırlarında mı
}
export interface TueView {
  component_id: string;
  model: TueModel;
  weights: TueWeights;
  rows: TueRow[];
  spearman: number | null;
  top_changed: boolean;
  top_ew: string | null;
  top_bap: string | null;
  plan_tue: number | null;
  /** Eşitlik bozucunun bu sonuçta değiştirdiği bileşenler */
  tie_changes: { component_id: string; from: string; to: string; from_summary: string; to_summary: string }[];
  tie_pct: number | null;
}

/** Seçili bileşen için TUE tablosu: seçili modele göre sıralı aktifler, sonra kesintidekiler (puansız) */
export function tueView(r: DecisionResult, d: Scenario1Data, componentId: string, model: TueModel): TueView | null {
  const i = r.components.findIndex((c) => c.component_id === componentId);
  const t = r.tue?.[i];
  if (!t || i < 0) return null;
  const cr = r.components[i];
  const key = model === 'EW' ? 'ew' : 'bap';
  const order = model === 'EW' ? t.rank_ew : t.rank_bap;
  const inPlan = new Set(cr.chosen.lines.map((l) => l.supplier_id));
  const nameOf = (id: string) => d.suppliers.find((s) => s.id === id)?.name ?? id;
  const active = order.map((id, k): TueRow => {
    const score = t.scores.find((s) => s.supplier_id === id)!;
    return { rank: k + 1, score, name: nameOf(id), value: score[key], in_plan: inPlan.has(id) };
  });
  const passive = t.scores.filter((s) => !s.active).map((score): TueRow => ({ rank: null, score, name: nameOf(score.supplier_id), value: null, in_plan: false }));
  const tb = r.portfolio.tie_break;
  const tie_changes = tb
    ? r.components.flatMap((c, k) => (tb.pure_plan_ids[k] && tb.pure_plan_ids[k] !== c.chosen.id ? [{ component_id: c.component_id, from: tb.pure_plan_ids[k], to: c.chosen.id, from_summary: planSummary(c.candidates.find((p) => p.id === tb.pure_plan_ids[k])), to_summary: planSummary(c.chosen) }] : []))
    : [];
  return {
    component_id: componentId,
    model,
    weights: tueWeights[model],
    rows: [...active, ...passive],
    spearman: t.spearman,
    top_changed: t.top_changed,
    top_ew: t.rank_ew[0] ?? null,
    top_bap: t.rank_bap[0] ?? null,
    plan_tue: planTue(cr.chosen, t, key),
    tie_changes,
    tie_pct: tb ? tb.pct : null,
  };
}

// ---- Karar kuyruğu (tek kaynak) ----
/**
 * İnsan kararı gerektiren ya da sistemin işlediği her karar:
 *  - LINE: planın her sipariş satırı (seviye = satır seviyesi, R-04 yükseltmesi dahil)
 *  - COMPONENT: satırı olmayan ama bileşen seviyesi > 0 olan bileşen kararı (ör. R-04: kritik bileşen korunamıyor, siparişsiz)
 *  - PORTFOLIO: seviyeli portföy kuralı (ör. R-05 ek bütçe talebi)
 * Durum özeti, karar kuyruğu paneli ve store.decide hep bu listeden beslenir.
 */
export interface DecisionItem {
  key: string; // satır 'CMP-105:SUP-02', bileşen 'CMP-101', portföy 'PORTFOLIO'
  kind: 'LINE' | 'COMPONENT' | 'PORTFOLIO';
  level: 0 | 1 | 2;
  plan_id: string;
  component_id: string | null;
  title: string;
  detail: string;
  rule_ids: string[];
  owner: string;
  /** Bu karar için verilmiş son Onayla / Geri al / Reddet kaydı */
  record: AuditRecord | null;
  /** Yanıt gelmediği için verilmiş son devir / bekletme kaydı (karar hâlâ açık) */
  escalation: AuditRecord | null;
}

export function decisionQueue(r: DecisionResult, audit: AuditRecord[]): DecisionItem[] {
  const recFor = (key: string, planId: string) =>
    [...audit].reverse().find((a) => (a.event === 'APPROVE' || a.event === 'OVERRIDE') && decisionKey(a.target_id, a.recommended_plan_id ?? '') === decisionKey(key, planId)) ?? null;
  const escFor = (group: string, planId: string) => [...audit].reverse().find((a) => a.event === 'ESCALATE' && a.target_id === group && a.recommended_plan_id === planId) ?? null;
  const hitsFor = (target: string) => r.authority.hits.filter((h) => h.target_id === target);
  const ownerOf = (target: string, level: number) =>
    hitsFor(target).find((h) => h.level === level)?.owner ?? r.authority.hits.find((h) => h.level === level)?.owner ?? 'Operatör';
  const items: DecisionItem[] = [];
  for (const c of r.components) {
    for (const l of c.chosen.lines) {
      const key = `${l.component_id}:${l.supplier_id}`;
      const level = (r.authority.line_levels[key] ?? 0) as 0 | 1 | 2;
      const rule_ids = [r.authority.line_rule_ids?.[key], r.authority.line_raised_by?.[key]].filter((x): x is string => !!x);
      items.push({
        key, kind: 'LINE', level, plan_id: c.chosen.id, component_id: c.component_id,
        title: `${l.component_id} ${l.supplier_id} x${l.qty}`, detail: usd(l.cost_usd), rule_ids,
        owner: ownerOf(key, level), record: recFor(key, c.chosen.id), escalation: escFor(c.component_id, c.chosen.id),
      });
    }
    const cl = (r.authority.component_levels[c.component_id] ?? 0) as 0 | 1 | 2;
    if (c.chosen.lines.length === 0 && cl > 0) {
      const hs = hitsFor(c.component_id).filter((h) => h.level !== undefined);
      items.push({
        key: c.component_id, kind: 'COMPONENT', level: cl, plan_id: c.chosen.id, component_id: c.component_id,
        title: `${c.component_id} siparişsiz`,
        detail: `beklenen ${numAuto(c.chosen.expected_stockout_days, 1)} gün tükenme`,
        rule_ids: hs.map((h) => h.rule_id), owner: ownerOf(c.component_id, cl), record: recFor(c.component_id, c.chosen.id), escalation: escFor(c.component_id, c.chosen.id),
      });
    }
  }
  const ph = r.authority.hits.filter((h) => h.scope === 'portfolio' && h.level !== undefined && h.level > 0);
  if (ph.length > 0) {
    const level = Math.max(...ph.map((h) => h.level!)) as 0 | 1 | 2;
    const p = r.portfolio;
    // portföy kararı, bütçe ve koruma bütçesi değişince yeniden açılır
    const planId = `PORTFOLIO@${p.budget_usd}/${p.protection_budget_usd ?? 'yok'}`;
    const extra = p.extra_budget_needed_usd;
    items.push({
      key: 'PORTFOLIO', kind: 'PORTFOLIO', level, plan_id: planId, component_id: null,
      title: ph.map((h) => h.label).join(', '),
      detail: extra === null || extra === undefined ? 'koruma kapasite yüzünden mümkün değil' : `+${usd(extra)}`,
      rule_ids: ph.map((h) => h.rule_id), owner: ph.find((h) => h.level === level)?.owner ?? 'Kriz Masası', record: recFor('PORTFOLIO', planId), escalation: escFor('PORTFOLIO', planId),
    });
  }
  return items;
}

// ---- Durum özeti (üst kart) ----
export interface StatusSummary {
  critical: number;
  total: number;
  /** R-05 varsa ek bütçe (koruma mümkün değilse null); yoksa 0 */
  r05: boolean;
  extra_budget_usd: number | null;
  pending: number;
  pending_by_level: { 1: number; 2: number };
  /** Bekleyen kararların listesi (sayının üzerine gelince) */
  pending_items: DecisionItem[];
  autonomous: number;
}

/** Kritik bileşen sayısı, ek bütçe ihtiyacı ve bekleyen (henüz onaylanmamış/reddedilmemiş) insan kararları: decisionQueue'dan */
export function statusSummary(r: DecisionResult, audit: AuditRecord[]): StatusSummary {
  const q = decisionQueue(r, audit);
  const pending_items = q.filter((i) => i.level > 0 && !i.record);
  const by = { 1: 0, 2: 0 } as { 1: number; 2: number };
  for (const i of pending_items) by[i.level as 1 | 2]++;
  const r05 = r.authority.hits.some((h) => h.rule_id === 'R-05');
  return {
    critical: r.components.filter((c) => c.status === 'KRITIK').length,
    total: r.components.length,
    r05,
    extra_budget_usd: r05 ? (r.portfolio.extra_budget_needed_usd ?? null) : 0,
    pending: pending_items.length,
    pending_by_level: by,
    pending_items,
    autonomous: q.filter((i) => i.kind === 'LINE' && i.level === 0).length,
  };
}

/** Senaryo seçicinin değeri: son hazır senaryo, hiç değişiklik yoksa BASE, elle değişiklik varsa boş */
export function scenarioValue(d: Scenario1Data, base: Scenario1Data, activePreset: string | null): string {
  if (activePreset) return activePreset;
  return activeChanges(d, base).length === 0 ? 'BASE' : '';
}

// ---- Tedarik ağı (SupplyNetwork2D) ----
export interface NetworkNode {
  id: string;
  name: string;
  region: string;
  route_mode: string;
  disrupted: boolean;
  /** Seçili bileşeni üretebiliyor mu */
  capable: boolean;
  lead_time_days: number;
  route_risk: number;
  /** Seçilen planda bu tedarikçiden sipariş (miktar ve satır yetki seviyesi) */
  planned: { qty: number; level: number } | null;
  /** Üzerine gelinen alternatif planda bu tedarikçiden sipariş */
  ghost: { qty: number } | null;
}

/** Seçili bileşenin tedarik ağı: tüm tedarikçiler, seçilen plan satırları ve üzerine gelinen planın satırları */
export function networkView(r: DecisionResult, d: Scenario1Data, componentId: string, hoveredPlanId: string | null): { nodes: NetworkNode[]; ghost_label: string | null } {
  const cr = r.components.find((c) => c.component_id === componentId);
  const ghostPlan =
    cr && hoveredPlanId && hoveredPlanId !== cr.chosen.id
      ? [...(cr.alternatives ?? []).map((a) => a.plan), cr.runner_up].find((p) => p?.id === hoveredPlanId) ?? null
      : null;
  const nodes = d.suppliers.map((s): NetworkNode => {
    const line = cr?.chosen.lines.find((l) => l.supplier_id === s.id);
    const gl = ghostPlan?.lines.find((l) => l.supplier_id === s.id);
    return {
      id: s.id,
      name: s.name,
      region: s.region,
      route_mode: s.route_mode,
      disrupted: s.status !== 'ACTIVE',
      capable: componentId in s.capabilities,
      lead_time_days: s.lead_time_days,
      route_risk: s.route_disruption_risk,
      planned: line ? { qty: line.qty, level: r.authority.line_levels[`${line.component_id}:${line.supplier_id}`] ?? 0 } : null,
      ghost: gl ? { qty: gl.qty } : null,
    };
  });
  return { nodes, ghost_label: ghostPlan ? planSummary(ghostPlan) : null };
}

// ---- 3B tedarik ağı (SupplyNetwork3D) ----
export interface StockColumn {
  component_id: string;
  dos_days: number;
  status: string;
  selected: boolean;
  /** 0..1: sütun yüksekliği, en uzun stok ömrüne göre */
  height_ratio: number;
}

/** 2B ağın düğümleri + depodaki 5 bileşenin stok sütunları (yükseklik = stok ömrü, renk = durum) */
export function network3dView(r: DecisionResult, d: Scenario1Data, componentId: string, hoveredPlanId: string | null) {
  const base = networkView(r, d, componentId, hoveredPlanId);
  const max = Math.max(1, ...r.components.map((c) => (Number.isFinite(c.dos_days) ? c.dos_days : 0)));
  const stocks: StockColumn[] = r.components.map((c) => {
    const dos = Number.isFinite(c.dos_days) ? c.dos_days : max;
    return { component_id: c.component_id, dos_days: dos, status: c.status, selected: c.component_id === componentId, height_ratio: Math.max(0.04, dos / max) };
  });
  return { ...base, stocks };
}
