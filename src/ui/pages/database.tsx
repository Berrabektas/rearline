/**
 * Veritabanı ekranı: tarayıcı içi SQLite görünümleri (aksiyon önerisi, stok, sipariş, sefer riski), şema ve okuma sorgusu.
 * Hesap yapılmaz; değerler useDbStore üzerinden SQL görünümlerinden gelir.
 */
import { useEffect, useState } from 'react';
import { AlertTriangle, Anchor, Boxes, Database, Download, GitBranch, Play, Ship, Siren, Table2, Truck } from 'lucide-react';
import { Button, Card, DataTable, EmptyState, Field, Grid, Head, Hint, Item, KV, Metrics, Skeleton, Tabs, Tag, TextLink } from '../components';
import { Page } from '../layout/AppShell';
import { setQuery, useRoute } from '../router';
import { useEngine } from './shared';
import { useDecisionStore } from '../../store/useDecisionStore';
import { useDbStore } from '../../store/useDbStore';
import type { Tone } from '../../store/views';
import type { ActionRow, OrderStatusRow, RiskLevel, StockStatusCode, StockStatusRow, VoyageRiskRow } from '../../db/queries';
import { days, int, numAuto, pct } from '../format';

type Tab = 'aksiyon' | 'stok' | 'siparis' | 'sefer' | 'sema' | 'sorgu';
const TABS: { id: Tab; label: string }[] = [
  { id: 'aksiyon', label: 'Aksiyonlar' }, { id: 'stok', label: 'Stok' }, { id: 'siparis', label: 'Siparişler' },
  { id: 'sefer', label: 'Seferler' }, { id: 'sema', label: 'Şema' }, { id: 'sorgu', label: 'Sorgu' },
];

const STOCK: Record<StockStatusCode, [string, Tone]> = { CRITICAL: ['Kritik', 'r'], WARNING: ['Uyarı', 'y'], OK: ['Yeterli', 'g'] };
const RISK: Record<RiskLevel, [string, Tone]> = { CRITICAL: ['Kritik', 'r'], ELEVATED: ['Yükselmiş', 'y'], LOW: ['Düşük', 'g'], UNKNOWN: ['Gözlem yok', 'n'] };
const PRIORITY: Record<number, [string, Tone]> = { 1: ['Hemen', 'r'], 2: ['Bugün', 'y'], 3: ['İzle', 'v'] };
const TARGET: Record<string, string> = { COMPONENT: 'Stok', VOYAGE: 'Sefer', SUPPLIER: 'Tedarikçi' };
const ORDER: Record<string, string> = { DELAYED: 'Gecikmede', IN_TRANSIT: 'Yolda', PLANNED: 'Planlandı', DELIVERED: 'Teslim edildi', CANCELLED: 'İptal' };
const VOYAGE: Record<string, string> = { HELD_AT_PORT: 'Limanda bekliyor', UNDERWAY: 'Seyirde', PLANNED: 'Planlandı', ARRIVED: 'Vardı' };
const TABLE_LABEL: Record<string, string> = {
  scenario: 'Senaryo', policy_params: 'Eşik parametreleri', ports: 'Liman ve depolar', components: 'Bileşenler', stock_levels: 'Stok durumu',
  suppliers: 'Tedarikçiler', supplier_capabilities: 'Tedarik yetenekleri', disruptions: 'Kesintiler', disruption_suppliers: 'Kesintiden etkilenen tedarikçi',
  vessels: 'Gemiler', voyages: 'Seferler', orders: 'Siparişler', risk_weights: 'Risk ağırlıkları', risk_assessments: 'Risk gözlemleri', stress_test_presets: 'Hazır stres testleri',
};
const VIEW_LABEL: Record<string, string> = {
  v_params: 'Eşikleri tek satırda toplar', v_voyage_risk: 'Sefer başına ağırlıklı risk ve seviye', v_stock_status: 'Stok ömrü, yeniden sipariş noktası, tükenme tarihi',
  v_order_status: 'Sipariş, sefer ve rota riski', v_action_recommendations: 'Risk ve stok eşiğine göre aksiyon önerisi', v_dashboard_kpis: 'Gösterge özeti',
};
const SAMPLES: { label: string; sql: string }[] = [
  { label: 'Aksiyon önerileri', sql: 'SELECT priority, target_id, action, reason FROM v_action_recommendations ORDER BY priority' },
  { label: 'Kritik stok', sql: "SELECT component_id, on_hand, reorder_point, days_of_supply, stockout_on FROM v_stock_status WHERE stock_status = 'CRITICAL'" },
  { label: 'Riskli seferler', sql: 'SELECT voyage_id, vessel_name, weather_score, congestion_score, delay_score, risk_score, risk_level FROM v_voyage_risk ORDER BY risk_score DESC' },
  { label: 'Geciken siparişler', sql: "SELECT order_code, component_id, supplier_id, quantity, due_on, expected_on, delay_days FROM v_order_status WHERE status = 'DELAYED'" },
  { label: 'En ucuz aktif kaynak', sql: "SELECT sc.component_id, s.id AS supplier, MIN(sc.unit_cost_usd) AS unit_cost FROM supplier_capabilities sc JOIN suppliers s ON s.id = sc.supplier_id WHERE s.status = 'ACTIVE' GROUP BY sc.component_id" },
];

