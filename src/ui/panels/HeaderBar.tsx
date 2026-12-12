import { useDecisionStore } from '../../store/useDecisionStore';

/** Kesinti olayı, acil bütçe çubuğu, portföy yetki rozeti, TEST-1A/1B/1C, sıfırla */
export default function HeaderBar() {
  const { data, result, applyStressTest, reset } = useDecisionStore();
  const g = data.governance_rules;
  return (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-4 py-3">
      <div>
        <h1 className="text-lg font-semibold">Kriz Anı Tedarik Karar Destek</h1>
        <p className="text-xs text-slate-400">{data.disruption_event.description}</p>
      </div>
      <div className="text-xs text-slate-300">
        Acil bütçe: {result.portfolio.total_cost_usd.toLocaleString('tr-TR')} / {g.total_emergency_budget_usd.toLocaleString('tr-TR')} $
      </div>
      <div className="flex gap-2">
        {data.stress_test_presets.map((t) => (
          <button key={t.id} onClick={() => applyStressTest(t.id)} className="rounded bg-slate-800 px-2 py-1 text-xs hover:bg-slate-700">
            {t.id}
          </button>
        ))}
        <button onClick={reset} className="rounded border border-slate-700 px-2 py-1 text-xs">Sıfırla</button>
      </div>
    </header>
  );
}
