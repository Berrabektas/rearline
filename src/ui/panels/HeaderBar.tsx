import { useDecisionStore, PRESETS } from '../../store/useDecisionStore';
import { LevelBadge } from '../common/LevelBadge';
import { usd } from '../format';

/** Kesinti olayı, acil bütçe çubuğu, portföy yetki rozeti, TEST-1A/1B/1C, jüri sorusu, sıfırla */
export default function HeaderBar() {
  const data = useDecisionStore((s) => s.data);
  const result = useDecisionStore((s) => s.result);
  const activePreset = useDecisionStore((s) => s.activePreset);
  const applyPreset = useDecisionStore((s) => s.applyPreset);
  const reset = useDecisionStore((s) => s.reset);

  const ev = data.disruption_event;
  const p = result.portfolio;
  const used = p.total_cost_usd;
  const budget = p.budget_usd;
  const fill = budget > 0 ? Math.min(100, (used / budget) * 100) : 0;
  const r05 = result.authority.hits.find((h) => h.rule_id === 'R-05');

  return (
    <header className="border-b border-slate-800 bg-slate-950/95 px-4 py-3">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-[260px] max-w-xl">
          <div className="flex items-center gap-2">
            <h1 className="text-base font-semibold text-slate-100">Kriz Anı Tedarik Karar Destek</h1>
            <span className="rounded border border-red-500/50 bg-red-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-red-300">{ev.event_id}</span>
          </div>
          <p className="mt-0.5 text-xs text-slate-400">
            {ev.description}. Kesintideki tedarikçiler: {ev.affected_supplier_ids.join(', ')}.
          </p>
        </div>

        <div className="min-w-[260px] flex-1">
          <div className="flex items-baseline justify-between text-xs">
            <span className="text-slate-400">Acil bütçe kullanımı</span>
            <span className="text-slate-200">
              {usd(used)} <span className="text-slate-500">/ {usd(budget)}</span>
            </span>
          </div>
          <div className="mt-1 h-2 overflow-hidden rounded bg-slate-800">
            <div className="h-full bg-slate-300 transition-all duration-300" style={{ width: `${fill}%` }} />
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
            <span className="text-slate-400">Portföy:</span>
            <LevelBadge level={result.authority.portfolio_level} title="Portföyün en yüksek onay seviyesi" />
            {r05 ? (
              <span className="rounded border border-red-500/50 bg-red-500/10 px-2 py-0.5 font-medium text-red-300" title={r05.explanation}>
                {p.extra_budget_needed_usd === null || p.extra_budget_needed_usd === undefined
                  ? 'Ek bütçe yetmez: kritik koruma kapasite yüzünden mümkün değil (R-05)'
                  : `Ek bütçe gerekli: +${usd(p.extra_budget_needed_usd)} (R-05)`}
              </span>
            ) : (
              <span className="rounded border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-emerald-300">Kritik bileşenler korunuyor</span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {PRESETS.map((t) => (
            <button
              key={t.id}
              onClick={() => applyPreset(t.id)}
              title={`${t.name}: ${t.expected_behavior}`}
              className={`rounded border px-2.5 py-1 text-xs font-medium transition-colors ${
                activePreset === t.id
                  ? 'border-slate-300 bg-slate-200 text-slate-900'
                  : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-slate-500'
              }`}
            >
              {t.id === 'JURI' ? t.name : t.id}
            </button>
          ))}
          <button onClick={reset} className="rounded border border-slate-700 px-2.5 py-1 text-xs text-slate-300 hover:border-slate-500">
            Sıfırla
          </button>
        </div>
      </div>
    </header>
  );
}
