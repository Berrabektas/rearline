import { useState } from 'react';
import type { Scenario1Data } from '../../types/contract';
import { LEVELS, MODE, riskPct, type SupplierRow } from '../../store/views';
import { navigate } from '../router';
import { days, int } from '../format';

const W = 760; const H = 478;
/**
 * Şematik tedarik ağı: kaynak → (ana liman | alternatif hat) → ana tesis.
 * Deniz yolu kaynakları ana liman üzerinden, diğerleri alternatif hattan bağlanır. Çizgi kalınlığı plandaki adetle artar.
 */
export function SupplyNetwork({ rows, data, componentId }: { rows: SupplierRow[]; data: Scenario1Data; componentId?: string }) {
  const [hover, setHover] = useState<string | null>(null);
  const modes = data.disruption_event.affected_route_modes;
  const viaPort = (r: SupplierRow) => modes.includes(r.s.route_mode);
  const list = componentId ? rows.filter((r) => r.components.includes(componentId)) : rows;
  const qty = (r: SupplierRow) => r.orders.filter((o) => !componentId || o.line.component_id === componentId).reduce((a, o) => a + o.line.qty, 0);
  const maxQ = Math.max(1, ...list.map(qty));
  const step = (H - 88) / Math.max(1, list.length - 1);
  const alt = list.filter((r) => !viaPort(r) && r.active).length;
  const portOpen = list.some((r) => viaPort(r) && r.active);
  const C = (ok: boolean) => (ok ? '#396450' : '#c46a58');
  const h = list.find((r) => r.s.id === hover);
  const hy = h ? (list.length === 1 ? H / 2 : 45 + list.indexOf(h) * step) : 0;
  return (
    <div className="chart" style={{ minHeight: 300 }}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet" role="img" aria-label={`Tedarik ağı: ${list.map((r) => `${r.s.id} ${r.active ? 'aktif' : 'kesintide'}`).join(', ')}`}>
        {list.map((r, i) => {
          const y = list.length === 1 ? H / 2 : 45 + i * step; const c = C(r.active); const ty = viaPort(r) ? 116 : 333; const q = qty(r);
          const dim = hover !== null && hover !== r.s.id;
          return (
            <g key={r.s.id} role="link" tabIndex={0} aria-label={`${r.s.id} profilini aç`} style={{ cursor: 'pointer', opacity: dim ? 0.4 : 1, transition: 'opacity 150ms' }} onClick={() => navigate(`/ag/tedarikciler/${r.s.id}`)} onKeyDown={(e) => { if (e.key === 'Enter') navigate(`/ag/tedarikciler/${r.s.id}`); }} onPointerEnter={() => setHover(r.s.id)} onPointerLeave={() => setHover(null)}>
              <path d={`M137 ${y} C230 ${y} 209 ${ty} 303 ${ty}`} fill="none" stroke={c} strokeDasharray={r.active ? undefined : '7 6'} strokeWidth={q > 0 ? 2 + (3.5 * q) / maxQ : 2} strokeOpacity={r.active && q === 0 ? 0.45 : 1} />
              <rect x={16} y={y - 23} width={121} height={46} rx={13} fill={c} fillOpacity={0.08} />
              <circle cx={38} cy={y} r={4} fill={c} /><text x={88} y={y + 5} textAnchor="middle" fontSize={15} fill={c}>{r.s.id}</text>
              {q > 0 && <text x={148} y={y + (y > 300 ? 19 : -9)} fontSize={12.5} fill="#647069">{int(q)} adet</text>}
            </g>
          );
        })}
        <path d="M458 116C552 116 521 224 605 224" stroke={C(portOpen)} strokeWidth={2} fill="none" strokeDasharray={portOpen ? undefined : '7 6'} />
        <rect x={302} y={78} width={156} height={76} fill={C(portOpen)} fillOpacity={0.08} stroke={C(portOpen)} rx={17} /><text x={380} y={111} textAnchor="middle" fontSize={16} fill={C(portOpen)}>Ana liman</text>
        <text x={380} y={132} textAnchor="middle" fontSize={13} fill="#647069">{portOpen ? 'Açık' : `Kapalı · ${days(data.disruption_event.expected_delay_days)}`}</text>
        <path d="M458 333C552 333 521 224 605 224" stroke={C(alt > 0)} strokeWidth={alt > 0 ? 3 : 2} fill="none" strokeDasharray={alt > 0 ? undefined : '7 6'} />
        <rect x={302} y={295} width={156} height={76} fill={C(alt > 0)} fillOpacity={0.08} stroke={C(alt > 0)} rx={17} /><text x={380} y={328} textAnchor="middle" fontSize={16} fill={C(alt > 0)}>Alternatif hat</text>
        <text x={380} y={349} textAnchor="middle" fontSize={13} fill="#647069">{alt > 0 ? `${alt} aktif kaynak` : 'Aktif kaynak yok'}</text>
        <rect x={600} y={187} width={140} height={74} rx={17} fill="#315747" /><text x={670} y={230} textAnchor="middle" fontSize={16} fill="white">Ana tesis</text>
      </svg>
      {h && <div className="ctip" style={{ left: '25%', top: `${Math.min(70, (hy / H) * 100)}%` }}><b>{h.s.name}</b><div><span>Rota</span><b>{MODE[h.s.route_mode] ?? h.s.route_mode}</b></div><div><span>Teslim</span><b>{days(h.s.lead_time_days)}</b></div><div><span>Risk</span><b>{riskPct(h.s.route_disruption_risk)}</b></div>{h.orders.filter((o) => !componentId || o.line.component_id === componentId).map((o) => <div key={o.line.component_id}><span>{o.line.component_id} · {int(o.line.qty)} adet</span><b>{LEVELS[o.level].label}</b></div>)}</div>}
    </div>
  );
}
