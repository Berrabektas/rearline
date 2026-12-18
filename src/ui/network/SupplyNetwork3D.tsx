import { useMemo } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, Line, Html } from '@react-three/drei';
import { QuadraticBezierCurve3, Vector3 } from 'three';
import { effectiveData, useDecisionStore } from '../../store/useDecisionStore';
import { network3dView, type NetworkNode } from '../../engine/selectors';
import { days } from '../format';

/** Tema renklerinin hex karşılıkları (index.css oklch değerlerinden; three.js oklch okuyamaz) */
const C = { otonom: '#0b7643', yonetici: '#9d6300', kriz: '#c52c2a', fg: '#1f1915', muted: '#6e6762', border: '#e2dfdb', ground: '#f2efea', card: '#ffffff', depot: '#d6d0c8' };
const LEVEL = [C.otonom, C.yonetici, C.kriz];
const STATUS: Record<string, string> = { KRITIK: C.kriz, UYARI: C.yonetici, NORMAL: C.otonom };
/** Rota moduna göre kesik deseni (2B ile aynı mantık): [kesik, boşluk] ya da düz */
const DASH: Record<string, [number, number] | null> = { ROAD: null, AIR: [0.08, 0.22], SEA: [0.5, 0.25], MULTIMODAL: [0.35, 0.15] };
const MODE_LABEL: Record<string, string> = { ROAD: 'Kara', AIR: 'Hava', SEA: 'Deniz', MULTIMODAL: 'Çok modlu' };
const REGION_ANGLE: Record<string, number> = {
  'Kuzey Avrupa': -142, 'Doğu Avrupa': -30, 'Uzak Doğu': 20, 'Yurt İçi': 90, 'Yurt İçi / Bölgesel': 145, 'Avrupa Güney': 200,
};
/** Tedarikçi halkası: tuval geniş olduğu için elips */
const RX = 8.6;
const RZ = 4.9;
const COL_H = 3.4;
/** Depo yarıçapı ve sütun aralığı: sütun etiketleri yan yana çakışmasın diye geniş tutulur */
const DEPOT_R = 2.8;
const COL_GAP = 1.15;

function positions(nodes: NetworkNode[]) {
  const unknown = nodes.filter((n) => REGION_ANGLE[n.region] === undefined);
  return new Map(nodes.map((n) => {
    const a = ((REGION_ANGLE[n.region] ?? -90 + (360 / Math.max(1, unknown.length)) * unknown.indexOf(n) + 15) * Math.PI) / 180;
    return [n.id, new Vector3(Math.cos(a) * RX, 0, Math.sin(a) * RZ)] as const;
  }));
}

function arc(to: Vector3, lift: number) {
  const from = to.clone().setY(0).normalize().multiplyScalar(DEPOT_R).setY(0.25);
  const end = to.clone().setY(0.4);
  const mid = from.clone().lerp(end, 0.5).setY(1.4 + lift);
  return new QuadraticBezierCurve3(from, mid, end).getPoints(40);
}

function Label({ children, color = C.fg, muted = false }: { children: React.ReactNode; color?: string; muted?: boolean }) {
  return (
    <div style={{ color, opacity: muted ? 0.55 : 1 }} className="pointer-events-none whitespace-nowrap rounded-md border border-border bg-card/90 px-1.5 py-0.5 text-[10.5px] leading-tight shadow-sm">
      {children}
    </div>
  );
}

