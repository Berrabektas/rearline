import { useState } from 'react';
import { useDecisionStore } from '../../store/useDecisionStore';
import { swing } from '../../engine/sensitivity';
import type { SensitivityBar } from '../../types/contract';
import { LEVEL_LABEL } from '../common/LevelBadge';
import { Panel } from '../common/Panel';
import { usd, pct, numAuto } from '../format';

const signedUsd = (x: number) => (Math.abs(x) < 0.5 ? '0 $' : `${x > 0 ? '+' : '-'}${usd(Math.abs(x))}`);
const signedPct = (x: number) => `${x > 0 ? '+' : '-'}${pct(Math.abs(x), 1)}`;

/** Tornado grafiği (±%10 koyu, ±%25 açık), plan/yetki değişim işaretleri, özet cümle ve kırılma noktası */
export default function SensitivityPanel() {
  const sens = useDecisionStore((s) => s.sensitivity);
  const data = useDecisionStore((s) => s.data);
  const cid = useDecisionStore((s) => s.selectedComponentId);
  const bp = useDecisionStore((s) => s.breakPoint);
  const run = useDecisionStore((s) => s.runSensitivity);
  const computeBp = useDecisionStore((s) => s.computeBreakPoint);
  const [busy, setBusy] = useState(false);

  const start = (fn: () => void) => {
    setBusy(true);
    setTimeout(() => { fn(); setBusy(false); }, 20); // önce "hesaplanıyor" yazısı çizilsin
  };

  const stale = sens !== null && sens.forData !== data;
  const r = sens?.result;
  const bars = r?.bars ?? [];
  const max = Math.max(1, ...bars.map(swing));
  const top = bars[0];
  const topLow = top?.shocks?.find((s) => s.pct === Math.min(...top.shocks!.map((x) => x.pct)));
  const topHigh = top?.shocks?.find((s) => s.pct === Math.max(...top.shocks!.map((x) => x.pct)));

  return (
    <Panel
      title="Duyarlılık analizi"
      right={
        <button
          onClick={() => start(run)}
          disabled={busy}
          className="rounded border border-slate-600 px-2 py-0.5 text-[11px] text-slate-200 hover:border-slate-400 disabled:opacity-50"
        >
          {busy ? 'Hesaplanıyor...' : sens ? 'Yeniden çalıştır' : 'Duyarlılık analizini çalıştır'}
        </button>
      }
    >
      {!r ? (
        <div className="text-[11px] text-slate-500">
          Her parametre ±%10 ve ±%25 oynatılır, motor her şokta yeniden çalışır (32 koşu). Sonuç, toplam amaç değerine (maliyet + beklenen ceza) etkisine göre sıralanır.
        </div>
      ) : (
        <div className="space-y-2 text-[11px]">
          {stale && <div className="rounded border border-amber-500/40 px-2 py-1 text-amber-300">Parametreler değişti; sonuç eski veriye ait. Yeniden çalıştırın.</div>}
          {top && topLow && topHigh && (
            <div className="text-slate-200">
              Kararı en çok etkileyen değişken: <span className="font-semibold">{top.label}</span> (-%25 şokta {signedUsd(topLow.objective - r.base_objective_usd)}, +%25 şokta {signedUsd(topHigh.objective - r.base_objective_usd)}).
            </div>
          )}
          <div className="flex items-center justify-between text-[10px] text-slate-500">
            <span>Temel amaç değeri {usd(r.base_objective_usd)} · {r.runs} koşu, {numAuto(r.elapsed_ms, 0)} ms</span>
            <span className="flex items-center gap-2">
              <span className="flex items-center gap-1"><span className="inline-block h-2 w-3 rounded-sm bg-sky-300" />±%10</span>
              <span className="flex items-center gap-1"><span className="inline-block h-2 w-3 rounded-sm bg-sky-300/35" />±%25</span>
            </span>
          </div>
          <ul className="space-y-1">
            {bars.map((b) => <Bar key={b.param} b={b} max={max} active={bp?.param === b.param} onClick={() => start(() => computeBp(b.param))} />)}
          </ul>
          <div className="text-[10px] text-slate-500">Çubuğa tıklayınca o parametrenin seçili bileşen için kırılma noktası hesaplanır.</div>

          {bp && (
            <div className="rounded border border-slate-700 bg-slate-950/40 p-2">
              <div className="font-semibold text-slate-200">Kırılma noktası · {bp.component_id} · {bp.label}</div>
              {[bp.up, bp.down].map((side, i) => (
                <div key={i} className="text-slate-300">
                  {i === 0 ? 'Artışta: ' : 'Azalışta: '}
                  {side.pct === null ? (
                    <span className="text-slate-500">±%{bp.limit_pct} içinde plan ve yetki değişmiyor</span>
                  ) : (
                    <>
                      <span className="font-semibold">{signedPct(side.pct)}</span> değişimde{' '}
                      {side.what === 'AUTHORITY' ? 'yetki seviyesi' : side.what === 'PLAN' ? 'önerilen plan' : 'plan ve yetki seviyesi'} değişiyor
                      <span className="text-slate-400"> → {side.plan_after}, {LEVEL_LABEL[(side.level_after ?? 0) as 0 | 1 | 2]}</span>
                    </>
                  )}
                </div>
              ))}
              <div className="text-[10px] text-slate-500">İkiye bölme ile, {pct(bp.tolerance_pct, 1)} hassasiyetle; {bp.runs} koşu, {numAuto(bp.elapsed_ms, 0)} ms. {bp.component_id !== cid ? 'Seçili bileşen değişti; çubuğa tıklayarak yeniden hesaplayın.' : ''}</div>
            </div>
          )}
        </div>
      )}
    </Panel>
  );
}

