/**
 * YETKİ KARAR AĞACI (kural motoru)
 * Kuralları SADECE governance.rules.json'dan okur (defaultRules ile tamamlanmış hali). Koda eşik yazılmaz.
 * disabled: true kurallar değerlendirilmez: kurallar her zaman defaultRules.activeRules() ile alınır.
 *
 * Eşiklerin tek kaynağı (CLAUDE.md karar 2):
 *   effectiveParams = { ...senaryo.governance_rules (sayısal alanlar, What-If ile değişir), ...kural dosyası params }
 *
 * Sıra:
 *  1) Satır: seviye veren satır kuralları dosya sırasıyla (R-01 -> R-02 -> R-03), ilk eşleşen satırın kendi seviyesi.
 *  2) Satır bayrakları: R-06 (split_reason varsa), R-07 (tutar/risk bir eşiğe threshold_proximity_percent kadar yakın).
 *  3) Bileşen: R-04 eşleşirse bileşenin TÜM satırları kural seviyesine çekilir; satırın kendi seviyesi ayrıca saklanır.
 *     R-08: önemi Yüksek bileşen stoksuz kalıyorsa yöneticiye bildirim (seviye vermez).
 *     R-09 / R-10: bölünmüş siparişin TOPLAMI otonom / yönetici limitini aşıyorsa satırlar yukarı çekilir. Yalnızca en az bir
 *     satırın seviyesini yükseltiyorsa tetiklenmiş sayılır. Bileşen kuralları yüksek seviyeden düşüğe değerlendirilir.
 *  4) Portföy: R-05 (kritik koruma bütçeye sığmıyor) ek bütçe talebi.
 * Her tetiklenen kural bir RuleHit ve explain.ts ile açıklama metni üretir.
 */
import type {
  GovernanceRuleFile, GovernanceRulesRaw, RuleCondition, Rule, AuthorityResult, AuthorityLevel,
  CandidatePlan, Component, OrderLine, RuleHit,
} from '../types/contract';
import { activeRules } from './defaultRules';
import { fillTemplate, fmtUsd, fmtNum, lineFallback, reasonText, satisfiedText, raisedText, splitRaisedText, type EvaluatedCondition, type LineExplainInput } from './explain';
import { usd, days, pct, fmtField, PARAM_LABEL } from './format';

export function evalCondition(cond: RuleCondition, fields: Record<string, unknown>, params: Record<string, number>): boolean {
  const left = fields[cond.field];
  const right = cond.param !== undefined ? params[cond.param] : cond.value;
  switch (cond.op) {
    case '<=': return (left as number) <= (right as number);
    case '<': return (left as number) < (right as number);
    case '>=': return (left as number) >= (right as number);
    case '>': return (left as number) > (right as number);
    case '==': return left === right;
    case '!=': return left !== right && left !== undefined;
  }
}

/** Koşulu sol/sağ değerleriyle değerlendirir (açıklama için). */
export function evaluateCondition(cond: RuleCondition, fields: Record<string, unknown>, params: Record<string, number>): EvaluatedCondition {
  return { cond, left: fields[cond.field], right: cond.param !== undefined ? params[cond.param] : cond.value, ok: evalCondition(cond, fields, params) };
}

/** Kural sağlanmıyorsa nedenleri (başarısız koşullar); sağlanıyorsa boş liste. */
export function failedConditions(rule: Rule, fields: Record<string, unknown>, params: Record<string, number>): EvaluatedCondition[] {
  const all = (rule.when.all ?? []).map((c) => evaluateCondition(c, fields, params));
  const any = (rule.when.any ?? []).map((c) => evaluateCondition(c, fields, params));
  const out = all.filter((e) => !e.ok);
  if (any.length > 0 && !any.some((e) => e.ok)) out.push(...any);
  return out;
}

export function ruleMatches(rule: Rule, fields: Record<string, unknown>, params: Record<string, number>): boolean {
  const all = rule.when.all ?? [];
  const any = rule.when.any;
  const okAll = all.every((c) => evalCondition(c, fields, params));
  const okAny = any === undefined || any.length === 0 || any.some((c) => evalCondition(c, fields, params));
  return okAll && okAny;
}

