import { useState } from 'react';
import { useDecisionStore, type DecisionAction } from '../../store/useDecisionStore';
import type { AuditRecord, AuthorityLevel } from '../../types/contract';
import { decisionKey } from '../../engine/kpi';
import { LevelBadge } from '../common/LevelBadge';
import { Panel } from '../common/Panel';
import { usd, numAuto } from '../format';

const EVENT_TEXT: Record<AuditRecord['event'], string> = {
  RECOMMEND: 'Öneri', AUTO_EXECUTE: 'Otonom işlem', APPROVE: 'Onaylandı', OVERRIDE: 'Geri alındı / reddedildi',
  PARAM_CHANGE: 'Parametre değişti', STRESS_TEST: 'Hazır senaryo',
};

const time = (iso: string) => new Date(iso).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

/** Karar kuyruğu (Onayla / Reddet / Geri al, gerekçe zorunlu) ve denetim izi */
export default function AuditLog() {
  const result = useDecisionStore((s) => s.result);
  const audit = useDecisionStore((s) => s.audit);
  const decide = useDecisionStore((s) => s.decide);
  const [open, setOpen] = useState<{ key: string; action: DecisionAction } | null>(null);
  const [reason, setReason] = useState('');
  const [msg, setMsg] = useState<{ key: string; text: string } | null>(null);

  const rows = result.components.flatMap((c) => c.chosen.lines.map((l) => ({ c, l, key: `${l.component_id}:${l.supplier_id}` })));
  const recordFor = (key: string, planId: string) =>
    [...audit].reverse().find((a) => (a.event === 'APPROVE' || a.event === 'OVERRIDE') && decisionKey(a.target_id, a.recommended_plan_id ?? '') === decisionKey(key, planId));

  const run = (key: string, action: DecisionAction, why?: string) => {
    const r = decide(action, key, why);
    if (r.ok) {
      setOpen(null);
      setReason('');
      setMsg(null);
    } else setMsg({ key, text: r.message ?? 'İşlem yapılamadı' });
  };

  return (
    <Panel title="Karar kuyruğu ve denetim izi" right={<span className="text-[11px] text-slate-500">{audit.length} kayıt</span>}>
      <div className="grid gap-3 lg:grid-cols-2">
        <ul className="space-y-1.5">
          {rows.length === 0 && <li className="text-[11px] text-slate-500">Planda satır yok.</li>}
          {rows.map(({ c, l, key }) => {
            const level = (result.authority.line_levels[key] ?? 0) as AuthorityLevel;
            const rec = recordFor(key, c.chosen.id);
            const isOpen = open?.key === key;
            return (
              <li key={key} className="rounded border border-slate-800 bg-slate-950/40 p-2 text-[11px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="whitespace-nowrap text-slate-200">
                    <span className="font-semibold">{l.component_id}</span> {l.supplier_id} x{l.qty} <span className="text-slate-500">· {usd(l.cost_usd)}</span>
                  </span>
                  <LevelBadge level={level} size="xs" />
                </div>
                {rec ? (
                  <div className="mt-1 text-slate-400">
                    {rec.event === 'APPROVE' ? (
                      <span className="text-emerald-300">Onaylandı ({rec.actor_role}, {numAuto(rec.decision_minutes ?? 0, 1)} dk)</span>
                    ) : (
                      <span className="text-red-300">{level === 0 ? 'Geri alındı' : 'Reddedildi'}: {rec.reason}</span>
                    )}
                    {rec.alternative_summary && <div className="text-slate-300">Alternatif: {rec.alternative_summary}</div>}
                  </div>
                ) : (
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {level === 0 ? (
                      <>
                        <span className="text-slate-500">Sistem işledi.</span>
                        <Btn onClick={() => { setOpen({ key, action: 'REVERT' }); setMsg(null); }}>Geri al</Btn>
                      </>
                    ) : (
                      <>
                        <Btn onClick={() => run(key, 'APPROVE')} tone="ok">Onayla</Btn>
                        <Btn onClick={() => { setOpen({ key, action: 'REJECT' }); setMsg(null); }}>Reddet</Btn>
                      </>
                    )}
                  </div>
                )}
                {isOpen && !rec && (
                  <form className="mt-1.5 flex gap-1.5" onSubmit={(e) => { e.preventDefault(); run(key, open!.action, reason); }}>
                    <input
                      autoFocus value={reason} onChange={(e) => setReason(e.target.value)}
                      placeholder={open!.action === 'REVERT' ? 'Geri alma gerekçesi (zorunlu)' : 'Ret gerekçesi (zorunlu)'}
                      className="min-w-0 flex-1 rounded border border-slate-700 bg-slate-950 px-1.5 py-0.5 text-[11px] text-slate-100"
                    />
                    <Btn type="submit">Kaydet</Btn>
                    <Btn onClick={() => { setOpen(null); setMsg(null); }}>Vazgeç</Btn>
                  </form>
                )}
                {msg?.key === key && <div className="mt-1 text-amber-300">{msg.text}</div>}
              </li>
            );
          })}
        </ul>

        <ol className="max-h-80 space-y-1 overflow-y-auto pr-1">
          {audit.length === 0 && <li className="text-[11px] text-slate-500">Henüz kayıt yok.</li>}
          {[...audit].reverse().map((a) => (
            <li key={a.id} className="rounded border border-slate-800 bg-slate-950/40 px-2 py-1 text-[11px]">
              <div className="flex justify-between gap-2 text-slate-500">
                <span>{a.id} · {time(a.timestamp)}</span>
                <span>{a.actor_role}</span>
              </div>
              <div className="text-slate-200">
                {EVENT_TEXT[a.event]}{a.preset_name ? `: ${a.preset_name}` : ''}
                {(a.event === 'APPROVE' || a.event === 'OVERRIDE') && <> · {a.target_id.replace(':', ' ')}</>}
                {a.rule_ids.length > 0 && <span className="text-slate-500"> ({a.rule_ids.join(', ')})</span>}
              </div>
              {a.changes && a.changes.length > 0 && (
                <ul className="text-slate-400">
                  {a.changes.map((c) => <li key={c.path}>{c.label}: {c.from} → {c.to}</li>)}
                </ul>
              )}
              {a.reason && <div className="text-slate-400">Gerekçe: {a.reason}</div>}
              {a.alternative_summary && <div className="text-slate-400">Alternatif: {a.alternative_summary}</div>}
            </li>
          ))}
        </ol>
      </div>
    </Panel>
  );
}

function Btn({ children, onClick, tone, type = 'button' }: { children: string; onClick?: () => void; tone?: 'ok'; type?: 'button' | 'submit' }) {
  return (
    <button
      type={type}
      onClick={onClick}
      className={`rounded border px-2 py-0.5 text-[11px] ${tone === 'ok' ? 'border-emerald-500/50 text-emerald-300 hover:bg-emerald-500/10' : 'border-slate-600 text-slate-300 hover:border-slate-400'}`}
    >
      {children}
    </button>
  );
}
