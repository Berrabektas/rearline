/**
 * Veritabanı ekranı: tarayıcı içi SQLite görünümleri (aksiyon önerisi, stok, stok geçmişi, sipariş, tedarikçi performansı,
 * sefer riski, karar kaydı), şema ve okuma sorgusu.
 * Hesap yapılmaz; değerler useDbStore üzerinden SQL görünümlerinden gelir.
 */
import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Anchor, Boxes, Database, Download, GitBranch, History, Play, Ship, Siren, Table2, Truck } from 'lucide-react';
import { Button, Card, DataTable, EmptyState, Field, Grid, Head, Hint, Item, KV, Metrics, Skeleton, Tabs, Tag, TextLink } from '../components';
import { Page } from '../layout/AppShell';
import { setQuery, useRoute } from '../router';
import { useEngine } from './shared';
import { useDecisionStore } from '../../store/useDecisionStore';
import { useDbStore } from '../../store/useDbStore';
import { colorOf, LEVELS, type Tone } from '../../store/views';
import type { ActionRow, ConsumptionStatsRow, CostBaselineRow, DecisionKpis, DecisionLogRow, LedgerPoint, OrderStatusRow, RiskLevel, StockStatusCode, StockStatusRow, SupplierPerformanceRow, VoyageRiskRow } from '../../db/queries';
import { LedgerChart } from '../charts/LedgerChart';
import { days, int, numAuto, pct, usd } from '../format';

type Tab = 'aksiyon' | 'stok' | 'gecmis' | 'siparis' | 'tedarikci' | 'sefer' | 'karar' | 'sema' | 'sorgu';
const TABS: { id: Tab; label: string }[] = [
  { id: 'aksiyon', label: 'Aksiyonlar' }, { id: 'stok', label: 'Stok' }, { id: 'gecmis', label: 'Stok geçmişi' }, { id: 'siparis', label: 'Siparişler' },
  { id: 'tedarikci', label: 'Tedarikçiler' }, { id: 'sefer', label: 'Seferler' }, { id: 'karar', label: 'Karar kaydı' }, { id: 'sema', label: 'Şema' }, { id: 'sorgu', label: 'Sorgu' },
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
  vessels: 'Gemiler', voyages: 'Seferler', orders: 'Siparişler', stock_movements: 'Stok hareketleri', risk_weights: 'Risk ağırlıkları', risk_assessments: 'Risk gözlemleri',
  stress_test_presets: 'Hazır stres testleri', plan_components: 'Motor planı (bileşen)', plan_lines: 'Motor planı (satır)', decision_log: 'Karar kaydı',
};
const VIEW_LABEL: Record<string, string> = {
  v_params: 'Eşikleri tek satırda toplar', v_voyage_risk: 'Sefer başına ağırlıklı risk ve seviye', v_stock_status: 'Stok ömrü, yeniden sipariş noktası, tükenme tarihi',
  v_order_status: 'Sipariş, sefer ve rota riski', v_action_recommendations: 'Risk ve stok eşiğine göre aksiyon önerisi', v_dashboard_kpis: 'Gösterge özeti',
  v_stock_ledger: 'Her hareketten sonraki stok bakiyesi', v_consumption_stats: 'Geçmiş tüketim, Monte Carlo bandı, defter farkı',
  v_supplier_performance: 'Ölçülen zamanında teslim ve güvenilirlik puanı', v_cost_baseline: 'Geçmiş birim fiyat ve plan farkı', v_decision_kpis: 'Karar KPI\'ları (KPI-06 dahil)',
};
const EVENT: Record<string, string> = {
  RECOMMEND: 'Öneri', AUTO_EXECUTE: 'Otonom işlem', APPROVE: 'Onay', OVERRIDE: 'Geri alma / red', PARAM_CHANGE: 'Parametre değişikliği',
  STRESS_TEST: 'Stres testi', REGIME_CHANGE: 'Küresel stres', ESCALATE: 'Devir', POLICY_CHANGE: 'Yanıtsızlık ayarı',
};
const ROUTE: Record<string, string> = { SEA: 'Deniz', AIR: 'Hava', ROAD: 'Kara', RAIL: 'Demiryolu', MULTIMODAL: 'Çok modlu' };
const signed = (v: number | null, d = 1) => (v === null ? '-' : `${v > 0 ? '+' : ''}${pct(v, d)}`);
const SAMPLES: { label: string; sql: string }[] = [
  { label: 'Aksiyon önerileri', sql: 'SELECT priority, target_id, action, reason FROM v_action_recommendations ORDER BY priority' },
  { label: 'Kritik stok', sql: "SELECT component_id, on_hand, reorder_point, days_of_supply, stockout_on FROM v_stock_status WHERE stock_status = 'CRITICAL'" },
  { label: 'Riskli seferler', sql: 'SELECT voyage_id, vessel_name, weather_score, congestion_score, delay_score, risk_score, risk_level FROM v_voyage_risk ORDER BY risk_score DESC' },
  { label: 'Geciken siparişler', sql: "SELECT order_code, component_id, supplier_id, quantity, due_on, expected_on, delay_days FROM v_order_status WHERE status = 'DELAYED'" },
  { label: 'Tüketim geçmişi', sql: 'SELECT component_id, hist_mean, assumption, max_window_dev_pct, mc_consumption_pct, days_below_safety, ledger_gap FROM v_consumption_stats' },
  { label: 'Tedarikçi performansı', sql: 'SELECT supplier_id, delivered_orders, on_time_rate, reliability_score, avg_delay_when_late, avg_actual_lead_days FROM v_supplier_performance' },
  { label: 'Karar KPI', sql: 'SELECT auto_lines, human_decisions, reverted_auto, auto_accuracy_pct, override_rate_pct FROM v_decision_kpis' },
  { label: 'En ucuz aktif kaynak', sql: "SELECT sc.component_id, s.id AS supplier, MIN(sc.unit_cost_usd) AS unit_cost FROM supplier_capabilities sc JOIN suppliers s ON s.id = sc.supplier_id WHERE s.status = 'ACTIVE' GROUP BY sc.component_id" },
];

