import { useState } from 'react';
import { LEVELS, STATUS, riskPct, type AuthorityPoint, type AuthorityLimits } from '../../store/views';
import { navigate } from '../router';
import { numAuto, pct, usd } from '../format';
import { EmptyState } from '../components';
import { ticks, useSize } from './useSize';

export const LEVEL_COLOR = [STATUS.NORMAL.color, STATUS.UYARI.color, STATUS.KRITIK.color];
const ZONE = ['#e3efe6', '#fbf2df', '#fbe9e5'];

/** Yetki haritası: her sipariş satırı tutar (yatay) ve rota riskine (dikey) göre bir nokta. Zemin, kural sınırlarıdır. */
export function AuthorityMap({ points, limits }: { points: AuthorityPoint[]; limits: AuthorityLimits }) {
  const { ref, w, h } = useSize<HTMLDivElement>(1000, 280);
  const [hover, setHover] = useState<string | null>(null);
  if (points.length === 0) return <EmptyState title="Sipariş satırı yok">Güncel planda haritaya yerleşecek sipariş bulunmuyor.</EmptyState>;
  const L = 48; const R = 16; const T = 12; const B = 30;
  const tx = ticks(Math.max(limits.managerCost * 1.15, ...points.map((p) => p.cost * 1.08), 1) / 1000, w < 560 ? 3 : 6);
  const ty = ticks(Math.min(1, Math.max(limits.managerRisk * 1.05, ...points.map((p) => p.risk * 1.1), 0.1)) * 100);
  const mx = tx[tx.length - 1] * 1000; const my = ty[ty.length - 1] / 100;
  const X = (v: number) => L + (Math.min(v, mx) / mx) * (w - L - R); const Y = (v: number) => T + (1 - Math.min(v, my) / my) * (h - T - B);
  // Etiketler: nokta çevresindeki ilk boş yere konur
  const boxes: [number, number, number, number][] = points.map((p) => [X(p.cost) - 8, Y(p.risk) - 8, X(p.cost) + 8, Y(p.risk) + 8]);
  const place = [...points].sort((a, b) => a.cost - b.cost).map((p) => {
    const tw = p.label.length * 6.7; const x = X(p.cost); const y = Y(p.risk);
    const opt: [number, number][] = [[x + 12, y + 4], [x - tw / 2, y - 14], [x - tw / 2, y + 23], [x - tw / 2, y - 31], [x - 12 - tw, y + 4], [x + 6, y - 48]];
    const free = opt.find(([a, b]) => a > L + 2 && a + tw < w - 2 && b > T + 8 && b < h - B - 2 && !boxes.some((k) => a < k[2] && a + tw > k[0] && b - 11 < k[3] && b + 3 > k[1])) ?? opt[1];
    boxes.push([free[0], free[1] - 11, free[0] + tw, free[1] + 3]);
    return { p, lx: free[0], ly: free[1], far: free[1] < y - 20 };
  });
  const zone = (c: number, r: number, i: number) => <rect x={L} y={Y(r)} width={X(c) - L} height={h - B - Y(r)} fill={ZONE[i]} />;
  const hp = points.find((p) => p.id === hover);
  return (
    <div className="chart" ref={ref} style={{ minHeight: 280 }}>
      <svg viewBox={`0 0 ${w} ${h}`} role="group" aria-label={`Yetki haritası: ${points.map((p) => `${p.label} ${usd(p.cost)}, risk ${riskPct(p.risk)}, ${LEVELS[p.level].label}`).join('; ')}`}>
        {zone(mx, my, 2)}{zone(limits.managerCost, limits.managerRisk, 1)}{zone(limits.autoCost, limits.autoRisk, 0)}
        {ty.map((v) => <text key={v} x={L - 10} y={Y(v / 100) + 4} textAnchor="end" fontSize={12.5} fill="var(--c-axis)">%{numAuto(v)}</text>)}
        {tx.map((v) => <text key={v} x={Math.min(X(v * 1000), w - 14)} y={h - 8} textAnchor="middle" fontSize={12.5} fill="var(--c-axis)">{numAuto(v)}</text>)}
        {place.map(({ p, lx, ly, far }) => (
          <g key={p.id} style={{ cursor: 'pointer' }} role="button" tabIndex={0} aria-label={`${p.label} gerekçesi`} onClick={() => navigate(p.to)} onKeyDown={(e) => { if (e.key === 'Enter') navigate(p.to); }} onPointerEnter={() => setHover(p.id)} onPointerLeave={() => setHover(null)} onFocus={() => setHover(p.id)} onBlur={() => setHover(null)}>
            {far && <path d={`M${X(p.cost)} ${Y(p.risk) - 8}L${X(p.cost)} ${ly + 4}`} stroke="#9aa59d" />}
            <circle cx={X(p.cost)} cy={Y(p.risk)} r={16} fill="transparent" /><circle cx={X(p.cost)} cy={Y(p.risk)} r={hover === p.id ? 8.5 : 7} fill={LEVEL_COLOR[p.level]} stroke="white" strokeWidth={2} />
            <text x={lx} y={ly} fontSize={12} fill="#26332b">{p.label}</text>
          </g>
        ))}
      </svg>
      {hp && <div className="ctip" style={{ top: Math.max(0, Math.min(h - 130, Y(hp.risk) - 110)), ...(X(hp.cost) > w / 2 ? { right: w - X(hp.cost) + 16 } : { left: X(hp.cost) + 16 }) }}><b>{hp.label}</b><div><span>Tutar</span><b>{usd(hp.cost)}</b></div><div><span>Rota riski</span><b>{riskPct(hp.risk)}</b></div><div><span>Fiyat sapması</span><b>{pct(hp.deviation, 1)}</b></div><div><span>Yetki</span><b>{hp.rule ? `${hp.rule} · ` : ''}{LEVELS[hp.level].label}</b></div></div>}
    </div>
  );
}