function Bar({ b, max, active, onClick }: { b: SensitivityBar; max: number; active: boolean; onClick: () => void }) {
  const base = b.kpi_base ?? 0;
  const d = (b.shocks ?? []).map((s) => ({ pct: s.pct, delta: s.objective - base }));
  const range = (abs: number) => {
    const xs = d.filter((x) => Math.abs(Math.abs(x.pct) - abs) < 1e-9).map((x) => x.delta);
    return xs.length ? [Math.min(0, ...xs), Math.max(0, ...xs)] : [0, 0];
  };
  const [o0, o1] = range(25);
  const [i0, i1] = range(10);
  const pos = (v: number) => 50 + (v / max) * 50; // yüzde: merkez = temel değer
  const tip = d.map((x) => `${x.pct > 0 ? '+' : '-'}%${Math.abs(x.pct)}: ${signedUsd(x.delta)}`).join(' · ');
  return (
    <li>
      <button onClick={onClick} className={`grid w-full grid-cols-[7.5rem_1fr_6.5rem] items-center gap-2 rounded px-1 py-0.5 text-left hover:bg-slate-800/60 ${active ? 'bg-slate-800/80' : ''}`} title={tip}>
        <span className="truncate text-slate-300">{b.label}</span>
        <span className="relative h-3.5 rounded-sm bg-slate-950/60">
          <span className="absolute inset-y-0 left-1/2 w-px bg-slate-600" />
          <span className="absolute inset-y-0 rounded-sm bg-sky-300/35" style={{ left: `${pos(o0)}%`, width: `${Math.max(0.5, pos(o1) - pos(o0))}%` }} />
          <span className="absolute inset-y-[3px] rounded-sm bg-sky-300" style={{ left: `${pos(i0)}%`, width: `${Math.max(0.5, pos(i1) - pos(i0))}%` }} />
        </span>
        <span className="flex flex-wrap justify-end gap-1">
          {b.plan_changed && <span className="rounded border border-amber-500/50 px-1 text-[9px] text-amber-300">plan değişir</span>}
          {b.authority_changed && <span className="rounded border border-red-500/50 px-1 text-[9px] text-red-300">yetki değişir</span>}
          {!b.plan_changed && !b.authority_changed && <span className="text-[9px] text-slate-500">kararlı</span>}
        </span>
      </button>
    </li>
  );
}
