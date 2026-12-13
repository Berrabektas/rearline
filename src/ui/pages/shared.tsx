/** Birden çok ekranda geçen parçalar: veriler, tablolar, öncelik listesi, bütçe kartları */
import { BarChart } from '../charts/BarChart';
import type { RangeEnd } from '../charts/RangeChart';
import { LOAD, loadParts, type LoadRow } from '../../store/views';
import { useMemo, useState } from 'react';
import { ArrowUpRight, Boxes, ChartLine, ChartSpline, GitFork, Info, ShieldAlert, ShieldCheck, ShoppingBag, Siren, Wallet } from 'lucide-react';
import { effectiveData, useDecisionStore } from '../../store/useDecisionStore';
import { alerts, focusIds, levelGroups, LEVELS, lineKey, overview, planRows, riskPct, rowState, undecided, STATUS, stockRows, stockSeries, colorOf, type PlanRow } from '../../store/views';
import type { OrderLine } from '../../types/contract';
import { Button, Card, DataTable, EmptyState, Head, Hint, IcoBox, Item, KV, LevelTag, Spread, Tag, TextLink, type Col, type MetricProps } from '../components';
import { StockProjectionChart, Legend } from '../charts/StockProjectionChart';
import { ALERT_ICON } from '../layout/Notifications';
import { days, int, numAuto, pct, usd } from '../format';

/** Güncel veri + motor sonucu; bütün ekranlar buradan okur */
export function useEngine() {
  const data = useDecisionStore((s) => s.data);
  const result = useDecisionStore((s) => s.result);
  const audit = useDecisionStore((s) => s.audit);
  const regime = useDecisionStore((s) => s.regime);
  return useMemo(() => {
    // eff: motorun gördüğü veri (What-If + küresel stres çarpanları). Tüketim, risk ve teslim değerleri buradan gösterilir.
    const eff = effectiveData({ data, regime });
    return { data, eff, result, audit, regime, o: overview(result, data), rows: planRows(result, audit), stocks: stockRows(result, eff) };
  }, [data, result, audit, regime]);
}
export type Engine = ReturnType<typeof useEngine>;

export const gapText = (g: number | null) => (g === null ? 'Mümkün değil' : usd(g));
export const usedText = (p: number) => pct(p, 2);

export function budgetMetrics({ o }: Engine): MetricProps[] {
  return [
    { icon: Wallet, tone: 'n', label: 'Acil bütçe', value: usd(o.budget), note: 'Mevcut', to: '/simulasyon/butce' },
    { icon: ShoppingBag, dark: true, label: 'Plan tutarı', value: usd(o.total), note: usedText(o.usedPct), to: '/karar/siparisler' },
    { icon: ChartLine, tone: 'y', label: 'Beklenen ceza', value: usd(o.penalty), note: days(o.horizon), to: '/analiz/finans' },
    { icon: ShieldAlert, tone: o.gap === 0 ? 'g' : 'r', label: 'Koruma açığı', value: gapText(o.gap), note: o.gap === 0 ? 'Sağlandı' : 'R-05', to: '/karar/butce' },
  ];
}
export function homeMetrics({ o }: Engine): MetricProps[] {
  return [
    { icon: Siren, tone: 'r', label: 'Aktif kesinti', value: '1', note: days(o.delayDays), to: '/kriz/aktif' },
    { icon: Boxes, tone: 'y', label: 'Bileşenler', value: int(o.componentCount), note: `${o.criticalStock} acil stok`, to: '/stok' },
    { icon: Wallet, dark: true, label: 'Plan tutarı', value: usd(o.total), note: usedText(o.usedPct), to: '/karar' },
    { icon: ChartSpline, tone: 'v', label: 'Beklenen ceza', value: usd(o.penalty), note: days(o.horizon), to: '/analiz/finans' },
  ];
}

