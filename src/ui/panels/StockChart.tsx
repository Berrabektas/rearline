import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useDecisionStore } from '../../store/useDecisionStore';
import { Panel } from '../common/Panel';
import { int, numAuto, STRATEGY_LABEL } from '../format';
import { planSummary } from '../../engine/selectors';

const C_CHOSEN = '#7dd3fc'; // sky-300
const C_NONE = '#94a3b8'; // slate-400
const C_GHOST = '#e2e8f0'; // slate-200

/** Stok projeksiyonu 0-17 gün: siparişsiz, önerilen ve plan kartında üzerine gelinen aday (kesikli). Eşikler yatay çizgi. */
export default function StockChart() {
  const result = useDecisionStore((s) => s.result);
  const data = useDecisionStore((s) => s.data);
  const cid = useDecisionStore((s) => s.selectedComponentId);
  const hovered = useDecisionStore((s) => s.hoveredPlanId);
  const cr = result.components.find((c) => c.component_id === cid);
  const comp = data.components.find((c) => c.id === cid);
  if (!cr || !cr.chart || !comp) return null;
  const ch = cr.chart;
  const ghostPlan = hovered && hovered !== cr.chosen.id ? [...(cr.alternatives ?? []).map((a) => a.plan), cr.runner_up].find((p) => p?.id === hovered) : null;
  const ghost = ghostPlan ? ch.plans[ghostPlan.id] : null;

  // Her 0,25 gün bir nokta; okunabilirlik için yarım günde bir örnek
  const rows = ch.no_order
    .map((p, i) => ({ day: p.day, none: p.stock, chosen: ch.chosen[i]?.stock, ghost: ghost?.[i]?.stock }))
    .filter((r) => Math.abs(r.day * 2 - Math.round(r.day * 2)) < 1e-9);

  const g = data.governance_rules;
  const critLevel = g.critical_days_of_supply_threshold * comp.daily_consumption;
  const warnLevel = g.warning_days_of_supply_threshold * comp.daily_consumption;

  return (
    <Panel
      title={`Stok projeksiyonu · ${cid}`}
      right={
        <div className="flex items-center gap-3 text-[10px] text-slate-400">
          <Legend color={C_NONE} label="Siparişsiz" dashed={false} />
          <Legend color={C_CHOSEN} label="Önerilen" dashed={false} />
          <Legend color={C_GHOST} label={ghostPlan ? `${STRATEGY_LABEL[ghostPlan.strategy]} (üzerine gelinen)` : 'Plan kartına gelin'} dashed />
        </div>
      }
    >
      <div className="h-52">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={rows} margin={{ top: 6, right: 84, bottom: 0, left: -12 }}>
            <CartesianGrid stroke="#1e293b" vertical={false} />
            <XAxis dataKey="day" type="number" domain={[0, ch.horizon_days]} ticks={Array.from({ length: Math.floor(ch.horizon_days) + 1 }, (_, i) => i).filter((d) => d % 2 === 0 || d === ch.horizon_days)}
              tick={{ fill: '#64748b', fontSize: 10 }} stroke="#334155" tickFormatter={(d) => `${d}`} />
            <YAxis tick={{ fill: '#64748b', fontSize: 10 }} stroke="#334155" tickFormatter={(v) => int(v)} width={44} />
            <ReferenceLine y={warnLevel} stroke="#fbbf24" strokeOpacity={0.6} strokeDasharray="2 3"
              label={{ value: `Uyarı: ${g.warning_days_of_supply_threshold} gün stok`, fill: '#fbbf24', fontSize: 9, position: 'right' }} />
            <ReferenceLine y={critLevel} stroke="#f87171" strokeOpacity={0.7} strokeDasharray="2 3"
              label={{ value: `Kritik: ${g.critical_days_of_supply_threshold} gün stok`, fill: '#f87171', fontSize: 9, position: 'right' }} />
            <ReferenceLine y={0} stroke="#475569" />
            <ReferenceLine x={ch.planning_horizon_days} stroke="#475569" strokeDasharray="4 3"
              label={{ value: 'Planlama ufku', fill: '#64748b', fontSize: 9, position: 'insideTopLeft' }} />
            <Tooltip
              contentStyle={{ background: '#0f172a', border: '1px solid #334155', fontSize: 11 }}
              labelFormatter={(d) => `${numAuto(d as number, 1)}. gün`}
              formatter={(v: number, name: string) => [`${int(v)} adet`, name === 'none' ? 'Siparişsiz' : name === 'chosen' ? 'Önerilen' : 'Üzerine gelinen']}
            />
            <Line type="stepAfter" dataKey="none" stroke={C_NONE} strokeWidth={2} dot={false} isAnimationActive={false} />
            <Line type="stepAfter" dataKey="chosen" stroke={C_CHOSEN} strokeWidth={2} dot={false} isAnimationActive={false} />
            {ghost && <Line type="stepAfter" dataKey="ghost" stroke={C_GHOST} strokeWidth={2} strokeDasharray="5 4" strokeOpacity={0.8} dot={false} isAnimationActive={false} />}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-1 text-[10px] text-slate-500">
        Önerilen: {planSummary(cr.chosen)} · Sipariş verilmezse stok {cr.stockout_day === null ? 'ufuk içinde bitmiyor' : `${numAuto(cr.stockout_day, 2)}. günde bitiyor`}.
        Nominal teslim süreleriyle; risk senaryoları E[SO] değerinde.
      </div>
    </Panel>
  );
}

function Legend({ color, label, dashed }: { color: string; label: string; dashed: boolean }) {
  return (
    <span className="flex items-center gap-1 whitespace-nowrap">
      <svg width="16" height="6"><line x1="0" y1="3" x2="16" y2="3" stroke={color} strokeWidth="2" strokeDasharray={dashed ? '4 3' : undefined} /></svg>
      {label}
    </span>
  );
}
