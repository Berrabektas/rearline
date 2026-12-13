import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { Toaster } from '@/components/ui/sonner';
import { useRoute, type Route } from './router';
import { useUiStore } from '../store/useUiStore';
import { useDecisionStore } from '../store/useDecisionStore';
import { STALE_MS, useWorkspace } from './layout/AppShell';
import { Expired, Forgot, Login, Preparing, Splash, TwoStep, WorkspaceSelect } from './pages/auth';
import { ActiveCrisis, Home } from './pages/dashboard';
import { CrisisCenter, CrisisDetail, EmptyCrises, ImpactAnalysis, NewCrisis } from './pages/crisis';
import { ComponentDetail, Intervention, Projection, StockOverview } from './pages/inventory';
import { Network, Routes, SuitabilityIndex, SupplierCompare, SupplierProfile, Suppliers } from './pages/supply';
import { Alternatives, BudgetShortfall, DecisionCenter, DecisionSummary, OrderPlan, Rationale, SplitOrder } from './pages/decisions';
import { BudgetOptimization, Compare, Parameters, SavedScenarios, Sensitivity, Simulation, Stability, StressTest } from './pages/simulation';
import { ApprovalCenter, Autonomous, BudgetRequestPage, CrisisDesk, Review, TreePage } from './pages/governance';
import { Finance, HistoryPage, Performance, RecordPage, Risk } from './pages/analytics';
import { Report } from './pages/report';
import { DataSources, GeneralSettings, HelpPage, ProfilePage, RulesPage, UsersPage } from './pages/settings';
import { NoResponseSettings, NoResponseSetup } from './pages/noResponse';
import { DatabasePage } from './pages/database';
import { MethodologyPage } from './pages/methodology';
import { ErrorPage, NotFound, OfflineDialog, StaleView, StatePreview } from './pages/states';
import './styles/tokens.css';
import './styles/typography.css';
import './styles/global.css';
import './styles/components.css';
import './styles/report.css';

/** Eski tek ekran görünümü: bütün motor çıktıları tek sayfada (teknik konsol) */
const Console = lazy(() => import('../App'));
/** Hareketsizlik sonrası oturum kapanır */
const IDLE_MS = 30 * 60000;

class ErrorBoundary extends Component<{ children: ReactNode; path: string }, { path: string | null }> {
  state = { path: null as string | null };
  static getDerivedStateFromError() { return { path: '' }; }
  componentDidCatch() { this.setState({ path: this.props.path }); }
  componentDidUpdate() { if (this.state.path && this.state.path !== this.props.path) this.setState({ path: null }); }
  render() { return this.state.path !== null ? <ErrorPage onRetry={() => this.setState({ path: null })} /> : this.props.children; }
}

function AuthRoutes({ s }: { s: string | undefined }) {
  switch (s) {
    case 'sifre': return <Forgot />;
    case 'dogrulama': return <TwoStep />;
    case 'alan': return <WorkspaceSelect />;
    case 'kurulum': return <NoResponseSetup />;
    case 'hazirlik': return <Preparing />;
    default: return <Login />;
  }
}

