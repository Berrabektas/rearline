import { useState } from 'react';
import { toast } from 'sonner';
import { useDecisionStore, type DecisionAction } from '../../store/useDecisionStore';
import type { AuditRecord, AuthorityLevel } from '../../types/contract';
import { decisionQueue } from '../../engine/selectors';
import { LevelBadge } from '../common/LevelBadge';
import { Panel, SectionLabel } from '../common/Panel';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';

const EVENT_TEXT: Record<AuditRecord['event'], string> = {
  RECOMMEND: 'Öneri', AUTO_EXECUTE: 'Otonom işlem', APPROVE: 'Onaylandı', OVERRIDE: 'Geri alındı / reddedildi',
  PARAM_CHANGE: 'Parametre değişti', STRESS_TEST: 'Hazır senaryo', REGIME_CHANGE: 'Rejim değişti', ESCALATE: 'Yanıt gelmedi, devredildi', POLICY_CHANGE: 'Yanıtsızlık koşulları değişti',
};
const ACTION_TEXT: Record<DecisionAction, { title: string; button: string; placeholder: string; done: string }> = {
  APPROVE: { title: 'Kararı onayla', button: 'Onayla', placeholder: 'Not (isteğe bağlı)', done: 'Karar onaylandı' },
  REJECT: { title: 'Kararı reddet', button: 'Reddet', placeholder: 'Ret gerekçesi (zorunlu)', done: 'Karar reddedildi' },
  REVERT: { title: 'Otonom işlemi geri al', button: 'Geri al', placeholder: 'Geri alma gerekçesi (zorunlu)', done: 'Otonom işlem geri alındı' },
};

const time = (iso: string) => new Date(iso).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

/** Karar kuyruğu (Onayla / Reddet / Geri al, gerekçe penceresi) ve denetim izi */
export default function AuditLog() {
  const result = useDecisionStore((s) => s.result);
  const audit = useDecisionStore((s) => s.audit);
  const decide = useDecisionStore((s) => s.decide);
  const [open, setOpen] = useState<{ key: string; action: DecisionAction; label: string } | null>(null);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  // durum özeti ile aynı kaynak: satırlar + siparişsiz kritik bileşen (R-04) + portföy kararı (R-05)
  const rows = decisionQueue(result, audit);

  const ask = (key: string, action: DecisionAction, label: string) => { setOpen({ key, action, label }); setReason(''); setError(null); };
  const submit = () => {
    if (!open) return;
    const r = decide(open.action, open.key, reason.trim() || undefined);
    if (r.ok) {
      toast(ACTION_TEXT[open.action].done, { description: open.label });
      setOpen(null);
    } else setError(r.message ?? 'İşlem yapılamadı');
  };

  return (
    <Panel title="Karar kuyruğu ve denetim izi" right={`${audit.length} kayıt`}>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-2">
          <SectionLabel>Karar kuyruğu</SectionLabel>
          <ul className="divide-y rounded-lg border">
            {rows.length === 0 && <li className="p-3 text-xs text-muted-foreground">Planda satır yok.</li>}
            {rows.map((it) => {
              const { key } = it;
              const level = it.level as AuthorityLevel;
              const rec = it.record;
              const label = `${it.title} · ${it.detail}`;
              return (
                <li key={key} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="whitespace-nowrap">
                        {it.kind === 'LINE' ? <><span className="font-medium">{it.component_id}</span> {it.title.slice(it.component_id!.length + 1)}</> : <span className="font-medium">{it.title}</span>}
                      </span>
                      <span className="whitespace-nowrap text-muted-foreground">{it.detail}</span>
                      {it.kind !== 'LINE' && <span className="text-muted-foreground">({it.rule_ids.join(', ')})</span>}
                      <LevelBadge level={level} size="xs" />
                    </div>
                    {rec && (
                      <div className="text-muted-foreground">
                        {rec.event === 'APPROVE' ? `Onaylandı (${rec.actor_role})` : `${level === 0 ? 'Geri alındı' : 'Reddedildi'}: ${rec.reason}`}
                        {rec.alternative_summary && <div className="text-foreground">Alternatif: {rec.alternative_summary}</div>}
                      </div>
                    )}
                  </div>
                  {!rec && (
                    <div className="flex shrink-0 items-center gap-1.5">
                      {level === 0 ? (
                        <>
                          <span className="text-muted-foreground">Sistem işledi</span>
                          <Button size="xs" variant="outline" onClick={() => ask(key, 'REVERT', label)}>Geri al</Button>
                        </>
                      ) : (
                        <>
                          <Button size="xs" onClick={() => ask(key, 'APPROVE', label)}>Onayla</Button>
                          <Button size="xs" variant="outline" onClick={() => ask(key, 'REJECT', label)}>Reddet</Button>
                        </>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>

        <div className="space-y-2">
          <SectionLabel>Denetim izi</SectionLabel>
          <ol className="max-h-72 divide-y overflow-y-auto rounded-lg border">
            {audit.length === 0 && <li className="p-3 text-xs text-muted-foreground">Henüz kayıt yok.</li>}
            {[...audit].reverse().map((a) => (
              <li key={a.id} className="px-3 py-2 text-xs">
                <div className="flex justify-between gap-2 text-muted-foreground">
                  <span>{a.id} · {time(a.timestamp)}</span>
                  <span>{a.actor_role}</span>
                </div>
                <div>
                  {EVENT_TEXT[a.event]}{a.preset_name ? `: ${a.preset_name}` : ''}
                  {(a.event === 'APPROVE' || a.event === 'OVERRIDE' || a.event === 'ESCALATE') && <> · {a.target_id.replace(':', ' ')}</>}
                  {a.rule_ids.length > 0 && <span className="text-muted-foreground"> ({a.rule_ids.join(', ')})</span>}
                </div>
                {a.changes && a.changes.length > 0 && (
                  <ul className="text-muted-foreground">{a.changes.map((c) => <li key={c.path}>{c.label}: {c.from} → {c.to}</li>)}</ul>
                )}
                {a.reason && <div className="text-muted-foreground">Gerekçe: {a.reason}</div>}
                {a.alternative_summary && <div className="text-muted-foreground">Alternatif: {a.alternative_summary}</div>}
              </li>
            ))}
          </ol>
        </div>
      </div>

      <Dialog open={open !== null} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent>
          {open && (
            <form onSubmit={(e) => { e.preventDefault(); submit(); }} className="grid gap-4">
              <DialogHeader>
                <DialogTitle>{ACTION_TEXT[open.action].title}</DialogTitle>
                <DialogDescription>{open.label}</DialogDescription>
              </DialogHeader>
              <Textarea autoFocus value={reason} onChange={(e) => setReason(e.target.value)} placeholder={ACTION_TEXT[open.action].placeholder} rows={3} />
              {error && <div className="text-xs text-kriz">{error}</div>}
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setOpen(null)}>Vazgeç</Button>
                <Button type="submit">{ACTION_TEXT[open.action].button}</Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </Panel>
  );
}
