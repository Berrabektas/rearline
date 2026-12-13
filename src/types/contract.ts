/**
 * VERİ SÖZLEŞMESİ (A ve B tarafının ortak dili)
 *
 * Bu dosyadaki alan adları 13.45 toplantısında kilitlenir.
 * Kural: Var olan alan silinmez ya da yeniden adlandırılmaz, yalnızca yeni alan eklenir.
 * B tarafının kuralları (governance.rules.json) buradaki `RuleField` adlarını kullanır.
 */

// ---------------------------------------------------------------------------
// 1) Paketten gelen ham veri (senaryo-1-tedarik-verisi.json ile birebir)
// ---------------------------------------------------------------------------

export type Criticality = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
export type RouteMode = 'SEA' | 'AIR' | 'ROAD' | 'RAIL' | 'MULTIMODAL';
export type SupplierStatus = 'ACTIVE' | 'DISRUPTED' | 'INACTIVE';

export interface InTransitDelayed {
  supplier_id: string;
  quantity: number;
  original_eta_days: number;
  revised_eta_days: number;
}

export interface Component {
  id: string;
  name: string;
  category: string;
  current_stock: number;
  daily_consumption: number;
  safety_stock: number;
  target_coverage_days: number;
  criticality_level: Criticality;
  daily_stockout_penalty_usd: number;
  in_transit_delayed: InTransitDelayed | null;
}

export interface Capability {
  unit_cost: number;
  max_capacity: number;
}

export interface Supplier {
  id: string;
  name: string;
  region: string;
  route_mode: RouteMode;
  status: SupplierStatus;
  lead_time_days: number;
  reliability_score: number;
  route_disruption_risk: number;
  fixed_shipping_cost_usd: number;
  capabilities: Record<string, Capability>;
}

export interface GovernanceRulesRaw {
  total_emergency_budget_usd: number;
  auto_approve_budget_limit: number;
  manager_approve_budget_limit: number;
  max_budget_overrun_percent_for_auto: number;
  max_acceptable_risk_for_auto: number;
  critical_days_of_supply_threshold: number;
  warning_days_of_supply_threshold: number;
  override_requires_reason: boolean;
}

export interface StressTestPreset {
  id: string;
  name: string;
  changes: Record<string, number>;
  expected_behavior: string;
}

export interface Scenario1Data {
  scenario_id: string;
  title: string;
  simulation_date: string;
  currency: string;
  disruption_event: {
    event_id: string;
    description: string;
    affected_route_modes: string[];
    affected_supplier_ids: string[];
    expected_delay_days: number;
  };
  governance_rules: GovernanceRulesRaw;
  components: Component[];
  suppliers: Supplier[];
  stress_test_presets: StressTestPreset[];
}

// ---------------------------------------------------------------------------
// 2) Ekler (extensions.json): paketin JSON'unu bozmadan eklenen varsayımlar
// ---------------------------------------------------------------------------

export interface Extensions {
  /** Yalnızca bileşende target_coverage_days yoksa kullanılır */
  planning_horizon_fallback_days: number;
  sim_step_days: number;
  risk_model: { type: 'two_state'; delay_multiplier: number };
  coverage_levels: Array<number | 'FULL'>;
  strategies: Array<'FAST' | 'ECONOMIC' | 'SAFE'>;
  /** Sipariş miktarları her zaman yukarı yuvarlanır (Python/JS yuvarlama farkını ortadan kaldırır) */
  quantity_rounding: 'CEIL';
  governance_extra: {
    reference_price_rule: 'MIN_ACTIVE_QUALIFIED_UNIT_PRICE';
    /** Kaldırıldı: otonom karar, planı değişmediği sürece geri alınabilir */
    override_window_minutes?: number;
  };
  /** Ekrandaki ek demo butonları (ör. jüri sorusu); stress_test_presets ile aynı biçim */
  demo_presets?: StressTestPreset[];
  /** Duyarlılık analizi ayarları (sensitivity.ts) */
  sensitivity?: {
    shocks_pct: number[];
    params: Array<{
      id: string;
      label: string;
      target: 'COMPONENT' | 'SUPPLIER' | 'CAPABILITY' | 'GOVERNANCE';
      field: string;
      /** true: şoklu değer aşağı yuvarlanır (kapasite gibi adet alanları) */
      integer?: boolean;
      /** üst sınır (ör. risk <= 1) */
      max?: number;
    }>;
  };
  /** Stok grafiği gösterim ufku (gün); planlama ufku bileşenin target_coverage_days alanıdır */
  chart_horizon_days?: number;
  /** TUE eşitlik bozucu: portföy amacı en iyiden bu yüzdeden yakınsa TUE'si yüksek plan seçilir. Yoksa eşitlik bozucu kapalı. */
  tue_tiebreak_pct?: number;
  /** Kararlılık testi ayarları (stability.ts) */
  stability?: { runs: number; seed: number; consumption_pct: number; lead_time_pct: number; risk_pct: number; sensitive_below_pct: number; chunk?: number };
  /** Üstteki Senaryo dene seçicisi (preset BASE = sıfırla) */
  scenario_menu?: { preset: string; label: string; code: string; tip: string }[];
  /** KPI karşılaştırma metinleri: KPI kimliği -> metin */
  kpi_baselines?: Record<string, string>;
  /** KPI durumu: hedefi bu yüzde kadar kaçırırsa WARN, daha fazlaysa BAD */
  kpi_warn_band_pct?: number;
  /** Ek bütçe eğrisi adımları (acil bütçeye eklenir); koruma bütçesi ayrıca çözülür */
  budget_curve_steps_usd?: number[];
  /** Yalnızca governance.rules.json yoksa/eksikse kullanılan ek eşikler (defaultRules.ts) */
  governance_fallback_params?: Record<string, number>;
}

