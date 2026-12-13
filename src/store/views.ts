/**
 * GÖRÜNÜM MODELLERİ (saf fonksiyonlar)
 * Ekranların ihtiyaç duyduğu türetilmiş değerler burada, motor sonucundan okunarak hazırlanır.
 * Karar (plan, yetki, ceza) burada üretilmez; hepsi runEngine çıktısıdır.
 */
import type { AuditRecord, AuthorityLevel, CandidatePlan, ComponentResult, DecisionResult, OrderLine, ProjectionPoint, Rule, RuleCondition, RuleHit, Scenario1Data, SensitivityBar, StabilityResult, Supplier } from '../types/contract';
import { applyChange, cloneScenario, extensions, kpiDefinitions, regimes, scenario1, tueWeights } from '../engine/data';
import maritimeSeed from '../db/seed/maritime.json';
import { runEngine } from '../engine';
import { decisionQueue, activeChanges, planSummary, type DecisionItem } from '../engine/selectors';
import { FIELD_LABEL, PARAM_LABEL, days, fmtField, numAuto, pct, usd } from '../engine/format';
import { STRATEGY_LABEL } from '../ui/format';
import { effective, REGIMES, PRESETS, SCENARIOS } from './useDecisionStore';

export type Tone = 'g' | 'y' | 'r' | 'v' | 'n';
export const LEVELS: { label: string; tone: Tone }[] = [
  { label: 'Otonom', tone: 'g' }, { label: 'Yönetici', tone: 'y' }, { label: 'Kriz Masası', tone: 'r' },
];
export const STATUS: Record<string, { label: string; tone: Tone; color: string }> = {
  KRITIK: { label: 'Acil', tone: 'r', color: '#c46a58' }, UYARI: { label: 'İzle', tone: 'y', color: '#d9af69' }, NORMAL: { label: 'Yeterli', tone: 'g', color: '#396450' },
};
export const MODE: Record<string, string> = { SEA: 'Deniz yolu', AIR: 'Hava yolu', ROAD: 'Kara yolu', RAIL: 'Demir yolu', MULTIMODAL: 'Çok modlu' };
export const CRIT: Record<string, string> = { CRITICAL: 'Kritik', HIGH: 'Yüksek', MEDIUM: 'Orta', LOW: 'Düşük' };
const PALETTE = ['#c46a58', '#d9af69', '#396450', '#9ebcab', '#9396c1'];
export const colorOf = (d: Scenario1Data, id: string) => PALETTE[Math.max(0, d.components.findIndex((c) => c.id === id)) % PALETTE.length];
/** Pay grafikleri için sıralı renkler */
export const SHARE = ['#396450', '#9ebcab', '#9396c1', '#d9af69', '#c46a58', '#b8cec0'];
export const PRESET_NAME = (id: string) => SCENARIOS.find((s) => s.preset === id)?.label ?? PRESETS.find((p) => p.id === id)?.name ?? id;

export const riskPct = (r: number) => pct(r * 100, 1);
const key = (l: OrderLine) => `${l.component_id}:${l.supplier_id}`;
export const lineKey = key;

/** Motoru bir kez çalıştırıp aynı girdi için sonucu saklar (karşılaştırma ekranları) */
const memo = new Map<string, DecisionResult>();
export function evaluate(d: Scenario1Data, regime = 'normal'): DecisionResult {
  const k = `${regime}|${JSON.stringify(d)}`;
  let r = memo.get(k);
  if (!r) {
    r = runEngine(effective(d, regime));
    if (memo.size > 60) memo.clear();
    memo.set(k, r);
  }
  return r;
}
/** Yarışma paketinin değişmemiş verisiyle başlangıç planı */
export const baseline = () => evaluate(scenario1);

// ---------------------------------------------------------------- özet
export interface Overview {
  delayDays: number; eventId: string; componentCount: number; criticalStock: number; supplierCount: number; activeSuppliers: Supplier[]; disrupted: Supplier[];
  budget: number; total: number; usedPct: number; remaining: number; penalty: number; objective: number; costShare: number; penaltyShare: number;
  protection: number | null; gap: number | null; protected: boolean; enforced: boolean; horizon: number; noSupplier: boolean; overspend: boolean;
  orderedComponents: number; uncovered: ComponentResult[];
}
export function overview(r: DecisionResult, d: Scenario1Data): Overview {
  const p = r.portfolio;
  const act = d.suppliers.filter((s) => s.status === 'ACTIVE');
  const crit = new Set(d.components.filter((c) => c.criticality_level === 'CRITICAL').map((c) => c.id));
  const lim = r.authority.effective_params?.critical_max_expected_stockout_days ?? Infinity;
  return {
    delayDays: d.disruption_event.expected_delay_days, eventId: d.disruption_event.event_id, componentCount: r.components.length,
    criticalStock: r.components.filter((c) => c.status === 'KRITIK').length, supplierCount: d.suppliers.length, activeSuppliers: act, disrupted: d.suppliers.filter((s) => s.status !== 'ACTIVE'),
    budget: p.budget_usd, total: p.total_cost_usd, usedPct: p.budget_usd > 0 ? (100 * p.total_cost_usd) / p.budget_usd : 0, remaining: p.budget_usd - p.total_cost_usd,
    penalty: p.expected_penalty_usd, objective: p.objective_usd,
    costShare: p.objective_usd > 0 ? (100 * p.total_cost_usd) / p.objective_usd : 0, penaltyShare: p.objective_usd > 0 ? (100 * p.expected_penalty_usd) / p.objective_usd : 0,
    protection: p.protection_budget_usd ?? null, gap: p.extra_budget_needed_usd === undefined ? null : p.extra_budget_needed_usd, protected: p.critical_protected, enforced: !!p.protection_enforced,
    horizon: Math.max(0, ...r.components.map((c) => c.chart?.planning_horizon_days ?? 0)), noSupplier: act.length === 0, overspend: p.total_cost_usd > p.budget_usd,
    orderedComponents: r.components.filter((c) => c.chosen.lines.length > 0).length,
    uncovered: r.components.filter((c) => crit.has(c.component_id) && c.chosen.expected_stockout_days >= lim).sort((a, b) => b.chosen.expected_stockout_days - a.chosen.expected_stockout_days),
  };
}

export interface StockRow { id: string; name: string; stock: number; daily: number; dos: number; status: string; criticality: string; result: ComponentResult }
export function stockRows(r: DecisionResult, d: Scenario1Data): StockRow[] {
  return r.components.map((c) => {
    const x = d.components.find((k) => k.id === c.component_id)!;
    return { id: x.id, name: x.name, stock: x.current_stock, daily: x.daily_consumption, dos: c.dos_days, status: c.status, criticality: x.criticality_level, result: c };
  });
}

