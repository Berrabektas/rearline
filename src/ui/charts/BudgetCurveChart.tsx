import { useId, useState } from 'react';
import type { BudgetPoint } from '../../store/views';
import { int, numAuto, usd } from '../format';
import { EmptyState } from '../components';
import { ticks, useSize } from './useSize';

/** Bütçe (bin $) / koruma açığı ya da beklenen ceza (bin $). Koruma eşiği ayrıca işaretli; noktaya tıklanınca o bütçe seçilir. */
export function BudgetCurveChart({ points, metric, protection, selected, onSelect }: { points: BudgetPoint[]; metric: 'gap' | 'penalty'; protection: number | null; selected: number | null; onSelect: (b: number) => void }) {
  const { ref, w, h } = useSize<HTMLDivElement>(710, 340);
  const gid = useId().replace(/:/g, '');
  const [hover, setHover] = useState<number | null>(null);
  const val = (p: BudgetPoint) => (metric === 'gap' ? p.gap ?? 0 : p.penalty);
  if (points.length < 2 || (metric === 'gap' && protection === null)) return <EmptyState title="Eğri çizilemiyor">{protection === null ? 'Kapasite kritik bileşenleri korumaya yetmediği için bir koruma bütçesi hesaplanamadı.' : 'Bütçe adımı bulunamadı.'}</EmptyState>;
  const L = 52; const R = 18; const T = 14; const B = 34;
  const x0 = points[0].budget; const x1 = points[points.length - 1].budget;
  const ty = ticks(Math.max(1, ...points.map(val)) / 1000);
  const X = (b: number) => L + ((b - x0) / (x1 - x0 || 1)) * (w - L - R);
  const Y = (v: number) => T + (1 - v / 1000 / ty[ty.length - 1]) * (h - T - B);
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${X(p.budget).toFixed(1)} ${Y(val(p)).toFixed(1)}`).join('');
  const hp = hover === null ? null : points[hover];
  return (
    <div className="chart" ref={ref} style={{ minHeight: 230 }}>
      <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`${metric === 'gap' ? 'Koruma açığı' : 'Beklenen ceza'}: ${points.map((p) => `${usd(p.budget)} bütçede ${usd(val(p))}`).join(', ')}`}>
        <defs><linearGradient id={gid} x2="0" y2="1"><stop stopColor="#396450" stopOpacity=".15" /><stop offset="1" stopColor="#396450" stopOpacity="0" /></linearGradient></defs>
        {ty.map((v) => <g key={v}><path d={`M${L} ${Y(v * 1000)}H${w - R}`} stroke="var(--c-grid)" strokeDasharray="4 4" /><text x={L - 13} y={Y(v * 1000) + 4} textAnchor="end" fontSize={13} fill="var(--c-axis)">{numAuto(v)}</text></g>)}
        {points.map((p, i) => (i === 0 || X(p.budget) - X(points[i - 1].budget) > 44 || p.kind === 'PROTECTION') && <text key={p.budget} x={X(p.budget)} y={h - 7} textAnchor="middle" fontSize={13} fill={p.kind === 'PROTECTION' ? '#8d641d' : 'var(--c-axis)'} fontWeight={p.kind === 'PROTECTION' ? 600 : 400}>{numAuto(p.budget / 1000, 1)}</text>)}
        {protection !== null && protection >= x0 && protection <= x1 && <path d={`M${X(protection)} ${T}V${h - B}`} stroke="#d9af69" strokeWidth={1.6} strokeDasharray="5 5" />}
        <path d={`${line}L${X(x1)} ${Y(0)}L${L} ${Y(0)}Z`} fill={`url(#${gid})`} />
        <path d={line} fill="none" stroke="#396450" strokeWidth={2.8} strokeLinejoin="round" strokeLinecap="round" />
        {points.map((p, i) => <g key={p.budget} style={{ cursor: 'pointer' }} role="button" tabIndex={0} aria-label={`${usd(p.budget)} bütçeyi seç`} onClick={() => onSelect(p.budget)} onKeyDown={(e) => { if (e.key === 'Enter') onSelect(p.budget); }} onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)} onFocus={() => setHover(i)} onBlur={() => setHover(null)}>
          <circle cx={X(p.budget)} cy={Y(val(p))} r={17} fill="transparent" /><circle cx={X(p.budget)} cy={Y(val(p))} r={selected === p.budget ? 6.5 : 3.8} fill={selected === p.budget ? '#d9af69' : '#396450'} stroke="white" strokeWidth={1.6} />
        </g>)}
      </svg>
      {hp && <div className="ctip" style={{ top: Math.max(0, Y(val(hp)) - 96), ...(X(hp.budget) > w / 2 ? { right: w - X(hp.budget) + 14 } : { left: X(hp.budget) + 14 }) }}>
        <b>{usd(hp.budget)} bütçe</b><div><span>Plan</span><b>{int(hp.total)} $</b></div><div><span>Beklenen ceza</span><b>{usd(hp.penalty)}</b></div><div><span>Koruma</span><b>{hp.protected ? 'Sağlandı' : 'Yetersiz'}</b></div>
      </div>}
    </div>
  );
}
