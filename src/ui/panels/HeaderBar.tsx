import { useDecisionStore } from '../../store/useDecisionStore';
import { statusSummary } from '../../engine/selectors';
import { LevelBadge } from '../common/LevelBadge';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { usd, int } from '../format';
import type { ReactNode } from 'react';

function Stat({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: 'kriz' | 'otonom' }) {
  return (
    <div className="min-w-0">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className={`whitespace-nowrap text-[28px] leading-9 font-semibold tabular-nums ${tone === 'kriz' ? 'text-kriz' : tone === 'otonom' ? 'text-otonom' : ''}`}>{value}</div>
      {sub && <div className="truncate text-xs text-muted-foreground">{sub}</div>}
    </div>
  );
}

/** Durum özeti: ürün ve kesinti olayı, üç büyük rakam, acil bütçe çubuğu */
export default function HeaderBar() {
  const data = useDecisionStore((s) => s.data);
  const result = useDecisionStore((s) => s.result);
  const audit = useDecisionStore((s) => s.audit);
  const ev = data.disruption_event;
  const p = result.portfolio;
  const s = statusSummary(result, audit);
  const fill = p.budget_usd > 0 ? Math.min(100, (p.total_cost_usd / p.budget_usd) * 100) : 0;
  const r05 = result.authority.hits.find((h) => h.rule_id === 'R-05');

  return (
    <Card className="grid gap-x-8 gap-y-4 px-5 py-4 shadow-[var(--shadow-card)] ring-border lg:grid-cols-[minmax(220px,1fr)_minmax(0,2fr)_minmax(220px,1fr)] lg:items-center">
      <div className="min-w-0">
        <h1 className="text-base font-semibold tracking-tight">Kriz Anı Tedarik Karar Destek</h1>
        <div className="mt-1 flex min-w-0 items-center gap-2 text-xs text-muted-foreground" title={`${ev.description}. Kesintideki tedarikçiler: ${ev.affected_supplier_ids.join(', ')}.`}>
          <Badge variant="kriz" className="h-[18px] px-1.5 text-[11px]">{ev.event_id}</Badge>
          <span className="truncate">{ev.description}</span>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-6">
        <Stat label="Kritik bileşen" value={`${s.critical}/${s.total}`} tone={s.critical > 0 ? 'kriz' : 'otonom'} sub="stok ömrü kritik eşikte" />
        <Stat
          label="Ek bütçe ihtiyacı"
          tone={s.r05 ? 'kriz' : 'otonom'}
          value={!s.r05 ? 'Korunuyor' : s.extra_budget_usd === null ? 'Yetmez' : `+${usd(s.extra_budget_usd)}`}
          sub={
            <span title={r05?.explanation}>
              {!s.r05 ? 'Kritik bileşenler korunuyor' : s.extra_budget_usd === null ? 'Koruma kapasite yüzünden mümkün değil (R-05)' : 'Ek bütçe gerekli (R-05)'}
            </span>
          }
        />
        <Tooltip>
          <TooltipTrigger asChild>
            <div className="min-w-0 cursor-default" tabIndex={0}>
              <Stat
                label="Bekleyen karar"
                value={int(s.pending)}
                sub={`${int(s.pending_by_level[1])} Yönetici · ${int(s.pending_by_level[2])} Kriz Masası`}
              />
            </div>
          </TooltipTrigger>
          <TooltipContent side="bottom" className="max-w-xs">
            {s.pending_items.length === 0 ? 'Bekleyen karar yok' : (
              <ul className="space-y-0.5">
                {s.pending_items.map((i) => (
                  <li key={i.key}>{i.title} · {i.detail} · {i.level === 2 ? 'Kriz Masası' : 'Yönetici'}{i.rule_ids.length > 0 ? ` (${i.rule_ids.join(', ')})` : ''}</li>
                ))}
              </ul>
            )}
          </TooltipContent>
        </Tooltip>
      </div>

      <div className="min-w-0">
        <div className="flex items-baseline justify-between gap-2 text-xs">
          <span className="text-muted-foreground">Acil bütçe</span>
          <span className="whitespace-nowrap font-medium tabular-nums">
            {usd(p.total_cost_usd)} <span className="font-normal text-muted-foreground">/ {usd(p.budget_usd)}</span>
          </span>
        </div>
        <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted">
          <div className="h-full rounded-full bg-primary transition-all duration-300" style={{ width: `${fill}%` }} />
        </div>
        <div className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
          Portföy onayı <LevelBadge level={result.authority.portfolio_level} size="xs" title="Portföyün en yüksek onay seviyesi" />
        </div>
      </div>
    </Card>
  );
}