/** Sayfa eşlemesi. Adresler Türkçe ve paylaşılabilir. */
export function resolvePage({ seg }: Route): ReactNode {
  const [a, b, c] = seg;
  switch (a) {
    case undefined: return <Home />;
    case 'kriz': return !b ? <CrisisCenter /> : b === 'aktif' ? <ActiveCrisis /> : b === 'yeni' ? <NewCrisis /> : c === 'etki' ? <ImpactAnalysis /> : <CrisisDetail id={b} />;
    case 'stok': return !b ? <StockOverview /> : b === 'projeksiyon' ? <Projection /> : c === 'mudahale' ? <Intervention id={b} /> : <ComponentDetail id={b} />;
    case 'ag':
      if (!b) return <Network />;
      if (b === 'tedarikciler') return c ? <SupplierProfile id={c} /> : <Suppliers />;
      return b === 'karsilastirma' ? <SupplierCompare /> : b === 'tue' ? <SuitabilityIndex /> : b === 'rotalar' ? <Routes /> : <NotFound />;
    case 'karar':
      if (!b) return <DecisionCenter />;
      if (b === 'siparisler') return <OrderPlan />;
      if (b === 'butce') return <BudgetShortfall />;
      if (b === 'ozet') return <DecisionSummary />;
      return c === 'alternatifler' ? <Alternatives id={b} /> : c === 'bolunmus' ? <SplitOrder id={b} /> : <Rationale id={b} />;
    case 'simulasyon': {
      const m: Record<string, ReactNode> = { parametreler: <Parameters />, karsilastirma: <Compare />, butce: <BudgetOptimization />, duyarlilik: <Sensitivity />, stres: <StressTest />, kararlilik: <Stability />, kayitli: <SavedScenarios /> };
      return !b ? <Simulation /> : m[b] ?? <NotFound />;
    }
    case 'onay': return !b ? <ApprovalCenter /> : b === 'otonom' ? <Autonomous /> : b === 'ek-butce' ? <BudgetRequestPage /> : b === 'agac' ? <TreePage /> : b === 'kriz' ? <CrisisDesk id={c ?? ''} /> : <Review id={b} />;
    case 'analiz': return !b ? <Performance /> : b === 'finans' ? <Finance /> : b === 'risk' ? <Risk /> : b === 'rapor' ? <Report /> : <NotFound />;
    case 'gecmis': return b ? <RecordPage id={b} /> : <HistoryPage />;
    case 'ayarlar': return !b ? <GeneralSettings /> : b === 'kullanicilar' ? <UsersPage /> : b === 'kurallar' ? <RulesPage /> : b === 'yanit' ? <NoResponseSettings /> : b === 'veri' ? <DataSources /> : b === 'profil' ? <ProfilePage /> : <NotFound />;
    case 'veri': return <DatabasePage />;
    case 'metodoloji': return <MethodologyPage />;
    case 'yardim': return <HelpPage />;
    case 'durum': return <StatePreview name={b ?? ''} />;
    default: return <NotFound />;
  }
}

export default function RearlineApp() {
  const route = useRoute();
  const { session, online, loadedAt, patch, expire } = useUiStore();
  const ws = useWorkspace();
  const [dismissed, setDismissed] = useState(false);
  const [, tick] = useState(0);
  const root = route.seg[0];

  useEffect(() => {
    const on = () => { patch({ online: true }); setDismissed(false); };
    const off = () => { patch({ online: false }); setDismissed(false); };
    window.addEventListener('online', on); window.addEventListener('offline', off);
    const t = setInterval(() => tick((x) => x + 1), 60000); // veri yaşı göstergesi için
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); clearInterval(t); };
  }, [patch]);

  useEffect(() => {
    if (session !== 'in') return;
    let t = setTimeout(expire, IDLE_MS);
    const bump = () => { clearTimeout(t); t = setTimeout(expire, IDLE_MS); };
    const ev = ['pointerdown', 'keydown', 'wheel'] as const;
    ev.forEach((e) => window.addEventListener(e, bump, { passive: true }));
    return () => { clearTimeout(t); ev.forEach((e) => window.removeEventListener(e, bump)); };
  }, [session, expire]);

  // 3B ağ ve kırılma noktası seçili bileşeni kullanır; adresteki bileşenle eşitlenir
  const cid = route.query.get('c') ?? route.seg.find((s) => s.startsWith('CMP-'));
  useEffect(() => { if (cid) useDecisionStore.getState().selectComponent(cid); }, [cid]);

  if (root === 'giris') return <AuthRoutes s={route.seg[1]} />;
  if (session === 'expired') return <Expired />;
  if (session === 'out' && root !== 'durum') return <Login />;
  if (root === 'konsol') return <Suspense fallback={<Splash />}><a href="#/yardim" style={{ position: 'fixed', right: 18, bottom: 18, zIndex: 80, background: '#315747', color: 'white', borderRadius: 12, padding: '10px 16px', fontSize: 14 }}>Rearline’a dön</a><Console /></Suspense>;

  const empty = !ws.hasData && (root === undefined || (root === 'kriz' && !route.seg[1]));
  const stale = root === undefined && Date.now() - loadedAt > STALE_MS;
  return (
    <>
      <ErrorBoundary path={route.path}>{empty && root === undefined ? <EmptyCrises /> : stale ? <StaleView /> : resolvePage(route)}</ErrorBoundary>
      {!online && !dismissed && <div className="rl" style={{ minHeight: 0 }}><OfflineDialog onClose={() => setDismissed(true)} onRetry={() => { if (navigator.onLine) patch({ online: true }); }} /></div>}
      <Toaster position="bottom-right" />
    </>
  );
}
