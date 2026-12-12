import { CartesianGrid, Line, LineChart, ReferenceLine, XAxis, YAxis } from 'recharts';
import { effectiveData, useDecisionStore } from '../../store/useDecisionStore';
import { Panel } from '../common/Panel';
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart';
import { int, numAuto, STRATEGY_LABEL } from '../format';

const config = {
  none: { label: 'Siparişsiz', color: 'var(--chart-2)' },
  chosen: { label: 'Önerilen', color: 'var(--chart-1)' },
  ghost: { label: 'Üzerine gelinen', color: 'var(--chart-3)' },
} satisfies ChartConfig;

/** Stok projeksiyonu: siparişsiz, önerilen ve plan kartında üzerine gelinen aday (kesikli). Eşikler yatay çizgi. */
export default function StockChart() {
  const result = useDecisionStore((s) => s.result);
  const data = useDecisionStore(effectiveData);
  const cid = useDecisionStore((s) => s.selectedComponentId);
  const hovered = useDecisionStore((s) => s.hoveredPlanId);
  const cr = result.components.find((c) => c.component_id === cid);
  const comp = data.components.find((c) => c.id === cid);
  if (!cr || !cr.chart || !comp) return null;
  const ch = cr.chart;
  const ghostPlan = hovered && hovered !== cr.chosen.id ? [...(cr.alternatives ?? []).map((a) => a.plan), cr.runner_up].find((p) => p?.id === hovered) : null;
  const ghost = ghostPlan ? ch.plans[ghostPlan.id] : null;

  const rows = ch.no_order
    .map((p, i) => ({ day: p.day, none: p.stock, chosen: ch.chosen[i]?.stock, ghost: ghost?.[i]?.stock }))
    .filter((r) => Math.abs(r.day * 2 - Math.round(r.day * 2)) < 1e-9);

  const g = data.governance_rules;
  const critLevel = g.critical_days_of_supply_threshold * comp.daily_consumption;
  const warnLevel = g.warning_days_of_supply_threshold * comp.daily_consumption;

  return (
    <Panel title={`Stok projeksiyonu · ${cid}`}>
      <ChartContainer config={config} className="aspect-auto h-52 w-full min-w-0 *:min-w-0">
        <LineChart data={rows} margin={{ top: 6, right: 76, bottom: 0, left: -12 }}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="day" type="number" domain={[0, ch.horizon_days]} tickLine={false} axisLine={false}
            ticks={Array.from({ length: Math.floor(ch.horizon_days) + 1 }, (_, i) => i).filter((d) => d % 2 === 0 || d === ch.horizon_days)} />
          <YAxis tickLine={false} axisLine={false} tickFormatter={(v) => int(v)} width={44} />
          <ReferenceLine y={warnLevel} stroke="var(--yonetici)" strokeDasharray="3 3"
            label={{ value: `Uyarı ${g.warning_days_of_supply_threshold} gün`, fill: 'var(--yonetici)', fontSize: 10, position: 'right' }} />
          <ReferenceLine y={critLevel} stroke="var(--kriz)" strokeDasharray="3 3"
            label={{ value: `Kritik ${g.critical_days_of_supply_threshold} gün`, fill: 'var(--kriz)', fontSize: 10, position: 'right' }} />
          <ReferenceLine y={0} stroke="var(--border)" />
          <ReferenceLine x={ch.planning_horizon_days} stroke="var(--muted-foreground)" strokeDasharray="4 3"
            label={{ value: 'Planlama ufku', fill: 'var(--muted-foreground)', fontSize: 10, position: 'insideTopLeft' }} />
          <ChartTooltip
            content={
              <ChartTooltipContent
                labelFormatter={(_, p) => `${numAuto((p?.[0]?.payload as { day: number } | undefined)?.day ?? 0, 1)}. gün`}
                formatter={(v, name) => (
                  <span className="flex w-full justify-between gap-3">
                    <span className="text-muted-foreground">{config[name as keyof typeof config]?.label ?? String(name)}</span>
                    <span className="font-medium tabular-nums">{int(Number(v))} adet</span>
                  </span>
                )}
              />
            }
          />
          <Line type="stepAfter" dataKey="none" stroke="var(--color-none)" strokeWidth={2} dot={false} isAnimationActive={false} />
          <Line type="stepAfter" dataKey="chosen" stroke="var(--color-chosen)" strokeWidth={2} dot={false} isAnimationActive={false} />
          {ghost && <Line type="stepAfter" dataKey="ghost" stroke="var(--color-ghost)" strokeWidth={2} strokeDasharray="5 4" dot={false} isAnimationActive={false} />}
        </LineChart>
      </ChartContainer>
      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
        <Legend color="var(--chart-2)" label="Siparişsiz" />
        <Legend color="var(--chart-1)" label="Önerilen" />
        <Legend color="var(--chart-3)" label={ghostPlan ? STRATEGY_LABEL[ghostPlan.strategy] : 'Plan kartına gelin'} dashed />
        <span>
        Sipariş verilmezse stok {cr.stockout_day === null ? 'ufuk içinde bitmiyor' : `${numAuto(cr.stockout_day, 2)}. günde bitiyor`}. Nominal teslim süreleriyle.</span>
      </div>
    </Panel>
  );
}

function Legend({ color, label, dashed = false }: { color: string; label: string; dashed?: boolean }) {
  return (
    <span className="flex items-center gap-1 whitespace-nowrap">
      <svg width="14" height="6" aria-hidden><line x1="0" y1="3" x2="14" y2="3" stroke={color} strokeWidth="2" strokeDasharray={dashed ? '4 3' : undefined} /></svg>
      {label}
    </span>
  );
}