const date = (iso: string | null | undefined) => (iso ? iso.slice(0, 10).split('-').reverse().join('.') : '-');
const tag = ([label, t]: [string, Tone]) => <Tag t={t}>{label}</Tag>;
const riskText = (r: number | null) => (r === null ? '-' : pct(r * 100, 1));

/** Görünüm verisini motorun o an gördüğü veriyle eşitler */
function useDb() {
  const e = useEngine();
  const rules = useDecisionStore((s) => s.rules);
  const at = useDecisionStore((s) => s.lastChangeAt);
  const st = useDbStore();
  // eff yalnızca veri ve rejim değişince yenilenir; böylece onay / geri alma bütün veritabanını yeniden kurmaz
  const eff = useMemo(() => e.eff, [e.data, e.regime]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { void st.sync({ data: eff, rules, result: e.result, audit: e.audit, at }); }, [eff, rules, e.result, e.audit, at]); // eslint-disable-line react-hooks/exhaustive-deps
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
            {tab === 'gecmis' && <HistoryTab rows={s.consumption} balances={s.balances} stock={s.stock} />}
            {tab === 'siparis' && <OrdersTab rows={s.orders} deliveries={s.deliveries} />}
            {tab === 'tedarikci' && <SuppliersTab rows={s.suppliers} costs={s.costs} />}
            {tab === 'sefer' && <VoyagesTab rows={s.voyages} weights={s.weights} />}
            {tab === 'karar' && <DecisionsTab k={s.decisions} log={s.log} />}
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

function OrdersTab({ rows, deliveries }: { rows: OrderStatusRow[]; deliveries: OrderStatusRow[] }) {
  return (
    <>
    <DataTable rows={rows} rowKey={(r) => r.order_code} cols={[
      { h: 'Sipariş', c: (r) => <b className="nowrap">{r.order_code}</b> }, { h: 'Bileşen', c: (r) => r.component_id }, { h: 'Tedarikçi', c: (r) => r.supplier_id },
      { h: 'Sefer', c: (r) => (r.voyage_id ? `${r.voyage_id} · ${r.vessel_name ?? ''}` : '-') }, { h: 'Adet', c: (r) => int(r.quantity) },
      { h: 'Söz verilen', c: (r) => date(r.due_on) }, { h: 'Beklenen', c: (r) => date(r.expected_on) },
      { h: 'Gecikme', c: (r) => (r.delay_days > 0 ? days(r.delay_days) : '-') },
      { h: 'Durum', c: (r) => <Tag t={r.status === 'DELAYED' ? 'y' : r.status === 'DELIVERED' ? 'g' : 'n'}>{ORDER[r.status] ?? r.status}</Tag> },
      { h: 'Rota riski', c: (r) => tag(RISK[r.risk_level]) },
    ]} />
    <h3>Son teslimler</h3>
    <DataTable dense rows={deliveries} rowKey={(r) => r.order_code} empty={<EmptyState title="Teslim kaydı yok" />} cols={[
      { h: 'Sipariş', c: (r) => <b className="nowrap">{r.order_code}</b> }, { h: 'Bileşen', c: (r) => r.component_id }, { h: 'Tedarikçi', c: (r) => r.supplier_id },
      { h: 'Adet', c: (r) => int(r.quantity) }, { h: 'Birim fiyat', c: (r) => usd(r.unit_cost_usd) },
      { h: 'Söz verilen', c: (r) => date(r.due_on) }, { h: 'Teslim', c: (r) => date(r.delivered_on) },
      { h: 'Gecikme', c: (r) => (r.delay_days > 0 ? <Tag t="y">{days(r.delay_days)}</Tag> : <Tag t="g">Zamanında</Tag>) },
    ]} />
    <TextLink to="/veri?s=tedarikci">Tedarikçi performansı</TextLink>
    </>
  );
}

function HistoryTab({ rows, balances, stock }: { rows: ConsumptionStatsRow[]; balances: Record<string, LedgerPoint[]>; stock: StockStatusRow[] }) {
  const { query } = useRoute();
  const e = useEngine();
  const sel = rows.find((r) => r.component_id === query.get('c')) ?? rows[0];
  if (!sel) return <EmptyState title="Geçmiş kaydı yok">Stok hareketi bulunamadı.</EmptyState>;
  const band = sel.mc_consumption_pct;
  const safety = stock.find((x) => x.component_id === sel.component_id)?.safety_stock ?? 0;
  const pts = balances[sel.component_id] ?? [];
  return (
    <>
      <DataTable rows={rows} rowKey={(r) => r.component_id} selected={sel.component_id} to={(r) => `/veri?s=gecmis&c=${r.component_id}`} cols={[
        { h: 'Bileşen', c: (r) => <b>{r.component_id}</b> },
        { h: 'Geçmiş ortalama', c: (r) => `${numAuto(r.hist_mean, 2)} / gün` },
        { h: 'Motorun varsayımı', c: (r) => <>{numAuto(r.assumption, 2)} <span className="sub">{r.assumption_vs_hist_pct ? signed(r.assumption_vs_hist_pct) : 'aynı'}</span></> },
        { h: `${int(sel.window_days ?? 0)} günlük en büyük sapma`, c: (r) => pct(r.max_window_dev_pct, 1) },
        { h: 'Monte Carlo bandı', c: (r) => (r.mc_consumption_pct === null ? '-' : r.assumption_in_band ? <Tag t="g">±{pct(r.mc_consumption_pct, 0)} içinde</Tag> : <Tag t="y">±{pct(r.mc_consumption_pct, 0)} dışında</Tag>) },
        { h: 'Emniyet altı gün', c: (r) => int(r.days_below_safety) },
        { h: 'Son teslim', c: (r) => date(r.last_receipt_on) },
        { h: 'Defter / stok', c: (r) => (r.ledger_gap === 0 ? <Tag t="g">Tutarlı</Tag> : <Tag t="y">{r.ledger_gap > 0 ? '+' : ''}{int(r.ledger_gap)} sayım farkı</Tag>) },
      ]} />
      <div className="between"><h3>{sel.component_id} · son {int(pts.length)} gün stok bakiyesi</h3><span className="sub">{int(sel.receipts)} teslim · {int(sel.history_days)} günlük kayıt</span></div>
      <LedgerChart points={pts} color={colorOf(e.data, sel.component_id)} safety={safety} label={sel.component_id} />
      <Hint title="Monte Carlo neden ±%10?">
        {band === null
          ? 'Kararlılık testi ayarı bulunamadı.'
          : `Geçmişte ${int(sel.window_days ?? 0)} günlük ortalama tüketim, yıllık ortalamadan en çok ${pct(Math.max(...rows.map((r) => r.max_window_dev_pct ?? 0)), 1)} saptı. Kararlılık testi tüketimi ±${pct(band, 0)} oynatıyor; bu bant geçmişteki dalgalanmayı kapsıyor. What-If veya küresel stres varsayımı bandın dışına çıkarsa sütun sarıya döner.`}
      </Hint>
    </>
  );
}

function SuppliersTab({ rows, costs }: { rows: SupplierPerformanceRow[]; costs: CostBaselineRow[] }) {
  return (
    <>
      <DataTable rows={rows} rowKey={(r) => r.supplier_id} to={(r) => `/ag/tedarikciler/${r.supplier_id}`} cols={[
        { h: 'Tedarikçi', c: (r) => <><b className="nowrap">{r.supplier_id}</b><div className="sub">{r.supplier_name}</div></> },
        { h: 'Rota', c: (r) => ROUTE[r.route_mode] ?? r.route_mode },
        { h: 'Durum', c: (r) => (r.status === 'DISRUPTED' ? <Tag t="r">Kesintide</Tag> : <Tag t="g">Aktif</Tag>) },
        { h: 'Teslim', c: (r) => int(r.delivered_orders) },
        { h: 'Zamanında (ölçülen)', c: (r) => <b>{r.on_time_rate === null ? '-' : pct(r.on_time_rate * 100, 1)}</b> },
        { h: 'Güvenilirlik puanı', c: (r) => pct(r.reliability_score * 100, 0) },
        { h: 'Fark', c: (r) => (r.rate_gap_pp === null ? '-' : `${r.rate_gap_pp > 0 ? '+' : ''}${numAuto(r.rate_gap_pp, 1)} puan`) },
        { h: 'Geç kalınca', c: (r) => (r.avg_delay_when_late === null ? '-' : `ort. ${days(r.avg_delay_when_late, 1)}`) },
        { h: 'Gerçek süre / söz', c: (r) => `${days(r.avg_actual_lead_days, 1)} / ${days(r.lead_time_days)}` },
        { h: 'Harcama', c: (r) => usd(r.spend_usd) },
      ]} />
      <h3>Geçmiş maliyet tabanı</h3>
      <DataTable dense rows={costs} rowKey={(r) => r.component_id} to={(r) => `/stok/${r.component_id}`} cols={[
        { h: 'Bileşen', c: (r) => <b>{r.component_id}</b> },
        { h: 'Geçmiş alım', c: (r) => `${int(r.hist_qty)} adet` },
        { h: 'Geçmiş ort. birim fiyat', c: (r) => usd(r.hist_unit_cost) },
        { h: 'Kesintideki tedarikçilerden', c: (r) => (r.hist_disrupted_share_pct === null ? '-' : <Tag t={r.hist_disrupted_share_pct >= 50 ? 'r' : r.hist_disrupted_share_pct > 0 ? 'y' : 'g'}>{pct(r.hist_disrupted_share_pct, 0)}</Tag>) },
        { h: 'Plan', c: (r) => (r.plan_qty ? `${int(r.plan_qty)} adet · ${usd(r.plan_unit_cost)}` : 'Sipariş yok') },
        { h: 'Plan / geçmiş', c: (r) => signed(r.plan_vs_hist_pct) },
      ]} />
      <Hint title="Darboğaz ve kıyas">Geçmiş alımların büyük kısmı bugün kesintide olan deniz yolu tedarikçilerinden geliyordu; plan daha pahalı aktif kaynaklara kayıyor. Plan / geçmiş farkı kriz öncesi olağan alıma göredir; KPI-04 ise en ucuz aktif tedarikçiye göre sapmayı ölçer.</Hint>
    </>
  );
}

function DecisionsTab({ k, log }: { k: DecisionKpis; log: DecisionLogRow[] }) {
  return (
    <>
      <Grid cols="repeat(4, 1fr)">
        {[
          ['Plan satırı', int(k.plan_lines), `${int(k.auto_lines)} otonom · ${int(k.manager_lines)} yönetici · ${int(k.crisis_lines)} Kriz Masası`],
          ['İnsan kararı', int(k.human_decisions), `${int(k.approvals)} onay · ${int(k.overrides)} geri alma / red`],
          ['KPI-06 otonom karar isabeti', k.auto_accuracy_pct === null ? 'Veri yok' : pct(k.auto_accuracy_pct, 1), `${int(k.reverted_auto)} otonom karar geri alındı`],
          ['Override oranı', k.override_rate_pct === null ? 'Veri yok' : pct(k.override_rate_pct, 1), 'geri alma / insan kararı'],
        ].map(([label, value, note]) => <div key={label} className="line"><div className="sub">{label}</div><h3>{value}</h3><div className="sub">{note}</div></div>)}
      </Grid>
      <DataTable rows={log} rowKey={(r) => String(r.seq)} empty={<EmptyState title="Kayıt yok" icon={History}>Karar merkezinde onay veya geri alma yapınca burada görünür.</EmptyState>} cols={[
        { h: 'Zaman', c: (r) => <span className="nowrap">{date(r.recorded_at)} {r.recorded_at.slice(11, 16)}</span> },
        { h: 'Kaynak', c: (r) => (r.source === 'SYSTEM' ? <Tag t="v">Sistem</Tag> : <Tag>Kullanıcı</Tag>) },
        { h: 'Olay ve gerekçe', c: (r) => <><b>{r.no_response === 'APPLY' ? 'Yanıtsız karar uygulandı' : EVENT[r.event] ?? r.event}</b>{r.reason && <div className="sub">{r.reason}</div>}</> },
        { h: 'Hedef', c: (r) => <span className="nowrap">{r.target_id === 'PORTFOLIO' ? 'Ek bütçe' : r.target_id.replace(':', ' · ')}</span> },
        { h: 'Seviye', c: (r) => (r.authority_level === null ? '-' : <Tag t={LEVELS[r.authority_level].tone}>{LEVELS[r.authority_level].label}</Tag>) },
        { h: 'Kural', c: (r) => <span className="nowrap">{r.rule_ids ? r.rule_ids.replace(/,/g, ', ') : '-'}</span> },
      ]} />
      <Hint title="KPI-06 SQL ile, motorla aynı">v_decision_kpis görünümü isabeti karar kaydından hesaplar: (otonom kararlar - geri alınanlar) / otonom kararlar. Motorun KPI şeridindeki değerle aynıdır; test bunu denetler. Kayıt bu sekme açık kaldıkça saklanır.</Hint>
      <div className="between mt-auto"><TextLink to="/veri?s=sorgu&q=SELECT%20*%20FROM%20plan_lines">Plan satırlarını sorgula</TextLink><Button icon={GitBranch} to="/karar">Karar merkezine git</Button></div>
    </>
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
        <Hint title="Veri nereden geliyor?" sm>Bileşen, tedarikçi, stok, kesinti, yoldaki sevkiyat ve eşikler yarışma verisinden ve kural dosyasından; liman, gemi, sefer ve risk gözlemleri deniz lojistiği test verisinden; 365 günlük stok hareketi ve teslim edilmiş siparişler yarışma verisinden türetilmiş sentetik geçmişten; plan ve karar kaydı motorun o anki sonucundan. What-If değişince veritabanı yeniden kurulur.</Hint>
        <Hint t="v" icon={Anchor} title="Komutlar" sm>npm run db:build dosyayı db/rearline.db olarak yazar · npm run db:report görünümleri terminalde gösterir · npm run db:query ile okuma sorgusu · npm run db:history geçmişi yeniden üretir.</Hint>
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
