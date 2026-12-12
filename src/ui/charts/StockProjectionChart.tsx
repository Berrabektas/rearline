import { useId, useState } from 'react';
import type { Series } from '../../store/views';
import { int, numAuto } from '../format';
import { EmptyState } from '../components';
import { ticks, useSize } from './useSize';

export interface RefLine { value: number; label: string; color: string }
const FS = 13;

/** Stok (adet) / gün çizgileri. Teslimatlar dikey sıçrama. Üzerine gelince o günün değerleri. */
export function StockProjectionChart({ series, horizon, height = 180, refs = [], dots = true, zone }: { series: Series[]; horizon: number; height?: number; refs?: RefLine[]; dots?: boolean; /** Dolgulu serinin sona kadar sıfırda kaldığı aralığı tarar */ zone?: boolean }) {
  const { ref, w, h } = useSize<HTMLDivElement>(692, height);
  const gid = useId().replace(/:/g, '');
  const [hover, setHover] = useState<number | null>(null);
  if (series.length === 0 || series.every((s) => s.points.length === 0)) return <EmptyState title="Gösterilecek seri yok">Göstergeden en az bir bileşen seçin.</EmptyState>;
  const max = Math.max(1, ...series.flatMap((s) => s.points.map((p) => p.stock)), ...refs.map((r) => r.value));
  const ty = ticks(max, h < 150 ? 3 : 4);
  const L = 47; const R = 14; const T = 12; const B = 32;
  const X = (d: number) => L + (d / horizon) * (w - L - R);
  const Y = (v: number) => T + (1 - v / ty[ty.length - 1]) * (h - T - B);
  const every = w < 430 ? 4 : 2;
  const tx = Array.from({ length: Math.floor(horizon) + 1 }, (_, i) => i).filter((d) => d % every === 0 || d === horizon).filter((d, i, a) => d === horizon || horizon - d >= every || i === a.length - 1);
  /** Gün sonundaki değer (teslimattan sonra) */
  const at = (s: Series, d: number) => [...s.points].reverse().find((p) => p.day <= d + 1e-9)?.stock ?? 0;
  const move = (e: React.PointerEvent<SVGSVGElement>) => {
    const b = e.currentTarget.getBoundingClientRect();
    const d = ((e.clientX - b.left - L) / (w - L - R)) * horizon;
    setHover(d < -0.3 || d > horizon + 0.3 ? null : Math.min(horizon, Math.max(0, Math.round(d * 4) / 4)));
  };
  const fill = series.find((s) => s.fill);
  const pts = zone && fill ? fill.points : [];
  let z = pts.length; while (z > 0 && pts[z - 1].stock <= 1e-9) z--;
  const empty = z < pts.length ? pts[z].day : null;
  return (
    <div className="chart" ref={ref} style={{ minHeight: height }}>
      <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`Stok projeksiyonu, ${numAuto(horizon)} gün: ${series.map((s) => `${s.label} son gün ${int(at(s, horizon))} adet`).join(', ')}`} onPointerMove={move} onPointerLeave={() => setHover(null)}>
        {empty !== null && empty < horizon && <rect x={X(empty)} y={T} width={X(horizon) - X(empty)} height={h - T - B} fill="#fbe9e5" opacity={0.6} />}
        {ty.map((v) => <g key={v}><path d={`M${L} ${Y(v)}H${w - R}`} stroke="var(--c-grid)" strokeDasharray="4 4" /><text x={L - 13} y={Y(v) + 4} textAnchor="end" fontSize={FS} fill="var(--c-axis)">{int(v)}</text></g>)}
        {tx.map((d) => <text key={d} x={X(d)} y={h - 6} textAnchor="middle" fontSize={FS} fill="var(--c-axis)">{numAuto(d)}</text>)}
        {refs.map((r) => <g key={r.label}><path d={`M${L} ${Y(r.value)}H${w - R}`} stroke={r.color} strokeWidth={1.4} strokeDasharray="2 4" /><text x={w - R} y={Y(r.value) - 5} textAnchor="end" fontSize={12} fill={r.color}>{r.label}</text></g>)}
        {fill && (
          <>
            <defs><linearGradient id={gid} x2="0" y2="1"><stop stopColor={fill.color} stopOpacity=".15" /><stop offset="1" stopColor={fill.color} stopOpacity="0" /></linearGradient></defs>
            <path d={`M${X(0)} ${Y(0)}${fill.points.map((p) => `L${X(p.day).toFixed(1)} ${Y(p.stock).toFixed(1)}`).join('')}L${X(fill.points[fill.points.length - 1].day)} ${Y(0)}Z`} fill={`url(#${gid})`} />
          </>
        )}
        {series.map((s) => (
          <g key={s.id}>
            <path d={s.points.map((p, i) => `${i ? 'L' : 'M'}${X(p.day).toFixed(1)} ${Y(p.stock).toFixed(1)}`).join('')} fill="none" stroke={s.color} strokeWidth={2.8} strokeLinejoin="round" strokeLinecap="round" strokeDasharray={s.dash ? '7 6' : undefined} />
            {dots && !s.dash && tx.map((d) => <circle key={d} cx={X(d)} cy={Y(at(s, d))} r={3.6} fill={s.color} stroke="white" strokeWidth={1.2} />)}
          </g>
        ))}
        {hover !== null && <g><path d={`M${X(hover)} ${T}V${h - B}`} stroke="#9aa59d" strokeWidth={1} />{series.map((s) => <circle key={s.id} cx={X(hover)} cy={Y(at(s, hover))} r={5} fill={s.color} stroke="white" strokeWidth={2} />)}</g>}
      </svg>
      {hover !== null && (
        <div className="ctip" style={{ top: T, ...(X(hover) > w / 2 ? { right: w - X(hover) + 12 } : { left: X(hover) + 12 }) }}>
          <b>{numAuto(hover)}. gün</b>
          {series.map((s) => <div key={s.id}><span><i style={{ background: s.color }} />{s.label}</span><b>{int(at(s, hover))} adet</b></div>)}
        </div>
      )}
    </div>
  );
}

/** Aç / kapat özellikli gösterge */
export function Legend({ items, off, onToggle }: { items: { id: string; label: string; color: string }[]; off?: Set<string>; onToggle?: (id: string) => void }) {
  return <div className="legend">{items.map((i) => onToggle
    ? <button key={i.id} type="button" aria-pressed={!off?.has(i.id)} title="Seriyi göster / gizle" onClick={() => onToggle(i.id)}><i style={{ background: i.color }} />{i.label}</button>
    : <span key={i.id}><i style={{ background: i.color }} />{i.label}</span>)}</div>;
}