export function StockTable({ e, dense, filter }: { e: Engine; dense?: boolean; filter?: (s: Engine['stocks'][number]) => boolean }) {
  const cols: Col<Engine['stocks'][number]>[] = [
    { h: 'Bileşen', c: (r) => (dense ? <span title={r.name}>{r.id}</span> : <>{r.id}<small>{r.name}</small></>) },
    { h: 'Stok', c: (r) => int(r.stock) }, { h: 'Günlük tüketim', c: (r) => numAuto(r.daily) }, { h: 'Stok ömrü', c: (r) => days(r.dos, 1) },
    { h: 'Durum', c: (r) => <Tag t={STATUS[r.status].tone}>{STATUS[r.status].label}</Tag> },
  ];
  return <DataTable cols={cols} rows={filter ? e.stocks.filter(filter) : e.stocks} rowKey={(r) => r.id} to={(r) => `/stok/${r.id}`} dense={dense} empty={<EmptyState title="Bu durumda bileşen yok">Filtreyi değiştirerek diğer bileşenleri görebilirsiniz.</EmptyState>} />;
}

export const planLink = (r: PlanRow) => (r.lines.length === 0 ? (r.level === 2 ? `/onay/kriz/${r.id}` : `/stok/${r.id}`) : r.split ? `/karar/${r.id}/bolunmus` : `/karar/${r.id}/gerekce`);
export function PlanTable({ e, dense }: { e: Engine; dense?: boolean }) {
  const cols: Col<PlanRow>[] = [
    { h: 'Bileşen', c: (r) => r.id }, { h: 'Kaynak', c: (r) => <span title={r.lines.map((l) => `${l.supplier_id} ${int(l.qty)} adet`).join(' + ')}>{r.source}</span> },
    { h: 'Adet', c: (r) => (r.qty ? int(r.qty) : '-') }, { h: 'Tutar', c: (r) => <span className="nowrap">{usd(r.cost)}</span> }, { h: 'Yetki', c: (r) => <RowLevel r={r} /> },
  ];
  return <DataTable cols={cols} rows={e.rows} rowKey={(r) => r.id} to={planLink} dense={dense} />;
}
/** Bileşenin sipariş satırları (kaynak, adet, teslim, risk, tutar) */
export function LinesTable({ lines, dense, e, level }: { lines: OrderLine[]; dense?: boolean; e?: Engine; level?: boolean }) {
  const cols: Col<OrderLine>[] = [
    { h: 'Kaynak', c: (l) => l.supplier_id }, { h: 'Adet', c: (l) => int(l.qty) }, { h: 'Teslim', c: (l) => days(l.lead_time_days) }, { h: 'Risk', c: (l) => riskPct(l.route_risk) },
    ...(level && e ? [{ h: 'Yetki', c: (l: OrderLine) => <LevelTag level={e.result.authority.line_levels[lineKey(l)] ?? 0} /> }] : []),
    { h: 'Tutar', c: (l) => <span className="nowrap">{usd(l.cost_usd)}</span> },
  ];
  return <DataTable cols={cols} rows={lines} rowKey={lineKey} to={(l) => `/ag/tedarikciler/${l.supplier_id}`} dense={dense} empty={<EmptyState title="Sipariş yok">Bütçe içindeki en iyi plan bu bileşene sipariş ayırmıyor.</EmptyState>} />;
}

export function PriorityList({ e, limit = 3 }: { e: Engine; limit?: number }) {
  const list = alerts(e.result, e.data);
  if (list.length === 0) return <EmptyState title="Öncelikli işlem yok" icon={ShieldCheck}>Kritik bileşenler korunuyor, bekleyen uyarı bulunmuyor.</EmptyState>;
  // Aynı türden çok uyarı varsa her türden biri görünsün
  const first = list.filter((a, i) => list.findIndex((b) => b.kind === a.kind) === i);
  const show = [...first, ...list.filter((a) => !first.includes(a))].slice(0, limit).sort((a, b) => list.indexOf(a) - list.indexOf(b));
  return <Spread>{show.map((a) => <Item key={a.id} icon={ALERT_ICON[a.kind]} tone={a.tone} title={a.title} detail={a.detail} right={<Tag t={a.tone}>{a.rule}</Tag>} to={a.to} />)}</Spread>;
}

