/** Yükleniyor, boş, bağlantı, eski veri, hata ve plan yok durumları. /durum/... adresleri bunların önizlemesidir. */
import { ArrowRight, Boxes, ClockAlert, CloudOff, Database, Factory, FileJson, PackageX, RefreshCw, ShieldAlert, Wallet, WifiOff } from 'lucide-react';
import { Button, Card, Grid, Hint, IcoBox, Item, Metrics, Modal, Skeleton, Spread, StatePage, Tag, TextLink } from '../components';
import { clockText, Page } from '../layout/AppShell';
import { navigate } from '../router';
import { homeMetrics, StockCard, useEngine } from './shared';
import { HomeBody } from './dashboard';
import { useUiStore } from '../../store/useUiStore';
import { RecalcDialog, Simulation } from './simulation';
import { Expired, Preparing, Splash } from './auth';
import { NoAccess } from './settings';
import { EmptyCrises } from './crisis';
import { usd } from '../format';

export function LoadingPage() {
  return (
    <Page title="Genel bakış" sub="Merkez operasyon / Veriler yükleniyor…">
      <div className="metrics" aria-busy="true">{[0, 1, 2, 3].map((i) => <Card key={i} style={{ minHeight: 130 }}><Skeleton h={17} w="49%" /><Skeleton h={33} w="70%" /></Card>)}</div>
      <Grid cols="1.52fr 1fr" style={{ flex: '284 1 auto' }}><Card><Skeleton h={19} w="40%" /><Skeleton h={12} w="80%" /><Skeleton h={156} w="100%" /></Card><Card><Skeleton h={19} w="40%" /><Skeleton h={41} w="85%" /><Skeleton h={41} w="92%" /><Skeleton h={41} w="75%" /></Card></Grid>
      <Grid cols="1.52fr 1fr" style={{ flex: '290 1 auto' }}><Card><Skeleton h={18} w="30%" />{['98%', '88%', '93%', '78%', '97%'].map((w) => <Skeleton key={w} h={22} w={w} />)}</Card><Card><Skeleton h={18} w="45%" /><Skeleton h={145} w="95%" /><Skeleton h={17} w="66%" /></Card></Grid>
    </Page>
  );
}

export function NoPlan() {
  const e = useEngine();
  const { o } = e;
  return (
    <Page title="Simülasyon" sub="Simülasyon / Kapasite testi">
      <Metrics items={[{ icon: Wallet, tone: 'g', label: 'Acil bütçe', value: usd(o.budget), note: 'Mevcut' }, { icon: Factory, tone: 'r', label: 'Aktif kaynak', value: `${o.activeSuppliers.length} / ${o.supplierCount}`, note: o.noSupplier ? 'Kesinti' : 'Güncel' }, { icon: Boxes, tone: 'y', label: 'Bileşenler', value: String(o.componentCount), note: 'Etkilenen' }, { icon: ShieldAlert, dark: true, label: 'Kural', value: 'R-05', note: 'Koruma yok' }]} />
      {!o.noSupplier && <Hint t="n" title="Önizleme">Şu an {o.activeSuppliers.length} aktif kaynak var. Bu ekran, bütün kaynaklar kesintide olduğunda Karar Merkezi’nde açılır.</Hint>}
      <StatePage icon={PackageX} tone="r" title="Uygun plan bulunamadı" text="Tüm tedarikçiler kesintide. Ek bütçe tek başına kapasite açığını gideremez. Kaynak durumunu kontrol edin." tag={<Tag t="r">R-05 · Koruma mümkün değil</Tag>}><Button icon={ArrowRight} to="/ag">Tedarik ağını aç</Button><Button alt to="/">Genel bakış</Button></StatePage>
    </Page>
  );
}

export function OfflineDialog({ onClose, onRetry }: { onClose: () => void; onRetry: () => void }) {
  const loadedAt = useUiStore((s) => s.loadedAt);
  return (
    <Modal label="Bağlantı kesildi" onClose={onClose}>
      <div className="col center" style={{ gap: 14 }}><IcoBox i={WifiOff} t="y" /><h1>Bağlantı kesildi</h1><p style={{ margin: 0 }}>Son alınan veriler {clockText(loadedAt)} itibarıyla geçerli. Bağlantı kurulana kadar onay işlemleri durduruldu.</p></div>
      <div className="between"><TextLink onClick={onClose}>Son kaydı görüntüle</TextLink><Button icon={RefreshCw} onClick={onRetry}>Yeniden dene</Button></div>
    </Modal>
  );
}