/** Siparişsiz bileşenin nedeni: motorun seçimi belirleyen kısıtlarından okunur. Siparişi olan satırda null */
export interface NoOrder { kind: 'NOT_NEEDED' | 'BUDGET' | 'NO_SOURCE' | 'COST'; label: string; title: string; tone: Tone }
export function noOrder(c: ComponentResult): NoOrder | null {
  if (c.chosen.lines.length > 0) return null;
  if (c.chosen.expected_stockout_days < 0.05) return { kind: 'NOT_NEEDED', label: 'Gerek yok', title: 'Sipariş gerekmiyor.', tone: 'g' };
  if (!c.candidates.some((p) => p.lines.length > 0)) return { kind: 'NO_SOURCE', label: 'Kaynak yok', title: 'Aktif kaynak yok, sipariş verilemiyor.', tone: 'y' };
  if (c.binding_constraints?.some((k) => k === 'BUDGET' || k === 'PROTECTION')) return { kind: 'BUDGET', label: 'Bütçe yetmedi', title: 'Bütçe yetmedi, sipariş yok.', tone: 'y' };
  return { kind: 'COST', label: 'Sipariş pahalı', title: 'Sipariş vermek beklenen cezadan pahalı.', tone: 'y' };
}

export interface PlanRow { noOrder: NoOrder | null; id: string; source: string; qty: number; cost: number; level: AuthorityLevel; lines: OrderLine[]; rules: string[]; split: boolean; pending: boolean; items: DecisionItem[] }
/** Bileşen başına plan satırı; yetki = bileşenin en yüksek satır seviyesi ya da bileşen kuralı */
export function planRows(r: DecisionResult, audit: AuditRecord[] = []): PlanRow[] {
  const q = decisionQueue(r, audit);
  return r.components.map((c) => {
    const items = q.filter((i) => i.component_id === c.component_id);
    const levels = c.chosen.lines.map((l) => r.authority.line_levels[key(l)] ?? 0);
    const level = Math.max(r.authority.component_levels[c.component_id] ?? 0, ...levels) as AuthorityLevel;
    const lines = c.chosen.lines;
    const flags = r.authority.hits.filter((h) => lines.some((l) => key(l) === h.target_id) || h.target_id === c.component_id).map((h) => h.rule_id);
    return {
      id: c.component_id, noOrder: noOrder(c), lines, level, items, split: lines.length > 1, qty: lines.reduce((s, l) => s + l.qty, 0), cost: c.chosen.cost_usd,
      source: lines.length === 0 ? 'Sipariş yok' : lines.length === 1 ? lines[0].supplier_id : `${lines.length} kaynak`,
      rules: [...new Set(flags)].sort(), pending: items.some((i) => i.level > 0 && !i.record),
    };
  });
}
/** Onaya konu olmayan siparişsiz satır: motor seviyesi 0'dır ama ortada otonom bir karar yoktur */
export const undecided = (r: PlanRow) => r.noOrder !== null && r.level === 0;
/** Yetki grupları; siparişsiz kalan ve onaya düşmeyen bileşen varsa dördüncü grup eklenir */
export const levelGroups = (rows: PlanRow[]) => {
  const none = rows.filter(undecided).map((r) => r.id);
  return [
    ...LEVELS.map((l, i) => ({ ...l, level: i, ids: rows.filter((r) => r.level === i && !undecided(r)).map((r) => r.id) })),
    ...(none.length ? [{ label: 'Sipariş yok', tone: 'n' as Tone, level: 3, ids: none }] : []),
  ];
};
/** Bileşenin karar durumu: kayıt yoksa bekliyor/otonom */
export function rowState(row: PlanRow): { label: string; tone: Tone } {
  if (row.items.some((i) => i.record?.event === 'OVERRIDE')) return { label: row.level === 0 || row.items.some((i) => i.record?.no_response === 'APPLY') ? 'Geri alındı' : 'Değişiklik istendi', tone: 'v' };
  const esc = row.items[0]?.escalation?.no_response;
  if (row.pending) return esc ? { label: ESC_STATE[esc], tone: esc === 'CRISIS' ? 'r' : 'v' } : { label: 'Bekliyor', tone: 'n' };
  if (row.items.some((i) => i.record?.no_response === 'APPLY')) return { label: 'Sistem uyguladı', tone: 'v' };
  if (row.items.some((i) => i.record?.event === 'APPROVE')) return { label: 'Onaylandı', tone: 'g' };
  if (row.noOrder && undecided(row)) return { label: row.noOrder.label, tone: row.noOrder.tone };
  return row.level === 0 ? { label: 'Otonom uygun', tone: 'g' } : { label: 'Kayıt yok', tone: 'n' };
}

// ---------------------------------------------------------------- uyarılar
export interface Alert { id: string; title: string; detail: string; tone: Tone; rule: string; to: string; kind: 'stock' | 'budget' | 'split' | 'near' | 'plan' }
export function alerts(r: DecisionResult, d: Scenario1Data): Alert[] {
  const o = overview(r, d);
  const out: Alert[] = [];
  if (o.noSupplier) out.push({ id: 'noplan', title: 'Uygun plan bulunamadı', detail: 'Bütün tedarikçiler kesintide.', tone: 'r', rule: 'R-05', to: '/durum/plan-yok', kind: 'plan' });
  for (const c of o.uncovered) {
    out.push({ id: `so|${c.component_id}|${c.chosen.expected_stockout_days}`, title: `${c.component_id} koruma dışında`, detail: `Beklenen stoksuz süre ${days(c.chosen.expected_stockout_days, 1)}.`, tone: 'r', rule: 'R-04', to: `/stok/${c.component_id}`, kind: 'stock' });
  }
  if (r.authority.hits.some((h) => h.rule_id === 'R-05')) {
    out.push({ id: `bg|${o.gap}`, title: o.gap === null ? 'Kritik koruma mümkün değil' : 'Ek bütçe gerekiyor', detail: o.gap === null ? 'Kapasite kritik bileşenleri korumaya yetmiyor.' : `Koruma için ${usd(o.gap)} açık var.`, tone: 'y', rule: 'R-05', to: '/onay/ek-butce', kind: 'budget' });
  }
  for (const h of r.authority.hits.filter((x) => x.flag === 'NOTIFY_MANAGER')) {
    const c = r.components.find((x) => x.component_id === h.target_id)!;
    out.push({ id: `bd|${h.target_id}|${c.chosen.expected_stockout_days}`, title: `Yöneticiye bildirim: ${h.target_id}`, detail: `Beklenen stoksuz süre ${days(c.chosen.expected_stockout_days, 1)}.`, tone: 'y', rule: h.rule_id, to: `/stok/${h.target_id}`, kind: 'stock' });
  }
  for (const h of r.authority.hits.filter((x) => x.flag === 'SPLIT_TOTAL')) {
    const c = r.components.find((x) => x.component_id === h.target_id)!;
    out.push({ id: `tt|${h.target_id}|${h.rule_id}|${c.chosen.cost_usd}`, title: `${h.target_id}: yetki toplam tutara göre yükseldi`, detail: `${c.chosen.lines.length} satırın toplamı ${usd(c.chosen.cost_usd)}.`, tone: LEVELS[h.level ?? 0].tone, rule: h.rule_id, to: `/onay/${h.target_id}`, kind: 'split' });
  }
  for (const c of r.components) {
    if (c.chosen.lines.length > 1) out.push({ id: `sp|${c.chosen.id}|${c.chosen.cost_usd}`, title: 'Sipariş bölündü', detail: `${c.component_id} için ${c.chosen.lines.length} tedarikçi seçildi.`, tone: 'g', rule: 'R-06', to: `/karar/${c.component_id}/bolunmus`, kind: 'split' });
  }
  for (const h of r.authority.hits.filter((x) => x.rule_id === 'R-07')) {
    out.push({ id: `nr|${h.target_id}`, title: 'Eşik sınırında', detail: `${h.target_id.replace(':', ' · ')} onay eşiğine çok yakın.`, tone: 'y', rule: 'R-07', to: `/karar/${h.target_id.split(':')[0]}/gerekce`, kind: 'near' });
  }
  return out;
}

