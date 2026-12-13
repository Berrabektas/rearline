import { effectiveData, useDecisionStore } from '../../store/useDecisionStore';
import type { AuthorityLevel, CandidatePlan } from '../../types/contract';
import { LevelBadge, LEVEL_LABEL } from '../common/LevelBadge';
import { Panel } from '../common/Panel';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { usd, num, days, STRATEGY_LABEL, coverageLabel } from '../format';

interface Col {
  key: string;
  title: string;
  plan: CandidatePlan | null;
  highlight: boolean;
  note?: string;
  lineLevels: Record<string, AuthorityLevel>;
  baseLevels: Record<string, AuthorityLevel>;
  raisedBy: Record<string, string>;
  componentLevel: AuthorityLevel;
}

/** Seçili bileşen: portföyün seçtiği plan + Hızlı / Ekonomik / Güvenli yan yana */
export default function PlanComparison() {
  const result = useDecisionStore((s) => s.result);
  const data = useDecisionStore(effectiveData);
  const cid = useDecisionStore((s) => s.selectedComponentId);
  const setHover = useDecisionStore((s) => s.setHoveredPlan);
  const cr = result.components.find((c) => c.component_id === cid);
  if (!cr) return null;
  const comp = data.components.find((c) => c.id === cid)!;
  const a = result.authority;

  const cols: Col[] = [
    {
      key: 'chosen',
      title: 'Önerilen (portföy)',
      plan: cr.chosen,
      highlight: true,
      note: cr.chosen.strategy === 'NONE' ? 'Bütçe içinde en iyisi: sipariş vermemek' : `${STRATEGY_LABEL[cr.chosen.strategy]} · ${coverageLabel(cr.chosen.coverage)}`,
      lineLevels: a.line_levels,
      baseLevels: a.line_base_levels ?? {},
      raisedBy: a.line_raised_by ?? {},
      componentLevel: a.component_levels[cid] ?? 0,
    },
    ...(cr.alternatives ?? []).map((alt) => ({
      key: alt.strategy,
      title: STRATEGY_LABEL[alt.strategy],
      plan: alt.plan,
      highlight: false,
      note: alt.plan ? (alt.same_as_chosen ? 'Önerilen planla aynı' : coverageLabel(alt.plan.coverage)) : 'Kapasite yetmiyor',
      lineLevels: alt.line_levels,
      baseLevels: alt.line_base_levels,
      raisedBy: alt.line_raised_by,
      componentLevel: alt.component_level,
    })),
  ];

  return (
    <Panel title={`Plan karşılaştırması · ${cid}`} right={<span className="whitespace-nowrap">Köprü ihtiyacı {cr.need_bridge} adet · Tam {cr.need_full} adet</span>}>
      <div className="grid grid-cols-2 gap-3 2xl:grid-cols-4">
        {cols.map((col) => {
          const p = col.plan;
          return (
            <div
              key={col.key}
              onMouseEnter={() => setHover(p ? p.id : null)}
              onMouseLeave={() => setHover(null)}
              className={cn('flex min-w-0 flex-col rounded-lg border p-3', col.highlight ? 'border-primary/60 bg-secondary/60' : 'bg-card')}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-sm font-medium">{col.title}</span>
                {p && p.lines.length > 0 && <LevelBadge level={col.componentLevel} size="xs" />}
              </div>
              <div className="mb-2 truncate text-xs text-muted-foreground">{col.note}</div>

              {!p ? (
                <div className="text-xs text-muted-foreground">Bu stratejiyle ihtiyaç karşılanamıyor.</div>
              ) : (
                <>
                  <ul className="space-y-1.5">
                    {p.lines.length === 0 && <li className="text-xs text-kriz">Sipariş yok</li>}
                    {p.lines.map((l) => {
                      const key = `${l.component_id}:${l.supplier_id}`;
                      const lvl = col.lineLevels[key] ?? 0;
                      const base = col.baseLevels[key];
                      const raised = col.raisedBy[key];
                      return (
                        <li key={key} className="flex items-center justify-between gap-1.5 text-xs">
                          <span className="min-w-0">
                            <span className="whitespace-nowrap font-medium">{`${l.supplier_id}\u00A0x${l.qty}`}</span>
                            <span className="block whitespace-nowrap text-muted-foreground">{usd(l.cost_usd)} · {days(l.lead_time_days)}</span>
                          </span>
                          <span className="flex shrink-0 items-center gap-1">
                            {raised && (
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Badge variant="outline" className="h-[18px] cursor-help px-1 text-[10px]">{raised}</Badge>
                                </TooltipTrigger>
                                <TooltipContent>
                                  {raised === 'R-04' ? 'Bu planla kritik bileşen korunamıyor' : 'Bölünmüş siparişin toplamı limiti aşıyor'} ({raised}). Satırın kendi seviyesi {LEVEL_LABEL[base ?? 0]}, {raised} ile {LEVEL_LABEL[lvl]} seviyesine çekildi.
                                </TooltipContent>
                              </Tooltip>
                            )}
                            <LevelBadge level={lvl} size="xs" />
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                  <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5 border-t pt-2 text-xs tabular-nums">
                    <dt className="text-muted-foreground">Maliyet</dt>
                    <dd className="text-right font-medium">{usd(p.cost_usd)}</dd>
                    <dt className="text-muted-foreground">Beklenen tükenme</dt>
                    <dd className={cn('text-right', p.expected_stockout_days >= 1 && comp.criticality_level === 'CRITICAL' && 'text-kriz')}>{days(p.expected_stockout_days)}</dd>
                    <dt className="text-muted-foreground">Beklenen ceza</dt>
                    <dd className="text-right">{usd(p.expected_penalty_usd)}</dd>
                    <dt className="text-muted-foreground">En yüksek risk</dt>
                    <dd className="text-right">{num(p.max_route_risk)}</dd>
                  </dl>
                </>
              )}
            </div>
          );
        })}
      </div>
    </Panel>
  );
}
