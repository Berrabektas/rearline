import { useDecisionStore, REGIMES } from '../../store/useDecisionStore';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

/** Küresel stres: Normal / Jeopolitik / Pandemi / Finansal. Rejimler ve gerekçeleri regimes.json'da. */
export default function RegimeToggle() {
  const regime = useDecisionStore((s) => s.regime);
  const setRegime = useDecisionStore((s) => s.setRegime);
  if (REGIMES.length < 2) return null;
  return (
    <div className="flex items-center gap-3">
      <span className="text-xs font-medium text-muted-foreground">Küresel stres</span>
      <ToggleGroup
        type="single"
        value={regime}
        onValueChange={(v) => v && setRegime(v)}
        className="rounded-full border bg-card p-1 shadow-[var(--shadow-card)]"
        aria-label="Küresel stres rejimi"
      >
        {REGIMES.map((r) => (
          <Tooltip key={r.id}>
            <TooltipTrigger asChild>
              <ToggleGroupItem value={r.id} className="h-8 rounded-full px-3.5 text-[13px] data-[state=on]:bg-primary data-[state=on]:text-primary-foreground">
                {r.label}
              </ToggleGroupItem>
            </TooltipTrigger>
            <TooltipContent className="max-w-xs">
              {r.modifiers.length === 0 ? 'Paket verisi, çarpan yok.' : (
                <div className="space-y-1">
                  <div>{r.modifiers.map((m) => m.label ?? m.field).join(' · ')}</div>
                  {r.rationale && <div className="opacity-80">{r.rationale}</div>}
                  {r._taslak && <div className="opacity-80">Taslak çarpanlar, sentetik.</div>}
                </div>
              )}
            </TooltipContent>
          </Tooltip>
        ))}
      </ToggleGroup>
    </div>
  );
}