/** effectiveParams: senaryonun sayısal governance alanları + kural dosyasının ek eşikleri. */
export function effectiveParams(g: GovernanceRulesRaw, file: GovernanceRuleFile): Record<string, number> {
  const fromScenario: Record<string, number> = {};
  for (const [k, v] of Object.entries(g)) if (typeof v === 'number') fromScenario[k] = v;
  return { ...fromScenario, ...file.params };
}

export interface ComponentFacts {
  component: Component;
  plan: CandidatePlan;
  dos_days: number;
  unmet_qty: number;
}

export interface PortfolioFacts {
  total_cost_usd: number;
  budget_usd: number;
  critical_protected: boolean;
  protection_budget_usd: number | null;
}

export const lineKey = (l: OrderLine) => `${l.component_id}:${l.supplier_id}`;

const maxLevel = (a: AuthorityLevel, b: AuthorityLevel): AuthorityLevel => (a > b ? a : b);

function lineFields(l: OrderLine): Record<string, unknown> {
  return {
    'line.cost_usd': l.cost_usd,
    'line.route_risk': l.route_risk,
    'line.price_deviation_pct': l.price_deviation_pct,
    'line.split_reason': l.split_reason ?? '',
  };
}

/** R-07 için yakınlık eşikleri: seviye veren satır kurallarında tutar/risk alanlarına bağlı parametreler. */
function proximityThresholds(rules: Rule[], params: Record<string, number>) {
  const out: { field: 'line.cost_usd' | 'line.route_risk'; param: string; value: number }[] = [];
  for (const r of rules) {
    if (r.scope !== 'line' || r.result.level === undefined) continue;
    for (const c of [...(r.when.all ?? []), ...(r.when.any ?? [])]) {
      if ((c.field === 'line.cost_usd' || c.field === 'line.route_risk') && c.param && params[c.param] !== undefined) {
        if (!out.some((o) => o.field === c.field && o.param === c.param)) out.push({ field: c.field, param: c.param, value: params[c.param] });
      }
    }
  }
  return out;
}