// ---------------------------------------------------------------- stok grafiği
export interface Series { id: string; label: string; color: string; points: ProjectionPoint[]; dash?: boolean; fill?: boolean }
export function stockSeries(r: DecisionResult, d: Scenario1Data, ids: string[], horizon: number): Series[] {
  return ids.flatMap((id, i) => {
    const c = r.components.find((x) => x.component_id === id);
    return c ? [{ id, label: id, color: colorOf(d, id), points: drawn(c.chart?.chosen ?? c.projection_chosen, d.components.find((x) => x.id === id)?.daily_consumption ?? 0, horizon), fill: i === 0 }] : [];
  });
}
/**
 * Çizim noktaları: motor stoğu adım sonunda verir. Teslimat, geldiği günde dikey sıçrama olarak,
 * tükenme anı da adım içinde tam yerinde gösterilir (yeni değer üretilmez, motor adımları açılır).
 */
export function drawn(points: ProjectionPoint[], daily: number, horizon: number): ProjectionPoint[] {
  const p = cut(points, horizon);
  const out: ProjectionPoint[] = p.length ? [p[0]] : [];
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1]; const b = p[i];
    const use = daily * (b.day - a.day);
    if (b.stock > a.stock + 1e-9) out.push({ day: a.day, stock: b.stock + use });
    else if (b.stock === 0 && a.stock > 0 && daily > 0 && a.stock < use) out.push({ day: a.day + a.stock / daily, stock: 0 });
    out.push(b);
  }
  return out;
}
export const cut = (p: ProjectionPoint[], h: number) => p.filter((x) => x.day <= h + 1e-9);
export const planPoints = (c: ComponentResult, planId: string) => (planId === c.chosen.id ? c.chart?.chosen : c.chart?.plans[planId]);
/** Grafikte üç öncelikli bileşen: stoğu en önce bitecek olanlar */
export function focusIds(r: DecisionResult): string[] {
  const s = [...r.components].sort((a, b) => a.dos_days - b.dos_days || b.chosen.cost_usd - a.chosen.cost_usd);
  return s.slice(0, 3).map((c) => c.component_id).sort();
}

// ---------------------------------------------------------------- zaman çizelgesi (kriz detayı)
export interface TimelineItem { day: number; title: string; detail: string; tone: Tone; icon: 'anchor' | 'out' | 'truck' | 'open' | 'end' }
export function timeline(r: DecisionResult, d: Scenario1Data): TimelineItem[] {
  const o = overview(r, d);
  const out: TimelineItem[] = [{ day: 0, title: 'Liman geçişi durdu', detail: `${o.disrupted.map((s) => s.id).join(' ve ') || 'Hiçbir kaynak'} devre dışı.`, tone: 'r', icon: 'anchor' }];
  const first = [...r.components].filter((c) => c.stockout_day !== null).sort((a, b) => a.stockout_day! - b.stockout_day!)[0];
  if (first) {
    const x = d.components.find((c) => c.id === first.component_id)!;
    out.push({ day: first.stockout_day!, title: `Siparişsiz ilk tükenme: ${first.component_id}`, detail: `${numAuto(x.current_stock)} adet stok ${days(first.dos_days, 1)} yetiyor.`, tone: 'y', icon: 'out' });
  }
  const lead = r.components.flatMap((c) => c.chosen.lines).sort((a, b) => a.lead_time_days - b.lead_time_days)[0];
  if (lead) out.push({ day: lead.lead_time_days, title: 'İlk acil teslimat', detail: `${lead.component_id} için ${lead.supplier_id}, ${numAuto(lead.qty)} adet.`, tone: 'g', icon: 'truck' });
  out.push({ day: o.delayDays, title: 'Tahmini açılış', detail: 'Limanın yeniden açılması bekleniyor.', tone: 'g', icon: 'open' });
  out.push({ day: o.horizon, title: 'Planlama ufku sonu', detail: 'Beklenen ceza bu güne kadar hesaplanır.', tone: 'g', icon: 'end' });
  return out.sort((a, b) => a.day - b.day);
}

// ---------------------------------------------------------------- tedarikçi
export interface SupplierRow { s: Supplier; active: boolean; delayed: number; tue: number | null; orders: { line: OrderLine; level: AuthorityLevel }[]; components: string[] }
export const delayedLead = (lead: number) => lead * extensions.risk_model.delay_multiplier;
/** TÜE bileşen bazında hesaplanır; tedarikçi satırında üretebildiği bileşenlerin eşit ağırlıklı ortalaması gösterilir */
export function supplierRows(r: DecisionResult, d: Scenario1Data, model: 'EW' | 'BAP' = 'EW'): SupplierRow[] {
  return d.suppliers.map((s) => {
    const vals = (r.tue ?? []).flatMap((t) => t.scores.filter((x) => x.supplier_id === s.id).map((x) => (model === 'EW' ? x.ew : x.bap))).filter((x): x is number => x !== null);
    return {
      s, active: s.status === 'ACTIVE', delayed: delayedLead(s.lead_time_days), tue: vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null,
      orders: r.components.flatMap((c) => c.chosen.lines.filter((l) => l.supplier_id === s.id).map((line) => ({ line, level: (r.authority.line_levels[key(line)] ?? 0) as AuthorityLevel }))),
      components: Object.keys(s.capabilities),
    };
  });
}
export const rankByTue = (rows: SupplierRow[]) => rows.filter((x) => x.tue !== null).sort((a, b) => b.tue! - a.tue!);
export const DIM_LABEL: Record<string, string> = { cost: 'Maliyet avantajı', time: 'Teslim hızı', risk: 'Güvenilirlik', capacity: 'Kapasite' };
export function supplierDims(r: DecisionResult, id: string): { key: string; label: string; value: number }[] {
  const dims = (r.tue ?? []).flatMap((t) => t.scores.filter((s) => s.supplier_id === id && s.dims).map((s) => s.dims!));
  if (!dims.length) return [];
  return (['time', 'cost', 'risk', 'capacity'] as const).map((k) => ({ key: k, label: DIM_LABEL[k], value: (100 * dims.reduce((a, x) => a + x[k], 0)) / dims.length }));
}
export const supplierCapacity = (s: Supplier, cid: string) => s.capabilities[cid]?.max_capacity ?? 0;

