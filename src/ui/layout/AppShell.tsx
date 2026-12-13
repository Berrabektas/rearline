import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ArrowLeft, Bell, Boxes, ChartNoAxesCombined, ChevronDown, CircleHelp, Database, CircleUserRound, CloudOff, GitBranch, History, Layers, LayoutDashboard, LogOut, Network, RotateCcw, Save, Search, Settings, ShieldCheck, Sigma, Siren, SlidersHorizontal, type LucideIcon } from 'lucide-react';
import { toast } from 'sonner';
import { Link, back, navigate, useRoute } from '../router';
import { Dropdown, Ico, MenuCheck, TextLink } from '../components';
import { useDecisionStore, REGIMES, SCENARIOS } from '../../store/useDecisionStore';
import { ROLES, WORKSPACES, useUiStore } from '../../store/useUiStore';
import { alerts, changedParams } from '../../store/views';
import { Notifications } from './Notifications';
import { GlobalSearch } from './GlobalSearch';

const NAV: { to: string; label: string; icon: LucideIcon; root: string }[] = [
  { to: '/', root: '', label: 'Genel Bakış', icon: LayoutDashboard },
  { to: '/kriz', root: 'kriz', label: 'Kriz Merkezi', icon: Siren },
  { to: '/stok', root: 'stok', label: 'Stok Yönetimi', icon: Boxes },
  { to: '/ag', root: 'ag', label: 'Tedarik Ağı', icon: Network },
  { to: '/karar', root: 'karar', label: 'Karar Merkezi', icon: GitBranch },
  { to: '/simulasyon', root: 'simulasyon', label: 'Simülasyon', icon: SlidersHorizontal },
  { to: '/onay', root: 'onay', label: 'Onay Merkezi', icon: ShieldCheck },
  { to: '/analiz', root: 'analiz', label: 'Analizler', icon: ChartNoAxesCombined },
  { to: '/gecmis', root: 'gecmis', label: 'Karar Geçmişi', icon: History },
  { to: '/veri', root: 'veri', label: 'Veritabanı', icon: Database },
  { to: '/metodoloji', root: 'metodoloji', label: 'Metodoloji', icon: Sigma },
];

const NavItem = ({ to, label, icon, on }: { to: string; label: string; icon: LucideIcon; on: boolean }) => (
  <Link to={to} className={`navi${on ? ' on' : ''}`} aria-label={label} aria-current={on ? 'page' : undefined}><Ico i={icon} s={22} /><span className="tip">{label}</span></Link>
);

export const initials = (a: string, b: string) => `${a.charAt(0)}${b.charAt(0)}`.toLocaleUpperCase('tr-TR') || 'R';

const STATE_ROOT: Record<string, string> = { 'kayit-yok': 'kriz', 'plan-yok': 'simulasyon', hesaplaniyor: 'simulasyon', hata: 'simulasyon', yetki: 'ayarlar' };
export function Sidebar() {
  const { seg } = useRoute();
  // Aktif kriz ekranı Genel bakış modülünün parçasıdır.
  const root = seg[0] === 'kriz' && seg[1] === 'aktif' ? '' : seg[0] === 'durum' ? STATE_ROOT[seg[1]] ?? '' : seg[0] ?? '';
  const profile = useUiStore((s) => s.profile);
  const setProfile = useUiStore((s) => s.setProfile);
  const signOut = useUiStore((s) => s.signOut);
  const out = () => { signOut(); navigate('/giris'); };
  return (
    <aside className="side">
      <Link to="/" aria-label="Rearline, genel bakış"><img src="/rearline/brand/rearline.svg" width={49} height={49} alt="Rearline" /></Link>
      <nav aria-label="Ana menü">
        {NAV.map((n) => <NavItem key={n.to} {...n} on={n.root === root} />)}
        <div className="spacer" />
        <NavItem to="/ayarlar" label="Ayarlar" icon={Settings} on={root === 'ayarlar'} />
        <NavItem to="/yardim" label="Yardım" icon={CircleHelp} on={root === 'yardim'} />
      </nav>
      <Dropdown className="avatar" label="Kullanıcı menüsü" up trigger={initials(profile.first, profile.last)}>
        {(close) => (
          <>
            <div style={{ padding: '7px 12px' }}><b>{profile.first} {profile.last}</b><small>{profile.role} · demo hesabı</small></div><hr />
            <div className="cap">Rol (demo)</div>
            {ROLES.map((r) => <button key={r} type="button" onClick={() => { setProfile({ role: r }); close(); }}>{r}<MenuCheck on={r === profile.role} /></button>)}<hr />
            <Link to="/ayarlar/profil" onClick={close}><Ico i={CircleUserRound} s={18} />Kullanıcı profili</Link>
            <button type="button" onClick={out}><Ico i={LogOut} s={18} />Çıkış</button>
          </>
        )}
      </Dropdown>
    </aside>
  );
}

export const clockText = (t: number) => new Date(t).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }).replace(':', '.');
/** Veri bu süreden eskiyse "güncel değil" sayılır */
export const STALE_MS = 30 * 60000;