export function evaluateAuthority(
  file: GovernanceRuleFile,
  g: GovernanceRulesRaw,
  facts: ComponentFacts[],
  portfolio: PortfolioFacts,
): AuthorityResult {
  const params = effectiveParams(g, file);
  const rules = activeRules(file);
  const levelRules = rules.filter((r) => r.scope === 'line' && r.result.level !== undefined);
  const lineFlagRules = rules.filter((r) => r.scope === 'line' && r.result.level === undefined);
  const compRules = rules.filter((r) => r.scope === 'component').sort((a, b) => (b.result.level ?? -1) - (a.result.level ?? -1));
  const portRules = rules.filter((r) => r.scope === 'portfolio');
  const proxPct = params.threshold_proximity_percent;
  const proxTh = proximityThresholds(levelRules, params);

  const line_levels: Record<string, AuthorityLevel> = {};
  const line_base_levels: Record<string, AuthorityLevel> = {};
  const line_rule_ids: Record<string, string> = {};
  const line_raised_by: Record<string, string> = {};
  const component_levels: Record<string, AuthorityLevel> = {};
  const hits: RuleHit[] = [];

  const lineHit: Record<string, RuleHit> = {};
  const levelLabel = (lv: AuthorityLevel) => levelRules.find((x) => x.result.level === lv)?.result.label ?? String(lv);

  const hit = (r: Rule, target_id: string, scope: RuleHit['scope'], vars: Record<string, string | number>, fallback: string): RuleHit => {
    const h: RuleHit = {
      rule_id: r.id, scope, target_id, level: r.result.level, label: r.result.label, owner: r.result.owner,
      flag: r.result.flag, explanation: fillTemplate(r.id, vars, fallback),
    };
    hits.push(h);
    return h;
  };

  for (const f of facts) {
    const c = f.component;
    let compLevel: AuthorityLevel = 0;

    // 1-2) satırlar
    for (const l of f.plan.lines) {
      const key = lineKey(l);
      const fields = lineFields(l);
      const vars = {
        bilesen: c.id, tedarikci: l.supplier_id, tutar: fmtUsd(l.cost_usd), risk: fmtNum(l.route_risk),
        sapma: fmtNum(l.price_deviation_pct, 1), miktar: l.qty,
      };
      const r = levelRules.find((x) => ruleMatches(x, fields, params));
      const level: AuthorityLevel = r ? r.result.level! : 2; // hiçbir seviye kuralı eşleşmezse en güvenli seviye
      line_base_levels[key] = level;
      line_levels[key] = level;
      line_rule_ids[key] = r ? r.id : 'YOK';
      compLevel = maxLevel(compLevel, level);
      if (r) {
        const conds = [...(r.when.all ?? []), ...(r.when.any ?? [])];
        const limitParam = conds.find((x) => x.field === 'line.cost_usd')?.param;
        const riskParam = conds.find((x) => x.field === 'line.route_risk')?.param;
        // Eşleşen kuraldan önce denenen seviye kuralları neden sağlanmadı? Açıklamada yalnızca bir önceki kural yazılır
        // (Yönetici satırında R-01, Kriz Masası satırında R-02); hepsi {neden_tum} ile şablona verilir.
        const before = levelRules.slice(0, levelRules.indexOf(r)).map((x) => ({ ruleId: x.id, failed: failedConditions(x, fields, params) }));
        const evaluated = conds.map((cc) => evaluateCondition(cc, fields, params));
        const satisfied = r.when.any && r.when.any.length > 0 ? evaluated.filter((e) => e.ok) : evaluated;
        const input: LineExplainInput = {
          componentId: c.id, supplierId: l.supplier_id, qty: l.qty, costText: usd(l.cost_usd),
          ruleId: r.id, ruleLabel: r.result.label,
          satisfied, failedBefore: before.slice(-1),
        };
        const h = hit(r, key, 'line', {
          ...vars,
          esik: limitParam ? fmtUsd(params[limitParam]) : '',
          risk_esik: riskParam ? fmtNum(params[riskParam]) : '',
          neden: reasonText(input),
          neden_tum: reasonText({ ...input, failedBefore: before }),
          kosullar: satisfiedText(input),
        }, lineFallback(input));
        lineHit[key] = h;
      }

      for (const fr of lineFlagRules) {
        if (!ruleMatches(fr, fields, params)) continue;
        if (fr.result.flag === 'THRESHOLD_PROXIMITY') {
          if (proxPct === undefined) continue;
          const near = proxTh.filter((t) => {
            const v = fields[t.field] as number;
            return Math.abs(v - t.value) <= (proxPct / 100) * Math.abs(t.value);
          });
          if (near.length === 0) continue;
          const desc = near.map((t) => `${PARAM_LABEL[t.param] ?? t.param} ${fmtField(t.param, t.value)}`).join(', ');
          hit(fr, key, 'line', { ...vars, esik: desc }, `${c.id} ${l.supplier_id} satırı eşiğe ${pct(proxPct, 1)} içinde yakın (${desc}). ${fr.result.label}: ${fr.result.owner}.`);
        } else if (fr.result.flag === 'SPLIT_LOG') {
          hit(fr, key, 'line', { ...vars, gerekce: l.split_reason ?? '' }, `${c.id} siparişi bölündü (gerekçe: ${l.split_reason === 'CAPACITY' ? 'kapasite' : l.split_reason}); ${l.supplier_id} satırı ${l.qty} adet. Gerekçe denetim izine yazıldı.`);
        } else {
          hit(fr, key, 'line', vars, `${c.id} ${l.supplier_id}: ${fr.id} ${fr.result.label}.`);
        }
      }
    }

    // 3) bileşen kuralları
    const cFields: Record<string, unknown> = {
      'component.criticality': c.criticality_level,
      'component.dos_days': f.dos_days,
      'component.expected_stockout_days': f.plan.expected_stockout_days,
      'component.unmet_qty': f.unmet_qty,
      'component.order_cost_usd': f.plan.cost_usd,
      'component.line_count': f.plan.lines.length,
    };
    for (const r of compRules) {
      if (!ruleMatches(r, cFields, params)) continue;
      const isTotal = r.result.flag === 'SPLIT_TOTAL';
      if (isTotal && !f.plan.lines.some((l) => line_levels[lineKey(l)] < r.result.level!)) continue;
      const totalParam = r.when.all?.find((x) => x.field === 'component.order_cost_usd')?.param;
      const totalLimit = totalParam ? `${PARAM_LABEL[totalParam] ?? totalParam} ${usd(params[totalParam])}` : '';
      const soParam = r.when.all?.find((x) => x.field === 'component.expected_stockout_days')?.param;
      const vars = {
        bilesen: c.id, gun: fmtNum(f.plan.expected_stockout_days), ceza: fmtUsd(f.plan.expected_penalty_usd),
        tutar: fmtUsd(f.plan.cost_usd), esik: isTotal ? totalLimit : fmtNum(params[soParam ?? ''] ?? NaN, 0), eksik: f.unmet_qty,
      };
      const lim = soParam ? params[soParam] : undefined;
      hit(r, c.id, 'component', vars, isTotal
        ? `${c.id} siparişi ${f.plan.lines.length} satıra bölündü; satırlar tek tek küçük olsa da toplam ${usd(f.plan.cost_usd)} > ${totalLimit}. ${r.id}: ${r.result.label}; düşük seviyedeki satırlar bu seviyeye çekildi.`
        : r.result.flag === 'NOTIFY_MANAGER'
          ? `${c.id} (önemi Yüksek) bu planla beklenen ${days(f.plan.expected_stockout_days)} stoksuz kalıyor${lim !== undefined ? ` (sınır ${days(lim)})` : ''}, beklenen ceza ${vars.ceza} $. ${r.id}: ${r.result.owner} bilgilendirilir; onay istenmez.`
          : `${c.id} kritik bileşen korunamıyor: beklenen stok tükenmesi ${days(f.plan.expected_stockout_days)}${lim !== undefined ? ` ≥ kritik tükenme sınırı ${days(lim)}` : ''} (beklenen ceza ${vars.ceza} $). ${r.id}: ${r.result.label}; bileşenin tüm satırları bu seviyeye çekildi.`);
      if (r.result.level !== undefined) {
        compLevel = maxLevel(compLevel, r.result.level);
        for (const l of f.plan.lines) {
          const key = lineKey(l);
          if (r.result.level > line_levels[key]) {
            const base = line_levels[key];
            line_levels[key] = r.result.level;
            line_raised_by[key] = r.id;
            const lh = lineHit[key];
            if (lh) {
              lh.explanation += ' ' + (isTotal ? splitRaisedText(r.id, r.result.label, usd(f.plan.cost_usd), totalLimit, levelLabel(base)) : raisedText(r.id, r.result.label, f.plan.expected_stockout_days,
                lim, levelLabel(base)));
            }
          }
        }
      }
    }
    component_levels[c.id] = compLevel;
  }

  // 4) portföy kuralları
  let portfolio_level: AuthorityLevel = 0;
  for (const v of Object.values(component_levels)) portfolio_level = maxLevel(portfolio_level, v);
  const pFields: Record<string, unknown> = {
    'portfolio.total_cost_usd': portfolio.total_cost_usd,
    'portfolio.budget_usd': portfolio.budget_usd,
    'portfolio.critical_protected': portfolio.critical_protected,
  };
  for (const r of portRules) {
    if (!ruleMatches(r, pFields, params)) continue;
    const pb = portfolio.protection_budget_usd;
    const vars = {
      tutar: pb === null ? 'mümkün değil' : fmtUsd(pb), esik: fmtUsd(portfolio.budget_usd),
      fark: pb === null ? '' : fmtUsd(pb - portfolio.budget_usd),
    };
    const fb = pb === null
      ? `Mevcut tedarikçi kapasiteleriyle kritik bileşenlerin hepsini korumak mümkün değil. ${r.id}: ${r.result.label} (${r.result.owner}).`
      : `Kritik bileşenleri korumak için ${vars.tutar} $ gerekiyor, acil bütçe ${vars.esik} $ (eksik ${vars.fark} $). ${r.id}: ${r.result.label} (${r.result.owner}).`;
    hit(r, 'PORTFOLIO', 'portfolio', vars, fb);
    if (r.result.level !== undefined) portfolio_level = maxLevel(portfolio_level, r.result.level);
  }

  return {
    line_levels, component_levels, portfolio_level, hits,
    line_base_levels, line_rule_ids, line_raised_by, effective_params: params,
  };
}
