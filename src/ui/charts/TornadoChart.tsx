import { useState } from 'react';
import type { TornadoRow } from '../../store/views';
import { pct, usd } from '../format';
import { useSize } from './useSize';

const sg = (v: number) => (Math.abs(v) < 0.05 ? '%0' : `${v > 0 ? '+' : '−'}${pct(Math.abs(v), 1)}`);

/** Tornado: her parametre için en düşük ve en yüksek toplam yük değişimi (başlangıç çizgisine göre) */
export function TornadoChart({ rows, shock, selected, onSelect }: { rows: TornadoRow[]; shock: number; selected: string; onSelect: (p: string) => void }) {
  const { ref, w, h } = useSize<HTMLDivElement>(726, 380);
  const [hover, setHover] = useState<string | null>(null);
  const L = Math.min(170, w * 0.25); const PAD = 62;
  const lo = Math.min(0, ...rows.flatMap((r) => [r.low, r.high])); const hi = Math.max(0, ...rows.flatMap((r) => [r.low, r.high]));
  const X = (v: number) => L + PAD + ((v - lo) / (hi - lo || 1)) * (w - L - 2 * PAD);
  const rh = h / rows.length; const bh = Math.min(31, rh * 0.58);
  return (
    <div className="chart" ref={ref} style={{ minHeight: rows.length * 34 }}>
      <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={rows.map((r) => `${r.label}: ${sg(r.low)} / ${sg(r.high)}`).join(', ')}>
        <path d={`M${X(0)} 0V${h}`} stroke="#bcc6bf" />
        {rows.map((r, i) => {
          const a = Math.min(r.low, r.high, 0); const b = Math.max(r.low, r.high, 0); const y = i * rh + (rh - bh) / 2; const on = selected === r.param;
          return (
            <g key={r.param} style={{ cursor: 'pointer' }} role="button" tabIndex={0} aria-label={`${r.label} ayrıntısı`} onClick={() => onSelect(r.param)} onKeyDown={(e) => { if (e.key === 'Enter') onSelect(r.param); }} onPointerEnter={() => setHover(r.param)} onPointerLeave={() => setHover(null)}>
              <rect x={0} y={i * rh + 2} width={w} height={rh - 4} rx={10} fill={on ? '#f3f8f4' : 'transparent'} />
              <text x={10} y={y + bh / 2 + 5} fontSize={14.5} fill="#39443d" fontWeight={on ? 600 : 400}>{r.label}</text>
              {a < 0 && <rect x={X(a)} y={y} width={Math.max(1, X(0) - X(a))} height={bh} rx={5} fill="#9ebcab" />}
              {b > 0 && <rect x={X(0) + 1} y={y} width={Math.max(1, X(b) - X(0))} height={bh} rx={5} fill="#396450" />}
              <text x={X(a) - 9} y={y + bh / 2 + 5} textAnchor="end" fontSize={13} fill="var(--c-axis)">{sg(a)}</text>
              <text x={X(b) + 9} y={y + bh / 2 + 5} fontSize={13} fill="var(--c-axis)">{sg(b)}</text>
            </g>
          );
        })}
      </svg>
      {hover && (() => { const i = rows.findIndex((r) => r.param === hover); const r = rows[i]; if (!r) return null; return <div className="ctip" style={{ right: 6, top: Math.min(h - 74, Math.max(0, i * rh - 70)) }}><b>{r.label}</b><div><span>−%{shock}</span><b>{usd(r.lowUsd)}</b></div><div><span>+%{shock}</span><b>{usd(r.highUsd)}</b></div></div>; })()}
    </div>
  );
}