function ScenarioMenu() {
  const s = useDecisionStore();
  const saved = useUiStore((u) => u.saved);
  const n = changedParams(s.data).length + (s.regime !== 'normal' ? 1 : 0);
  const cur = s.activePreset ? SCENARIOS.find((x) => x.preset === s.activePreset)?.label ?? s.activePreset : n === 0 ? 'Senaryo 01' : 'What-If';
  return (
    <Dropdown className="pill" label={`Aktif senaryo: ${cur}`} trigger={<><Ico i={Layers} s={18} />{cur}<Ico i={ChevronDown} s={16} /></>}>
      {(close) => (
        <>
          <div className="cap">Hazır senaryolar</div>
          {SCENARIOS.map((x) => {
            const on = x.preset === 'BASE' ? n === 0 : s.activePreset === x.preset;
            return <button key={x.preset} type="button" className={on ? 'on' : ''} onClick={() => { if (x.preset === 'BASE') s.reset(); else s.applyPreset(x.preset); close(); }}><span>{x.preset === 'BASE' ? 'Başlangıç · Senaryo 01' : x.label}<small>{x.tip}</small></span><MenuCheck on={on} /></button>;
          })}
          {saved.length > 0 && <><hr /><div className="cap">Kayıtlı</div>{saved.slice(0, 4).map((x) => <button key={x.id} type="button" onClick={() => { s.loadScenario(x.data, x.name, x.regime); close(); }}><Ico i={Save} s={16} />{x.name}</button>)}</>}
          <hr /><Link to="/simulasyon/kayitli" onClick={close}>Bütün senaryolar</Link>
        </>
      )}
    </Dropdown>
  );
}

export function TopBar({ title, sub, backTo, hideTools, tools }: { title: string; sub: ReactNode; backTo?: string; hideTools?: boolean; tools?: ReactNode }) {
  const loadedAt = useUiStore((s) => s.loadedAt);
  const online = useUiStore((s) => s.online);
  const read = useUiStore((s) => s.read);
  const prefs = useUiStore((s) => s.prefs);
  const result = useDecisionStore((s) => s.result);
  const data = useDecisionStore((s) => s.data);
  const { query } = useRoute();
  const [drawer, setDrawer] = useState(query.get('m') === 'bildirim');
  const [search, setSearch] = useState(query.get('m') === 'ara');
  const unread = useMemo(() => alerts(result, data).filter((a) => !read.includes(a.id) && (prefs.critical || a.kind !== 'stock') && (prefs.approvals || a.kind !== 'budget')).length, [result, data, read, prefs]);
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setSearch(true); } };
    document.addEventListener('keydown', f);
    return () => document.removeEventListener('keydown', f);
  }, []);
  const stale = Date.now() - loadedAt > STALE_MS;
  return (
    <header className="topbar">
      <div className="row">
        {backTo && <button type="button" className="back" aria-label="Geri" title="Geri" onClick={() => back(backTo)}><Ico i={ArrowLeft} s={17} /></button>}
        <div><h1>{title}</h1><p>{sub}</p></div>
      </div>
      {!hideTools && (
        <div className="row">
          {tools}
          <button type="button" className="pill search" onClick={() => setSearch(true)} aria-label="Ara (Ctrl K)"><span>Ara…</span><i><Ico i={Search} s={18} /></i></button>
          <ScenarioMenu />
          <Link to="/ayarlar/veri" className="pill" title={online ? (stale ? 'Veriler güncel değil' : 'Verilerin son okunduğu saat') : 'Bağlantı yok'}>{online ? <span className={`dot${stale ? ' y' : ''}`} /> : <Ico i={CloudOff} s={16} />}{clockText(loadedAt)}</Link>
          <button type="button" className={`circle${unread ? ' notify' : ''}`} aria-label={`Bildirimler, ${unread} okunmamış`} onClick={() => setDrawer(true)}><Ico i={Bell} s={20} /></button>
        </div>
      )}
      {drawer && <Notifications onClose={() => setDrawer(false)} />}
      {search && <GlobalSearch onClose={() => setSearch(false)} />}
    </header>
  );
}

/** What-If açıkken her sayfada görünür: ekrandaki rakamlar başlangıç planı değil, simülasyondur */
function SimulationBar() {
  const data = useDecisionStore((s) => s.data);
  const regime = useDecisionStore((s) => s.regime);
  const reset = useDecisionStore((s) => s.reset);
  const { seg } = useRoute();
  const ch = useMemo(() => changedParams(data), [data]);
  if (ch.length === 0 && regime === 'normal') return null;
  const parts = [...ch.map((c) => `${c.label} ${c.from} → ${c.to}`), ...(regime !== 'normal' ? [`Küresel stres: ${REGIMES.find((r) => r.id === regime)?.label}`] : [])];
  return (
    <div className="simbar" role="status">
      <Ico i={SlidersHorizontal} s={18} /><b className="nowrap">Simülasyon açık</b><p title={parts.join('\n')}>{parts.join(' · ')}</p>
      {seg[0] !== 'simulasyon' && <TextLink to="/simulasyon">Simülasyona git</TextLink>}
      <button type="button" className="btn alt" onClick={() => { reset(); toast('Başlangıç verisine dönüldü'); }}><Ico i={RotateCcw} s={15} />Sıfırla</button>
    </div>
  );
}

export interface PageProps { title: string; sub: ReactNode; children: ReactNode; backTo?: string; compact?: boolean; tools?: ReactNode }
/** Uygulama iskeleti: yan menü, üst bar, içerik. tools: üst barda aramanın solunda duran sayfa kısayolları */
export function Page({ title, sub, children, backTo, compact, tools }: PageProps) {
  useEffect(() => { document.title = `${title} | Rearline`; }, [title]);
  return (
    <div className="rl">
      <Sidebar />
      <div className="shell">
        <TopBar title={title} sub={sub} backTo={backTo} tools={tools} />
        <SimulationBar />
        <main className={`main${compact ? ' compact' : ''}`}>{children}</main>
      </div>
    </div>
  );
}
export const useWorkspace = () => { const id = useUiStore((s) => s.workspace); return WORKSPACES.find((w) => w.id === id) ?? WORKSPACES[0]; };