/** Bileşeni üretebilen her kaynak için gereken miktarın tek başına maliyeti (aday rotalar) */
export interface RouteOption { s: Supplier; qty: number; need: number; cost: number; covers: boolean; active: boolean; inPlan: number; unit: number }
export function routeOptions(r: DecisionResult, d: Scenario1Data, cid: string): { need: number; options: RouteOption[]; fastest: RouteOption | null; cheapest: RouteOption | null } {
  const c = r.components.find((x) => x.component_id === cid)!;
  const need = c.chosen.lines.reduce((a, l) => a + l.qty, 0) || c.need_bridge;
  const options = d.suppliers.filter((s) => s.capabilities[cid]).map((s): RouteOption => {
    const cap = s.capabilities[cid];
    const qty = Math.min(need, cap.max_capacity);
    return { s, qty, need, unit: cap.unit_cost, cost: qty > 0 ? qty * cap.unit_cost + s.fixed_shipping_cost_usd : 0, covers: cap.max_capacity >= need, active: s.status === 'ACTIVE', inPlan: c.chosen.lines.find((l) => l.supplier_id === s.id)?.qty ?? 0 };
  }).sort((a, b) => Number(b.active) - Number(a.active) || a.s.lead_time_days - b.s.lead_time_days);
  const full = options.filter((o) => o.active && o.covers);
  return { need, options, fastest: full[0] ?? null, cheapest: [...full].sort((a, b) => a.cost - b.cost)[0] ?? null };
}

// ---------------------------------------------------------------- kurallar ve yetki ağacı
const OP: Record<string, string> = { '<=': '≤', '<': '<', '>=': '≥', '>': '>', '==': '=', '!=': '≠' };
const capFirst = (t: string) => t.charAt(0).toLocaleUpperCase('tr-TR') + t.slice(1);
function condText(c: RuleCondition, params: Record<string, number>): string {
  if (c.field === 'line.split_reason') return 'Sipariş bölünmüş';
  if (c.field === 'portfolio.critical_protected') return 'Koruma bütçeyi aşıyor veya mümkün değil';
  if (c.field === 'component.criticality') return c.value === 'CRITICAL' ? 'Kritik bileşen' : `Önemi ${fmtField(c.field, c.value)} bileşen`;
  if (c.field === 'component.line_count') return 'Sipariş bölünmüş';
  const v = c.param !== undefined ? params[c.param] : c.value;
  const risk = c.field === 'line.route_risk' && typeof v === 'number';
  return `${FIELD_LABEL[c.field] ?? c.field} ${OP[c.op]} ${risk ? riskPct(v as number) : fmtField(c.param ?? c.field, v)}`;
}
export function ruleText(r: Rule, params: Record<string, number>): string {
  if (r.result.flag === 'THRESHOLD_PROXIMITY') return `Tutar veya risk bir onay eşiğine ${pct(params.threshold_proximity_percent ?? NaN, 0)} payından yakın`;
  const all = (r.when.all ?? []).map((c) => condText(c, params)).join(', ');
  const any = (r.when.any ?? []).map((c) => condText(c, params)).join(' veya ');
  return capFirst([all, any].filter(Boolean).join(' ve ') || 'Koşulsuz');
}
export const SCOPE_LABEL: Record<string, string> = { line: 'Satır', component: 'Bileşen', portfolio: 'Plan' };
export const shortResult = (r: Rule) => (r.result.level !== undefined && r.scope !== 'portfolio' ? LEVELS[r.result.level].label : r.result.flag === 'BUDGET_REQUEST' ? 'Ek bütçe' : r.result.flag === 'SPLIT_LOG' ? 'Gerekçe kaydı' : r.result.flag === 'NOTIFY_MANAGER' ? 'Bildirim' : 'Uyarı');

export interface Check { key: string; icon: 'time' | 'risk' | 'price' | 'cost'; ok: boolean; title: string; detail: string }
/** Satırın otonom koşulları: değer, eşik ve sonuç. Seviye motorun verdiğidir, burada yalnızca gerekçe gösterilir. */
export function lineChecks(r: DecisionResult, l: OrderLine): Check[] {
  const p = r.authority.effective_params ?? {};
  const dos = r.components.find((c) => c.component_id === l.component_id)?.dos_days ?? NaN;
  const c = (k: string) => p[k] ?? NaN;
  const riskOk = l.route_risk <= c('max_acceptable_risk_for_auto');
  const devOk = l.price_deviation_pct <= c('max_budget_overrun_percent_for_auto') + 1e-9;
  const costOk = l.cost_usd <= c('auto_approve_budget_limit');
  const time = l.lead_time_days <= dos;
  return [
    { key: 'time', icon: 'time', ok: time, title: `${days(l.lead_time_days)} içinde teslim`, detail: `${days(dos, 1)} stok ömründen ${time ? 'önce' : 'sonra'} geliyor.` },
    { key: 'risk', icon: 'risk', ok: riskOk, title: `${riskPct(l.route_risk)} gecikme riski`, detail: `${riskPct(c('max_acceptable_risk_for_auto'))} otonom risk sınırının ${riskOk ? 'içinde' : 'üzerinde'}.` },
    { key: 'price', icon: 'price', ok: devOk, title: `${pct(l.price_deviation_pct, 1)} fiyat sapması`, detail: `${pct(c('max_budget_overrun_percent_for_auto'), 1)} sapma sınırını ${devOk ? 'aşmıyor' : 'aşıyor'}.` },
    { key: 'cost', icon: 'cost', ok: costOk, title: `${usd(l.cost_usd)} sipariş tutarı`, detail: `${usd(c('auto_approve_budget_limit'))} otonomi limitinin ${costOk ? 'içinde' : 'üzerinde'}.` },
  ];
}

