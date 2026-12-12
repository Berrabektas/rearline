import { useDecisionStore } from '../../store/useDecisionStore';
import type { BindingConstraint, CandidatePlan } from '../../types/contract';
import { Panel } from '../common/Panel';
import { Details } from '../common/Details';
import { PlanLines } from '../common/PlanLines';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';
import { usd, num, days, STRATEGY_LABEL, coverageLabel } from '../format';
import { planSummary } from '../../engine/selectors';

const CONSTRAINT_TEXT: Record<BindingConstraint, string> = { BUDGET: 'Bütçe', PROTECTION: 'Kritik koruma', CAPACITY: 'Kapasite' };

function signed(x: number, f: (v: number) => string): string {
  if (Math.abs(x) < 1e-9) return '0';
  return `${x > 0 ? '+' : '-'}${f(Math.abs(x))}`;
}
const planName = (p: CandidatePlan) => (p.strategy === 'NONE' ? 'Sipariş yok' : `${STRATEGY_LABEL[p.strategy]} · ${coverageLabel(p.coverage)}`);
const obj = (p: CandidatePlan) => p.cost_usd + p.expected_penalty_usd;

/** Neden bu plan: tek satır özet; ayrıntıda bağlayıcı kısıtlar ve ikinci en iyi planla fark tablosu */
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
  const crit = data.components.find((c) => c.id === cid)?.criticality_level === 'CRITICAL';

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

  const rows: [string, string, string, string, boolean?][] = r
    ? [
        ['Maliyet', usd(p.cost_usd), usd(r.cost_usd), signed(r.cost_usd - p.cost_usd, usd)],
        ['Beklenen tükenme', days(p.expected_stockout_days), days(r.expected_stockout_days), signed(r.expected_stockout_days - p.expected_stockout_days, (v) => num(v)), crit && r.expected_stockout_days >= 1],
        ['Beklenen ceza', usd(p.expected_penalty_usd), usd(r.expected_penalty_usd), signed(r.expected_penalty_usd - p.expected_penalty_usd, usd)],
        ['En yüksek risk', num(p.max_route_risk), num(r.max_route_risk), signed(r.max_route_risk - p.max_route_risk, (v) => num(v))],
        ['Toplam (amaç)', usd(obj(p)), usd(obj(r)), signed(obj(r) - obj(p), usd)],
      ]
    : [];

  return (
    <Panel title={`Neden bu plan · ${cid}`}>
      <div className="space-y-3">
        <div>
          <div className="text-sm font-medium"><PlanLines plan={p} withCost /></div>
          <div className="text-xs text-muted-foreground">{planName(p)}</div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-muted-foreground">Bağlayıcı kısıt</span>
          {b.length === 0 ? <Badge variant="outline">Yok</Badge> : b.map((k) => <Badge key={k} variant="outline">{CONSTRAINT_TEXT[k]}</Badge>)}
        </div>
        <Details
          summary={
            r ? (
              <>İkinci en iyi plana göre toplamda <span className="font-medium text-foreground">{signed(obj(r) - obj(p), usd)}</span> fark.</>
            ) : (
              'Bütçe içinde başka uygulanabilir plan yok.'
            )
          }
        >
          {constraintLines.length > 0 && <ul className="mb-2 space-y-0.5 text-muted-foreground">{constraintLines.map((t) => <li key={t}>{t}</li>)}</ul>}
          {r && (
            <>
              <div className="font-medium" onMouseEnter={() => setHover(r.id)} onMouseLeave={() => setHover(null)}>
                İkinci en iyi: <PlanLines plan={r} withCost /> <span className="font-normal text-muted-foreground">· {planName(r)}</span>
              </div>
              <Table className="mt-1 text-xs tabular-nums">
                <TableHeader>
                  <TableRow>
                    <TableHead className="h-7 px-1" />
                    <TableHead className="h-7 px-1 text-right">Seçilen</TableHead>
                    <TableHead className="h-7 px-1 text-right">İkinci</TableHead>
                    <TableHead className="h-7 px-1 text-right">Fark</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map(([k, a, bb, d, warn]) => (
                    <TableRow key={k}>
                      <TableCell className="px-1 py-1 text-muted-foreground">{k}</TableCell>
                      <TableCell className="px-1 py-1 text-right">{a}</TableCell>
                      <TableCell className={cn('px-1 py-1 text-right', warn && 'text-kriz')}>{bb}</TableCell>
                      <TableCell className="px-1 py-1 text-right font-medium">{d}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </>
          )}
        </Details>
      </div>
    </Panel>
  );
}
