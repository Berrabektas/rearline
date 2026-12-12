import { useDecisionStore } from '../../store/useDecisionStore';
import { diffResults } from '../../engine/selectors';
import { LevelBadge, LEVEL_LABEL } from '../common/LevelBadge';
import { Panel } from '../common/Panel';
import { usd } from '../format';
import type { AuthorityLevel } from '../../types/contract';

function delta(x: number) {
  if (Math.abs(x) < 0.5) return <span className="text-slate-400">değişmedi</span>;
  return <span className={x > 0 ? 'text-red-300' : 'text-emerald-300'}>{x > 0 ? '+' : '-'}{usd(Math.abs(x))}</span>;
}

/** Son değişiklikle ne oldu: değişen planlar, yetki seviyeleri, maliyet ve ceza farkı */
export default function ChangeSummary() {
  const prev = useDecisionStore((s) => s.previous);
  const cur = useDecisionStore((s) => s.result);
  if (!prev) {
    return (
      <Panel title="Son değişiklik">
        <div className="text-[11px] text-slate-500">Henüz değişiklik yok. Bir parametreyi değiştirin ya da bir test butonuna basın.</div>
      </Panel>
    );
  }
  const d = diffResults(prev, cur);
  return (
    <Panel title="Son değişiklik">
      {!d.any ? (
        <div className="text-[11px] text-slate-500">Plan, yetki ve maliyet değişmedi.</div>
      ) : (
        <div className="space-y-2 text-[11px]">
          <dl className="grid grid-cols-2 gap-y-0.5">
            <dt className="text-slate-500">Maliyet</dt><dd className="text-right tabular-nums">{delta(d.cost_delta)}</dd>
            <dt className="text-slate-500">Beklenen ceza</dt><dd className="text-right tabular-nums">{delta(d.penalty_delta)}</dd>
            <dt className="text-slate-500">Toplam (amaç)</dt><dd className="text-right tabular-nums">{delta(d.objective_delta)}</dd>
          </dl>
          {d.portfolio_level && (
            <div className="flex items-center gap-1 text-slate-300">
              Portföy: <LevelBadge level={d.portfolio_level.from as AuthorityLevel} size="xs" /> → <LevelBadge level={d.portfolio_level.to as AuthorityLevel} size="xs" />
            </div>
          )}
          {d.r05 && <div className={d.r05.to ? 'text-red-300' : 'text-emerald-300'}>{d.r05.to ? 'R-05 tetiklendi: ek bütçe gerekli' : 'R-05 kalktı: kritik koruma bütçeye sığıyor'}</div>}
          {d.plans.length > 0 && (
            <div>
              <div className="text-[10px] uppercase tracking-wider text-slate-500">Değişen planlar</div>
              <ul className="space-y-0.5">
                {d.plans.map((p) => (
                  <li key={p.component_id} className="text-slate-300">
                    <span className="font-semibold">{p.component_id}</span>: <span className="text-slate-500">{p.from}</span> → {p.to}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {d.levels.length > 0 && (
            <div>
              <div className="text-[10px] uppercase tracking-wider text-slate-500">Değişen yetki seviyeleri</div>
              <ul className="space-y-0.5">
                {d.levels.map((l) => (
                  <li key={l.target} className="whitespace-nowrap text-slate-300" title={`${LEVEL_LABEL[l.from as AuthorityLevel]} → ${LEVEL_LABEL[l.to as AuthorityLevel]}`}>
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