const date = (iso: string | null | undefined) => (iso ? iso.slice(0, 10).split('-').reverse().join('.') : '-');
const tag = ([label, t]: [string, Tone]) => <Tag t={t}>{label}</Tag>;
const riskText = (r: number | null) => (r === null ? '-' : pct(r * 100, 1));

/** Görünüm verisini motorun o an gördüğü veriyle eşitler */
function useDb() {
  const e = useEngine();
  const rules = useDecisionStore((s) => s.rules);
  const st = useDbStore();
  useEffect(() => { void st.sync(e.eff, rules); }, [e.eff, rules]); // eslint-disable-line react-hooks/exhaustive-deps
  return st;
}

export function DatabasePage() {
  const db = useDb();
  const { query } = useRoute();
  const tab = (TABS.find((t) => t.id === query.get('s'))?.id ?? 'aksiyon') as Tab;
  const s = db.snap;
  return (
    <Page title="Veritabanı" sub="Deniz yolu lojistiği / SQLite, sunucusuz">
      {!s ? (
        <Card className="grow">
          {db.status === 'error'
            ? <EmptyState title="Veritabanı açılamadı" icon={AlertTriangle}>{db.error ?? 'Bilinmeyen hata.'} Sayfayı yenileyin.</EmptyState>
            : <><Skeleton h={28} w="40%" /><Skeleton h={18} w="70%" /><Skeleton h={220} w="100%" /><p className="sub">Veritabanı tarayıcıda kuruluyor…</p></>}
        </Card>
      ) : (
        <>
          <Metrics items={[
            { icon: Boxes, tone: s.kpis.critical_stock_count ? 'r' : 'g', label: 'Kritik stok', value: `${int(s.kpis.critical_stock_count)} / ${int(s.kpis.component_count)}`, note: `${int(s.kpis.below_reorder_count)} yeniden sipariş altında`, to: '/veri?s=stok' },
            { icon: Truck, tone: s.kpis.delayed_orders ? 'y' : 'g', label: 'Geciken sipariş', value: int(s.kpis.delayed_orders), note: `${int(s.kpis.delayed_qty)} adet`, to: '/veri?s=siparis' },
            { icon: Ship, tone: s.kpis.critical_voyages ? 'r' : 'g', label: 'Kritik sefer', value: `${int(s.kpis.critical_voyages)} / ${int(s.kpis.active_voyages)}`, note: `ort. risk ${riskText(s.kpis.avg_active_risk)}`, to: '/veri?s=sefer' },
            { icon: Siren, dark: true, label: 'Acil aksiyon', value: int(s.kpis.urgent_action_count), note: `${int(s.kpis.action_count)} öneri`, to: '/veri?s=aksiyon' },
          ]} />
          <Card className="grow">
            <Head title={TABS.find((t) => t.id === tab)!.label}>
              <Tabs label="Veritabanı görünümleri" value={tab} onChange={(v) => setQuery({ s: v === 'aksiyon' ? null : v })} items={TABS} />
            </Head>
            {tab === 'aksiyon' && <ActionsTab rows={s.actions} />}
            {tab === 'stok' && <StockTab rows={s.stock} />}
            {tab === 'siparis' && <OrdersTab rows={s.orders} />}
            {tab === 'sefer' && <VoyagesTab rows={s.voyages} weights={s.weights} />}
            {tab === 'sema' && <SchemaTab />}
            {tab === 'sorgu' && <QueryTab />}
          </Card>
        </>
      )}
    </Page>
  );
}

const targetLink = (r: ActionRow) => (r.target_type === 'COMPONENT' ? `/stok/${r.target_id}` : r.target_type === 'SUPPLIER' ? `/ag/tedarikciler/${r.target_id}` : '/veri?s=sefer');

