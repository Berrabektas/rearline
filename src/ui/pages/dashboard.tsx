import { ArrowUpRight, ChartSpline, Siren } from 'lucide-react';
import { Button, Card, Grid, Head, IcoBox, Ico, KV, Metrics, Spread, Tag, TextLink } from '../components';
import { DonutChart } from '../charts/DonutChart';
import { Page, useWorkspace } from '../layout/AppShell';
import { homeMetrics, PriorityList, StockCard, StockTable, useEngine, usedText, type Engine } from './shared';
import { days, usd } from '../format';

export function HomeBody({ e }: { e: Engine }) {
  const { o } = e;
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
          <Head title="Bütçe kullanımı"><TextLink to="/analiz/finans">Analiz</TextLink></Head>
          <div className="row">
            <DonutChart size={162} center={usedText(o.usedPct)} caption="kullanıldı" slices={[{ label: 'Plan', value: o.total, color: '#396450', text: usd(o.total) }, { label: 'Kalan', value: Math.max(0, o.remaining), color: '#dce8df', text: usd(o.remaining) }]} />
            <div className="grow"><KV k="Bütçe">{usd(o.budget)}</KV><KV k="Plan">{usd(o.total)}</KV><KV k="Kalan">{usd(o.remaining)}</KV></div>
          </div>
          <TextLink to={o.gap === 0 ? '/simulasyon/butce' : '/onay/ek-butce'}>{o.gap === 0 ? 'Bütçe eğrisini incele' : 'Ek bütçe talebini incele'}</TextLink>
        </Card>
      </Grid>
    </>
  );
}

export function Home() {
  const e = useEngine();
  const ws = useWorkspace();
  return <Page title="Genel bakış" sub={`${ws.name} / Tedarik planlama`} compact><HomeBody e={e} /></Page>;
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
          <h2>{o.gap === 0 ? 'Kritik stoklar bütçe içinde korunuyor.' : o.gap === null ? 'Kapasite kritik stokları korumaya yetmiyor.' : 'Kritik stoklar için ek bütçe gerekiyor.'}</h2>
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
