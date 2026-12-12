import { effectiveData, useDecisionStore } from '../../store/useDecisionStore';
import { tueView, type TueRow } from '../../engine/selectors';
import type { TueDim, TueModel } from '../../types/contract';
import { Details } from '../common/Details';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { usd, num, pct, days, int } from '../format';

const DIMS: { key: TueDim; label: string }[] = [
  { key: 'cost', label: 'Maliyet' },
  { key: 'time', label: 'Zaman' },
  { key: 'risk', label: 'Risk' },
  { key: 'capacity', label: 'Kapasite' },
];
const MODEL_LABEL: Record<TueModel, string> = { EW: 'EW (eşit ağırlık)', BAP: 'BAP (uzman ağırlığı)' };

function rawText(r: TueRow, k: TueDim): string {
  const x = r.score.raw;
  switch (k) {
    case 'cost': return `Birim fiyat ${usd(x.unit_cost)}, sabit nakliyenin sipariş tutarındaki payı ${pct(x.fixed_share * 100, 1)}`;
    case 'time': return `Teslim süresi ${days(x.lead_time)}, stok bitmeden yetişme payı ${days(x.slack_days)}`;
    case 'risk': return `Rota kesinti riski ${num(x.risk, 2)}, güvenilirlik ${num(x.reliability, 2)}`;
    case 'capacity': return `Köprü ihtiyacını karşılama ${pct(x.coverage * 100, 0)}, karşıladığı bileşen sayısı ${int(x.breadth)}`;
  }
}

/** Tedarikçi Uygunluk Endeksi: sıralama, 4 boyut, EW/BAP anahtarı, Spearman, öneri değişimi, eşitlik bozucu */
export default function TuePanel() {
  const result = useDecisionStore((s) => s.result);
  const data = useDecisionStore(effectiveData);
  const cid = useDecisionStore((s) => s.selectedComponentId);
  const model = useDecisionStore((s) => s.tueModel);
  const setModel = useDecisionStore((s) => s.setTueModel);
  const v = tueView(result, data, cid, model);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-sm font-medium">Tedarikçi uygunluk endeksi · {cid}</div>
        <ToggleGroup type="single" value={model} onValueChange={(m) => m && setModel(m as TueModel)} className="rounded-full border p-0.5" aria-label="TUE modeli">
          {(['EW', 'BAP'] as const).map((m) => (
            <ToggleGroupItem key={m} value={m} title={MODEL_LABEL[m]} className="h-6 rounded-full px-3 text-xs data-[state=on]:bg-primary data-[state=on]:text-primary-foreground">
              {m}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>

      {!v ? (
        <div className="text-xs text-muted-foreground">Endeks hesaplanamadı.</div>
      ) : (
        <>
          <Table className="text-xs">
            <TableHeader>
              <TableRow>
                <TableHead className="h-7 w-6 px-1">#</TableHead>
                <TableHead className="h-7 px-1">Tedarikçi</TableHead>
                {DIMS.map((d) => (
                  <TableHead key={d.key} className="h-7 w-[13%] px-1 font-normal text-muted-foreground">
                    {d.label} {pct(v.weights[d.key] * 100, 0)}
                  </TableHead>
                ))}
                <TableHead className="h-7 w-12 px-1 text-right">TUE</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {v.rows.map((r) => (
                <TableRow key={r.score.supplier_id} className={cn(!r.score.active && 'text-muted-foreground/70')} data-active={r.score.active}>
                  <TableCell className="px-1 py-1.5 tabular-nums">{r.rank ?? '-'}</TableCell>
                  <TableCell className="px-1 py-1.5">
                    <span className="font-medium">{r.score.supplier_id}</span>{' '}
                    <span className="hidden text-muted-foreground 2xl:inline">{r.name}</span>
                    {r.in_plan && <Badge variant="outline" className="ml-1 h-4 px-1 text-[10px]">planda</Badge>}
                  </TableCell>
                  {r.score.dims ? (
                    DIMS.map((d) => (
                      <TableCell key={d.key} className="px-1 py-1.5" title={`${d.label}: ${num(r.score.dims![d.key], 2)} · ${rawText(r, d.key)}`}>
                        <div className="h-1.5 w-full rounded-full bg-muted">
                          <div className="h-1.5 rounded-full bg-primary/80" style={{ width: `${Math.round(r.score.dims![d.key] * 100)}%` }} />
                        </div>
                      </TableCell>
                    ))
                  ) : (
                    <TableCell colSpan={DIMS.length} className="px-1 py-1.5 italic">kesintide, puanlanmadı</TableCell>
                  )}
                  <TableCell className="px-1 py-1.5 text-right font-medium tabular-nums">{r.value === null ? '-' : num(r.value, 1)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>

          <div className="grid gap-1 text-xs">
            <div>
              Öneri değişimi:{' '}
              {v.top_ew === null ? (
                <span className="text-muted-foreground">aktif tedarikçi yok</span>
              ) : v.top_changed ? (
                <span className="font-medium">var. EW birincisi {v.top_ew}, BAP birincisi {v.top_bap}</span>
              ) : (
                <span className="font-medium">yok. İki modelde de birinci {v.top_ew}</span>
              )}
            </div>
            <div className="text-muted-foreground">
              {v.tie_changes.length === 0
                ? 'Eşitlik bozucu bu çözümde seçimi değiştirmedi.'
                : v.tie_changes.map((c) => (
                    <div key={c.component_id}>
                      Eşitlik bozucu devrede: {c.component_id} için {c.from_summary} yerine TUE'si daha yüksek {c.to_summary} seçildi.
                    </div>
                  ))}
            </div>
          </div>

          <Details summary={<>Spearman korelasyonu: <span className="font-medium text-foreground tabular-nums">{v.spearman === null ? 'hesaplanamaz' : num(v.spearman, 2)}</span> · Seçilen planın TUE'si ({model}): <span className="font-medium text-foreground tabular-nums">{v.plan_tue === null ? 'sipariş yok' : num(v.plan_tue, 1)}</span></>}>
            <div className="space-y-1 text-muted-foreground">
              <div>Kararın ana ölçütü değildir. Açıklama içindir ve eşitlik bozucu olarak kullanılır: amaç farkı {v.tie_pct === null ? 'tanımsız' : pct(v.tie_pct, 0)} içinde kalan planlardan TUE'si yüksek olan seçilir. Model: {MODEL_LABEL[model]}.</div>
              <div>EW ve BAP sıralamaları arasında Spearman korelasyonu: {v.spearman === null ? 'hesaplanamaz (ikiden az aktif tedarikçi)' : num(v.spearman, 2)}. Çubuğun üzerine gelince ham değerler görünür.</div>
            </div>
          </Details>
        </>
      )}
    </div>
  );
}
