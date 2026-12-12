import { effectiveData, useDecisionStore } from '../../store/useDecisionStore';
import { networkView, type NetworkNode } from '../../engine/selectors';
import { LEVEL_LABEL } from '../common/LevelBadge';
import { num, days } from '../format';
import type { AuthorityLevel } from '../../types/contract';

/** Rota moduna göre çizgi deseni */
const DASH: Record<string, string | undefined> = { ROAD: undefined, AIR: '2 5', SEA: '12 6', MULTIMODAL: '10 4 2 4' };
const MODE_LABEL: Record<string, string> = { ROAD: 'Kara', AIR: 'Hava', SEA: 'Deniz', MULTIMODAL: 'Çok modlu' };
const LEVEL_COLOR = ['var(--otonom)', 'var(--yonetici)', 'var(--kriz)'];

/** Bölgeye göre yerleşim (derece, 0 = sağ, saat yönünde). Bilinmeyen bölgeler boş açılara dağıtılır. */
const REGION_ANGLE: Record<string, number> = {
  'Kuzey Avrupa': -90,
  'Doğu Avrupa': -30,
  'Uzak Doğu': 20,
  'Yurt İçi': 90,
  'Yurt İçi / Bölgesel': 145,
  'Avrupa Güney': 200,
};

const W = 760;
const H = 400;
const CX = W / 2;
const CY = H / 2;
const NODE_W = 150;
const NODE_H = 42;

function layout(nodes: NetworkNode[]): Map<string, { x: number; y: number }> {
  const pos = new Map<string, { x: number; y: number }>();
  const unknown = nodes.filter((n) => REGION_ANGLE[n.region] === undefined);
  nodes.forEach((n) => {
    const a = REGION_ANGLE[n.region] ?? -90 + (360 / Math.max(1, unknown.length)) * unknown.indexOf(n) + 15;
    const r = (a * Math.PI) / 180;
    pos.set(n.id, { x: CX + Math.cos(r) * 285, y: CY + Math.sin(r) * 150 });
  });
  return pos;
}

const short = (s: string, n = 24) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** 2B tedarik ağı: depo ortada, tedarikçiler bölgelerine göre çevrede. Rota modu çizgi deseni; kesinti kırmızı kesikli;
 *  seçilen plan satırları kalın ve yetki seviyesi renginde; plan kartında üzerine gelinen aday hayalet çizgi. */