export function StaleView({ preview }: { preview?: boolean }) {
  const e = useEngine();
  const t = clockText(useUiStore((s) => s.loadedAt));
  const m = homeMetrics(e);
  return (
    <Page title="Genel bakış" sub="Merkez operasyon / Salt okunur görünüm">
      <Card className="slim"><div className="between"><div className="row"><IcoBox i={ClockAlert} t="y" /><div><h3>Veriler güncel değil{preview ? ' · önizleme' : ''}</h3><p>Son okuma {t} · Karar vermeden önce kaynakları yenileyin.</p></div></div><Button icon={Database} to="/ayarlar/veri">Kaynakları aç</Button></div></Card>
      <Metrics items={m} />
      <Grid cols="1.55fr 1fr" className="grow">
        <StockCard e={e} height={240} />
        <Card><h2>Kaynak durumu</h2><Spread><Item icon={Boxes} tone="y" title="Stok kayıtları" detail={t} right={<Tag t="y">Gecikmiş</Tag>} /><Item icon={Factory} tone="y" title="Tedarikçiler" detail={t} right={<Tag t="y">Gecikmiş</Tag>} /><Item icon={FileJson} title="Karar kuralları" detail={t} right={<Tag>Önceki sürüm</Tag>} /></Spread><small>Kaynaklar yenilendikten sonra karar verilmesi önerilir.</small></Card>
      </Grid>
    </Page>
  );
}

export function ErrorPage({ onRetry }: { onRetry: () => void }) {
  return (
    <Page title="Simülasyon" sub="Simülasyon / Hesaplama kesintisi">
      <StatePage icon={CloudOff} tone="r" title="Plan hesaplanamadı" text="Hesaplama sırasında bir hata oluştu. Son geçerli plan korunuyor. Tekrar deneyin veya kayıtlı senaryolara dönün." extra={<TextLink to="/simulasyon/kayitli">Kayıtlı senaryolar</TextLink>}><Button icon={ArrowRight} onClick={onRetry}>Yeniden dene</Button><Button alt to="/">Genel bakış</Button></StatePage>
    </Page>
  );
}
export function NotFound() {
  return <Page title="Sayfa bulunamadı" sub="Rearline"><StatePage icon={PackageX} tone="y" title="Bu sayfa yok" text="Adres değişmiş veya hatalı yazılmış olabilir."><Button icon={ArrowRight} to="/">Genel bakışa dön</Button></StatePage></Page>;
}

export function StatePreview({ name }: { name: string }) {
  const e = useEngine();
  switch (name) {
    case 'acilis': return <Splash />;
    case 'hazirlik': return <Preparing hold />;
    case 'yukleniyor': return <LoadingPage />;
    case 'kayit-yok': return <EmptyCrises />;
    case 'plan-yok': return <NoPlan />;
    case 'hesaplaniyor': return <><Simulation /><div className="rl" style={{ minHeight: 0 }}><RecalcDialog title="Plan yeniden hesaplanıyor" text="Önizleme: uzun analizlerde bu pencere gerçek ilerlemeyi gösterir." done={50} total={100} steps={['Stok projeksiyonu güncellendi', 'Uygun planlar karşılaştırılıyor', 'Yetki kuralları beklemede']} note="Yeni sonuçlar hazır olana kadar önceki plan korunur." /></div></>;
    case 'baglanti': return <><Page title="Genel bakış" sub="Merkez operasyon / Son kayıt" compact><HomeBody e={e} /></Page><div className="rl" style={{ minHeight: 0 }}><OfflineDialog onClose={() => navigate('/')} onRetry={() => navigate('/')} /></div></>;
    case 'eski-veri': return <StaleView preview />;
    case 'yetki': return <NoAccess />;
    case 'hata': return <ErrorPage onRetry={() => navigate('/simulasyon')} />;
    case 'oturum': return <Expired />;
    default: return <NotFound />;
  }
}