/**
 * Yetki kurallarında kullanılan eşiklerin TEK kaynağı:
 * effectiveParams = { ...scenario.governance_rules (sayısal alanlar, What-If ile değişir),
 *                     ...governanceRuleFile.params (B'nin ek eşikleri) }
 * İki kaynakta aynı anahtar bulunmaz.
 */

// ---------------------------------------------------------------------------
// 3) B tarafının kural dosyası (governance.rules.json)
// ---------------------------------------------------------------------------

/** Kuralların koşullarda kullanabileceği alanlar. Yeni alan gerekirse A ekler. */
export type RuleField =
  | 'line.cost_usd'
  | 'line.route_risk'
  | 'line.price_deviation_pct'
  | 'line.split_reason'
  | 'component.criticality'
  | 'component.dos_days'
  | 'component.expected_stockout_days'
  | 'component.unmet_qty'
  | 'component.order_cost_usd'
  | 'component.line_count'
  | 'portfolio.total_cost_usd'
  | 'portfolio.budget_usd'
  | 'portfolio.critical_protected';

export type RuleOp = '<=' | '<' | '>=' | '>' | '==' | '!=';

export interface RuleCondition {
  field: RuleField;
  op: RuleOp;
  /** Ya params içindeki bir anahtarın adı ya da sabit değer */
  param?: string;
  value?: number | string | boolean;
}

export type AuthorityLevel = 0 | 1 | 2; // 0 Otonom, 1 Yönetici, 2 Kriz Masası

export interface Rule {
  id: string; // 'R-01' ... 'R-10'
  scope: 'line' | 'component' | 'portfolio';
  when: { all?: RuleCondition[]; any?: RuleCondition[] };
  /** true ise kural değerlendirilmez ve yedekten geri eklenmez (B bilinçli olarak kapattı) */
  disabled?: boolean;
  result: {
    level?: AuthorityLevel;
    label: string;
    owner: string;
    /** Kaldırıldı: süre sınırı yok, yerine yanıtsızlık koşulları (NoResponsePolicy) */
    sla_minutes?: number;
    flag?: 'SPLIT_LOG' | 'THRESHOLD_PROXIMITY' | 'BUDGET_REQUEST' | 'NOTIFY_MANAGER' | 'SPLIT_TOTAL';
  };
}

/** Hangi kural ve parametrelerin B dosyası yerine yedekten geldiği (ekranda uyarı olarak gösterilir) */
export interface FallbackUsed {
  rules: string[];
  params: string[];
}

export interface GovernanceRuleFile {
  version: string;
  params: Record<string, number>;
  rules: Rule[];
  /** resolveRules doldurur; B'nin ham dosyasında yoktur */
  fallback_used?: FallbackUsed;
}

// ---------------------------------------------------------------------------
// 4) Motor çıktıları
// ---------------------------------------------------------------------------

export type StockStatus = 'KRITIK' | 'UYARI' | 'NORMAL';
export type StrategyLabel = 'FAST' | 'ECONOMIC' | 'SAFE' | 'NONE';