export interface AuthorityPath { target: string; title: string; line: OrderLine | null; rule: string | null; base: AuthorityLevel; final: AuthorityLevel; raisedBy: string | null; hits: RuleHit[] }
export function authorityPaths(r: DecisionResult): AuthorityPath[] {
  const a = r.authority;
  const port = a.hits.filter((h) => h.scope === 'portfolio');
  return r.components.flatMap((c): AuthorityPath[] => {
    const ch = a.hits.filter((h) => h.target_id === c.component_id);
    if (c.chosen.lines.length === 0) {
      const lv = (a.component_levels[c.component_id] ?? 0) as AuthorityLevel;
      return [{ target: c.component_id, title: `${c.component_id} · sipariş yok`, line: null, rule: null, base: 0, final: lv, raisedBy: ch.find((h) => h.level !== undefined)?.rule_id ?? null, hits: [...ch, ...port] }];
    }
    return c.chosen.lines.map((l) => {
      const k = key(l);
      return { target: k, title: `${l.component_id} · ${l.supplier_id}`, line: l, rule: a.line_rule_ids?.[k] ?? null, base: (a.line_base_levels?.[k] ?? a.line_levels[k] ?? 0) as AuthorityLevel, final: (a.line_levels[k] ?? 0) as AuthorityLevel, raisedBy: a.line_raised_by?.[k] ?? null, hits: [...a.hits.filter((h) => h.target_id === k), ...ch, ...port] };
    });
  });
}

// ---------------------------------------------------------------- seçim gerekçesi
const planObj = (p: CandidatePlan) => p.cost_usd + p.expected_penalty_usd;
export const planTitle = (p: CandidatePlan) => (p.strategy === 'NONE' ? 'Sipariş yok' : STRATEGY_LABEL[p.strategy]);
const signed = (x: number, f: (v: number) => string) => (Math.abs(x) < 1e-9 ? f(0) : `${x > 0 ? '+' : '−'}${f(Math.abs(x))}`);
export { signed };
export interface ChoiceView { chosen: CandidatePlan; other: CandidatePlan | null; rows: { label: string; a: string; b: string; diff: string }[]; reasons: string[]; delta: number | null }
export function choiceView(r: DecisionResult, cid: string): ChoiceView {
  const c = r.components.find((x) => x.component_id === cid)!;
  const p = c.chosen;
  const o = c.runner_up ?? null;
  const row = (label: string, f: (x: CandidatePlan) => number, fmt: (v: number) => string) => (o ? [{ label, a: fmt(f(p)), b: fmt(f(o)), diff: signed(f(o) - f(p), fmt) }] : []);
  const reasons = (c.binding_constraints ?? []).map((k) => {
    if (k === 'BUDGET' && c.blocked_better) {
      const need = r.portfolio.total_cost_usd - p.cost_usd + c.blocked_better.cost_usd - r.portfolio.budget_usd;
      return `Bütçe: daha iyi plan (${planSummary(c.blocked_better)}) bütçeyi ${usd(need)} aşıyor.`;
    }
    if (k === 'BUDGET') return 'Bütçe seçimi sınırlıyor.';
    if (k === 'PROTECTION') return 'Kritik koruma: bütçe yettiği için kritik bileşenleri koruyan plan zorunlu.';
    return c.chosen.lines.some((l) => l.split_reason === 'CAPACITY') ? 'Kapasite: tek kaynak yetmediği için sipariş bölündü (R-06).' : 'Kapasite: bazı stratejiler ihtiyacı karşılayamıyor.';
  });
  return {
    chosen: p, other: o, reasons, delta: o ? planObj(o) - planObj(p) : null,
    rows: [
      ...row('Maliyet', (x) => x.cost_usd, usd), ...row('Stoksuz süre', (x) => x.expected_stockout_days, (v) => days(v, 2)),
      ...row('Beklenen ceza', (x) => x.expected_penalty_usd, usd), ...row('En yüksek risk', (x) => x.max_route_risk * 100, (v) => pct(v, 1)), ...row('Toplam yük', planObj, usd),
    ],
  };
}

/** Müdahale: bu bileşenin cezayı en çok düşüren adayı (bütçe dışı olabilir) */
export interface Intervention { plan: CandidatePlan | null; avoided: number; noOrder: CandidatePlan | null; points: ProjectionPoint[]; inBudget: boolean; over: number; isChosen: boolean }
export function intervention(r: DecisionResult, cid: string, daily = 0): Intervention {
  const c = r.components.find((x) => x.component_id === cid)!;
  const noOrder = c.candidates.find((p) => p.strategy === 'NONE') ?? null;
  const plans = [...(c.alternatives ?? []).map((a) => a.plan), c.runner_up ?? null].filter((p): p is CandidatePlan => !!p && p.lines.length > 0 && !!planPoints(c, p.id));
  const best = c.chosen.lines.length > 0 ? c.chosen : [...plans].sort((a, b) => planObj(a) - planObj(b))[0] ?? null;
  const over = best ? Math.max(0, r.portfolio.total_cost_usd - c.chosen.cost_usd + best.cost_usd - r.portfolio.budget_usd) : 0;
  return {
    plan: best, noOrder, avoided: best && noOrder ? noOrder.expected_stockout_days - best.expected_stockout_days : 0,
    points: best ? drawn(planPoints(c, best.id) ?? [], daily, c.chart?.planning_horizon_days ?? Infinity) : [], inBudget: over <= 1e-6, over, isChosen: !!best && best.id === c.chosen.id,
  };
}

// ---------------------------------------------------------------- bütçe eğrisi
export interface BudgetPoint { budget: number; penalty: number; gap: number | null; total: number; kind: string; protected: boolean }
export function budgetPoints(r: DecisionResult): BudgetPoint[] {
  const prot = r.portfolio.protection_budget_usd;
  return [...r.budget_curve].sort((a, b) => a.budget_usd - b.budget_usd).map((p) => ({
    budget: p.budget_usd, penalty: p.expected_penalty_usd, total: p.total_cost_usd ?? 0, kind: p.kind ?? 'STEP', protected: p.critical_protected,
    gap: prot === null || prot === undefined ? null : Math.max(0, prot - p.budget_usd),
  }));
}
/** Varsayılan bütçe testi: korumayı sağlayan ilk ek bütçe adımı */
export const suggestedBudget = (pts: BudgetPoint[]) => pts.find((p) => p.protected && p.kind === 'STEP') ?? pts.find((p) => p.protected) ?? pts[pts.length - 1];

/** Ek bütçe seçenekleri: R-05'in istediği asgari koruma ve bütçe eğrisinde toplam yükü en düşük olan korumalı plan (tutarı kadar bütçe) */
export interface BudgetOption { id: 'asgari' | 'enuygun'; label: string; target: number; extra: number; total: number; penalty: number }
export function budgetOptions(r: DecisionResult): BudgetOption[] {
  const { budget_usd: b, protection_budget_usd: prot } = r.portfolio;
  if (prot === null || prot === undefined || prot <= b) return [];
  const pts = budgetPoints(r).filter((p) => p.protected);
  const min = pts.find((p) => p.budget === prot);
  if (!min) return [];
  const best = pts.reduce((a, p) => (p.total + p.penalty < a.total + a.penalty - 1e-6 ? p : a), min);
  const opt = (id: BudgetOption['id'], label: string, target: number, p: BudgetPoint): BudgetOption => ({ id, label, target, extra: target - b, total: p.total, penalty: p.penalty });
  return [opt('asgari', 'Asgari koruma', prot, min), ...(best !== min && best.total > prot ? [opt('enuygun', 'En düşük toplam yük', best.total, best)] : [])];
}

