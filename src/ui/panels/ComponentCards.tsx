import { effectiveData, useDecisionStore } from '../../store/useDecisionStore';
import { LevelBadge, StatusBadge } from '../common/LevelBadge';
import { Card } from '@/components/ui/card';
import { PlanLines } from '../common/PlanLines';
import { cn } from '@/lib/utils';
import { usd, num, STATUS_LABEL, CRITICALITY_LABEL } from '../format';

const BAR: Record<string, string> = { KRITIK: 'bg-kriz', UYARI: 'bg-yonetici', NORMAL: 'bg-otonom' };

/** 5 bileşen: stok ömrü büyük rakam, durum, plan özeti, yetki rozeti. Tıklayınca seçilir. */
export default function ComponentCards() {
  const data = useDecisionStore(effectiveData);
  const result = useDecisionStore((s) => s.result);
  const selected = useDecisionStore((s) => s.selectedComponentId);
  const select = useDecisionStore((s) => s.selectComponent);
  const g = data.governance_rules;

  return (
    <div className="grid gap-2.5">
      {result.components.map((r) => {
        const c = data.components.find((x) => x.id === r.component_id)!;
        const horizon = c.target_coverage_days;
        const dosPct = Math.min(100, (Math.min(r.dos_days, horizon) / horizon) * 100);
        const plan = r.chosen;
        const level = result.authority.component_levels[c.id] ?? 0;
        const r04 = result.authority.hits.some((h) => h.rule_id === 'R-04' && h.target_id === c.id);
        const isSel = selected === c.id;
        return (
          <Card
            key={c.id}
            role="button"
            tabIndex={0}
            onClick={() => select(c.id)}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && select(c.id)}
            className={cn(
              'cursor-pointer gap-0 px-4 py-3 text-left shadow-[var(--shadow-card)] transition-shadow',
              isSel ? 'ring-2 ring-primary' : 'ring-border hover:ring-foreground/25',
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium">{c.id} <span className="font-normal text-muted-foreground">· {CRITICALITY_LABEL[c.criticality_level]}</span></span>
              <LevelBadge level={level} size="xs" title={r04 ? 'R-04: kritik bileşen korunamıyor' : undefined} />
            </div>
            <div className="truncate text-xs text-muted-foreground" title={c.name}>{c.name}</div>

            <div className="mt-2 flex items-end justify-between gap-2">
              <div className="whitespace-nowrap text-[28px] leading-8 font-semibold tabular-nums">{num(r.dos_days, 1)} gün</div>
              <StatusBadge status={r.status} label={STATUS_LABEL[r.status]} />
            </div>
            <div className="relative mt-2 h-1.5 rounded-full bg-muted">
              <div className={`h-full rounded-full transition-all duration-300 ${BAR[r.status]}`} style={{ width: `${dosPct}%` }} />
              {[g.critical_days_of_supply_threshold, g.warning_days_of_supply_threshold].map((t) => (
                <span key={t} className="absolute -top-0.5 h-2.5 w-px bg-foreground/30" style={{ left: `${Math.min(100, (t / horizon) * 100)}%` }} title={`${t} gün eşiği`} />
              ))}
            </div>

            <div className="mt-2 flex items-baseline justify-between gap-2 text-xs">
              <span className={cn('min-w-0', plan.lines.length === 0 && 'text-kriz')}>
                <PlanLines plan={plan} />
              </span>
              <span className="shrink-0 whitespace-nowrap text-muted-foreground">{plan.lines.length ? usd(plan.cost_usd) : ''}</span>
            </div>
            <div className={cn('text-xs text-muted-foreground', plan.expected_stockout_days >= 1 && 'text-kriz')}>Beklenen tükenme {num(plan.expected_stockout_days)} gün</div>
          </Card>
        );
      })}
    </div>
  );
}
