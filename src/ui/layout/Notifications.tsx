import { useState } from 'react';
import { Check, GitFork, PackageX, RotateCcw, Settings, SlidersHorizontal, TriangleAlert, Wallet, type LucideIcon } from 'lucide-react';
import { Button, Drawer, EmptyState, Item, ModalHead, Spread, Tabs, Tag } from '../components';
import { useDecisionStore } from '../../store/useDecisionStore';
import { useUiStore } from '../../store/useUiStore';
import { alerts, recordView, type Alert } from '../../store/views';
import { clockText } from './AppShell';

export const ALERT_ICON: Record<Alert['kind'], LucideIcon> = { stock: TriangleAlert, budget: Wallet, split: GitFork, near: TriangleAlert, plan: PackageX };

export function Notifications({ onClose }: { onClose: () => void }) {
  const result = useDecisionStore((s) => s.result);
  const data = useDecisionStore((s) => s.data);
  const audit = useDecisionStore((s) => s.audit);
  const { read, markRead, prefs } = useUiStore();
  const [tab, setTab] = useState<'all' | 'new'>('all');
  const all = alerts(result, data).filter((a) => (prefs.critical || a.kind !== 'stock') && (prefs.approvals || a.kind !== 'budget'));
  const unread = all.filter((a) => !read.includes(a.id));
  const list = tab === 'all' ? all : unread;
  const recent = [...audit].reverse().slice(0, 4).map(recordView);
  return (
    <Drawer onClose={onClose} label="Bildirimler">
      <ModalHead title="Bildirimler" onClose={onClose} />
      <div className="between">
        <Tabs label="Bildirim filtresi" value={tab} onChange={setTab} items={[{ id: 'all', label: 'Tümü' }, { id: 'new', label: `Okunmamış · ${unread.length}` }]} />
        {unread.length > 0 && <button type="button" className="link" onClick={() => markRead(all.map((a) => a.id))}>Tümünü oku</button>}
      </div>
      <h3>Güncel plan</h3>
      {list.length === 0 ? <EmptyState title="Yeni bildirim yok" icon={Check}>Güncel planla ilgili okunmamış uyarı bulunmuyor.</EmptyState> : (
        <div>{list.map((a) => <Item key={a.id} icon={ALERT_ICON[a.kind]} tone={a.tone} title={<>{!read.includes(a.id) && <span className="dot r" style={{ marginRight: 7 }} />}{a.title}</>} detail={a.detail} right={<Tag t={a.tone}>{a.rule}</Tag>} to={a.to} onClick={() => { markRead([a.id]); onClose(); }} />)}</div>
      )}
      {tab === 'all' && recent.length > 0 && <><div className="rule" /><h3>Son işlemler</h3><div>{recent.map((r) => <Item key={r.rec.id} icon={r.group === 'sim' ? SlidersHorizontal : r.rec.event === 'OVERRIDE' ? RotateCcw : Check} tone={r.tone} title={r.label} detail={`${r.scope} · ${clockText(Date.parse(r.rec.timestamp))}`} to={`/gecmis/${r.rec.id}`} onClick={onClose} />)}</div></>}
      <Spread>{null}</Spread>
      <Button alt full icon={Settings} to="/ayarlar" onClick={onClose}>Bildirim ayarları</Button>
    </Drawer>
  );
}
