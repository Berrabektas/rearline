import { useDecisionStore, REGIMES } from '../../store/useDecisionStore';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Details } from '../common/Details';
import { cn } from '@/lib/utils';
import { pct, pctIn, int, numAuto } from '../format';

/** Kararlılık testi: 500 koşu, sabit tohum. "Önerilen plan 500 senaryonun %X'inde aynı kalıyor" + duyarlı bileşenler */
export default function StabilityPanel() {
  const stab = useDecisionStore((s) => s.stability);
  const progress = useDecisionStore((s) => s.stabilityProgress);
  const data = useDecisionStore((s) => s.data);
  const regime = useDecisionStore((s) => s.regime);
  const run = useDecisionStore((s) => s.runStability);
  const r = stab?.result;
  const stale = stab !== null && (stab.forData !== data || stab.forRegime !== regime);
  const sensitive = r ? r.components.filter((c) => c.sensitive) : [];

  return (
    <div className="space-y-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-sm font-medium">Kararlılık testi</div>
        <Button size="sm" variant={r ? 'outline' : 'default'} onClick={() => void run()} disabled={progress !== null}>
          {progress ? `Hesaplanıyor... ${int(progress.done)}/${int(progress.total)}` : r ? 'Yeniden çalıştır' : 'Kararlılık testini çalıştır'}
        </Button>
      </div>
      {progress && (
        <div className="h-1.5 overflow-hidden rounded-full bg-muted">
          <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${(100 * progress.done) / progress.total}%` }} />
        </div>
      )}
      {!r ? (
        <div className="text-muted-foreground">Tüketim, teslim süresi ve rota riski rastgele oynatılarak motor yüzlerce kez yeniden çalışır; önerilen planın ne kadar sağlam olduğu ölçülür.</div>
      ) : (
        <>
          {stale && <div className="rounded-lg border bg-muted px-3 py-1.5">Parametreler ya da rejim değişti; sonuç eski veriye ait. Yeniden çalıştırın.</div>}
          <div className="text-sm">
            Onay seviyesi {int(r.runs)} senaryonun <span className="font-semibold">{pctIn(r.same_portfolio_level_pct)}</span> aynı.
          </div>
          <div className="text-muted-foreground">
            {r.same_portfolio_pct >= r.sensitive_below_pct ? (
              <>Tedarikçi seçimi de sağlam: {pct(r.same_portfolio_pct, 0)} aynı (bileşen bazında {pct(Math.min(...r.components.map((c) => c.same_plan_pct)), 0)}-{pct(Math.max(...r.components.map((c) => c.same_plan_pct)), 0).slice(1)}).</>
            ) : (
              <>
                Tedarikçi seçimi bütçe sıkılığı nedeniyle hassas: <span className="font-medium text-foreground">{pct(r.same_portfolio_pct, 0)} aynı</span> (bileşen bazında {pct(Math.min(...r.components.map((c) => c.same_plan_pct)), 0)}-{pct(Math.max(...r.components.map((c) => c.same_plan_pct)), 0).slice(1)}).
                Bu yüzden tedarikçi seçimi insan onayına bırakılıyor.
              </>
            )}
            {sensitive.length > 0 && <> Duyarlı bileşenler: {sensitive.map((c) => c.component_id).join(', ')}.</>}
          </div>
          <div className="text-[11px] text-muted-foreground">
            Aralıklar: tüketim ±{pct(r.ranges.consumption_pct, 0)}, teslim süresi ±{pct(r.ranges.lead_time_pct, 0)}, risk ±{pct(r.ranges.risk_pct, 0)} · {int(r.runs)} koşu · tohum {r.seed}
          </div>
          <ul className="divide-y rounded-lg border">
            {r.components.map((c) => (
              <li key={c.component_id} className="grid grid-cols-[4.5rem_1fr_3.5rem] items-center gap-3 px-3 py-1.5">
                <span className="font-medium">{c.component_id}</span>
                <span className="min-w-0">
                  <span className="block h-1.5 rounded-full bg-muted">
                    <span className={cn('block h-1.5 rounded-full', c.sensitive ? 'bg-primary/45' : 'bg-primary')} style={{ width: `${c.same_plan_pct}%` }} />
                  </span>
                  <span className="mt-0.5 block truncate text-muted-foreground" title={c.top_alternative ? `En sık alternatif: ${c.top_alternative.plan} (${pct(c.top_alternative.pct, 0)})` : undefined}>
                    {c.base_plan}
                    {c.top_alternative && <> · alternatif {c.top_alternative.plan} ({pct(c.top_alternative.pct, 0)})</>}
                  </span>
                </span>
                <span className="text-right font-medium tabular-nums">
                  {pct(c.same_plan_pct, 0)}
                  {c.sensitive && <Badge variant="outline" className="ml-1 h-4 px-1 text-[10px]">duyarlı</Badge>}
                </span>
              </li>
            ))}
          </ul>
          <Details summary={`${numAuto(r.elapsed_ms / 1000, 1)} sn · ${REGIMES.find((x) => x.id === stab!.forRegime)?.label ?? stab!.forRegime} rejimi`}>
            <div className="text-muted-foreground">
              Her koşuda tüketim ±{pct(r.ranges.consumption_pct, 0)}, teslim süresi ±{pct(r.ranges.lead_time_pct, 0)}, rota riski ±{pct(r.ranges.risk_pct, 0)} içinde düzgün dağılımla oynatılır. Aynı plan: bileşende aynı tedarikçi kümesi. {pct(r.sensitive_below_pct, 0)} altı duyarlı sayılır. Sabit tohum: aynı girdide aynı sonuç.
            </div>
          </Details>
        </>
      )}
    </div>
  );
}
