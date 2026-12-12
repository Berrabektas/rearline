import { useDecisionStore } from '../../store/useDecisionStore';
import { tueView, type TueRow } from '../../engine/selectors';
import type { TueDim, TueModel } from '../../types/contract';
import { Panel } from '../common/Panel';
import { usd, num, pct, days, int } from '../format';

const DIMS: { key: TueDim; label: string }[] = [
  { key: 'cost', label: 'Maliyet' },
  { key: 'time', label: 'Zaman' },
  { key: 'risk', label: 'Risk' },
  { key: 'capacity', label: 'Kapasite' },
];

const MODEL_LABEL: Record<TueModel, string> = { EW: 'EW (eşit ağırlık)', BAP: 'BAP (uzman ağırlığı)' };

/** Ham değişkenler: her boyutun iki alt grubu (çubuğun üzerine gelince) */
function rawText(r: TueRow, k: TueDim): string {
  const x = r.score.raw;
  switch (k) {
    case 'cost': return `Birim fiyat ${usd(x.unit_cost)}, sabit nakliyenin sipariş tutarındaki payı ${pct(x.fixed_share * 100, 1)}`;
    case 'time': return `Teslim süresi ${days(x.lead_time)}, stok bitmeden yetişme payı ${days(x.slack_days)}`;
    case 'risk': return `Rota kesinti riski ${num(x.risk, 2)}, güvenilirlik ${num(x.reliability, 2)}`;
    case 'capacity': return `Köprü ihtiyacını karşılama ${pct(x.coverage * 100, 0)}, karşıladığı bileşen sayısı ${int(x.breadth)}`;
  }
}

/** Tedarikçi Uygunluk Endeksi: seçili bileşen için sıralama, 4 boyut, EW/BAP anahtarı, Spearman, eşitlik bozucu */
export default function TuePanel() {
  const result = useDecisionStore((s) => s.result);
  const data = useDecisionStore((s) => s.data);
  const cid = useDecisionStore((s) => s.selectedComponentId);
  const model = useDecisionStore((s) => s.tueModel);
  const setModel = useDecisionStore((s) => s.setTueModel);
  const v = tueView(result, data, cid, model);

  const toggle = (
    <div className="flex overflow-hidden rounded border border-slate-600 text-[11px]" role="group" aria-label="TUE modeli">
      {(['EW', 'BAP'] as const).map((m) => (
        <button
          key={m}
          onClick={() => setModel(m)}
          aria-pressed={model === m}
          title={MODEL_LABEL[m]}
          className={`px-2 py-0.5 ${model === m ? 'bg-slate-200 text-slate-900' : 'text-slate-300 hover:bg-slate-800'}`}
        >
          {m}
        </button>
      ))}
    </div>
  );

  if (!v) return <Panel title="Tedarikçi uygunluk endeksi" right={toggle}><div className="text-[11px] text-slate-500">Endeks hesaplanamadı.</div></Panel>;

  return (
    <Panel title={`Tedarikçi uygunluk endeksi · ${v.component_id}`} right={toggle}>
      <div className="space-y-2 text-[11px]">
        <div className="text-slate-400">
          Kararın ana ölçütü değildir. Açıklama içindir ve eşitlik bozucu olarak kullanılır: amaç farkı {v.tie_pct === null ? 'tanımsız' : pct(v.tie_pct, 0)} içinde kalan planlardan TUE'si yüksek olan seçilir. Model: {MODEL_LABEL[model]}.
        </div>

        <table className="w-full border-separate border-spacing-y-1">
          <thead>
            <tr className="text-left text-[10px] text-slate-500">
              <th className="w-5 font-normal">#</th>
              <th className="font-normal">Tedarikçi</th>
              {DIMS.map((d) => (
                <th key={d.key} className="w-[14%] font-normal">
                  {d.label} <span className="text-slate-600">{pct(v.weights[d.key] * 100, 0)}</span>
                </th>
              ))}
              <th className="w-12 text-right font-normal">TUE</th>
            </tr>
          </thead>
          <tbody>
            {v.rows.map((r) => (
              <tr key={r.score.supplier_id} className={r.score.active ? 'text-slate-200' : 'text-slate-600'} data-active={r.score.active}>
                <td className="tabular-nums">{r.rank ?? '-'}</td>
                <td>
                  <span className="font-medium">{r.score.supplier_id}</span>{' '}
                  <span className={r.score.active ? 'text-slate-400' : 'text-slate-600'}>{r.name}</span>
                  {r.in_plan && <span className="ml-1 rounded border border-slate-500 px-1 text-[9px] text-slate-300">planda</span>}
                </td>
                {r.score.dims ? (
                  DIMS.map((d) => (
                    <td key={d.key} title={`${d.label}: ${num(r.score.dims![d.key], 2)} · ${rawText(r, d.key)}`}>
                      <div className="h-1.5 w-full rounded-sm bg-slate-800">
                        <div className="h-1.5 rounded-sm bg-sky-400" style={{ width: `${Math.round(r.score.dims![d.key] * 100)}%` }} />
                      </div>
                    </td>
                  ))
                ) : (
                  <td colSpan={DIMS.length} className="text-[10px] italic">kesintide, puanlanmadı</td>
                )}
                <td className="text-right tabular-nums font-semibold">{r.value === null ? '-' : num(r.value, 1)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="grid gap-1 border-t border-slate-800 pt-2 text-slate-300">
          <div>
            EW ve BAP sıralamaları arasında Spearman korelasyonu:{' '}
            <span className="font-semibold tabular-nums">{v.spearman === null ? 'hesaplanamaz (ikiden az aktif tedarikçi)' : num(v.spearman, 2)}</span>
          </div>
          <div>
            Öneri değişimi:{' '}
            {v.top_ew === null ? (
              <span className="text-slate-500">aktif tedarikçi yok</span>
            ) : v.top_changed ? (
              <span className="font-semibold text-slate-50 underline decoration-slate-500">var. EW birincisi {v.top_ew}, BAP birincisi {v.top_bap}</span>
            ) : (
              <span className="font-semibold">yok. İki modelde de birinci {v.top_ew}</span>
            )}
          </div>
          <div>Seçilen planın TUE'si ({model}): <span className="font-semibold tabular-nums">{v.plan_tue === null ? 'sipariş yok' : num(v.plan_tue, 1)}</span></div>
          <div className="text-slate-400">
            {v.tie_changes.length === 0
              ? 'Eşitlik bozucu bu çözümde seçimi değiştirmedi.'
              : v.tie_changes.map((c) => (
                  <div key={c.component_id}>
                    Eşitlik bozucu devrede: {c.component_id} için {c.from_summary} yerine TUE'si daha yüksek {c.to_summary} seçildi.
                  </div>
                ))}
          </div>
        </div>
      </div>
    </Panel>
  );
}
