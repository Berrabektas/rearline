import type { AuthorityPath } from '../../store/views';
import { LEVELS } from '../../store/views';

const COL = ['#396450', '#916421', '#a53f32'];
/** Satırın ilk yetki seviyesi (R-01 → R-02 → R-03). Motorun izlediği yol koyu, diğerleri soluk çizilir. */
export function AuthorityTree({ path }: { path: AuthorityPath | null }) {
  const rule = path?.rule ?? null;
  const step = rule === 'R-01' ? 1 : rule === 'R-02' ? 2 : rule === 'R-03' ? 3 : 0;
  const P = ({ d, on }: { d: string; on: boolean }) => <path d={d} fill="none" stroke={on ? '#315747' : '#7c9286'} strokeWidth={on ? 3.4 : 2} strokeOpacity={on || step === 0 ? 1 : 0.35} strokeLinecap="round" strokeLinejoin="round" />;
  const Box = ({ x, y, w, t, c, on, q }: { x: number; y: number; w: number; t: string; c?: string; on: boolean; q?: boolean }) => (
    <g opacity={on || step === 0 ? 1 : 0.42}><rect x={x} y={y} width={w} height={64} rx={15} fill={q ? '#f1f4f1' : c} fillOpacity={q ? 1 : 0.1} stroke={on && step > 0 ? (c ?? '#315747') : 'none'} strokeWidth={1.8} /><text x={x + w / 2} y={y + 38} textAnchor="middle" fontSize={16} fill={c ?? '#17251f'} fontWeight={on && step > 0 ? 600 : 400}>{t}</text></g>
  );
  return (
    <div className="chart" style={{ minHeight: 280 }}>
      <svg viewBox="0 0 710 392" preserveAspectRatio="xMidYMid meet" role="img" aria-label={path ? `${path.title}: ${rule ?? 'satır yok'}, ${LEVELS[path.final].label}` : 'Yetki karar ağacı'}>
        <P d="M351 57h124l-7 -5m7 5 -7 5" on={step === 1} /><P d="M186 89v74l-5 -7m5 7 5 -7" on={step >= 2} />
        <P d="M351 195h124l-7 -5m7 5 -7 5" on={step === 2} /><P d="M186 227v74l-5 -7m5 7 5 -7" on={step === 3} />
        <Box x={21} y={25} w={330} t="Otonom koşulları sağlandı mı?" q on={step >= 1} /><Box x={475} y={25} w={210} t="R-01 · Otonom" c={COL[0]} on={step === 1} />
        <Box x={21} y={163} w={330} t="Yönetici koşulları sağlandı mı?" q on={step >= 2} /><Box x={475} y={163} w={210} t="R-02 · Yönetici" c={COL[1]} on={step === 2} />
        <Box x={21} y={301} w={330} t="R-03 · Kriz Masası" c={COL[2]} on={step === 3} />
        {[[414, 47, 'Evet'], [215, 128, 'Hayır'], [414, 185, 'Evet'], [215, 266, 'Hayır']].map(([x, y, t]) => <text key={`${x}${y}`} x={x} y={y} textAnchor="middle" fontSize={13} fill="#647069">{t}</text>)}
      </svg>
    </div>
  );
}
