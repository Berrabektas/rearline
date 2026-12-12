import { useDecisionStore } from '../../store/useDecisionStore';
import type { KpiValue } from '../../types/contract';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { numAuto, pct } from '../format';

const VARIANT: Record<KpiValue['status'], 'otonom' | 'yonetici' | 'kriz'> = { OK: 'otonom', WARN: 'yonetici', BAD: 'kriz' };
const STATUS_TEXT: Record<KpiValue['status'], string> = { OK: 'Hedefte', WARN: 'Sınırda', BAD: 'Hedef dışı' };
const BASIS_TEXT: Record<string, string> = { estimated: 'tahmini (SLA)', measured: 'ölçülen', no_data: 'veri yok' };

function fmt(v: number, unit?: string): string {
  if (!Number.isFinite(v)) return 'veri yok';
  if (unit === '%') return pct(v, 1);
  if (unit === 'x') return `${numAuto(v, 2)}x`;
  if (unit === 'dk') return `${numAuto(v, 1)} dk`;
  if (unit === 'gün') return `${numAuto(v, 2)} gün`;
  return numAuto(v, 2);
}

/** 6 KPI: büyük rakam ve hedef. Ad, hedef ve durum kpi.definitions.json'dan; değerler motordan ve denetim izinden. */
export default function KpiStrip() {
  const kpis = useDecisionStore((s) => s.kpis);
  if (kpis.length === 0) return null;
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
      {kpis.map((k) => {
        const noData = k.basis === 'no_data';
        const target = `${k.direction === 'higher_better' ? '≥' : '≤'} ${fmt(k.target, k.unit)}`;
        const extra = [k.basis && k.basis !== 'no_data' ? BASIS_TEXT[k.basis] : null, k.baseline].filter(Boolean).join(' · ');
        return (
          <Card key={k.id} className="gap-1 px-4 py-3 shadow-[var(--shadow-card)] ring-border" title={`${k.id} · ${k.name ?? ''}`}>
            <div className="line-clamp-2 min-h-8 text-xs leading-4 text-muted-foreground">{k.name ?? k.id}</div>
            <div className={`whitespace-nowrap text-[26px] leading-8 font-semibold tabular-nums ${noData ? 'text-muted-foreground' : ''}`}>{fmt(k.value, k.unit)}</div>
            <div className="flex items-center justify-between gap-1 text-xs text-muted-foreground">
              <span className="truncate" title={extra || undefined}>Hedef {target}</span>
              {!noData && <Badge variant={VARIANT[k.status]} className="h-[18px] shrink-0 px-1.5 text-[10px]">{STATUS_TEXT[k.status]}</Badge>}
            </div>
            {extra && <div className="truncate text-[11px] text-muted-foreground" title={extra}>{extra}</div>}
          </Card>
        );
      })}
    </div>
  );
}
