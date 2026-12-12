import { useDecisionStore } from '../../store/useDecisionStore';
import type { Rule, RuleCondition, AuthorityLevel, RuleHit } from '../../types/contract';
import { LevelBadge, LEVEL_LABEL } from '../common/LevelBadge';
import { Panel } from '../common/Panel';
import { usd, num, pct } from '../format';

const FIELD_LABEL: Record<string, string> = {
  'line.cost_usd': 'Satır tutarı',
  'line.route_risk': 'Rota riski',
  'line.price_deviation_pct': 'Fiyat sapması',
  'line.split_reason': 'Bölme gerekçesi',
  'component.criticality': 'Kritiklik',
  'component.dos_days': 'Stok ömrü',
  'component.expected_stockout_days': 'Beklenen tükenme (E[SO])',
  'component.unmet_qty': 'Karşılanmayan adet',
  'portfolio.total_cost_usd': 'Portföy maliyeti',
  'portfolio.budget_usd': 'Acil bütçe',
  'portfolio.critical_protected': 'Kritik koruma bütçeye sığıyor',
};
const OP: Record<string, string> = { '<=': '≤', '<': '<', '>=': '≥', '>': '>', '==': '=', '!=': '≠' };

function fmtValue(field: string, v: unknown): string {
  if (typeof v === 'boolean') return v ? 'evet' : 'hayır';
  if (typeof v !== 'number') return v === 'CRITICAL' ? 'Kritik' : String(v);
  if (field.endsWith('cost_usd') || field.endsWith('budget_usd')) return usd(v);
  if (field.endsWith('_pct')) return pct(v, 0);
  if (field.endsWith('days')) return `${num(v, v % 1 === 0 ? 0 : 2)} gün`;
  return num(v);
}

function condText(c: RuleCondition, params: Record<string, number>): string {
  if (c.field === 'line.split_reason' && c.op === '!=' && c.value === '') return 'Sipariş bölünmüş';
  const v = c.param !== undefined ? params[c.param] : c.value;
  return `${FIELD_LABEL[c.field] ?? c.field} ${OP[c.op]} ${fmtValue(c.field, v)}`;
}

function ruleText(r: Rule, params: Record<string, number>): string {
  if (r.result.flag === 'THRESHOLD_PROXIMITY') {
    return `Tutar veya risk bir onay eşiğine ${pct(params.threshold_proximity_percent ?? NaN, 0)} içinde yakın`;
  }
  const all = (r.when.all ?? []).map((c) => condText(c, params));
  const any = (r.when.any ?? []).map((c) => condText(c, params));
  const parts = [...(all.length ? [all.join(' ve ')] : []), ...(any.length ? [any.join(' veya ')] : [])];
  return parts.join(' ve ') || 'Koşulsuz';
}

