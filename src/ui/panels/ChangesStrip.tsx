import { useDecisionStore, PRESETS } from '../../store/useDecisionStore';
import { scenario1 } from '../../engine/data';
import { activeChanges } from '../../engine/selectors';

/** Header altında ince şerit: paket verisinden farklı her parametre. Değişiklik yoksa görünmez. */
export default function ChangesStrip() {
  const data = useDecisionStore((s) => s.data);
  const lastPreset = useDecisionStore((s) => s.lastPreset);
  const setParam = useDecisionStore((s) => s.setParam);
  const preset = PRESETS.find((p) => p.id === lastPreset) ?? null;
  const changes = activeChanges(data, scenario1, preset);
  if (changes.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-slate-800 bg-slate-900/70 px-4 py-1.5 text-[11px]">
      <span className="font-semibold text-slate-300">Aktif değişiklikler:</span>
      {changes.map((c) => (
        <span key={c.path} className="whitespace-nowrap text-slate-300">
          {c.label} <span className="text-slate-500">{c.from}</span> → <span className="font-semibold text-slate-100">{c.to}</span>
          {c.preset && <span className="ml-1 text-slate-500">({PRESETS.find((p) => p.id === c.preset)?.id === 'JURI' ? 'Jüri sorusu' : c.preset})</span>}
          <button
            onClick={() => setParam(c.path, scenario1Value(c.path))}
            className="ml-1 text-slate-500 hover:text-slate-200"
            title="Paket değerine dön"
            aria-label={`${c.label} paket değerine dön`}
          >
            ×
          </button>
        </span>
      ))}
    </div>
  );
}

function scenario1Value(path: string): number {
  const parts = path.split('.');
  let t: any;
  if (parts[0].startsWith('CMP')) t = scenario1.components.find((c) => c.id === parts[0]);
  else if (parts[0].startsWith('SUP')) t = scenario1.suppliers.find((s) => s.id === parts[0]);
  else t = (scenario1 as any)[parts[0]];
  for (const p of parts.slice(1)) t = t?.[p];
  return t as number;
}