export interface OrderLine {
  supplier_id: string;
  component_id: string;
  qty: number;
  unit_cost: number;
  cost_usd: number; // qty * unit_cost + fixed_shipping
  lead_time_days: number;
  route_risk: number;
  price_deviation_pct: number;
  split_reason?: 'CAPACITY' | 'LEAD_TIME';
}

export interface CandidatePlan {
  id: string; // örn. 'CMP-105|FAST|BRIDGE'
  component_id: string;
  strategy: StrategyLabel;
  coverage: number | 'FULL' | 0;
  lines: OrderLine[];
  cost_usd: number;
  expected_stockout_days: number;
  expected_penalty_usd: number;
  max_route_risk: number;
  /** Tekilleştirmede bu plana katılan, aynı satırları veren diğer aday kimlikleri (ör. 'CMP-103|ECONOMIC|BRIDGE') */
  aliases?: string[];
}

/** Seçili bileşen için strateji karşılaştırması (PlanComparison) */
export interface StrategyAlternative {
  strategy: 'FAST' | 'ECONOMIC' | 'SAFE';
  /** Bu stratejinin karşılaştırılan planı; kapasite yetmiyorsa null */
  plan: CandidatePlan | null;
  /** Portföyün seçtiği planla aynı satırlar mı */
  same_as_chosen: boolean;
  line_levels: Record<string, AuthorityLevel>;
  line_base_levels: Record<string, AuthorityLevel>;
  line_raised_by: Record<string, string>;
  component_level: AuthorityLevel;
}

export interface ProjectionPoint {
  day: number;
  stock: number;
}

export interface ComponentResult {
  component_id: string;
  dos_days: number;
  status: StockStatus;
  stockout_day: number | null; // sipariş yoksa stok kaçıncı gün biter
  need_bridge: number;
  need_full: number;
  candidates: CandidatePlan[];
  chosen: CandidatePlan;
  unmet_qty: number;
  projection_no_order: ProjectionPoint[];
  projection_chosen: ProjectionPoint[];
  /** Hızlı / Ekonomik / Güvenli karşılaştırması: seçilen planın kapsama seviyesinde (sipariş yoksa köprü seviyesinde) */
  alternatives?: StrategyAlternative[];
  /** İkinci en iyi plan: diğer bileşenler sabitken uygulanabilir planlar içinde amaç (maliyet + ceza) sırasında ikinci */
  runner_up?: CandidatePlan | null;
  /** Seçimi belirleyen bağlayıcı kısıtlar (boşsa seçim bileşen için kısıtsız en iyidir) */
  binding_constraints?: BindingConstraint[];
  /** Kısıt olmasaydı seçilecek daha iyi plan (bağlayıcı kısıt varsa) */
  blocked_better?: CandidatePlan | null;
  /** Gösterim projeksiyonları (extensions.chart_horizon_days, ör. 17 gün): siparişsiz, seçilen ve strateji planları */
  chart?: {
    horizon_days: number;
    planning_horizon_days: number;
    no_order: ProjectionPoint[];
    chosen: ProjectionPoint[];
    /** plan kimliği -> projeksiyon (strateji alternatifleri ve ikinci en iyi plan) */
    plans: Record<string, ProjectionPoint[]>;
  };
}

/** BUDGET: daha iyi plan bütçeye sığmıyor; PROTECTION: kritik koruma zorunlu kısıt; CAPACITY: plan kapasite yüzünden bölündü/eksik */
export type BindingConstraint = 'BUDGET' | 'PROTECTION' | 'CAPACITY';

export interface RuleHit {
  rule_id: string;
  scope: 'line' | 'component' | 'portfolio';
  target_id: string; // satır için 'CMP-105:SUP-02', bileşen için 'CMP-105', portföy için 'PORTFOLIO'
  level?: AuthorityLevel;
  label: string;
  owner: string;
  /** Kaldırıldı (bkz. Rule.result) */
  sla_minutes?: number;
  flag?: Rule['result']['flag'];
  explanation: string; // explain.templates.json ile doldurulur
}

export interface AuthorityResult {
  line_levels: Record<string, AuthorityLevel>; // 'CMP-105:SUP-02' -> 1
  component_levels: Record<string, AuthorityLevel>;
  portfolio_level: AuthorityLevel;
  hits: RuleHit[];
  /** Satırın kendi seviyesi (R-01/R-02/R-03), bileşen kuralı yukarı çekmeden önce */
  line_base_levels?: Record<string, AuthorityLevel>;
  /** Satır seviyesini belirleyen kural: 'CMP-105:SUP-02' -> 'R-02' */
  line_rule_ids?: Record<string, string>;
  /** Satırı yukarı çeken bileşen kuralı: 'CMP-105:SUP-04' -> 'R-04' (ya da R-09 / R-10) (çekilmediyse yok) */
  line_raised_by?: Record<string, string>;
  /** Kullanılan eşikler (effectiveParams): ekranda "hangi değerle karar verildi" için */
  effective_params?: Record<string, number>;
}

