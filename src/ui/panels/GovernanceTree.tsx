import { useDecisionStore } from '../../store/useDecisionStore';
import type { Rule, RuleCondition, AuthorityLevel, RuleHit } from '../../types/contract';
import { LevelBadge, LEVEL_LABEL } from '../common/LevelBadge';
import { SectionLabel } from '../common/Panel';
import { Details } from '../common/Details';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { usd, pct, fmtField, FIELD_LABEL } from '../format';

const OP: Record<string, string> = { '<=': '≤', '<': '<', '>=': '≥', '>': '>', '==': '=', '!=': '≠' };
const cap = (t: string) => t.charAt(0).toLocaleUpperCase('tr-TR') + t.slice(1);

function condText(c: RuleCondition, params: Record<string, number>): string {
  if (c.field === 'line.split_reason' && c.op === '!=' && c.value === '') return 'Sipariş bölünmüş';
  const v = c.param !== undefined ? params[c.param] : c.value;
  return `${cap(FIELD_LABEL[c.field] ?? c.field)} ${OP[c.op]} ${fmtField(c.param ?? c.field, v)}`;
}

function ruleText(r: Rule, params: Record<string, number>): string {
  if (r.result.flag === 'THRESHOLD_PROXIMITY') return `Tutar veya risk bir onay eşiğine ${pct(params.threshold_proximity_percent ?? NaN, 0)} içinde yakın`;
  const all = (r.when.all ?? []).map((c) => condText(c, params));
  const any = (r.when.any ?? []).map((c) => condText(c, params));
  const parts = [...(all.length ? [all.join(' ve ')] : []), ...(any.length ? [any.join(' veya ')] : [])];
  return parts.join(' ve ') || 'Koşulsuz';
}

function RuleRow({ r, params, active, count }: { r: Rule; params: Record<string, number>; active: boolean; count?: number }) {
  return (
    <div className={cn('rounded-lg border px-3 py-2 transition-colors duration-300', r.disabled ? 'opacity-40' : active ? 'border-primary/60 bg-secondary/60' : 'bg-card')}>
      <div className="flex items-center justify-between gap-2">
        <span className={cn('text-xs font-medium', !active && 'text-muted-foreground')}>
          {r.id} {r.disabled && <span className="font-normal">(kapalı)</span>}
          {active && count !== undefined && count > 0 && <span className="ml-1 font-normal text-muted-foreground">· {count} satır</span>}
        </span>
        {r.result.level !== undefined ? <LevelBadge level={r.result.level as AuthorityLevel} size="xs" /> : <Badge variant="outline" className="h-[18px] px-1.5 text-[10px]">{r.result.label}</Badge>}
      </div>
      <div className="mt-0.5 text-xs leading-snug text-muted-foreground">{ruleText(r, params)}</div>
    </div>
  );
}

/** R-01..R-07 akışı; seçili bileşenin satırları için tetiklenen kurallar vurgulu, gerekçeler "Ayrıntı"da */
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
  const groups: [string, Rule[], boolean][] = [
    ['1. Satır seviyesi (ilk eşleşen kural)', rules.rules.filter((r) => r.scope === 'line' && r.result.level !== undefined), true],
    ['2. Satır bayrakları', rules.rules.filter((r) => r.scope === 'line' && r.result.level === undefined), true],
    ['3. Bileşen (satırları yukarı çeker)', rules.rules.filter((r) => r.scope === 'component'), false],
    ['4. Portföy', rules.rules.filter((r) => r.scope === 'portfolio'), false],
  ];
  const byTarget = (t: string) => hits.filter((h) => h.target_id === t);

  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_1.15fr]">
      <div className="space-y-3">
        {groups.map(([title, list, counted]) => (
          <div key={title} className="space-y-1.5">
            <SectionLabel>{title}</SectionLabel>
            {list.map((r) => <RuleRow key={r.id} r={r} params={params} active={countFor(r.id) > 0} count={counted ? countFor(r.id) : undefined} />)}
          </div>
        ))}
        <div className="text-xs text-muted-foreground">Kural seti {ruleSetVersion(rules.version)}</div>
      </div>

      <div className="space-y-2">
        <SectionLabel>Bu bileşenin kararları</SectionLabel>
        {cr.chosen.lines.length === 0 && <div className="rounded-lg border p-3 text-xs text-muted-foreground">Satır yok: portföy bu bileşen için sipariş önermiyor.</div>}
        {cr.chosen.lines.map((l) => {
          const key = `${l.component_id}:${l.supplier_id}`;
          const base = (a.line_base_levels ?? {})[key] ?? 0;
          const final = a.line_levels[key] ?? base;
          const raised = (a.line_raised_by ?? {})[key];
          const rule = (a.line_rule_ids ?? {})[key];
          return (
            <div key={key} className="rounded-lg border p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium">
                  <span className="whitespace-nowrap">{`${l.supplier_id}\u00A0x${l.qty}`}</span> <span className="text-xs font-normal text-muted-foreground">· {usd(l.cost_usd)}</span>
                </span>
                <LevelBadge level={final} size="xs" />
              </div>
              <Details
                className="mt-1"
                summary={
                  raised ? (
                    <>
                      Satır seviyesi: <span className="text-foreground">{LEVEL_LABEL[base]}</span> ({rule}) → {raised} ile <span className="text-kriz">{LEVEL_LABEL[final]}</span>
                    </>
                  ) : (
                    <>
                      Satır seviyesi: <span className="text-foreground">{LEVEL_LABEL[final]}</span> ({rule})
                    </>
                  )
                }
              >
                <HitList hits={byTarget(key)} />
              </Details>
            </div>
          );
        })}
        {[...byTarget(cid), ...byTarget('PORTFOLIO')].length > 0 && (
          <div className="rounded-lg border p-3">
            <Details summary={<>Bileşen ve portföy kuralları: {[...byTarget(cid), ...byTarget('PORTFOLIO')].map((h) => h.rule_id).join(', ')}</>}>
              <HitList hits={[...byTarget(cid), ...byTarget('PORTFOLIO')]} />
            </Details>
          </div>
        )}
      </div>
    </div>
  );
}

/** "0.1-taslak (...)" -> "v0.1"; sürüm yoksa "varsayılan". */
function ruleSetVersion(v: string | undefined): string {
  const m = /^\s*v?(\d+(?:\.\d+)*)/.exec(v ?? '');
  return m ? `v${m[1]}` : 'varsayılan';
}

function HitList({ hits }: { hits: RuleHit[] }) {
  if (hits.length === 0) return null;
  return (
    <ul className="space-y-1.5">
      {hits.map((h, i) => (
        <li key={`${h.rule_id}-${i}`} className="text-xs leading-snug">
          <Badge variant="secondary" className="mr-1 h-[18px] px-1.5 text-[10px]">{h.rule_id}</Badge>
          {h.explanation}
          {h.sla_minutes > 0 && <span className="text-muted-foreground"> · {h.owner}, {h.sla_minutes} dk</span>}
        </li>
      ))}
    </ul>
  );
}
