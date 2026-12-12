import type { ReactNode } from 'react';
import { useDecisionStore, SCENARIOS } from '../../store/useDecisionStore';
import { scenario1 } from '../../engine/data';
import { scenarioValue } from '../../engine/selectors';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

/** Senaryo dene: Başlangıç (sıfırla) + hazır senaryolar. Adlar ve açıklamalar extensions.json'da. Sağda küresel stres için yer. */
export default function ScenarioBar({ right }: { right?: ReactNode }) {
  const data = useDecisionStore((s) => s.data);
  const activePreset = useDecisionStore((s) => s.activePreset);
  const applyPreset = useDecisionStore((s) => s.applyPreset);
  const reset = useDecisionStore((s) => s.reset);
  const value = scenarioValue(data, scenario1, activePreset);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-xs font-medium text-muted-foreground">Senaryo dene</span>
        <ToggleGroup
          type="single"
          value={value}
          onValueChange={(v) => {
            if (!v) return;
            if (v === 'BASE') reset();
            else applyPreset(v);
          }}
          className="rounded-full border bg-card p-1 shadow-[var(--shadow-card)]"
          aria-label="Senaryo dene"
        >
          {SCENARIOS.map((m) => (
            <Tooltip key={m.preset}>
              <TooltipTrigger asChild>
                <ToggleGroupItem
                  value={m.preset}
                  aria-label={`${m.label} (${m.code})`}
                  className="h-auto flex-col gap-0 rounded-full px-3.5 py-1 leading-tight data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
                >
                  <span className="text-[13px] font-medium">{m.label}</span>
                  <span className="text-[10px] font-normal opacity-60">{m.code}</span>
                </ToggleGroupItem>
              </TooltipTrigger>
              <TooltipContent>{m.tip}</TooltipContent>
            </Tooltip>
          ))}
        </ToggleGroup>
      </div>
      <div className="flex items-center gap-3">{right}</div>
    </div>
  );
}
