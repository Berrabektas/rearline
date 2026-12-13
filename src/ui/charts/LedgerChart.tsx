import { useState } from 'react';
import type { LedgerPoint } from '../../db/queries';
import { int } from '../format';
import { EmptyState } from '../components';
import { ticks, useSize } from './useSize';

const FS = 13;
const dm = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}`;
const dmy = (iso: string) => iso.split('-').reverse().join('.');

/**
 * Geçmiş gün sonu stok bakiyesi (stok defteri). Teslimler yukarı sıçrama olarak görünür.
 * Emniyet stoğu kesikli çizgi. Üzerine gelince o günün tarihi ve bakiyesi.
 */
export function LedgerChart({ points, color, safety, label, height = 200 }: { points: LedgerPoint[]; color: string; safety: number; label: string; height?: number }) {
  const { ref, w, h } = useSize<HTMLDivElement>(692, height);
  const [hover, setHover] = useState<number | null>(null);
  if (points.length === 0) return <EmptyState title="Hareket yok">Bu bileşen için geçmiş kaydı yok.</EmptyState>;
  const n = points.length;
  const ty = ticks(Math.max(1, safety, ...points.map((p) => p.balance)), h < 150 ? 3 : 4);
  const L = 47; const R = 14; const T = 12; const B = 32;
  const X = (i: number) => L + (n === 1 ? 0 : (i / (n - 1)) * (w - L - R));
  const Y = (v: number) => T + (1 - v / ty[ty.length - 1]) * (h - T - B);
  const step = Math.max(1, Math.ceil(n / Math.max(2, Math.floor((w - L - R) / 64))));
  const tx = points.map((_, i) => i).filter((i) => (n - 1 - i) % step === 0);
  const move = (e: React.PointerEvent<SVGSVGElement>) => {
    const b = e.currentTarget.getBoundingClientRect();
    const i = Math.round(((e.clientX - b.left - L) / (w - L - R)) * (n - 1));
    setHover(i < 0 || i > n - 1 ? null : i);
  };
  const last = points[n - 1];
  const low = points.reduce((a, p) => (p.balance < a.balance ? p : a), points[0]);
  return (
    <div className="chart" ref={ref} style={{ minHeight: height }}>
      <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`${label} stok bakiyesi, ${dmy(points[0].moved_on)} ile ${dmy(last.moved_on)} arası: en düşük ${int(low.balance)} adet (${dmy(low.moved_on)}), son ${int(last.balance)} adet`} onPointerMove={move} onPointerLeave={() => setHover(null)}>
        {ty.map((v) => <g key={v}><path d={`M${L} ${Y(v)}H${w - R}`} stroke="var(--c-grid)" strokeDasharray="4 4" /><text x={L - 13} y={Y(v) + 4} textAnchor="end" fontSize={FS} fill="var(--c-axis)">{int(v)}</text></g>)}
        {tx.map((i) => <text key={i} x={X(i)} y={h - 6} textAnchor="middle" fontSize={FS} fill="var(--c-axis)">{dm(points[i].moved_on)}</text>)}
        <path d={`M${L} ${Y(safety)}H${w - R}`} stroke="var(--c-axis)" strokeWidth={1.4} strokeDasharray="2 4" />
        <text x={w - R} y={Y(safety) - 5} textAnchor="end" fontSize={12} fill="var(--c-axis)">Emniyet stoğu {int(safety)}</text>
        <path d={points.map((p, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(p.balance).toFixed(1)}`).join('')} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        <circle cx={X(n - 1)} cy={Y(last.balance)} r={4} fill={color} stroke="white" strokeWidth={2} />
        {hover !== null && <g><path d={`M${X(hover)} ${T}V${h - B}`} stroke="#9aa59d" strokeWidth={1} /><circle cx={X(hover)} cy={Y(points[hover].balance)} r={5} fill={color} stroke="white" strokeWidth={2} /></g>}
      </svg>
      {hover !== null && (
        <div className="ctip" style={{ top: T, ...(X(hover) > w / 2 ? { right: w - X(hover) + 12 } : { left: X(hover) + 12 }) }}>
          <b>{dmy(points[hover].moved_on)}</b>
          <div><span><i style={{ background: color }} />{label} gün sonu</span><b>{int(points[hover].balance)} adet</b></div>
        </div>
      )}
    </div>
  );
}