// ---------------------------------------------------------------- grafik verileri
/** Sipariş ve ceza her grafikte aynı renktedir */
export const LOAD = { cost: { label: 'Sipariş maliyeti', color: '#396450', dark: true }, penalty: { label: 'Beklenen ceza', color: '#d9af69' } };
export const loadParts = (cost: number, penalty: number) => [{ ...LOAD.cost, value: cost }, { ...LOAD.penalty, value: penalty }];
export interface LoadRow { id: string; label: string; cost: number; penalty: number }
const noOrderOf = (c: ComponentResult) => c.candidates.find((p) => p.strategy === 'NONE');
/** Hiç sipariş verilmezse, güncel planla ve en uygun ek bütçeyle toplam yük */
export function loadRows(r: DecisionResult): LoadRow[] {
  const p = r.portfolio;
  const out: LoadRow[] = [
    { id: 'none', label: 'Sipariş verilmezse', cost: 0, penalty: r.components.reduce((a, c) => a + (noOrderOf(c)?.expected_penalty_usd ?? 0), 0) },
    { id: 'plan', label: 'Güncel plan', cost: p.total_cost_usd, penalty: p.expected_penalty_usd },
  ];
  const best = budgetOptions(r).slice(-1)[0];
  if (best) out.push({ id: 'prot', label: `+${usd(best.extra)} bütçe`, cost: best.total, penalty: best.penalty });
  return out;
}
/** Bileşen başına beklenen stoksuz süre: siparişsiz ve güncel planla */
export const stockoutRows = (r: DecisionResult) => r.components.map((c) => ({ id: c.component_id, label: c.component_id, a: noOrderOf(c)?.expected_stockout_days ?? c.chosen.expected_stockout_days, b: c.chosen.expected_stockout_days, to: `/stok/${c.component_id}` }));
export interface AuthorityPoint { id: string; label: string; cost: number; risk: number; deviation: number; level: AuthorityLevel; rule: string | null; to: string }
export interface AuthorityLimits { autoCost: number; autoRisk: number; managerCost: number; managerRisk: number }
export function authorityMap(r: DecisionResult): { points: AuthorityPoint[]; limits: AuthorityLimits } {
  const p = r.authority.effective_params ?? {};
  return {
    points: authorityPaths(r).flatMap((x) => (x.line ? [{ id: x.target, label: x.title, cost: x.line.cost_usd, risk: x.line.route_risk, deviation: x.line.price_deviation_pct, level: x.final, rule: x.raisedBy ?? x.rule, to: `/karar/${x.line.component_id}/gerekce?satir=${x.line.supplier_id}` }] : [])),
    limits: { autoCost: p.auto_approve_budget_limit ?? 0, autoRisk: p.max_acceptable_risk_for_auto ?? 0, managerCost: p.manager_approve_budget_limit ?? 0, managerRisk: p.crisis_risk_threshold ?? 1 },
  };
}

// ---------------------------------------------------------------- duyarlılık, kararlılık, rejim
export interface TornadoRow { param: string; label: string; low: number; high: number; lowUsd: number; highUsd: number; plan: boolean; auth: boolean }
export function tornadoRows(bars: SensitivityBar[], pctv: number): TornadoRow[] {
  return bars.map((b) => {
    const base = b.kpi_base || 1;
    const at = (p: number) => b.shocks?.find((s) => s.pct === p);
    const lo = at(-pctv); const hi = at(pctv);
    return { param: b.param, label: b.label, low: (100 * ((lo?.objective ?? base) - base)) / base, high: (100 * ((hi?.objective ?? base) - base)) / base, lowUsd: lo?.objective ?? base, highUsd: hi?.objective ?? base, plan: !!(lo?.plan_changed || hi?.plan_changed), auth: !!(lo?.authority_changed || hi?.authority_changed) };
  }).sort((a, b) => Math.max(Math.abs(b.low), Math.abs(b.high)) - Math.max(Math.abs(a.low), Math.abs(a.high)));
}
export const runsOf = (s: StabilityResult, p: number) => Math.round((s.runs * p) / 100);

export interface RegimeView { id: string; label: string; draft: boolean; rationale: string; result: DecisionResult; total: number; penalty: number; objective: number; maxRisk: number; level: AuthorityLevel; plan: string; changes: number; active: boolean }
export function regimeViews(d: Scenario1Data, cid: string, current: string): RegimeView[] {
  const base = evaluate(d, 'normal');
  return REGIMES.map((g) => {
    const r = evaluate(d, g.id);
    const row = planRows(r).find((x) => x.id === cid)!;
    const eff = effective(d, g.id);
    return {
      id: g.id, label: g.label, draft: !!g._taslak, rationale: g.rationale, result: r, total: r.portfolio.total_cost_usd, penalty: r.portfolio.expected_penalty_usd, objective: r.portfolio.objective_usd,
      maxRisk: Math.max(0, ...eff.suppliers.filter((s) => s.status === 'ACTIVE' && s.capabilities[cid]).map((s) => s.route_disruption_risk)), level: row.level,
      plan: planSummary(r.components.find((c) => c.component_id === cid)!.chosen, false),
      changes: r.components.filter((c) => planSummary(c.chosen) !== planSummary(base.components.find((x) => x.component_id === c.component_id)!.chosen)).length, active: g.id === current,
    };
  });
}

