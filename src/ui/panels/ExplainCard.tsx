import { useDecisionStore } from '../../store/useDecisionStore';
import type { BindingConstraint, CandidatePlan } from '../../types/contract';
import { Panel } from '../common/Panel';
import { usd, num, days, STRATEGY_LABEL, coverageLabel } from '../format';
import { planSummary } from '../../engine/selectors';

const CONSTRAINT_TEXT: Record<BindingConstraint, string> = {
  BUDGET: 'Bütçe',
  PROTECTION: 'Kritik koruma',
  CAPACITY: 'Kapasite',
};

function signed(x: number, f: (v: number) => string): string {
  if (Math.abs(x) < 1e-9) return '0';
  return `${x > 0 ? '+' : '-'}${f(Math.abs(x))}`;
}

function planName(p: CandidatePlan): string {
  return p.strategy === 'NONE' ? 'Sipariş yok' : `${STRATEGY_LABEL[p.strategy]} · ${coverageLabel(p.coverage)}`;
}

/** Neden bu plan: ikinci en iyi planla farkı (maliyet, E[SO], risk) ve bağlayıcı kısıt */
export default function ExplainCard() {
  const result = useDecisionStore((s) => s.result);
  const data = useDecisionStore((s) => s.data);
  const cid = useDecisionStore((s) => s.selectedComponentId);
  const setHover = useDecisionStore((s) => s.setHoveredPlan);
  const cr = result.components.find((c) => c.component_id === cid);
  if (!cr) return null;
  const p = cr.chosen;
  const r = cr.runner_up ?? null;
  const b = cr.binding_constraints ?? [];
  const budget = result.portfolio.budget_usd;
  const otherCost = result.portfolio.total_cost_usd - p.cost_usd;

  const constraintLines: string[] = b.map((k) => {
    if (k === 'BUDGET' && cr.blocked_better) {
      const need = otherCost + cr.blocked_better.cost_usd - budget;
      return `Bütçe: daha iyi plan (${planSummary(cr.blocked_better)}) diğer bileşenlerle birlikte bütçeyi ${usd(need)} aşıyor.`;
    }
    if (k === 'PROTECTION') return 'Kritik koruma: bütçe kritik bileşenlerin hepsini korumaya yettiği için koruyan plan zorunlu.';
    if (k === 'CAPACITY') {
      const split = p.lines.some((l) => l.split_reason === 'CAPACITY');
      return split ? 'Kapasite: tek tedarikçinin kapasitesi yetmediği için sipariş bölündü (R-06).' : 'Kapasite: bazı stratejiler kapasite yüzünden ihtiyacı karşılayamıyor.';
    }
    return CONSTRAINT_TEXT[k];
  });

  const crit = data.components.find((c) => c.id === cid)?.criticality_level === 'CRITICAL';

  return (
    <Panel title={`Neden bu plan · ${cid}`}>
      <div className="space-y-2 text-[11px]">
        <div>
          <div className="text-slate-500">Seçilen</div>
          <div className="font-semibold text-slate-100">{planSummary(p)}</div>
          <div className="text-slate-500">{planName(p)}</div>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          <span className="text-slate-500">Bağlayıcı kısıt:</span>
          {b.length === 0 ? (
            <span className="rounded border border-slate-700 px-1.5 text-slate-300">Yok, bileşen için en iyi plan</span>
          ) : (
            b.map((k) => <span key={k} className="rounded border border-amber-500/50 px-1.5 text-amber-300">{CONSTRAINT_TEXT[k]}</span>)
          )}
        </div>
        {constraintLines.length > 0 && (
          <ul className="space-y-0.5 text-slate-400">{constraintLines.map((t) => <li key={t}>{t}</li>)}</ul>
        )}

        <div className="border-t border-slate-800 pt-2">
          <div className="text-slate-500">İkinci en iyi plan</div>
          {!r ? (
            <div className="text-slate-400">Bütçe içinde başka uygulanabilir plan yok.</div>
          ) : (
            <>
              <div className="font-semibold text-slate-200" onMouseEnter={() => setHover(r.id)} onMouseLeave={() => setHover(null)}>
                {planSummary(r)}
              </div>
              <div className="text-slate-500">{planName(r)}</div>
              <table className="mt-1 w-full tabular-nums">
                <thead>
                  <tr className="text-[10px] text-slate-500">
                    <th className="text-left font-normal" />
                    <th className="text-right font-normal">Seçilen</th>
                    <th className="text-right font-normal">İkinci</th>
                    <th className="text-right font-normal">Fark</th>
                  </tr>
                </thead>
                <tbody className="text-slate-300">
                  <tr><td className="text-slate-500">Maliyet</td><td className="text-right">{usd(p.cost_usd)}</td><td className="text-right">{usd(r.cost_usd)}</td><td className="text-right">{signed(r.cost_usd - p.cost_usd, usd)}</td></tr>
                  <tr><td className="text-slate-500">E[SO]</td><td className="text-right">{days(p.expected_stockout_days)}</td><td className={`text-right ${crit && r.expected_stockout_days >= 1 ? 'text-red-300' : ''}`}>{days(r.expected_stockout_days)}</td><td className="text-right">{signed(r.expected_stockout_days - p.expected_stockout_days, (v) => num(v))}</td></tr>
                  <tr><td className="text-slate-500">Beklenen ceza</td><td className="text-right">{usd(p.expected_penalty_usd)}</td><td className="text-right">{usd(r.expected_penalty_usd)}</td><td className="text-right">{signed(r.expected_penalty_usd - p.expected_penalty_usd, usd)}</td></tr>
                  <tr><td className="text-slate-500">En yüksek risk</td><td className="text-right">{num(p.max_route_risk)}</td><td className="text-right">{num(r.max_route_risk)}</td><td className="text-right">{signed(r.max_route_risk - p.max_route_risk, (v) => num(v))}</td></tr>
                  <tr className="border-t border-slate-800"><td className="text-slate-500">Toplam (amaç)</td><td className="text-right">{usd(p.cost_usd + p.expected_penalty_usd)}</td><td className="text-right">{usd(r.cost_usd + r.expected_penalty_usd)}</td><td className="text-right font-semibold">{signed(r.cost_usd + r.expected_penalty_usd - p.cost_usd - p.expected_penalty_usd, usd)}</td></tr>
                </tbody>
              </table>
            </>
          )}
        </div>
      </div>
    </Panel>
  );
}