function RuleBox({ r, params, active, count }: { r: Rule; params: Record<string, number>; active: boolean; count?: number }) {
  return (
    <div
      className={`rounded border px-2 py-1.5 transition-colors duration-300 ${
        r.disabled ? 'border-slate-800 opacity-40' : active ? 'border-slate-300 bg-slate-800/80' : 'border-slate-800 bg-slate-950/40'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className={`text-xs font-semibold ${active ? 'text-slate-100' : 'text-slate-400'}`}>
          {r.id} {r.disabled && <span className="font-normal text-slate-500">(kapalı)</span>}
          {active && count !== undefined && count > 0 && <span className="ml-1 font-normal text-slate-400">· {count} satır</span>}
        </span>
        {r.result.level !== undefined ? (
          <LevelBadge level={r.result.level as AuthorityLevel} size="xs" />
        ) : (
          <span className="rounded border border-slate-700 px-1.5 text-[10px] text-slate-400">{r.result.label}</span>
        )}
      </div>
      <div className="mt-0.5 text-[11px] leading-snug text-slate-400">{ruleText(r, params)}</div>
    </div>
  );
}

/** R-01..R-07 akışı; seçili bileşenin satırları için tetiklenen kurallar vurgulu, gerekçe metinleri altta */
export default function GovernanceTree() {
  const result = useDecisionStore((s) => s.result);
  const rules = useDecisionStore((s) => s.rules);
  const cid = useDecisionStore((s) => s.selectedComponentId);
  const cr = result.components.find((c) => c.component_id === cid);
  if (!cr) return null;
  const a = result.authority;
  const params = a.effective_params ?? {};

  const lineKeys = cr.chosen.lines.map((l) => `${l.component_id}:${l.supplier_id}`);
  const hits = a.hits.filter((h) => h.target_id === cid || lineKeys.includes(h.target_id) || h.target_id === 'PORTFOLIO');
  const countFor = (id: string) => hits.filter((h) => h.rule_id === id).length;

  const levelRules = rules.rules.filter((r) => r.scope === 'line' && r.result.level !== undefined);
  const flagRules = rules.rules.filter((r) => r.scope === 'line' && r.result.level === undefined);
  const compRules = rules.rules.filter((r) => r.scope === 'component');
  const portRules = rules.rules.filter((r) => r.scope === 'portfolio');

  const byTarget = (t: string) => hits.filter((h) => h.target_id === t);

  return (
    <Panel title={`Yetki karar ağacı · ${cid}`} right={<span className="text-[11px] text-slate-500">Kurallar: governance.rules.json {rules.version}</span>}>
      <div className="grid gap-3 lg:grid-cols-[1fr_1.1fr]">
        {/* Kural akışı */}
        <div className="space-y-2">
          <div className="text-[10px] uppercase tracking-wider text-slate-500">1. Satır seviyesi (ilk eşleşen kural)</div>
          <div className="space-y-1">
            {levelRules.map((r, i) => (
              <div key={r.id}>
                <RuleBox r={r} params={params} active={countFor(r.id) > 0} count={countFor(r.id)} />
                {i < levelRules.length - 1 && <div className="ml-3 h-1.5 w-px bg-slate-700" title="eşleşmezse sıradaki kural" />}
              </div>
            ))}
          </div>
          <div className="text-[10px] uppercase tracking-wider text-slate-500">2. Satır bayrakları</div>
          <div className="space-y-1">{flagRules.map((r) => <RuleBox key={r.id} r={r} params={params} active={countFor(r.id) > 0} count={countFor(r.id)} />)}</div>
          <div className="text-[10px] uppercase tracking-wider text-slate-500">3. Bileşen (satırları yukarı çeker)</div>
          <div className="space-y-1">{compRules.map((r) => <RuleBox key={r.id} r={r} params={params} active={countFor(r.id) > 0} />)}</div>
          <div className="text-[10px] uppercase tracking-wider text-slate-500">4. Portföy</div>
          <div className="space-y-1">{portRules.map((r) => <RuleBox key={r.id} r={r} params={params} active={countFor(r.id) > 0} />)}</div>
        </div>

        {/* Seçili bileşenin kararları */}
        <div className="space-y-2">
          <div className="text-[10px] uppercase tracking-wider text-slate-500">Bu bileşenin kararları</div>
          {cr.chosen.lines.length === 0 && (
            <div className="rounded border border-slate-800 bg-slate-950/40 p-2 text-xs text-slate-400">Satır yok: portföy bu bileşen için sipariş önermiyor.</div>
          )}
          {cr.chosen.lines.map((l) => {
            const key = `${l.component_id}:${l.supplier_id}`;
            const base = (a.line_base_levels ?? {})[key] ?? 0;
            const final = a.line_levels[key] ?? base;
            const raised = (a.line_raised_by ?? {})[key];
            const rule = (a.line_rule_ids ?? {})[key];
            return (
              <div key={key} className="rounded border border-slate-800 bg-slate-950/40 p-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-200">
                    {l.supplier_id} x{l.qty} <span className="font-normal text-slate-500">· {usd(l.cost_usd)}</span>
                  </span>
                  <LevelBadge level={final} size="xs" />
                </div>
                <div className="mt-1 text-[11px] text-slate-400">
                  {raised ? (
                    <>
                      Satır seviyesi: <span className="text-slate-200">{LEVEL_LABEL[base]}</span> ({rule}) → {raised} ile{' '}
                      <span className="text-red-300">{LEVEL_LABEL[final]}</span>
                    </>
                  ) : (
                    <>
                      Satır seviyesi: <span className="text-slate-200">{LEVEL_LABEL[final]}</span> ({rule})
                    </>
                  )}
                </div>
                <HitList hits={byTarget(key)} />
              </div>
            );
          })}
          <HitList hits={byTarget(cid)} boxed />
          <HitList hits={byTarget('PORTFOLIO')} boxed />
        </div>
      </div>
    </Panel>
  );
}

function HitList({ hits, boxed = false }: { hits: RuleHit[]; boxed?: boolean }) {
  if (hits.length === 0) return null;
  return (
    <ul className={`space-y-1 ${boxed ? 'rounded border border-slate-800 bg-slate-950/40 p-2' : 'mt-1.5'}`}>
      {hits.map((h, i) => (
        <li key={`${h.rule_id}-${i}`} className="text-[11px] leading-snug text-slate-300">
          <span className="mr-1 rounded bg-slate-800 px-1 font-semibold text-slate-200">{h.rule_id}</span>
          {h.explanation}
          {h.sla_minutes > 0 && <span className="text-slate-500"> · {h.owner}, {h.sla_minutes} dk</span>}
        </li>
      ))}
    </ul>
  );
}
