/**
 * VARSAYILAN KURAL ÜRETİCİ
 * B tarafının governance.rules.json dosyası eksik/boşsa, aynı formatta R-01..R-10 üretir.
 * Böylece A, B'yi beklemeden çalışır ve motor hiçbir durumda kuralsız kalmaz.
 *
 * Eşik DEĞERLERİ burada yazılmaz:
 *  - Senaryo eşikleri (otonom/yönetici limit, risk 0,25, sapma %15) koşullarda yalnızca ADIYLA anılır;
 *    değerleri effectiveParams ile yarışma verisinden ve What-If'ten gelir.
 *  - Ek eşikler (kriz riski, yakınlık %, kritik E[SO]) extensions.governance_fallback_params'tan okunur.
 * Burada yalnızca kural YAPISI (hangi alan, hangi operatör, hangi parametre adı) ve ekran etiketleri var.
 */
import type { GovernanceRulesRaw, GovernanceRuleFile, Extensions, Rule } from '../types/contract';

const RULE_IDS = ['R-01', 'R-02', 'R-03', 'R-04', 'R-05', 'R-06', 'R-07', 'R-08', 'R-09', 'R-10'] as const;

function defaultRuleList(): Rule[] {
  return [
    {
      id: 'R-01', scope: 'line',
      when: { all: [
        { field: 'line.cost_usd', op: '<=', param: 'auto_approve_budget_limit' },
        { field: 'line.route_risk', op: '<=', param: 'max_acceptable_risk_for_auto' },
        { field: 'line.price_deviation_pct', op: '<=', param: 'max_budget_overrun_percent_for_auto' },
      ] },
      result: { level: 0, label: 'Otonom', owner: 'Sistem' },
    },
    {
      id: 'R-02', scope: 'line',
      when: { all: [
        { field: 'line.cost_usd', op: '<=', param: 'manager_approve_budget_limit' },
        { field: 'line.route_risk', op: '<=', param: 'crisis_risk_threshold' },
      ] },
      result: { level: 1, label: 'Yönetici Onayı', owner: 'Tedarik / Operasyon Yöneticisi' },
    },
    {
      id: 'R-03', scope: 'line',
      when: { any: [
        { field: 'line.cost_usd', op: '>', param: 'manager_approve_budget_limit' },
        { field: 'line.route_risk', op: '>', param: 'crisis_risk_threshold' },
      ] },
      result: { level: 2, label: 'Kriz Masası', owner: 'Kriz Masası / Üst Yönetim' },
    },
    {
      id: 'R-04', scope: 'component',
      when: { all: [
        { field: 'component.criticality', op: '==', value: 'CRITICAL' },
        { field: 'component.expected_stockout_days', op: '>=', param: 'critical_max_expected_stockout_days' },
      ] },
      result: { level: 2, label: 'Kriz Masası (kritik bileşen korunamıyor)', owner: 'Kriz Masası' },
    },
    {
      id: 'R-05', scope: 'portfolio',
      when: { all: [{ field: 'portfolio.critical_protected', op: '==', value: false }] },
      result: { level: 2, label: 'Ek bütçe talebi', owner: 'Kriz Masası', flag: 'BUDGET_REQUEST' },
    },
    {
      id: 'R-06', scope: 'line',
      when: { all: [{ field: 'line.split_reason', op: '!=', value: '' }] },
      result: { label: 'Bölünmüş sipariş (gerekçe loglandı)', owner: 'Denetim izi', flag: 'SPLIT_LOG' },
    },
    {
      // Koşul motorda hesaplanır (tutar/risk herhangi bir eşiğe threshold_proximity_percent kadar yakın)
      id: 'R-07', scope: 'line',
      when: { all: [] },
      result: { label: 'Eşik sınırında', owner: 'Yönetici bilgilendirilir', flag: 'THRESHOLD_PROXIMITY' },
    },
    {
      id: 'R-08', scope: 'component',
      when: { all: [
        { field: 'component.criticality', op: '==', value: 'HIGH' },
        { field: 'component.expected_stockout_days', op: '>=', param: 'high_max_expected_stockout_days' },
      ] },
      result: { label: 'Yöneticiye bildirim', owner: 'Tedarik / Operasyon Yöneticisi', flag: 'NOTIFY_MANAGER' },
    },
    {
      id: 'R-09', scope: 'component',
      when: { all: [
        { field: 'component.line_count', op: '>', value: 1 },
        { field: 'component.order_cost_usd', op: '>', param: 'auto_approve_budget_limit' },
      ] },
      result: { level: 1, label: 'Yönetici Onayı (bölünmüş siparişin toplamı)', owner: 'Tedarik / Operasyon Yöneticisi', flag: 'SPLIT_TOTAL' },
    },
    {
      id: 'R-10', scope: 'component',
      when: { all: [
        { field: 'component.line_count', op: '>', value: 1 },
        { field: 'component.order_cost_usd', op: '>', param: 'manager_approve_budget_limit' },
      ] },
      result: { level: 2, label: 'Kriz Masası (bölünmüş siparişin toplamı)', owner: 'Kriz Masası / Üst Yönetim', flag: 'SPLIT_TOTAL' },
    },
  ];
}

/** governance.rules.json hiç yoksa kullanılacak tam kural dosyası. */
export function buildDefaultRules(_g: GovernanceRulesRaw, ext: Extensions): GovernanceRuleFile {
  return {
    version: 'default (paket verisinden üretildi)',
    params: { ...(ext.governance_fallback_params ?? {}) },
    rules: defaultRuleList(),
  };
}

/**
 * B'nin dosyasını varsayılanla tamamlar:
 *  - dosya yok / boş -> tamamen varsayılan
 *  - bazı kurallar eksik -> eksik ID'ler varsayılandan eklenir (B'nin yazdıkları korunur)
 *  - B bir kuralı "disabled": true ile kapattıysa yedekten geri EKLENMEZ (listede kalır, değerlendirilmez)
 *  - bazı ek parametreler eksik -> fallback değeri eklenir (B'nin değeri varsa her zaman o geçerli)
 * Yedekten gelen her kural ve parametre fallback_used içinde listelenir (sessiz yedek yok).
 * Hiçbir durumda hata fırlatmaz.
 */
export function resolveRules(
  file: Partial<GovernanceRuleFile> | null | undefined,
  g: GovernanceRulesRaw,
  ext: Extensions,
): GovernanceRuleFile {
  const def = buildDefaultRules(g, ext);
  const fileRules = Array.isArray(file?.rules) ? file!.rules : [];
  const fileParams = file?.params ?? {};
  const byId = new Map(fileRules.map((r) => [r.id, r]));

  const usedRules: string[] = [];
  const rules: Rule[] = RULE_IDS.map((id) => {
    const fromB = byId.get(id);
    if (fromB) return fromB; // disabled olsa bile B'nin hali korunur
    usedRules.push(id);
    return def.rules.find((r) => r.id === id)!;
  });
  // B'nin R-01..R-10 dışında eklediği kurallar da korunur
  for (const r of fileRules) if (!RULE_IDS.includes(r.id as (typeof RULE_IDS)[number])) rules.push(r);

  const usedParams = Object.keys(def.params).filter((k) => !(k in fileParams));

  return {
    version: file?.version ?? def.version,
    params: { ...def.params, ...fileParams },
    rules,
    fallback_used: { rules: usedRules, params: usedParams },
  };
}

/** Değerlendirilecek kurallar: disabled olanlar çıkarılır. Governance motoru yalnızca bunu kullanır. */
export function activeRules(file: GovernanceRuleFile): Rule[] {
  return file.rules.filter((r) => !r.disabled);
}