function ActionsTab({ rows }: { rows: ActionRow[] }) {
  return (
    <>
      <DataTable rows={rows} rowKey={(r) => `${r.action_code}:${r.target_id}`} to={targetLink} empty={<EmptyState title="Aksiyon önerisi yok">Stok ve sefer riski eşiklerin içinde.</EmptyState>} cols={[
        { h: 'Öncelik', c: (r) => tag(PRIORITY[r.priority] ?? ['-', 'n']) }, { h: 'Hedef', c: (r) => <b className="nowrap">{r.target_id}</b> },
        { h: 'Aksiyon ve gerekçe', c: (r) => <><b>{r.action}</b><div className="sub">{r.reason}</div></> }, { h: 'Kaynak', c: (r) => <span className="nowrap">{TARGET[r.target_type]}</span> },
      ]} />
      <Hint title="Ön uyarı, karar değil">Bu liste v_action_recommendations görünümünden gelir ve neye bakılacağını söyler. Sipariş miktarı, tedarikçi bölüşümü ve onay seviyesi karar motorunun bütçe içindeki en düşük toplam yük hesabından gelir.</Hint>
      <div className="between mt-auto"><TextLink to="/veri?s=sema">Görünüm tanımları</TextLink><Button icon={GitBranch} to="/karar">Karar merkezine git</Button></div>
    </>
  );
}

function StockTab({ rows }: { rows: StockStatusRow[] }) {
  return (
    <>
      <DataTable rows={rows} rowKey={(r) => `${r.component_id}:${r.location_id}`} to={(r) => `/stok/${r.component_id}`} cols={[
        { h: 'Bileşen', c: (r) => <b>{r.component_id}</b> }, { h: 'Depo', c: (r) => r.location_name }, { h: 'Stok', c: (r) => int(r.on_hand) },
        { h: 'Emniyet stoğu', c: (r) => int(r.safety_stock) }, { h: 'Yeniden sipariş noktası', c: (r) => int(r.reorder_point) },
        { h: 'Stok ömrü', c: (r) => days(r.days_of_supply, 1) }, { h: 'Tükenme', c: (r) => date(r.stockout_on) },
        { h: 'Yoldaki', c: (r) => (r.inbound_qty ? `${int(r.inbound_qty)} · ${date(r.next_expected_on)}` : '-') }, { h: 'Durum', c: (r) => tag(STOCK[r.stock_status]) },
      ]} />
      <Hint title="Yeniden sipariş noktası">Emniyet stoğu + günlük tüketim x en kısa aktif tedarik süresi. Durum eşikleri yetki parametrelerinden okunur, motorla aynıdır.</Hint>
    </>
  );
}

function OrdersTab({ rows }: { rows: OrderStatusRow[] }) {
  return (
    <DataTable rows={rows} rowKey={(r) => r.order_code} cols={[
      { h: 'Sipariş', c: (r) => <b className="nowrap">{r.order_code}</b> }, { h: 'Bileşen', c: (r) => r.component_id }, { h: 'Tedarikçi', c: (r) => r.supplier_id },
      { h: 'Sefer', c: (r) => (r.voyage_id ? `${r.voyage_id} · ${r.vessel_name ?? ''}` : '-') }, { h: 'Adet', c: (r) => int(r.quantity) },
      { h: 'Söz verilen', c: (r) => date(r.due_on) }, { h: 'Beklenen', c: (r) => date(r.expected_on) },
      { h: 'Gecikme', c: (r) => (r.delay_days > 0 ? days(r.delay_days) : '-') },
      { h: 'Durum', c: (r) => <Tag t={r.status === 'DELAYED' ? 'y' : r.status === 'DELIVERED' ? 'g' : 'n'}>{ORDER[r.status] ?? r.status}</Tag> },
      { h: 'Rota riski', c: (r) => tag(RISK[r.risk_level]) },
    ]} />
  );
}

function VoyagesTab({ rows, weights }: { rows: VoyageRiskRow[]; weights: { factor: string; weight: number; label: string }[] }) {
  const total = weights.reduce((a, w) => a + w.weight, 0) || 1;
  return (
    <Grid cols="2.3fr 1fr" className="grow">
      <div>
        <DataTable rows={rows} rowKey={(r) => r.voyage_id} cols={[
          { h: 'Sefer', c: (r) => <><b className="nowrap">{r.voyage_id}</b><div className="sub nowrap">{r.vessel_name}</div></> },
          { h: 'Rota', c: (r) => [r.origin_name, r.transit_name, r.destination_name].filter(Boolean).join(' → ') },
          { h: 'Durum', c: (r) => VOYAGE[r.status] ?? r.status }, { h: 'Varış', c: (r) => (r.delay_days > 0 ? `${date(r.eta_revised)} (+${int(r.delay_days)} gün)` : date(r.eta_revised)) },
          { h: 'Hava', c: (r) => int(r.weather_score) }, { h: 'Sıkışıklık', c: (r) => int(r.congestion_score) }, { h: 'Gecikme', c: (r) => int(r.delay_score) },
          { h: 'Ağırlıklı risk', c: (r) => <b>{riskText(r.risk_score)}</b> }, { h: 'Seviye', c: (r) => tag(RISK[r.risk_level]) },
        ]} />
      </div>
      <div>
        <h3>Risk skoru</h3>
        <p className="sub">En son gözlemin ağırlıklı toplamı. Seviye eşikleri yetki kurallarıyla aynı: otonom risk sınırı ve kriz eşiği.</p>
        {weights.map((w) => <KV key={w.factor} k={w.label}>{pct((w.weight / total) * 100, 1)}</KV>)}
        <Hint title="Tutarlılık" sm>Kesintideki iki seferin skoru, tedarikçinin yarışma verisindeki rota riskine eşittir; motor bu riski kullanır.</Hint>
      </div>
    </Grid>
  );
}