export default function SupplyNetwork2D() {
  const result = useDecisionStore((s) => s.result);
  const data = useDecisionStore(effectiveData);
  const cid = useDecisionStore((s) => s.selectedComponentId);
  const hovered = useDecisionStore((s) => s.hoveredPlanId);
  const { nodes, ghost_label } = networkView(result, data, cid, hovered);
  const pos = layout(nodes);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-sm font-medium">Tedarik ağı · {cid}</div>
        <div className="text-xs text-muted-foreground">{ghost_label ? <>Üzerine gelinen: <span className="text-foreground">{ghost_label}</span></> : 'Plan kartına gelince aday plan hayalet çizgiyle görünür'}</div>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`${cid} tedarik ağı`}>
        {/* bağlantılar */}
        {nodes.map((n) => {
          if (!n.capable) return null;
          const p = pos.get(n.id)!;
          const base = n.disrupted
            ? { stroke: 'var(--kriz)', dash: '5 5', width: 1.5, opacity: 0.9 }
            : { stroke: 'var(--muted-foreground)', dash: DASH[n.route_mode], width: 1.5, opacity: 0.45 };
          return (
            <g key={`e-${n.id}`}>
              <line x1={CX} y1={CY} x2={p.x} y2={p.y} stroke={base.stroke} strokeWidth={base.width} strokeDasharray={base.dash} strokeOpacity={base.opacity} />
              {n.ghost && (
                <line x1={CX} y1={CY} x2={p.x} y2={p.y} stroke="var(--foreground)" strokeOpacity={0.28} strokeWidth={9} strokeLinecap="round" />
              )}
              {n.planned && (
                <line x1={CX} y1={CY} x2={p.x} y2={p.y} stroke={LEVEL_COLOR[n.planned.level] ?? LEVEL_COLOR[0]} strokeWidth={4} strokeDasharray={DASH[n.route_mode]} strokeLinecap="round">
                  <title>{`${n.id} x${n.planned.qty} · ${LEVEL_LABEL[n.planned.level as AuthorityLevel]}`}</title>
                </line>
              )}
              {(n.planned || n.ghost) && (
                <EdgeLabel x={(CX + p.x) / 2} y={(CY + p.y) / 2} text={n.planned && n.ghost && n.ghost.qty !== n.planned.qty ? `x${n.planned.qty} / x${n.ghost.qty}` : n.planned ? `x${n.planned.qty}` : `x${n.ghost!.qty}`} ghost={!n.planned} />
              )}
            </g>
          );
        })}

        {/* depo */}
        <g>
          <rect x={CX - 52} y={CY - 24} width={104} height={48} rx={12} fill="var(--primary)" />
          <text x={CX} y={CY - 4} textAnchor="middle" fontSize={13} fontWeight={600} fill="var(--primary-foreground)">Depo</text>
          <text x={CX} y={CY + 13} textAnchor="middle" fontSize={11} fill="var(--primary-foreground)" opacity={0.75}>{cid}</text>
        </g>

        {/* tedarikçiler */}
        {nodes.map((n) => {
          const p = pos.get(n.id)!;
          const x = Math.min(W - NODE_W - 2, Math.max(2, p.x - NODE_W / 2));
          const y = Math.min(H - NODE_H - 2, Math.max(2, p.y - NODE_H / 2));
          const ring = n.disrupted ? 'var(--kriz)' : n.planned ? (LEVEL_COLOR[n.planned.level] ?? 'var(--border)') : 'var(--border)';
          return (
            <g key={n.id} opacity={n.capable ? 1 : 0.4}>
              <title>{`${n.id} · ${n.name} · ${n.region} · ${MODE_LABEL[n.route_mode] ?? n.route_mode} · ${days(n.lead_time_days)} · risk ${num(n.route_risk)}${n.disrupted ? ' · kesintide' : ''}${n.capable ? '' : ' · bu bileşeni üretmiyor'}`}</title>
              <rect x={x} y={y} width={NODE_W} height={NODE_H} rx={10} fill="var(--card)" stroke={ring} strokeWidth={n.planned || n.disrupted ? 1.5 : 1} strokeDasharray={n.disrupted ? '4 3' : undefined} />
              <text x={x + 10} y={y + 17} fontSize={12} fontWeight={600} fill="var(--foreground)">
                {n.id}
                <tspan fontWeight={400} fill={n.disrupted ? 'var(--kriz)' : 'var(--muted-foreground)'}>{`  ${n.disrupted ? 'Kesintide' : MODE_LABEL[n.route_mode] ?? n.route_mode}`}</tspan>
              </text>
              <text x={x + 10} y={y + 32} fontSize={10.5} fill="var(--muted-foreground)">{short(n.name)}</text>
            </g>
          );
        })}
      </svg>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {Object.entries(MODE_LABEL).map(([m, l]) => (
          <span key={m} className="flex items-center gap-1.5">
            <svg width="22" height="6" aria-hidden><line x1="0" y1="3" x2="22" y2="3" stroke="var(--muted-foreground)" strokeWidth="2" strokeDasharray={DASH[m]} /></svg>
            {l}
          </span>
        ))}
        <span className="flex items-center gap-1.5">
          <svg width="22" height="6" aria-hidden><line x1="0" y1="3" x2="22" y2="3" stroke="var(--kriz)" strokeWidth="2" strokeDasharray="5 5" /></svg>
          Kesinti
        </span>
        <span className="flex items-center gap-1.5">
          <svg width="22" height="8" aria-hidden><line x1="0" y1="4" x2="22" y2="4" stroke="var(--yonetici)" strokeWidth="4" strokeLinecap="round" /></svg>
          Seçilen plan (yetki rengi)
        </span>
        <span className="flex items-center gap-1.5">
          <svg width="22" height="10" aria-hidden><line x1="2" y1="5" x2="20" y2="5" stroke="var(--foreground)" strokeOpacity="0.28" strokeWidth="8" strokeLinecap="round" /></svg>
          Üzerine gelinen plan
        </span>
      </div>
    </div>
  );
}

function EdgeLabel({ x, y, text, ghost }: { x: number; y: number; text: string; ghost: boolean }) {
  const w = 12 + text.length * 6.6;
  return (
    <g>
      <rect x={x - w / 2} y={y - 10} width={w} height={20} rx={10} fill="var(--card)" stroke="var(--border)" />
      <text x={x} y={y + 4} textAnchor="middle" fontSize={11} fontWeight={600} fill={ghost ? 'var(--muted-foreground)' : 'var(--foreground)'}>{text}</text>
    </g>
  );
}