export interface BudgetCurvePoint {
  budget_usd: number;
  expected_penalty_usd: number;
  critical_protected: boolean;
  /** Bu bütçede seçilen planın toplam maliyeti */
  total_cost_usd?: number;
  /** 'BASE' acil bütçe, 'STEP' ek adım, 'PROTECTION' koruma bütçesinin kendisi */
  kind?: 'BASE' | 'STEP' | 'PROTECTION';
}

export interface SensitivityBar {
  param: string; // 'CMP-105.daily_consumption'
  label: string;
  kpi_low: number; // -%25 şokta toplam amaç değeri
  kpi_high: number; // +%25 şokta
  plan_changed: boolean;
  authority_changed: boolean;
  /** Şoksuz amaç değeri (maliyet + beklenen ceza) */
  kpi_base?: number;
  /** Her şokun sonucu */
  shocks?: Array<{ pct: number; objective: number; plan_changed: boolean; authority_changed: boolean }>;
  /** Planı veya yetkiyi değiştiren en küçük (mutlak) şok yüzdesi; yoksa null (kırılma noktası) */
  break_pct?: number | null;
}

export interface KpiValue {
  id: string;
  value: number;
  target: number;
  status: 'OK' | 'WARN' | 'BAD';
  name?: string;
  unit?: string;
  direction?: 'lower_better' | 'higher_better';
  /** estimated: varsayımdan, measured: denetim izinden ölçülen, no_data: hesaplanacak kayıt yok */
  basis?: 'computed' | 'estimated' | 'measured' | 'no_data';
  /** Karşılaştırma metni (extensions.kpi_baselines) */
  baseline?: string;
}

export interface DecisionResult {
  components: ComponentResult[];
  portfolio: {
    total_cost_usd: number;
    budget_usd: number;
    expected_penalty_usd: number;
    objective_usd: number;
    critical_protected: boolean;
    combinations_evaluated: number;
    /** Tam sayımda gezilecek toplam kombinasyon sayısı (budama öncesi) */
    combinations_total?: number;
    /** Kritikleri E[SO] < eşik ile koruyan en ucuz planın maliyeti; mümkün değilse null */
    protection_budget_usd?: number | null;
    /** Koruma bütçeye sığdı ve zorunlu kısıt olarak uygulandı mı */
    protection_enforced?: boolean;
    /** Kritik koruma için gereken ek bütçe (koruma bütçesi - acil bütçe); sığıyorsa 0, koruma mümkün değilse null */
    extra_budget_needed_usd?: number | null;
    /** Tek portföy çözümünün süresi (ms) */
    solve_ms?: number;
    /** TUE eşitlik bozucu sonucu (extensions.tue_tiebreak_pct varsa) */
    tie_break?: TieBreakResult;
  };
  authority: AuthorityResult;
  budget_curve: BudgetCurvePoint[];
  kpis: KpiValue[];
  /** Yedek kural/parametre kullanıldıysa listesi; boş listeler = tamamen B dosyası */
  fallback_used: FallbackUsed;
  /** Tedarikçi Uygunluk Endeksi, bileşen sırasıyla (yalnızca açıklama ve eşitlik bozucu) */
  tue?: TueComponentResult[];
}

export interface AuditRecord {
  id: string;
  timestamp: string;
  event: 'RECOMMEND' | 'AUTO_EXECUTE' | 'APPROVE' | 'OVERRIDE' | 'PARAM_CHANGE' | 'STRESS_TEST' | 'REGIME_CHANGE' | 'ESCALATE' | 'POLICY_CHANGE';
  target_id: string;
  recommended_plan_id?: string;
  applied_plan_id?: string;
  rule_ids: string[];
  actor_role: string;
  reason?: string;
  kpi_before?: Record<string, number>;
  kpi_after?: Record<string, number>;
  /** PARAM_CHANGE / STRESS_TEST: değişen parametreler */
  changes?: Array<{ path: string; label: string; from: string; to: string }>;
  /** Kararın seviyesi (0 Otonom, 1 Yönetici, 2 Kriz Masası) */
  level?: AuthorityLevel;
  /** Reddedilen karar için gösterim: ikinci en iyi plan özeti */
  alternative_summary?: string;
  /** Kaldırıldı: karar süresi ölçülmez */
  decision_minutes?: number;
  /** Hazır senaryo adı (STRESS_TEST) */
  preset_name?: string;
  /** Karar sahibi yanıt vermediği için uygulanan sonuç */
  no_response?: NoResponseAction;
  /** ESCALATE: kararın yeni sahibi */
  handler?: string;
}

