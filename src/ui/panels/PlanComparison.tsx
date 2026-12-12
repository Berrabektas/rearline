import { useDecisionStore } from '../../store/useDecisionStore';
import type { AuthorityLevel, CandidatePlan } from '../../types/contract';
import { LevelBadge } from '../common/LevelBadge';
import { Panel } from '../common/Panel';
import { usd, num, days, STRATEGY_LABEL, coverageLabel } from '../format';
import { LEVEL_LABEL } from '../common/LevelBadge';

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
  const data = useDecisionStore((s) => s.data);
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
      note: cr.chosen.strategy === 'NONE' ? 'Bütçe içinde en iyi seçim: sipariş vermemek' : `${STRATEGY_LABEL[cr.chosen.strategy]} · ${coverageLabel(cr.chosen.coverage)}`,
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
    <Panel
      title={`Plan karşılaştırması · ${cid}`}
      right={<span className="text-[11px] text-slate-500">Köprü ihtiyacı {cr.need_bridge} adet · Tam {cr.need_full} adet</span>}
    >
      <div className="grid grid-cols-2 gap-2 2xl:grid-cols-4">
        {cols.map((col) => {
          const p = col.plan;
          return (
            <div
              key={col.key}
              onMouseEnter={() => setHover(p ? p.id : null)}
              onMouseLeave={() => setHover(null)}
              className={`flex flex-col rounded-md border p-2.5 ${
                col.highlight ? 'border-slate-300 bg-slate-800/70' : 'border-slate-800 bg-slate-950/40'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className={`text-xs font-semibold ${col.highlight ? 'text-slate-100' : 'text-slate-300'}`}>{col.title}</span>
                {p && p.lines.length > 0 && <LevelBadge level={col.componentLevel} size="xs" />}
              </div>
              <div className="mb-2 text-[10px] text-slate-500">{col.note}</div>

              {!p ? (
                <div className="text-xs text-slate-500">Bu stratejiyle ihtiyaç karşılanamıyor.</div>
              ) : (
                <>
                  <ul className="space-y-1">
                    {p.lines.length === 0 && <li className="text-xs text-red-300">Sipariş yok</li>}
                    {p.lines.map((l) => {
                      const key = `${l.component_id}:${l.supplier_id}`;
                      const lvl = col.lineLevels[key] ?? 0;
                      const base = col.baseLevels[key];
                      const raised = col.raisedBy[key];
                      return (
                        <li key={key} className="rounded bg-slate-900/80 px-1.5 py-1">
                          <div className="flex items-center justify-between gap-1 text-xs">
                            <span className="whitespace-nowrap text-slate-200">
                              {l.supplier_id} <span className="text-slate-500">x</span>{l.qty}
                            </span>
                            <span className="flex shrink-0 items-center gap-1">
                              {raised && (
                                <span
                                  className="cursor-help rounded border border-red-500/50 px-1 text-[9px] font-semibold leading-4 text-red-300"
                                  title={`Bu planla kritik bileşen korunamıyor (${raised}). Satırın kendi seviyesi ${LEVEL_LABEL[base ?? 0]}, ${raised} ile ${LEVEL_LABEL[lvl]} seviyesine çekildi.`}
                                >
                                  {raised}
                                </span>
                              )}
                              <LevelBadge level={lvl} size="xs" />
                            </span>
                          </div>
                          <div className="mt-0.5 flex justify-between gap-1 whitespace-nowrap text-[10px] text-slate-500">
                            <span>{usd(l.cost_usd)}</span>
                            <span>{days(l.lead_time_days)} · risk {num(l.route_risk)}</span>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                  <dl className="mt-2 grid grid-cols-2 gap-x-2 gap-y-0.5 border-t border-slate-800 pt-2 text-[11px]">
                    <dt className="text-slate-500">Maliyet</dt>
                    <dd className="text-right text-slate-200">{usd(p.cost_usd)}</dd>
                    <dt className="text-slate-500">E[SO]</dt>
                    <dd className={`text-right ${p.expected_stockout_days >= 1 && comp.criticality_level === 'CRITICAL' ? 'text-red-300' : 'text-slate-200'}`}>
                      {days(p.expected_stockout_days)}
                    </dd>
                    <dt className="text-slate-500">Beklenen ceza</dt>
                    <dd className="text-right text-slate-200">{usd(p.expected_penalty_usd)}</dd>
                    <dt className="text-slate-500">En yüksek risk</dt>
                    <dd className="text-right text-slate-200">{num(p.max_route_risk)}</dd>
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
