import { X } from 'lucide-react';
import { useDecisionStore, PRESETS, SCENARIOS, REGIMES } from '../../store/useDecisionStore';
import { scenario1 } from '../../engine/data';
import { activeChanges } from '../../engine/selectors';

/** Paket verisinden farklı her parametre; tek tıkla paket değerine dönülür. Değişiklik yoksa görünmez. */
export default function ChangesStrip() {
  const data = useDecisionStore((s) => s.data);
  const lastPreset = useDecisionStore((s) => s.lastPreset);
  const setParam = useDecisionStore((s) => s.setParam);
  const regimeId = useDecisionStore((s) => s.regime);
  const setRegime = useDecisionStore((s) => s.setRegime);
  const regime = REGIMES.find((r) => r.id === regimeId);
  const stressed = regime && regime.modifiers.length > 0 ? regime : null;
  const preset = PRESETS.find((p) => p.id === lastPreset) ?? null;
  const changes = activeChanges(data, scenario1, preset);
  if (changes.length === 0 && !stressed) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-xs">
      <span className="font-medium text-muted-foreground">Aktif değişiklikler:</span>
      {stressed && (
        <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-primary/40 bg-card px-2.5 py-0.5" title={stressed.modifiers.map((m) => m.label ?? m.field).join(' · ')}>
          Küresel stres: <span className="font-semibold">{stressed.label}</span>
          <button onClick={() => setRegime('normal')} className="ml-0.5 rounded-full text-muted-foreground hover:text-foreground" title="Normal rejime dön" aria-label="Normal rejime dön">
            <X className="size-3" />
          </button>
        </span>
      )}
      {changes.map((c) => (
        <span key={c.path} className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border bg-card px-2.5 py-0.5">
          {c.label} <span className="text-muted-foreground">{c.from}</span> → <span className="font-semibold">{c.to}</span>
          {c.preset && <span className="text-muted-foreground">({SCENARIOS.find((m) => m.preset === c.preset)?.code === 'Jüri' ? 'Jüri' : c.preset})</span>}
          <button
            onClick={() => setParam(c.path, scenario1Value(c.path))}
            className="ml-0.5 rounded-full text-muted-foreground hover:text-foreground"
            title="Paket değerine dön"
            aria-label={`${c.label} paket değerine dön`}
          >
            <X className="size-3" />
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