// ---------------------------------------------------------------- senaryolar
export interface ScenarioRef { id: string; name: string; code: string; data: Scenario1Data; regime: string; kind: 'live' | 'base' | 'preset' | 'saved'; note: string }
export function presetData(id: string): Scenario1Data {
  const d = cloneScenario();
  const p = PRESETS.find((x) => x.id === id);
  if (p) for (const [k, v] of Object.entries(p.changes)) applyChange(d, k, v);
  return d;
}
export function scenarioRefs(live: Scenario1Data, regime: string, saved: { id: string; name: string; data: Scenario1Data; regime: string }[]): ScenarioRef[] {
  return [
    { id: 'base', name: 'Başlangıç', code: 'Senaryo 01', data: scenario1, regime: 'normal', kind: 'base', note: 'Yarışma paketindeki veri' },
    { id: 'live', name: 'Güncel ayarlar', code: 'What-If', data: live, regime, kind: 'live', note: 'Simülasyondaki son değerler' },
    ...PRESETS.map((p): ScenarioRef => ({ id: p.id, name: PRESET_NAME(p.id), code: SCENARIOS.find((s) => s.preset === p.id)?.code ?? p.id, data: presetData(p.id), regime: 'normal', kind: 'preset', note: p.name })),
    ...saved.map((s): ScenarioRef => ({ id: s.id, name: s.name, code: 'Kayıtlı', data: s.data, regime: s.regime, kind: 'saved', note: 'Bu tarayıcıda saklanıyor' })),
  ];
}
export interface CompareRow { label: string; a: string; b: string; changed: boolean; la?: AuthorityLevel; lb?: AuthorityLevel }
export function compareResults(a: ScenarioRef, b: ScenarioRef): CompareRow[] {
  const ra = evaluate(a.data, a.regime); const rb = evaluate(b.data, b.regime);
  const pa = planRows(ra); const pb = planRows(rb);
  const rows: CompareRow[] = [];
  for (const c of activeChanges(b.data, a.data)) rows.push({ label: c.label, a: c.from, b: c.to, changed: true });
  const reg = (id: string) => REGIMES.find((g) => g.id === id)?.label ?? id;
  if (a.regime !== b.regime) rows.push({ label: 'Küresel stres', a: reg(a.regime), b: reg(b.regime), changed: true });
  for (const x of pa) {
    const y = pb.find((k) => k.id === x.id);
    if (!y) continue;
    const s = (r: DecisionResult) => planSummary(r.components.find((c) => c.component_id === x.id)!.chosen);
    rows.push({ label: x.id, a: s(ra), b: s(rb), changed: s(ra) !== s(rb) || x.level !== y.level, la: x.level, lb: y.level });
  }
  return rows;
}
export const changedParams = (d: Scenario1Data) => activeChanges(d, scenario1);

// ---------------------------------------------------------------- kriz taslağı
/** Kriz taslağını veri üzerinde uygular: seçilen tedarikçiler kesintide, diğerleri paket durumunda */
export function crisisData(base: Scenario1Data, suppliers: string[], delay: number): Scenario1Data {
  const d = cloneScenario(base);
  for (const s of d.suppliers) s.status = suppliers.includes(s.id) ? 'DISRUPTED' : 'ACTIVE';
  d.disruption_event.expected_delay_days = delay;
  d.disruption_event.affected_supplier_ids = suppliers;
  for (const c of d.components) if (c.in_transit_delayed) c.in_transit_delayed.revised_eta_days = c.in_transit_delayed.original_eta_days + delay;
  return d;
}

// ---------------------------------------------------------------- karar kayıtları
type RecordGroup = 'onay' | 'sim' | 'sistem';
const EVENT: Record<AuditRecord['event'], { label: string; state: string; tone: Tone; group: RecordGroup }> = {
  RECOMMEND: { label: 'Kural kaydı', state: 'Kaydedildi', tone: 'n', group: 'sistem' }, AUTO_EXECUTE: { label: 'Otonom karar', state: 'Otonom', tone: 'g', group: 'sistem' },
  APPROVE: { label: 'Onay', state: 'Onaylandı', tone: 'g', group: 'onay' }, OVERRIDE: { label: 'Müdahale', state: 'Değişiklik istendi', tone: 'y', group: 'onay' },
  PARAM_CHANGE: { label: 'Parametre değişikliği', state: 'Simülasyon', tone: 'v', group: 'sim' }, STRESS_TEST: { label: 'Hazır senaryo', state: 'Simülasyon', tone: 'v', group: 'sim' },
  REGIME_CHANGE: { label: 'Küresel stres', state: 'Simülasyon', tone: 'v', group: 'sim' },
  ESCALATE: { label: 'Yanıt gelmedi', state: 'Devredildi', tone: 'v', group: 'onay' }, POLICY_CHANGE: { label: 'Yanıtsızlık koşulları', state: 'Ayar', tone: 'n', group: 'sistem' },
};
const ESC_STATE: Record<string, string> = { DEPUTY: 'Vekilde', CRISIS: 'Kriz Masası’nda', HOLD: 'Bekletiliyor' };
export interface RecordView { rec: AuditRecord; label: string; state: string; tone: Tone; group: RecordGroup; scope: string; summary: string }
/**
 * Güncel planın sistem kayıtları: otonom satırlar (R-01), bölünme gerekçesi (R-06) ve yöneticiye bildirim (R-08). Motor sonucundan türetilir;
 * plan değişince yenileriyle yer değiştirir, böylece kaydırıcı her oynadığında geçmiş dolmaz. Geri alınan satır listeden çıkar.
 */
export function systemRecords(r: DecisionResult, audit: AuditRecord[], at: number): AuditRecord[] {
  const timestamp = new Date(at).toISOString();
  const why = (rule: string, target: string) => r.authority.hits.find((h) => h.rule_id === rule && h.target_id === target)?.explanation;
  const auto = decisionQueue(r, audit).filter((i) => i.kind === 'LINE' && i.level === 0 && !i.record).map((i): AuditRecord => ({
    id: `S-${i.key.slice(4).replace(':', '-')}`, timestamp, event: 'AUTO_EXECUTE', target_id: i.key, recommended_plan_id: i.plan_id, applied_plan_id: i.plan_id,
    rule_ids: i.rule_ids, actor_role: i.owner, level: 0, reason: i.rule_ids.map((x) => why(x, i.key)).find(Boolean),
  }));
  const split = r.authority.hits.filter((h) => h.rule_id === 'R-06').filter((h, n, a) => a.findIndex((x) => x.target_id.split(':')[0] === h.target_id.split(':')[0]) === n).map((h): AuditRecord => {
    const cid = h.target_id.split(':')[0];
    return { id: `S-${cid.slice(4)}-R06`, timestamp, event: 'RECOMMEND', target_id: cid, recommended_plan_id: r.components.find((c) => c.component_id === cid)?.chosen.id, rule_ids: ['R-06'], actor_role: h.owner ?? 'Denetim izi', reason: h.explanation };
  });
  const notify = r.authority.hits.filter((h) => h.flag === 'NOTIFY_MANAGER').map((h): AuditRecord => ({
    id: `S-${h.target_id.slice(4)}-${h.rule_id.replace('-', '')}`, timestamp, event: 'RECOMMEND', target_id: h.target_id, recommended_plan_id: r.components.find((c) => c.component_id === h.target_id)?.chosen.id,
    rule_ids: [h.rule_id], actor_role: h.owner ?? 'Yönetici', reason: h.explanation,
  }));
  return [...auto, ...split, ...notify];
}
export function recordView(rec: AuditRecord): RecordView {
  const e = EVENT[rec.event];
  const lv = rec.level !== undefined ? LEVELS[rec.level].label : '';
  const scope = rec.target_id === 'PORTFOLIO' ? 'Ek bütçe' : rec.event === 'POLICY_CHANGE' ? 'Ayar' : e.group === 'sim' ? 'Plan' : rec.target_id.replace(':', ' · ');
  const sys = rec.no_response === 'APPLY';
  const label = rec.event === 'RECOMMEND' && rec.rule_ids.includes('R-08') ? 'Yöneticiye bildirim' : sys ? (rec.event === 'APPROVE' ? 'Yanıtsız karar uygulandı' : 'Yanıtsız karar geri alındı') : rec.event === 'APPROVE' ? `${lv} onayı` : rec.event === 'OVERRIDE' && rec.level === 0 ? 'Otonom işlem geri alındı' : e.label;
  const summary = rec.reason ?? (rec.changes?.length ? rec.changes.map((c) => `${c.label}: ${c.from} → ${c.to}`).join(' · ') : rec.preset_name ?? '');
  return { rec, label, state: rec.event === 'OVERRIDE' && (rec.level === 0 || sys) ? 'Geri alındı' : sys ? 'Sistem uyguladı' : rec.event === 'ESCALATE' ? ESC_STATE[rec.no_response ?? ''] ?? e.state : e.state, tone: sys && rec.event === 'APPROVE' ? 'v' : e.tone, group: e.group, scope, summary: rec.preset_name ? rec.preset_name : summary };
}
export const paramLabel = (k: string) => capFirst(PARAM_LABEL[k] ?? k);

