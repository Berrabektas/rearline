import { useDecisionStore } from '../../store/useDecisionStore';
import { LevelBadge } from '../common/LevelBadge';
import { usd, num, STATUS_LABEL, CRITICALITY_LABEL } from '../format';

const STATUS_TONE: Record<string, string> = {
  KRITIK: 'text-red-300',
  UYARI: 'text-amber-300',
  NORMAL: 'text-emerald-300',
};
const BAR_TONE: Record<string, string> = { KRITIK: 'bg-red-400', UYARI: 'bg-amber-400', NORMAL: 'bg-emerald-400' };

/** 5 bileşen: stok ömrü çubuğu, durum, kritiklik, seçilen planın özeti, bileşen yetki rozeti. Tıklayınca seçilir. */
export default function ComponentCards() {
  const data = useDecisionStore((s) => s.data);
  const result = useDecisionStore((s) => s.result);
  const selected = useDecisionStore((s) => s.selectedComponentId);
  const select = useDecisionStore((s) => s.selectComponent);
  const g = data.governance_rules;

  return (
    <div className="grid gap-2">
      {result.components.map((r) => {
        const c = data.components.find((x) => x.id === r.component_id)!;
        const horizon = c.target_coverage_days;
        const dosPct = Math.min(100, (Math.min(r.dos_days, horizon) / horizon) * 100);
        const plan = r.chosen;
        const level = result.authority.component_levels[c.id] ?? 0;
        const r04 = result.authority.hits.some((h) => h.rule_id === 'R-04' && h.target_id === c.id);
        const isSel = selected === c.id;
        return (
          <button
            key={c.id}
            onClick={() => select(c.id)}
            className={`w-full rounded-md border p-2.5 text-left transition-colors ${
              isSel ? 'border-slate-300 bg-slate-800/80' : 'border-slate-800 bg-slate-900/70 hover:border-slate-600'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-slate-100">{c.id}</span>
                <span className="rounded bg-slate-800 px-1.5 text-[10px] text-slate-300">{CRITICALITY_LABEL[c.criticality_level]}</span>
              </div>
              <LevelBadge level={level} size="xs" title={r04 ? 'R-04: kritik bileşen korunamıyor' : undefined} />
            </div>
            <div className="truncate text-xs text-slate-400" title={c.name}>{c.name}</div>

            <div className="mt-2 flex items-baseline justify-between text-[11px]">
              <span className="text-slate-400">Stok ömrü</span>
              <span className={STATUS_TONE[r.status]}>
                {num(r.dos_days, 1)} gün · {STATUS_LABEL[r.status]}
              </span>
            </div>
            <div className="relative mt-1 h-1.5 rounded bg-slate-800">
              <div className={`h-full rounded transition-all duration-300 ${BAR_TONE[r.status]}`} style={{ width: `${dosPct}%` }} />
              {[g.critical_days_of_supply_threshold, g.warning_days_of_supply_threshold].map((t) => (
                <span key={t} className="absolute top-[-2px] h-2.5 w-px bg-slate-500" style={{ left: `${Math.min(100, (t / horizon) * 100)}%` }} title={`${t} gün eşiği`} />
              ))}
            </div>

            <div className="mt-2 text-[11px] text-slate-300">
              {plan.lines.length === 0 ? (
                <span className="text-red-300">Sipariş yok</span>
              ) : (
                plan.lines.map((l) => `${l.supplier_id} x${l.qty}`).join(' + ')
              )}
            </div>
            <div className="mt-0.5 flex justify-between text-[11px] text-slate-400">
              <span>{usd(plan.cost_usd)}</span>
              <span className={plan.expected_stockout_days >= 1 ? 'text-red-300' : ''}>E[SO] {num(plan.expected_stockout_days)} gün</span>
            </div>
          </button>
        );
      })}
    </div>
  );
}