/** Üç öncelikli bileşenin stok grafiği; göstergeden seri açılıp kapatılır */
export function StockCard({ e, height = 170, link = '/stok/projeksiyon', linkText, className = '', title = 'Stok projeksiyonu' }: { e: Engine; height?: number; link?: string; linkText?: string; className?: string; title?: string }) {
  const ids = useMemo(() => focusIds(e.result), [e.result]);
  const [off, setOff] = useState<Set<string>>(new Set());
  const series = useMemo(() => stockSeries(e.result, e.eff, ids.filter((i) => !off.has(i)), e.o.horizon), [e, ids, off]);
  const toggle = (id: string) => setOff((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  return (
    <Card className={className}>
      <Head title={title}><TextLink to={link}>{linkText ?? days(e.o.horizon)}</TextLink></Head>
      <Legend items={ids.map((id) => ({ id, label: id, color: colorOf(e.data, id) }))} off={off} onToggle={toggle} />
      <StockProjectionChart series={series} horizon={e.o.horizon} height={height} />
    </Card>
  );
}

/** Koruma bütçesi yetersiz (R-05) ya da sağlandı kartı */
export function ProtectionCard({ e }: { e: Engine }) {
  const { o } = e;
  const worst = o.uncovered[0];
  if (o.gap === 0) {
    return (
      <Card>
        <div className="between"><Tag t="g">Koruma sağlandı</Tag><IcoBox i={ShieldCheck} t="g" /></div>
        <h2>Kritik bileşenler bütçe içinde korunuyor.</h2>
        <p>Acil bütçe en düşük koruma maliyetini karşılıyor; koruma bu planda zorunlu koşul olarak uygulanıyor.</p>
        <Spread><KV k="Acil bütçe">{usd(o.budget)}</KV><KV k="En düşük koruma bütçesi">{usd(o.protection)}</KV><KV k="Ek bütçe talebi">Gerekmiyor</KV></Spread>
        <TextLink to="/simulasyon/butce">Bütçe eğrisini aç</TextLink>
      </Card>
    );
  }
  return (
    <Card>
      <div className="between"><Tag t="r">R-05</Tag><IcoBox i={Wallet} t="y" /></div>
      <h2>{o.gap === null ? 'Kritik bileşenleri korumaya kapasite yetmiyor.' : 'Kritik bileşenleri korumak için bütçe yetersiz.'}</h2>
      <p>{worst ? `${worst.component_id} için beklenen stoksuz süre ${days(worst.chosen.expected_stockout_days, 1)}. ` : ''}{o.gap === null ? 'Ek bütçe tek başına yeterli değil; kaynak kapasitesi de artmalı.' : `Koruma koşulu için bütçeyi en az ${usd(o.protection)} seviyesine çıkarın.`}</p>
      <Spread><KV k="Acil bütçe">{usd(o.budget)}</KV><KV k="En düşük koruma bütçesi">{o.protection === null ? 'Hesaplanamadı' : usd(o.protection)}</KV><KV k="Açık">{gapText(o.gap)}</KV></Spread>
      <Button icon={ArrowUpRight} to="/onay/ek-butce">Ek bütçe talebi</Button>
      <TextLink to="/simulasyon/butce">Bütçeyi simüle et</TextLink>
    </Card>
  );
}

export const LevelSplit = ({ e }: { e: Engine }) => <>{levelGroups(e.rows).map((g) => <KV key={g.label} k={g.label}>{g.ids.length}</KV>)}</>;
export const RuleInfo = ({ e, r }: { e: Engine; r: PlanRow }) => (
  <Spread>
    <Item icon={ShieldCheck} tone={LEVELS[r.level].tone} title={`${r.level === 2 && r.lines.length === 0 ? 'R-04' : r.rules.filter((x) => ['R-01', 'R-02', 'R-03', 'R-04', 'R-09', 'R-10'].includes(x)).join(', ')} · ${LEVELS[r.level].label}`} detail={`Kararın nihai yetki seviyesi ${LEVELS[r.level].label}.`} />
    {e.result.authority.hits.filter((h) => h.target_id === r.id && h.flag === 'SPLIT_TOTAL').map((h) => <Item key={h.rule_id} icon={ShieldAlert} tone={LEVELS[h.level ?? 0].tone} title={`${h.rule_id} · Toplam tutar denetimi`} detail={h.explanation} />)}
    {r.split && <Item icon={GitFork} tone="y" title="R-06 · Bölünmüş sipariş" detail={e.result.authority.hits.find((h) => h.rule_id === 'R-06' && h.target_id.startsWith(r.id))?.explanation ?? 'Tek kaynağın kapasitesi yetersiz.'} />}
    {r.rules.includes('R-07') && <Item icon={Info} tone="y" title="R-07 · Eşik sınırında" detail="Tutar veya risk bir onay eşiğine çok yakın." />}
  </Spread>
);
/** Satırın yetkisi; siparişsiz ve onaya düşmeyen satırda "Otonom" yazmaz */
export const RowLevel = ({ r }: { r: PlanRow }) => (undecided(r) ? <Tag t="n">Sipariş yok</Tag> : <LevelTag level={r.level} />);
export const StateTag = ({ r }: { r: PlanRow }) => { const s = rowState(r); return <Tag t={s.tone}>{s.label}</Tag>; };
export const DemoNote = () => <Hint sm t="n" title="Demo işlemi">Hiçbir dış sisteme sipariş veya talep gönderilmez; kayıt yalnızca bu oturumda tutulur.</Hint>;
/** Adresteki bileşen kimliği geçersizse ilk bileşene düşer */
export function usePickComponent(e: Engine, id: string | undefined) {
  const ok = e.result.components.some((c) => c.component_id === id);
  const cid = ok ? id! : e.result.components[0].component_id;
  return { cid, ok, cr: e.result.components.find((c) => c.component_id === cid)!, comp: e.data.components.find((c) => c.id === cid)!, row: e.rows.find((r) => r.id === cid)! };
}
export function ComponentPicker({ e, value, to }: { e: Engine; value: string; to: (id: string) => void }) {
  return <div className="tabs" role="tablist" aria-label="Bileşen">{e.data.components.map((c) => <button key={c.id} type="button" role="tab" title={c.name} aria-selected={c.id === value} onClick={() => to(c.id)}>{c.id}</button>)}</div>;
}

/** Sipariş + ceza grafiği ve göstergesi */
export function LoadChart({ rows, label, selected, onSelect, rowHeight }: { rows: (LoadRow & { to?: string })[]; label: string; selected?: string; onSelect?: (id: string) => void; rowHeight?: number }) {
  return (
    <>
      <div className="legend"><span><i style={{ background: LOAD.cost.color }} />{LOAD.cost.label}</span><span><i style={{ background: LOAD.penalty.color }} />{LOAD.penalty.label}</span></div>
      <BarChart label={label} fmt={usd} rowHeight={rowHeight} selected={selected} onSelect={onSelect} rows={rows.map((r) => ({ id: r.id, label: r.label, to: r.to, parts: loadParts(r.cost, r.penalty), text: usd(r.cost + r.penalty) }))} />
    </>
  );
}
/** Normal ve gecikmeli teslim günleri */
export const LEAD_ENDS: [RangeEnd, RangeEnd] = [{ label: 'Normal teslim', color: '#396450' }, { label: 'Gecikirse', color: '#9ebcab' }];
export const EndLegend = ({ ends }: { ends: [RangeEnd, RangeEnd] }) => <div className="legend">{ends.map((x) => <span key={x.label}><i style={{ background: x.color }} />{x.label}</span>)}</div>;
export const OUT_ENDS: [RangeEnd, RangeEnd] = [{ label: 'Siparişsiz', color: '#9aa59d' }, { label: 'Güncel planla', color: '#396450' }];
