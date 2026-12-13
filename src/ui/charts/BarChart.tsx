import { useState } from 'react';
import { navigate } from '../router';
import { EmptyState } from '../components';
import { useSize } from './useSize';

export interface BarPart { label: string; value: number; color: string; /** Koyu zeminde beyaz yazı */ dark?: boolean }
export interface BarRow { id: string; label: string; parts: BarPart[]; text: string; to?: string }
export interface BarRef { value: number; label: string; color: string }

/** Yatay (yığılmış) çubuk. Toplam çubuğun ucunda, sığan parçaların değeri içinde; eşikler dikey çizgi. Satır tıklanabilir. */
export function BarChart({ rows, fmt, refs = [], label, selected, onSelect, rowHeight = 46, max }: { rows: BarRow[]; fmt: (v: number) => string; refs?: BarRef[]; label: string; selected?: string; onSelect?: (id: string) => void; rowHeight?: number; max?: number }) {
  const { ref, w, h } = useSize<HTMLDivElement>(640, rows.length * rowHeight + (refs.length ? 26 : 0));
  const [hover, setHover] = useState<string | null>(null);
  if (rows.length === 0) return <EmptyState title="Gösterilecek veri yok" />;
  const T = refs.length ? 26 : 0;
  const L = Math.min(w * 0.36, 22 + 8.2 * Math.max(...rows.map((r) => r.label.length)));
  const R = 16 + 7.6 * Math.max(...rows.map((r) => r.text.length));
  const sum = (r: BarRow) => r.parts.reduce((a, p) => a + p.value, 0);
  const top = Math.max(max ?? 0, ...rows.map(sum), ...refs.map((r) => r.value)) || 1;
  const X = (v: number) => L + (v / top) * Math.max(40, w - L - R);
  const rh = (h - T) / rows.length; const bh = Math.min(26, rh * 0.56);
  const hr = rows.findIndex((r) => r.id === hover);
  return (
    <div className="chart" ref={ref} style={{ minHeight: rows.length * rowHeight + T }}>
      <svg viewBox={`0 0 ${w} ${h}`} role={onSelect || rows.some((r) => r.to) ? 'group' : 'img'} aria-label={`${label}: ${rows.map((r) => `${r.label} ${r.text}${r.parts.length > 1 ? ` (${r.parts.map((p) => `${p.label} ${fmt(p.value)}`).join(', ')})` : ''}`).join('; ')}`}>
        {rows.map((r, i) => {
          const y = T + i * rh + (rh - bh) / 2; let at = 0;
          const go = onSelect ? () => onSelect(r.id) : r.to ? () => navigate(r.to!) : undefined;
          const parts = r.parts.filter((p) => p.value > 0);
          return (
            <g key={r.id} style={go ? { cursor: 'pointer' } : undefined} {...(go ? { role: 'button', tabIndex: 0, 'aria-label': `${r.label}: ${r.text}`, onClick: go, onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter') go(); } } : {})} onPointerEnter={() => setHover(r.id)} onPointerLeave={() => setHover(null)} onFocus={() => setHover(r.id)} onBlur={() => setHover(null)}>
              <rect x={0} y={T + i * rh + 2} width={w} height={rh - 4} rx={10} fill={selected === r.id || (go && hover === r.id) ? '#f3f8f4' : 'transparent'} />
              <text x={4} y={y + bh / 2 + 5} fontSize={13.5} fill="#26332b" fontWeight={selected === r.id ? 650 : 550}>{r.label}</text>
              {parts.map((p, n) => {
                const x = X(at); at += p.value; const pw = Math.max(2, X(at) - x - (n < parts.length - 1 ? 2 : 0)); const t = fmt(p.value);
                return <g key={p.label}><rect x={x} y={y} width={pw} height={bh} rx={4} fill={p.color} />{r.parts.length > 1 && bh >= 18 && pw > t.length * 7.2 + 10 && <text x={x + pw / 2} y={y + bh / 2 + 4.5} textAnchor="middle" fontSize={12} fill={p.dark ? '#fff' : '#26332b'}>{t}</text>}</g>;
              })}
            </g>
          );
        })}
        {refs.map((r) => <g key={r.label} pointerEvents="none"><path d={`M${X(r.value)} ${T - 6}V${h}`} stroke={r.color} strokeWidth={1.5} strokeDasharray="4 4" /><text x={Math.min(w - r.label.length * 3.4, X(r.value))} y={12} textAnchor="middle" fontSize={12} fill="var(--c-axis)">{r.label}</text></g>)}
        {rows.map((r, i) => <text key={r.id} x={X(sum(r)) + 10} y={T + (i + 0.5) * rh + 5} fontSize={13.5} fontWeight={600} fill="#26332b" stroke="white" strokeWidth={refs.length ? 6 : 0} paintOrder="stroke" pointerEvents="none">{r.text}</text>)}
      </svg>
      {hr >= 0 && rows[hr].parts.length > 1 && <div className="ctip" style={{ right: 4, ...(hr < rows.length / 2 ? { top: T + (hr + 1) * rh - 4 } : { bottom: h - T - hr * rh - 4 }) }}><b>{rows[hr].label}</b>{rows[hr].parts.map((p) => <div key={p.label}><span><i style={{ background: p.color }} />{p.label}</span><b>{fmt(p.value)}</b></div>)}<div><span>Toplam</span><b>{rows[hr].text}</b></div></div>}
    </div>
  );
}
