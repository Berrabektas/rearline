import { useState } from 'react';
import { useDecisionStore } from '../../store/useDecisionStore';
import { swing } from '../../engine/sensitivity';
import type { SensitivityBar } from '../../types/contract';
import { LEVEL_LABEL } from '../common/LevelBadge';
import { Details } from '../common/Details';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { usd, pct, numAuto } from '../format';

const signedUsd = (x: number) => (Math.abs(x) < 0.5 ? '0 $' : `${x > 0 ? '+' : '-'}${usd(Math.abs(x))}`);
const signedPct = (x: number) => `${x > 0 ? '+' : '-'}${pct(Math.abs(x), 1)}`;

/** Tornado (±%10 koyu, ±%25 açık), plan/yetki değişim işaretleri, özet cümle ve kırılma noktası */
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
    setTimeout(() => { fn(); setBusy(false); }, 20);
  };

  const stale = sens !== null && sens.forData !== data;
  const r = sens?.result;
  const bars = r?.bars ?? [];
  const max = Math.max(1, ...bars.map(swing));
  const top = bars[0];
  const topLow = top?.shocks?.find((s) => s.pct === Math.min(...top.shocks!.map((x) => x.pct)));
  const topHigh = top?.shocks?.find((s) => s.pct === Math.max(...top.shocks!.map((x) => x.pct)));

  return (
    <div className="space-y-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-sm font-medium">Duyarlılık analizi</div>
        <Button size="sm" variant={sens ? 'outline' : 'default'} onClick={() => start(run)} disabled={busy}>
          {busy ? 'Hesaplanıyor...' : sens ? 'Yeniden çalıştır' : 'Duyarlılık analizini çalıştır'}
        </Button>
      </div>
      {!r ? (
        <div className="text-muted-foreground">Her parametre ±%10 ve ±%25 oynatılır, motor her şokta yeniden çalışır. Sonuç toplam amaca (maliyet + beklenen ceza) etkisine göre sıralanır.</div>
      ) : (
        <>
          {stale && <div className="rounded-lg border bg-muted px-3 py-1.5">Parametreler değişti; sonuç eski veriye ait. Yeniden çalıştırın.</div>}
          {top && topLow && topHigh && (
            <div className="text-sm">
              Kararı en çok etkileyen değişken: <span className="font-medium">{top.label}</span>{' '}
              <span className="text-xs text-muted-foreground">(-%25: {signedUsd(topLow.objective - r.base_objective_usd)}, +%25: {signedUsd(topHigh.objective - r.base_objective_usd)})</span>
            </div>
          )}
          <ul className="space-y-0.5">
            {bars.map((b) => <Bar key={b.param} b={b} max={max} active={bp?.param === b.param} onClick={() => start(() => computeBp(b.param))} />)}
          </ul>
          <div className="flex flex-wrap items-center justify-between gap-2 text-muted-foreground">
            <span>Çubuğa tıklayınca seçili bileşen için kırılma noktası hesaplanır.</span>
            <span className="flex items-center gap-2">
              <span className="flex items-center gap-1"><span className="inline-block h-2 w-3 rounded-sm bg-primary" />±%10</span>
              <span className="flex items-center gap-1"><span className="inline-block h-2 w-3 rounded-sm bg-primary/25" />±%25</span>
            </span>
          </div>

          {bp && (
            <div className="rounded-lg border p-3">
              <div className="mb-1 font-medium">Kırılma noktası · {bp.component_id} · {bp.label}</div>
              {[bp.up, bp.down].map((side, i) => (
                <div key={i}>
                  {i === 0 ? 'Artışta: ' : 'Azalışta: '}
                  {side.pct === null ? (
                    <span className="text-muted-foreground">±%{bp.limit_pct} içinde plan ve yetki değişmiyor</span>
                  ) : (
                    <>
                      <span className="font-medium">{signedPct(side.pct)}</span> değişimde{' '}
                      {side.what === 'AUTHORITY' ? 'yetki seviyesi' : side.what === 'PLAN' ? 'önerilen plan' : 'plan ve yetki seviyesi'} değişiyor
                      <span className="text-muted-foreground"> → {side.plan_after}, {LEVEL_LABEL[(side.level_after ?? 0) as 0 | 1 | 2]}</span>
                    </>
                  )}
                </div>
              ))}
              {bp.component_id !== cid && <div className="mt-1 text-muted-foreground">Seçili bileşen değişti; çubuğa tıklayarak yeniden hesaplayın.</div>}
            </div>
          )}
          <Details summary={`Temel amaç ${usd(r.base_objective_usd)} · ${r.runs} koşu, ${numAuto(r.elapsed_ms, 0)} ms`}>
            <div className="text-muted-foreground">
              Her parametre ±%10 ve ±%25 oynatılır, motor her şokta yeniden çalışır. Kırılma noktası ikiye bölme ile{bp ? `, ${pct(bp.tolerance_pct, 1)} hassasiyetle (${bp.runs} koşu, ${numAuto(bp.elapsed_ms, 0)} ms)` : ''} bulunur.
            </div>
          </Details>
        </>
      )}
    </div>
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
  const pos = (v: number) => 50 + (v / max) * 50;
  const tip = d.map((x) => `${x.pct > 0 ? '+' : '-'}%${Math.abs(x.pct)}: ${signedUsd(x.delta)}`).join(' · ');
  return (
    <li>
      <button onClick={onClick} title={tip} className={cn('grid w-full grid-cols-[8rem_1fr_6.5rem] items-center gap-2 rounded-md px-1.5 py-1 text-left hover:bg-muted', active && 'bg-muted')}>
        <span className="truncate">{b.label}</span>
        <span className="relative h-3.5 rounded-sm bg-muted/60">
          <span className="absolute inset-y-0 left-1/2 w-px bg-foreground/30" />
          <span className="absolute inset-y-0 rounded-sm bg-primary/25" style={{ left: `${pos(o0)}%`, width: `${Math.max(0.5, pos(o1) - pos(o0))}%` }} />
          <span className="absolute inset-y-[3px] rounded-sm bg-primary" style={{ left: `${pos(i0)}%`, width: `${Math.max(0.5, pos(i1) - pos(i0))}%` }} />
        </span>
        <span className="flex flex-wrap justify-end gap-1">
          {b.plan_changed && <Badge variant="outline" className="h-4 px-1 text-[10px]">plan değişir</Badge>}
          {b.authority_changed && <Badge variant="outline" className="h-4 px-1 text-[10px]">yetki değişir</Badge>}
          {!b.plan_changed && !b.authority_changed && <span className="text-[10px] text-muted-foreground">kararlı</span>}
        </span>
      </button>
    </li>
  );
}