/** 3B tedarik ağı: ortada depo ve 5 bileşenin stok sütunları, çevrede tedarikçiler, rota yayları. Düşük poligon, gölgesiz. */
export default function SupplyNetwork3D() {
  const result = useDecisionStore((s) => s.result);
  const data = useDecisionStore(effectiveData);
  const cid = useDecisionStore((s) => s.selectedComponentId);
  const hovered = useDecisionStore((s) => s.hoveredPlanId);
  const view = network3dView(result, data, cid, hovered);
  const pos = useMemo(() => positions(view.nodes), [view.nodes]);

  return (
    <div className="relative h-[400px] w-full overflow-hidden rounded-lg border bg-background">
      <Canvas camera={{ position: [0, 7.2, 11.2], fov: 40 }} dpr={[1, 2]} frameloop="always" gl={{ antialias: true }}>
        <color attach="background" args={[C.ground]} />
        <ambientLight intensity={0.85} />
        <directionalLight position={[5, 10, 6]} intensity={0.9} />
        <mesh rotation-x={-Math.PI / 2} position-y={-0.01} scale={[RX + 1.8, RZ + 1.6, 1]}>
          <circleGeometry args={[1, 64]} />
          <meshBasicMaterial color={C.card} />
        </mesh>

        {/* depo ve stok sütunları */}
        <mesh position={[0, 0.1, 0]}>
          <cylinderGeometry args={[DEPOT_R, DEPOT_R + 0.1, 0.2, 10]} />
          <meshLambertMaterial color={C.depot} flatShading />
        </mesh>
        {/* Depo etiketi tedarikçi yaylarının arasındaki boşlukta (sol ön) */}
        <Html position={[-1.35, 0, 3.0]} center><Label>Depo</Label></Html>
        {view.stocks.map((s, i) => {
          // Sütunlar depoda soldan sağa tek sıra: etiketler yan yana durur, çakışmaz
          const x = (i - (view.stocks.length - 1) / 2) * COL_GAP, z = 0;
          const h = s.height_ratio * COL_H;
          return (
            <group key={s.component_id} position={[x, 0.2, z]}>
              <mesh position-y={h / 2}>
                <boxGeometry args={[0.5, h, 0.5]} />
                <meshLambertMaterial color={STATUS[s.status] ?? C.muted} />
              </mesh>
              {s.selected && (
                <mesh position-y={h / 2}>
                  <boxGeometry args={[0.66, h + 0.14, 0.66]} />
                  <meshBasicMaterial color={C.fg} wireframe />
                </mesh>
              )}
              {/* Etiket sütunun hemen üstünde ve iki satır: yan yana sütunlarda çakışmasın */}
              <Html position={[0, h + 0.45, 0]} center>
                <Label color={s.selected ? C.fg : C.muted}><div style={{ textAlign: 'center' }}><b>{s.component_id.slice(-3)}</b><br />{days(s.dos_days, 1)}</div></Label>
              </Html>
            </group>
          );
        })}

        {/* rota yayları ve tedarikçiler */}
        {view.nodes.map((n, i) => {
          const p = pos.get(n.id)!;
          const pts = arc(p, (i % 3) * 0.25);
          const dash = n.disrupted ? [0.25, 0.2] as [number, number] : DASH[n.route_mode];
          return (
            <group key={n.id}>
              {n.capable && (
                <Line points={pts} color={n.disrupted ? C.kriz : C.muted} lineWidth={1.5} transparent opacity={n.disrupted ? 0.9 : 0.5}
                  dashed={!!dash} dashSize={dash?.[0] ?? 1} gapSize={dash?.[1] ?? 0} />
              )}
              {n.ghost && <Line points={pts} color={C.fg} lineWidth={9} transparent opacity={0.22} />}
              {n.planned && (
                <Line points={pts} color={LEVEL[n.planned.level] ?? C.otonom} lineWidth={4}
                  dashed={!!DASH[n.route_mode]} dashSize={DASH[n.route_mode]?.[0] ?? 1} gapSize={DASH[n.route_mode]?.[1] ?? 0} />
              )}
              {(n.planned || n.ghost) && (
                <Html position={pts[14]} center>
                  <Label muted={!n.planned}>{n.planned && n.ghost && n.ghost.qty !== n.planned.qty ? `x${n.planned.qty} / x${n.ghost.qty}` : n.planned ? `x${n.planned.qty}` : `x${n.ghost!.qty}`}</Label>
                </Html>
              )}
              <mesh position={[p.x, 0.35, p.z]}>
                <octahedronGeometry args={[0.45, 0]} />
                <meshLambertMaterial color={n.disrupted ? C.kriz : n.planned ? LEVEL[n.planned.level] : C.border} transparent opacity={n.capable ? 1 : 0.4} flatShading />
              </mesh>
              <Html position={[p.x, -0.3, p.z]} center>
                <Label color={n.disrupted ? C.kriz : C.fg} muted={!n.capable}>
                  <b>{n.id}</b> {n.disrupted ? 'Kesintide' : MODE_LABEL[n.route_mode] ?? n.route_mode}
                </Label>
              </Html>
            </group>
          );
        })}
        <OrbitControls makeDefault enablePan={false} minDistance={7} maxDistance={22} maxPolarAngle={Math.PI / 2.15} />
      </Canvas>
      <div className="pointer-events-none absolute bottom-2 left-3 text-[11px] text-muted-foreground">
        Sürükle: döndür · Tekerlek: yakınlaştır · Sütun yüksekliği stok ömrü, rengi durum
      </div>
    </div>
  );
}
