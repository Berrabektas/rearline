import { CartesianGrid, Line, LineChart, ReferenceDot, ReferenceLine, XAxis, YAxis } from 'recharts';
import { useDecisionStore } from '../../store/useDecisionStore';
import { Panel } from '../common/Panel';
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart';
import { usd, int } from '../format';

const config = { expected_penalty_usd: { label: 'Beklenen ceza', color: 'var(--chart-1)' } } satisfies ChartConfig;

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
    <Panel title="Ek bütçe eğrisi (R-05)" right={prot ? `Koruma bütçesi ${usd(prot.budget_usd)}` : 'Koruma kapasite yüzünden mümkün değil'}>
      <ChartContainer config={config} className="aspect-auto h-44 w-full min-w-0 *:min-w-0">
        <LineChart data={pts} margin={{ top: 16, right: 16, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="budget_usd" type="number" domain={['dataMin', 'dataMax']} tickFormatter={k} tickLine={false} axisLine={false} />
          <YAxis tickFormatter={k} tickLine={false} axisLine={false} width={64} />
          <ChartTooltip
            content={
              <ChartTooltipContent
                labelFormatter={(_, p) => `Bütçe ${usd((p?.[0]?.payload as { budget_usd: number } | undefined)?.budget_usd ?? 0)}`}
                formatter={(v) => (
                  <span className="flex w-full justify-between gap-3">
                    <span className="text-muted-foreground">Beklenen ceza</span>
                    <span className="font-medium tabular-nums">{usd(Number(v))}</span>
                  </span>
                )}
              />
            }
          />
          {base && <ReferenceLine x={base.budget_usd} stroke="var(--muted-foreground)" strokeDasharray="3 3" label={{ value: 'Acil bütçe', fill: 'var(--muted-foreground)', fontSize: 10, position: 'insideTopLeft' }} />}
          <Line type="monotone" dataKey="expected_penalty_usd" stroke="var(--color-expected_penalty_usd)" strokeWidth={2} dot={{ r: 3, fill: 'var(--color-expected_penalty_usd)', strokeWidth: 0 }} isAnimationActive={false} />
          {prot && (
            <ReferenceDot x={prot.budget_usd} y={prot.expected_penalty_usd} r={6} fill="var(--otonom)" stroke="var(--card)" strokeWidth={2}
              label={{ value: 'Koruma bütçesi', fill: 'var(--otonom)', fontSize: 10, position: 'top' }} />
          )}
        </LineChart>
      </ChartContainer>
      <div className="mt-1 text-xs text-muted-foreground">
        {prot && base
          ? `${usd(prot.budget_usd - base.budget_usd)} ek bütçe ile kritik bileşenlerin hepsi korunur; beklenen ceza ${usd(base.expected_penalty_usd)} → ${usd(prot.expected_penalty_usd)}.`
          : 'Ek bütçe adımlarında beklenen ceza.'}
      </div>
    </Panel>
  );
}