// ---- Metodoloji sayfası ----
// Formül metinleri sayfadadır; buradaki her sayı JSON dosyalarından ya da motor sonucundan okunur (koda eşik yazılmaz).
export interface MethodValues {
  params: Record<string, number>;
  ext: typeof extensions;
  tue: typeof tueWeights;
  regimes: { id: string; label: string; mods: string[] }[];
  kpis: { id: string; name: string; target: string; value: string; key: string }[];
  riskWeights: { label: string; weight: number }[];
  rules: { id: string; scope: string; text: string; result: string }[];
  /** Süreç dönüşümü: kesintideki tedarikçiler ve satırların yetki dağılımı */
  flow: { disrupted: string[]; lines: number; byLevel: [number, number, number]; noOrder: number };
  ex: {
    dos: { id: string; stock: number; use: number; dos: number } | null;
    need: { id: string; horizon: number; eta: number | null; bridge: number; full: number } | null;
    risk: { id: string; eso: number; daily: number; penalty: number } | null;
    dev: { id: string; supplier: string; dev: number } | null;
    portfolio: { cost: number; penalty: number; objective: number; budget: number; evaluated: number; total: number | null; protection: number | null; gap: number | null; noOrder: number };
    tue: { id: string; supplier: string; ew: number; bap: number | null; rho: number | null } | null;
  };
}
export function methodValues(r: DecisionResult, eff: Scenario1Data, rules: { rules: Rule[] }): MethodValues {
  const params = r.authority.effective_params ?? {};
  const comp = (id: string) => eff.components.find((c) => c.id === id);
  const crit = r.components.find((c) => c.status === 'KRITIK') ?? r.components[0] ?? null;
  const cc = crit ? comp(crit.component_id) : undefined;
  const worst = [...r.components].sort((a, b) => b.chosen.expected_penalty_usd - a.chosen.expected_penalty_usd)[0];
  const lines = r.components.flatMap((c) => c.chosen.lines);
  const dl = [...lines].sort((a, b) => b.price_deviation_pct - a.price_deviation_pct)[0];
  const tc = r.tue?.find((t) => t.rank_ew.length > 1) ?? null;
  const top = tc ? tc.scores.find((s) => s.supplier_id === tc.rank_ew[0]) : undefined;
  const noOrder = r.components.reduce((a, c) => a + (c.candidates.find((p) => p.strategy === 'NONE')?.expected_penalty_usd ?? 0), 0);
  return {
    params,
    ext: extensions,
    tue: tueWeights,
    regimes: regimes.filter((g) => g.modifiers.length > 0).map((g) => ({ id: g.id, label: g.label, mods: g.modifiers.map((m) => m.label ?? `${m.field} x${numAuto(m.factor)}`) })),
    kpis: kpiDefinitions.map((k) => {
      const v = r.kpis.find((x) => x.id === k.id);
      const fmt = (x: number) => (k.unit === '%' ? pct(x, 1) : k.unit === 'x' ? `${numAuto(x)}x` : `${numAuto(x)} ${k.unit}`);
      return { id: k.id, name: k.name, key: k.formula_key, target: `${k.direction === 'lower_better' ? '≤' : '≥'} ${fmt(k.target)}`, value: v && Number.isFinite(v.value) ? fmt(v.value) : 'Veri yok' };
    }),
    riskWeights: (maritimeSeed.risk_weights as { label: string; weight: number }[]).map((w) => ({ label: w.label, weight: w.weight })),
    rules: rules.rules.map((x) => ({ id: x.id, scope: SCOPE_LABEL[x.scope] ?? x.scope, text: ruleText(x, params), result: shortResult(x) })),
    flow: {
      disrupted: eff.suppliers.filter((s) => s.status !== 'ACTIVE').map((s) => s.id),
      lines: lines.length,
      // Bileşen bazında: siparişsiz ve onaya düşmeyen bileşen hiçbir seviyeye sayılmaz (Otonom yazılmaz)
      byLevel: [0, 1, 2].map((lv) => r.components.filter((c) => (c.chosen.lines.length > 0 || lv > 0) && (r.authority.component_levels[c.component_id] ?? 0) === lv).length) as [number, number, number],
      noOrder: r.components.filter((c) => c.chosen.lines.length === 0 && (r.authority.component_levels[c.component_id] ?? 0) === 0).length,
    },
    ex: {
      dos: crit && cc ? { id: crit.component_id, stock: cc.current_stock, use: cc.daily_consumption, dos: crit.dos_days } : null,
      need: crit && cc ? { id: crit.component_id, horizon: cc.target_coverage_days ?? extensions.planning_horizon_fallback_days, eta: cc.in_transit_delayed?.revised_eta_days ?? null, bridge: crit.need_bridge, full: crit.need_full } : null,
      risk: worst ? { id: worst.component_id, eso: worst.chosen.expected_stockout_days, daily: comp(worst.component_id)?.daily_stockout_penalty_usd ?? NaN, penalty: worst.chosen.expected_penalty_usd } : null,
      dev: dl ? { id: dl.component_id, supplier: dl.supplier_id, dev: dl.price_deviation_pct } : null,
      portfolio: {
        cost: r.portfolio.total_cost_usd, penalty: r.portfolio.expected_penalty_usd, objective: r.portfolio.objective_usd, budget: r.portfolio.budget_usd,
        evaluated: r.portfolio.combinations_evaluated, total: r.portfolio.combinations_total ?? null,
        protection: r.portfolio.protection_budget_usd ?? null, gap: r.portfolio.extra_budget_needed_usd ?? null, noOrder,
      },
      tue: tc && top && top.ew !== null ? { id: tc.component_id, supplier: top.supplier_id, ew: top.ew, bap: top.bap, rho: tc.spearman } : null,
    },
  };
}
