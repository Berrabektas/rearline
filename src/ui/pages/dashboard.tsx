import { ArrowUpRight, ChartBar, ChartSpline, Globe, Repeat, Siren, type LucideIcon } from 'lucide-react';
import { Button, Card, Grid, Head, IcoBox, Ico, KV, Metrics, Spread, Tag, TextLink } from '../components';
import { Page, useWorkspace } from '../layout/AppShell';
import { Link } from '../router';
import { homeMetrics, LoadChart, PriorityList, StockCard, StockTable, useEngine, type Engine } from './shared';
import { loadRows } from '../../store/views';
import { days, usd } from '../format';

export function HomeBody({ e }: { e: Engine }) {
  const { o } = e;
  const load = loadRows(e.result);
  const saved = load[0].penalty - o.objective;
  return (
    <>
      <Metrics items={homeMetrics(e)} />
      <Grid cols="1.52fr 1fr" style={{ flex: '291 1 auto' }}>
        <StockCard e={e} height={150} />
        <Card><h2>Öncelikli işlemler</h2><PriorityList e={e} /></Card>
      </Grid>
      <Grid cols="1.52fr 1fr" style={{ flex: '282 1 auto' }}>
        <Card style={{ gap: 10 }}><Head title="Bileşenler"><TextLink to="/stok">Tüm stoklar</TextLink></Head><StockTable e={e} dense /></Card>
        <Card>
          <Head title="Plan ne kazandırıyor?"><TextLink to="/analiz">Analiz</TextLink></Head>
          <LoadChart rows={load} label="Toplam beklenen yük" rowHeight={38} />
          {saved > 0 && <small>Güncel plan toplam beklenen yükü {usd(saved)} azaltıyor.</small>}
          <TextLink to={o.gap === 0 ? '/simulasyon/butce' : '/onay/ek-butce'}>{o.gap === 0 ? 'Bütçe eğrisini incele' : 'Ek bütçe talebini incele'}</TextLink>
        </Card>
      </Grid>
    </>
  );
}

/** Üst barda aramanın solunda: sık kullanılan üç analiz (Simülasyon sayfasındaki Analizler kartıyla aynı hedefler) */
const ANALYSES: { icon: LucideIcon; tone: 'g' | 'y' | 'v'; label: string; short: string; to: string }[] = [
  { icon: ChartBar, tone: 'g', label: 'Duyarlılık analizi', short: 'Duyarlılık', to: '/simulasyon/duyarlilik' },
  { icon: Globe, tone: 'y', label: 'Küresel stres testi', short: 'Stres testi', to: '/simulasyon/stres' },
  { icon: Repeat, tone: 'v', label: 'Karar kararlılığı', short: 'Kararlılık', to: '/simulasyon/kararlilik' },
];
export function AnalysisLinks() {
  return (
    <nav className="quick" aria-label="Analizler">
      {ANALYSES.map((a) => <Link key={a.to} to={a.to} className="pill" title={a.label} aria-label={a.label}><IcoBox i={a.icon} t={a.tone} /><span className="l">{a.label}</span><span className="s">{a.short}</span></Link>)}
    </nav>
  );
}

export function Home() {
  const e = useEngine();
  const ws = useWorkspace();
  return <Page title="Genel bakış" sub={`${ws.name} / Tedarik planlama`} compact tools={<AnalysisLinks />}><HomeBody e={e} /></Page>;
}

export function ActiveCrisis() {
  const e = useEngine();
  const { o } = e;
  const w = o.uncovered[0];
  return (
    <Page title="Aktif kriz" sub="Öncelikli kararlar ve bekleyen işlemler" compact backTo="/kriz">
      <Card className="slim"><div className="between"><div className="row"><IcoBox i={Siren} t="r" /><div><h2>Ana aktarma limanı kapalı</h2><p>{o.eventId} · {days(o.delayDays)} boyunca {o.disrupted.length} tedarikçi devre dışı.</p></div></div><div className="row"><Tag t="r">Aktif kesinti</Tag><Button icon={ArrowUpRight} to={`/kriz/${o.eventId}`}>Kriz detayını aç</Button></div></div></Card>
      <Grid cols="1.4fr 1fr" style={{ flex: '340 1 auto' }}>
        <StockCard e={e} />
        <Card dark>
          <div className="between"><Tag t="g">{o.gap === 0 ? 'Koruma sağlandı' : 'R-05 · Bütçe'}</Tag><Ico i={ChartSpline} s={23} /></div>
          <h2>{o.gap === 0 ? 'Kritik bileşenler bütçe içinde korunuyor.' : o.gap === null ? 'Kapasite kritik bileşenleri korumaya yetmiyor.' : 'Kritik bileşenler için ek bütçe gerekiyor.'}</h2>
          <p>{o.gap === 0 ? 'Acil bütçe, en düşük koruma maliyetini karşılıyor. Koruma bütçesi' : w ? `${w.component_id} mevcut planla ${days(w.chosen.expected_stockout_days, 1)} stoksuz kalabilir. ${o.gap === null ? 'Koruma bütçesi' : 'Koruma için gereken en düşük ek bütçe'}` : 'Koruma için gereken en düşük ek bütçe'}</p>
          <div className="big">{o.gap === 0 ? usd(o.protection) : o.gap === null ? 'Hesaplanamadı' : usd(o.gap)}</div>
          <div className="row mt-auto"><Button icon={ArrowUpRight} to="/karar">Planı incele</Button><TextLink to="/simulasyon">Simüle et</TextLink></div>
        </Card>
      </Grid>
      <Grid cols="1fr 1fr" style={{ flex: '260 1 auto' }}>
        <Card><h2>Karar sırası</h2><PriorityList e={e} /></Card>
        <Card><h2>Kesintinin etkisi</h2><Spread><KV k="Etkilenen tedarikçiler">{o.disrupted.map((s) => s.id).join(', ') || 'Yok'}</KV><KV k="Plan tutarı">{usd(o.total)}</KV><KV k="Beklenen ceza">{usd(o.penalty)}</KV></Spread><TextLink to={`/kriz/${o.eventId}/etki`}>Etki analizini aç</TextLink></Card>
      </Grid>
    </Page>
  );
}
