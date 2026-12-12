import { CartesianGrid, Line, LineChart, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useDecisionStore } from '../../store/useDecisionStore';
import { Panel } from '../common/Panel';
import { usd, int } from '../format';

/** Ek bütçe eğrisi: bütçe arttıkça beklenen ceza; koruma bütçesi işaretli. Yalnızca R-05 tetikliyken görünür. */
export default function BudgetCurve() {
  const result = useDecisionStore((s) => s.result);
  const r05 = result.authority.hits.some((h) => h.rule_id === 'R-05');
  const pts = result.budget_curve.filter((p) => Number.isFinite(p.expected_penalty_usd));
  if (!r05 || pts.length === 0) return null;
  const prot = pts.find((p) => p.kind === 'PROTECTION');
  const base = pts.find((p) => p.kind === 'BASE');
  const k = (v: number) => `${int(v / 1000)} bin`;
  return (
    <Panel
      title="Ek bütçe eğrisi (R-05)"
      right={<span className="text-[11px] text-slate-500">{prot ? `Koruma bütçesi ${usd(prot.budget_usd)}` : 'Koruma kapasite yüzünden mümkün değil'}</span>}
    >
      <div className="h-44">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={pts} margin={{ top: 10, right: 16, bottom: 0, left: 0 }}>
            <CartesianGrid stroke="#1e293b" vertical={false} />
            <XAxis dataKey="budget_usd" type="number" domain={['dataMin', 'dataMax']} tickFormatter={k} tick={{ fill: '#64748b', fontSize: 10 }} stroke="#334155" />
            <YAxis tickFormatter={k} tick={{ fill: '#64748b', fontSize: 10 }} stroke="#334155" width={64} />
            <Tooltip
              contentStyle={{ background: '#0f172a', border: '1px solid #334155', fontSize: 11 }}
              labelFormatter={(v) => `Bütçe ${usd(v as number)}`}
              formatter={(v: number) => [usd(v), 'Beklenen ceza']}
            />
            {base && <ReferenceLine x={base.budget_usd} stroke="#64748b" strokeDasharray="3 3" label={{ value: 'Acil bütçe', fill: '#94a3b8', fontSize: 9, position: 'insideTopLeft' }} />}
            <Line type="monotone" dataKey="expected_penalty_usd" stroke="#7dd3fc" strokeWidth={2} dot={{ r: 3, fill: '#7dd3fc', strokeWidth: 0 }} isAnimationActive={false} />
            {prot && (
              <ReferenceDot x={prot.budget_usd} y={prot.expected_penalty_usd} r={6} fill="#34d399" stroke="#0f172a" strokeWidth={2}
                label={{ value: 'Koruma bütçesi', fill: '#34d399', fontSize: 10, position: 'top' }} />
            )}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-1 text-[10px] text-slate-500">
        {prot && base
          ? `${usd(prot.budget_usd - base.budget_usd)} ek bütçe ile kritik bileşenlerin hepsi korunur; beklenen ceza ${usd(base.expected_penalty_usd)} → ${usd(prot.expected_penalty_usd)}.`
          : 'Ek bütçe adımlarında beklenen ceza.'}
      </div>
    </Panel>
  );
}
