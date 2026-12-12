import { useDecisionStore } from '../../store/useDecisionStore';

const tone = { KRITIK: 'border-red-500/60 text-red-300', UYARI: 'border-amber-500/60 text-amber-300', NORMAL: 'border-emerald-500/50 text-emerald-300' };

/** 5 bileşen: stok ömrü, durum, köprü ihtiyacı (A4'te zenginleşecek) */
export default function ComponentCards() {
  const { data, result } = useDecisionStore();
  return (
    <div className="grid gap-2">
      {result.components.map((r) => {
        const c = data.components.find((x) => x.id === r.component_id)!;
        return (
          <div key={r.component_id} className={`rounded-lg border bg-slate-900/60 p-3 ${tone[r.status]}`}>
            <div className="flex justify-between text-sm font-medium">
              <span>{c.id}</span>
              <span>{r.status}</span>
            </div>
            <div className="text-xs text-slate-300">{c.name}</div>
            <div className="mt-1 text-xs text-slate-400">
              Stok ömrü {r.dos_days.toFixed(1)} gün · Köprü ihtiyacı {r.need_bridge} · {c.criticality_level}
            </div>
          </div>
        );
      })}
    </div>
  );
}
