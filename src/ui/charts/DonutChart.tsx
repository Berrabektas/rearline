import { useState } from 'react';

export interface Slice { label: string; value: number; color: string; text: string }
/** Halka grafik. Dilimler arasında ince boşluk; ortada özet, üzerine gelince dilimin değeri. */
export function DonutChart({ slices, center, caption, size = 190 }: { slices: Slice[]; center: string; caption: string; size?: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const list = slices.filter((s) => s.value > 0);
  const sum = list.reduce((a, s) => a + s.value, 0);
  const gap = list.length > 1 ? 0.8 : 0;
  let at = 0;
  const h = hover === null ? null : list[hover];
  return (
    <div className="donut" style={{ width: size, height: size }}>
      <svg viewBox="0 0 200 200" width="100%" height="100%" role="img" aria-label={`${center} ${caption}. ${list.map((s) => `${s.label}: ${s.text}`).join(', ')}`}>
        {sum === 0 && <circle cx={100} cy={100} r={80} fill="none" stroke="#eff1ee" strokeWidth={23} />}
        {list.map((s, i) => {
          const p = (100 * s.value) / sum; const off = at; at += p;
          return <circle key={s.label} cx={100} cy={100} r={80} fill="none" stroke={s.color} strokeWidth={hover === i ? 27 : 23} pathLength={100} strokeDasharray={`${Math.max(0.4, p - gap)} 100`} strokeDashoffset={-off} transform="rotate(-90 100 100)" style={{ transition: 'stroke-width 150ms' }} onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)} />;
        })}
        <text x={100} y={104} textAnchor="middle" fontSize={(h ? h.text : center).length > 8 ? 21 : 28} fill="#1a2e25" style={{ fontFamily: "'Inter Rearline', Arial" }}>{h ? h.text : center}</text>
        <text x={100} y={125} textAnchor="middle" fontSize={13} fill="#647069" style={{ fontFamily: "'Inter Rearline', Arial" }}>{h ? h.label : caption}</text>
      </svg>
    </div>
  );
}
