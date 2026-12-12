import { useDecisionStore } from '../../store/useDecisionStore';
import { diffResults } from '../../engine/selectors';
import { LevelBadge, LEVEL_LABEL } from '../common/LevelBadge';
import { Panel, SectionLabel } from '../common/Panel';
import { usd } from '../format';
import type { AuthorityLevel } from '../../types/contract';

function delta(x: number) {
  if (Math.abs(x) < 0.5) return <span className="text-muted-foreground">değişmedi</span>;
  return <span className="font-medium">{x > 0 ? '+' : '-'}{usd(Math.abs(x))}</span>;
}

/** Son değişiklikle ne oldu: değişen planlar, yetki seviyeleri, maliyet ve ceza farkı */
export default function ChangeSummary() {
  const prev = useDecisionStore((s) => s.previous);
  const cur = useDecisionStore((s) => s.result);
  if (!prev) {
    return (
      <Panel title="Son değişiklik">
        <div className="text-xs text-muted-foreground">Henüz değişiklik yok. Bir parametreyi değiştirin ya da bir senaryo seçin.</div>
      </Panel>
    );
  }
  const d = diffResults(prev, cur);
  return (
    <Panel title="Son değişiklik">
      {!d.any ? (
        <div className="text-xs text-muted-foreground">Plan, yetki ve maliyet değişmedi.</div>
      ) : (
        <div className="grid gap-4 text-xs md:grid-cols-3">
          <div className="space-y-1.5">
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 tabular-nums">
              <dt className="text-muted-foreground">Maliyet</dt><dd className="text-right">{delta(d.cost_delta)}</dd>
              <dt className="text-muted-foreground">Beklenen ceza</dt><dd className="text-right">{delta(d.penalty_delta)}</dd>
              <dt className="text-muted-foreground">Toplam (amaç)</dt><dd className="text-right">{delta(d.objective_delta)}</dd>
            </dl>
            {d.portfolio_level && (
              <div className="flex flex-wrap items-center gap-1">
                Portföy: <LevelBadge level={d.portfolio_level.from as AuthorityLevel} size="xs" /> → <LevelBadge level={d.portfolio_level.to as AuthorityLevel} size="xs" />
              </div>
            )}
            {d.r05 && <div className={d.r05.to ? 'text-kriz' : 'text-otonom'}>{d.r05.to ? 'R-05 tetiklendi: ek bütçe gerekli' : 'R-05 kalktı: kritik koruma bütçeye sığıyor'}</div>}
          </div>
          {d.plans.length > 0 && (
            <div className="space-y-1">
              <SectionLabel>Değişen planlar</SectionLabel>
              <ul className="space-y-0.5">
                {d.plans.map((p) => (
                  <li key={p.component_id}>
                    <span className="font-medium">{p.component_id}</span>: <span className="text-muted-foreground">{p.from}</span> → {p.to}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {d.levels.length > 0 && (
            <div className="space-y-1">
              <SectionLabel>Değişen yetki seviyeleri</SectionLabel>
              <ul className="space-y-1">
                {d.levels.map((l) => (
                  <li key={l.target} className="flex flex-wrap items-center gap-1 whitespace-nowrap" title={`${LEVEL_LABEL[l.from as AuthorityLevel]} → ${LEVEL_LABEL[l.to as AuthorityLevel]}`}>
                    {l.target.replace(':', ' ')}: <LevelBadge level={l.from as AuthorityLevel} size="xs" /> → <LevelBadge level={l.to as AuthorityLevel} size="xs" />
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </Panel>
  );
}
