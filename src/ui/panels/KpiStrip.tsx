import { useDecisionStore } from '../../store/useDecisionStore';
import type { KpiValue } from '../../types/contract';
import { numAuto, pct } from '../format';

const TONE: Record<KpiValue['status'], string> = {
  OK: 'border-emerald-500/40 text-emerald-300',
  WARN: 'border-amber-500/40 text-amber-300',
  BAD: 'border-red-500/50 text-red-300',
};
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

/** 6 KPI: ad, hedef ve renk kpi.definitions.json'dan; değerler motordan ve denetim izinden */
export default function KpiStrip() {
  const kpis = useDecisionStore((s) => s.kpis);
  if (kpis.length === 0) return null;
  return (
    <div className="grid grid-cols-3 gap-2 xl:grid-cols-6">
      {kpis.map((k) => {
        const noData = k.basis === 'no_data';
        const tone = noData ? 'border-slate-700 text-slate-400' : TONE[k.status];
        const target = `${k.direction === 'higher_better' ? '≥' : '≤'} ${fmt(k.target, k.unit)}`;
        return (
          <div key={k.id} className={`rounded-md border bg-slate-900/70 px-2.5 py-1.5 transition-colors duration-300 ${tone}`}>
            <div className="flex items-baseline justify-between gap-1">
              <span className="truncate text-[10px] text-slate-400" title={k.name}>{k.name ?? k.id}</span>
              <span className="shrink-0 text-[9px] text-slate-500">{k.id}</span>
            </div>
            <div className="flex items-baseline justify-between gap-1">
              <span className="text-base font-semibold tabular-nums">{fmt(k.value, k.unit)}</span>
              {!noData && <span className="text-[10px]">{STATUS_TEXT[k.status]}</span>}
            </div>
            <div className="flex flex-wrap justify-between gap-x-2 text-[10px] text-slate-500">
              <span>Hedef {target}</span>
              {k.basis && BASIS_TEXT[k.basis] && <span>{BASIS_TEXT[k.basis]}</span>}
            </div>
            {k.baseline && <div className="text-[10px] text-slate-500">{k.baseline}</div>}
          </div>
        );
      })}
    </div>
  );
}