function SchemaTab() {
  const s = useDbStore((x) => x.snap)!;
  const exportBytes = useDbStore((x) => x.exportBytes);
  const download = () => {
    const bytes = exportBytes();
    if (!bytes) return;
    const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/vnd.sqlite3' }));
    const a = document.createElement('a');
    a.href = url; a.download = 'rearline.db'; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <Grid cols="1fr 1fr" className="grow">
      <div>
        <h3>Tablolar · {int(s.tables.length)}</h3>
        {s.tables.map((t) => <Item key={t.name} icon={Table2} title={TABLE_LABEL[t.name] ?? t.name} detail={t.name} right={<Tag>{int(t.rows)} satır</Tag>} />)}
      </div>
      <div>
        <h3>Görünümler · {int(s.views.length)}</h3>
        {s.views.map((v) => <Item key={v} icon={Database} tone="g" title={v} detail={VIEW_LABEL[v] ?? ''} onClick={() => setQuery({ s: 'sorgu', q: `SELECT * FROM ${v}` })} />)}
        <Hint title="Veri nereden geliyor?" sm>Bileşen, tedarikçi, stok, kesinti, yoldaki sevkiyat ve eşikler yarışma verisinden ve kural dosyasından; liman, gemi, sefer ve risk gözlemleri deniz lojistiği test verisinden. What-If değişince veritabanı yeniden kurulur.</Hint>
        <Hint t="v" icon={Anchor} title="Komutlar" sm>npm run db:build dosyayı db/rearline.db olarak yazar · npm run db:report görünümleri terminalde gösterir · npm run db:query ile okuma sorgusu.</Hint>
        <Button alt icon={Download} onClick={download}>rearline.db indir</Button>
      </div>
    </Grid>
  );
}

function QueryTab() {
  const { query } = useRoute();
  const run = useDbStore((x) => x.run);
  const [sql, setSql] = useState(query.get('q') ?? SAMPLES[0].sql);
  const [out, setOut] = useState<ReturnType<typeof run> | null>(null);
  // Açılışta ve adresteki sorgu değişince çalıştırılır
  useEffect(() => { const q = query.get('q') ?? sql; setSql(q); setOut(run(q)); }, [query.get('q')]); // eslint-disable-line react-hooks/exhaustive-deps
  const exec = (q = sql) => setOut(run(q));
  return (
    <>
      <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
        {SAMPLES.map((x) => <Button key={x.label} alt onClick={() => { setSql(x.sql); exec(x.sql); }}>{x.label}</Button>)}
      </div>
      <Field label="SQL (yalnızca okuma)">
        <textarea value={sql} spellCheck={false} style={{ fontFamily: 'Consolas, monospace', minHeight: 90 }} onChange={(e) => setSql(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) exec(); }} />
      </Field>
      <div className="between"><span className="sub">Ctrl + Enter ile çalıştır. Yazma komutları kapalı, en fazla 200 satır.</span><Button icon={Play} onClick={() => exec()}>Çalıştır</Button></div>
      {out && !out.ok && <Hint t="r" icon={AlertTriangle} title="Sorgu çalışmadı">{out.error}</Hint>}
      {out && out.ok && (
        <>
          <DataTable dense rows={out.result.rows.map((r, i) => ({ i, r }))} rowKey={(x) => String(x.i)} empty={<EmptyState title="Sonuç yok" />}
            cols={out.result.columns.map((c, ci) => ({ h: c, c: (x: { r: unknown[] }) => cell(x.r[ci]) }))} />
          {out.result.truncated && <p className="sub">İlk 200 satır gösteriliyor.</p>}
        </>
      )}
    </>
  );
}

const cell = (v: unknown) => (v === null || v === undefined ? '-' : typeof v === 'number' ? numAuto(v, 4) : String(v));