// ---- Yanıtsızlık koşulları (noResponse.ts) ----
/** APPLY sistem uygular, DEPUTY vekile geçer, CRISIS Kriz Masası'na çıkar, HOLD bekletilir */
export type NoResponseAction = 'APPLY' | 'DEPUTY' | 'CRISIS' | 'HOLD';
/** Şirketin kurulumda belirlediği koşullar. Süre içermez. */
export interface NoResponsePolicy {
  auto_enabled: boolean;
  max_amount_usd: number;
  max_route_risk: number;
  max_price_deviation_pct: number;
  /** Stok ömrü - en geç teslimat bu kadar günden fazlaysa karar bekleyebilir */
  wait_if_slack_over_days: number;
  manager_else: 'DEPUTY' | 'CRISIS' | 'HOLD';
  crisis_else: 'DEPUTY' | 'HOLD';
  manager_deputy: string;
  crisis_deputy: string;
}

// ---- Tedarikçi Uygunluk Endeksi (tue.ts) ----
export type TueDim = 'cost' | 'time' | 'risk' | 'capacity';
export type TueWeights = Record<TueDim, number>;
export interface TueWeightFile { EW: TueWeights; BAP: TueWeights }
export type TueModel = 'EW' | 'BAP';

export interface TueScore {
  supplier_id: string;
  component_id: string;
  active: boolean;
  /** Ham değişkenler (8 alt grup) */
  raw: { unit_cost: number; fixed_share: number; lead_time: number; slack_days: number; risk: number; reliability: number; coverage: number; breadth: number };
  /** Boyut puanları 0-1; kesintideyse null */
  dims: Record<TueDim, number> | null;
  ew: number | null;
  bap: number | null;
}

export interface TueComponentResult {
  component_id: string;
  scores: TueScore[];
  rank_ew: string[];
  rank_bap: string[];
  /** EW ve BAP sıralamaları arasındaki Spearman korelasyonu; ikiden az aktif tedarikçi varsa null */
  spearman: number | null;
  /** Birinci sıradaki tedarikçi EW ve BAP'ta farklı mı */
  top_changed: boolean;
}

export interface TieBreakResult {
  pct: number;
  /** Saf min(maliyet + ceza) çözümünün amacı ve planları */
  pure_objective_usd: number;
  pure_plan_ids: string[];
  /** Bant içindeki (amaç <= saf x (1 + pct)) kombinasyon sayısı */
  candidates_in_band: number;
  /** Eşitlik bozucu seçimi değiştirdi mi */
  changed: boolean;
  tue_chosen: number | null;
  tue_pure: number | null;
}

// ---- Küresel stres rejimleri (globalStress.ts, regimes.json) ----
export interface RegimeModifier {
  target: 'SUPPLIER' | 'COMPONENT' | 'CAPABILITY';
  field: string;
  factor: number;
  where?: { route_mode?: string[]; region_not_starts_with?: string };
  max?: number;
  round?: 'floor';
  label?: string;
}
export interface Regime {
  id: string;
  label: string;
  modifiers: RegimeModifier[];
  rationale: string;
  _taslak?: boolean;
}

// ---- Kararlılık testi (stability.ts) ----
export interface StabilityComponent {
  component_id: string;
  /** Koşuların yüzde kaçında aynı tedarikçi kümesi seçildi */
  same_plan_pct: number;
  /** Koşuların yüzde kaçında bileşen yetki seviyesi aynı kaldı */
  same_level_pct: number;
  base_plan: string;
  /** En sık görülen farklı plan */
  top_alternative: { plan: string; pct: number } | null;
  sensitive: boolean;
}
export interface StabilityResult {
  runs: number;
  seed: number;
  /** Tüm bileşenlerde planın aynı kaldığı koşu yüzdesi */
  same_portfolio_pct: number;
  same_portfolio_level_pct: number;
  components: StabilityComponent[];
  ranges: { consumption_pct: number; lead_time_pct: number; risk_pct: number };
  sensitive_below_pct: number;
  elapsed_ms: number;
}
