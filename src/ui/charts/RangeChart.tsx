import { useState } from 'react';
import { numAuto } from '../format';
import { navigate } from '../router';
import { EmptyState } from '../components';
import type { BarRef } from './BarChart';
import { useSize } from './useSize';

export interface RangeRow { id: string; label: string; a: number; b: number; to?: string }
export interface RangeEnd { label: string; color: string }

/** Aralık grafiği: her satırda iki değer (ör. normal ve gecikmeli teslim) aynı gün ekseninde. */
export function RangeChart({ rows, ends, fmt, refs = [], label, rowHeight = 40 }: { rows: RangeRow[]; ends: [RangeEnd, RangeEnd]; fmt: (v: number) => string; refs?: BarRef[]; label: string; rowHeight?: number }) {
  const T = refs.length ? 26 : 6; const B = 26;
  const { ref, w, h } = useSize<HTMLDivElement>(640, rows.length * rowHeight + T + B);
  const [hover, setHover] = useState<number | null>(null);
  if (rows.length === 0) return <EmptyState title="Gösterilecek veri yok" />;
  const L = 34 + 8.2 * Math.max(...rows.map((r) => r.label.length)); const R = 24;
  const top = Math.max(1, ...rows.flatMap((r) => [r.a, r.b]), ...refs.map((r) => r.value));
  const step = Math.ceil(top / 6); // gün ekseni tam sayı ilerler
  const ty = Array.from({ length: Math.ceil(top / step) + 1 }, (_, i) => i * step);
  const X = (v: number) => L + (v / ty[ty.length - 1]) * (w - L - R);
  const rh = (h - T - B) / rows.length;
  return (
    <div className="chart" ref={ref} style={{ minHeight: rows.length * rowHeight + T + B }}>
      <svg viewBox={`0 0 ${w} ${h}`} role={rows.some((r) => r.to) ? 'group' : 'img'} aria-label={`${label}: ${rows.map((r) => `${r.label} ${ends[0].label} ${fmt(r.a)}, ${ends[1].label} ${fmt(r.b)}`).join('; ')}`}>
        {ty.map((v) => <g key={v}><path d={`M${X(v)} ${T}V${h - B}`} stroke="var(--c-grid)" strokeDasharray="4 4" /><text x={X(v)} y={h - 7} textAnchor="middle" fontSize={12.5} fill="var(--c-axis)">{numAuto(v)}</text></g>)}
        {refs.map((r) => <g key={r.label}><path d={`M${X(r.value)} ${T - 6}V${h - B}`} stroke={r.color} strokeWidth={1.5} strokeDasharray="4 4" /><text x={Math.max(r.label.length * 3.2, Math.min(w - r.label.length * 3.4, X(r.value)))} y={12} textAnchor="middle" fontSize={12} fill="var(--c-axis)">{r.label}</text></g>)}
        {rows.map((r, i) => {
          const y = T + (i + 0.5) * rh; const go = r.to ? () => navigate(r.to!) : undefined; const same = Math.abs(r.a - r.b) < 0.05;
          return (
            <g key={r.id} style={go ? { cursor: 'pointer' } : undefined} {...(go ? { role: 'button', tabIndex: 0, 'aria-label': `${r.label} ayrıntısı`, onClick: go, onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter') go(); } } : {})} onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)} onFocus={() => setHover(i)} onBlur={() => setHover(null)}>
              <rect x={0} y={y - rh / 2 + 2} width={w} height={rh - 4} rx={10} fill={hover === i ? '#315747' : 'transparent'} fillOpacity={0.05} />
              <text x={4} y={y + 5} fontSize={13.5} fontWeight={550} fill="#26332b">{r.label}</text>
              {!same && <path d={`M${X(r.a)} ${y}H${X(r.b)}`} stroke="#c9d2cc" strokeWidth={5} strokeLinecap="round" />}
              {/* Değerler aynıysa dış halka a, iç nokta b olarak görünür */}
              <circle cx={X(r.a)} cy={y} r={same ? 9 : 6.5} fill={ends[0].color} stroke="white" strokeWidth={2} /><circle cx={X(r.b)} cy={y} r={same ? 5 : 6.5} fill={ends[1].color} stroke="white" strokeWidth={2} />
            </g>
          );
        })}
      </svg>
      {hover !== null && rows[hover] && <div className="ctip" style={{ ...(X(Math.max(rows[hover].a, rows[hover].b)) > w * 0.62 ? { left: L } : { right: 4 }), top: Math.max(0, Math.min(h - 84, T + (hover + 0.5) * rh - 38)) }}><b>{rows[hover].label}</b><div><span><i style={{ background: ends[0].color }} />{ends[0].label}</span><b>{fmt(rows[hover].a)}</b></div><div><span><i style={{ background: ends[1].color }} />{ends[1].label}</span><b>{fmt(rows[hover].b)}</b></div></div>}
    </div>
  );
}
