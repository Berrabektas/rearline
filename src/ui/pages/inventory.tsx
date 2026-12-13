import { useMemo, useState } from 'react';
import { Boxes, CalendarX, ChartLine, CheckCheck, Eye, GitCompare, Hourglass, Package, SlidersHorizontal, TrendingDown, TriangleAlert, Wallet } from 'lucide-react';
import { Big, Button, Card, Grid, Head, Hint, KV, Metrics, Spread, Tabs, Tag, TextLink, EmptyState } from '../components';
import { BarChart } from '../charts/BarChart';
import { Legend, StockProjectionChart } from '../charts/StockProjectionChart';
import { Page } from '../layout/AppShell';
import { setQuery, useRoute } from '../router';
import { ComponentPicker, RowLevel, StockTable, useEngine, usePickComponent } from './shared';
import { choiceView, colorOf, CRIT, drawn, intervention, LEVELS, STATUS, stockSeries } from '../../store/views';
import { effective } from '../../store/useDecisionStore';
import { days, int, numAuto, usd } from '../format';
import { planSummary } from '../../engine/selectors';

const FILTER: Record<string, string> = { kritik: 'KRITIK', izle: 'UYARI', yeterli: 'NORMAL' };

export function StockOverview() {
  const e = useEngine();
  const { query } = useRoute();
  const f = query.get('durum') ?? 'tumu';
  const by = (s: string) => e.stocks.filter((x) => x.status === s);
  const note = (l: typeof e.stocks) => (l.length && l.length <= 2 ? l.map((x) => x.id).join(', ') : 'Bileşen');
  const g = e.data.governance_rules;
  return (
    <Page title="Stok genel görünümü" sub="Mevcut stoklar ve sipariş öncesi stok ömrü">
      <Metrics items={[
        { icon: Boxes, tone: 'g', label: 'Bileşenler', value: int(e.stocks.length), note: 'Toplam', to: '/stok' },
        { icon: TriangleAlert, tone: 'r', label: 'Acil stok', value: int(by('KRITIK').length), note: note(by('KRITIK')), to: '/stok?durum=kritik' },
        { icon: Eye, tone: 'y', label: 'İzlemede', value: int(by('UYARI').length), note: note(by('UYARI')), to: '/stok?durum=izle' },
        { icon: CheckCheck, dark: true, label: 'Yeterli stok', value: int(by('NORMAL').length), note: note(by('NORMAL')), to: '/stok?durum=yeterli' },
      ]} />
      <Grid cols="1.78fr 1fr" className="grow">
        <Card>
          <Head title="Stok listesi"><Tabs label="Stok durumu" value={f} onChange={(v) => setQuery({ durum: v === 'tumu' ? null : v })} items={[{ id: 'tumu', label: 'Tümü' }, { id: 'kritik', label: 'Acil' }, { id: 'izle', label: 'İzle' }, { id: 'yeterli', label: 'Yeterli' }]} /></Head>
          <StockTable e={e} filter={FILTER[f] ? (s) => s.status === FILTER[f] : undefined} />
          <div className="spacer" />
          <Hint title="Stok ömrü">Mevcut miktarın günlük tüketime bölünmesiyle hesaplanır. {days(g.critical_days_of_supply_threshold)} ve altı acil, {days(g.warning_days_of_supply_threshold)} ve altı izlemede sayılır.</Hint>
        </Card>
        <Card>
          <h2>Kalan stok süresi</h2>
          <BarChart label="Kalan stok süresi" fmt={(v) => days(v, 1)} max={e.o.horizon} refs={[{ value: g.critical_days_of_supply_threshold, label: 'Acil', color: '#c46a58' }, { value: g.warning_days_of_supply_threshold, label: 'İzle', color: '#b98a3a' }, { value: e.o.delayDays, label: 'Liman açılışı', color: '#7c9286' }]} rows={[...e.stocks].sort((a, b) => a.dos - b.dos).map((s) => ({ id: s.id, label: s.id, to: `/stok/${s.id}`, text: days(s.dos, 1), parts: [{ label: 'Stok ömrü', value: s.dos, color: STATUS[s.status].color }] }))} />
          <Button icon={ChartLine} to="/stok/projeksiyon">Projeksiyonu aç</Button>
        </Card>
      </Grid>
    </Page>
  );
}

export function ComponentDetail({ id }: { id: string }) {
  const e = useEngine();
  const { cid, cr, comp, row } = usePickComponent(e, id);
  const [off, setOff] = useState<Set<string>>(new Set());
  const eff = useMemo(() => e.eff.components.find((c) => c.id === cid)!, [e, cid]);
  const g = e.data.governance_rules;
  const series = useMemo(() => [
    { id: 'plan', label: 'Güncel plan', color: colorOf(e.data, cid), fill: true, points: drawn(cr.chart?.chosen ?? [], eff.daily_consumption, e.o.horizon) },
    { id: 'none', label: 'Siparişsiz', color: '#9aa59d', dash: true, points: drawn(cr.chart?.no_order ?? [], eff.daily_consumption, e.o.horizon) },
  ], [cr, cid, e, eff]);
  const c = choiceView(e.result, cid);
  const hit = e.result.authority.hits.find((h) => h.target_id === cid && h.level !== undefined);
  const note = e.result.authority.hits.find((h) => h.target_id === cid && h.flag === 'NOTIFY_MANAGER');
  const ordered = row.lines.length > 0;
  return (
    <Page title="Bileşen detayı" sub={`Stok yönetimi / ${cid} · ${comp.name}`} backTo="/stok">
      <Metrics items={[
        { icon: Package, tone: 'g', label: 'Stok', value: `${int(eff.current_stock)} adet`, note: `Güvenlik stoğu ${int(eff.safety_stock)}` },
        { icon: TrendingDown, tone: 'n', label: 'Tüketim', value: `${numAuto(eff.daily_consumption)} adet`, note: 'Günlük' },
        { icon: Hourglass, tone: STATUS[cr.status].tone, label: 'Stok ömrü', value: days(cr.dos_days, 1), note: STATUS[cr.status].label },
        { icon: CalendarX, dark: true, label: 'Stoksuz süre', value: days(cr.chosen.expected_stockout_days, 1), note: 'Beklenen' },
      ]} />
      <Grid cols="1.55fr 1fr" className="grow">
        <Card>
          <Head title="Stok miktarı"><ComponentPicker e={e} value={cid} to={(x) => { window.location.replace(`#/stok/${x}`); }} /></Head>
          <Legend items={series} off={off} onToggle={(k) => setOff((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; })} />
          <StockProjectionChart series={series.filter((s) => !off.has(s.id))} horizon={e.o.horizon} height={210} zone refs={[{ value: g.critical_days_of_supply_threshold * eff.daily_consumption, label: `Acil ${days(g.critical_days_of_supply_threshold)}`, color: '#c46a58' }]} />
          <Hint t={cr.status === 'KRITIK' ? 'r' : row.noOrder && row.noOrder.kind !== 'NOT_NEEDED' ? 'y' : 'g'} title={cr.stockout_day === null ? 'Siparişsiz stok bu dönemde bitmiyor' : `Siparişsiz stok ${numAuto(cr.stockout_day, 1)}. günde tükeniyor`}>{ordered ? `Güncel plan ${planSummary(row.lines.length ? cr.chosen : null)} siparişiyle ${cr.chosen.expected_stockout_days < 0.05 ? 'açığı kapatıyor' : `beklenen stoksuz süreyi ${days(cr.chosen.expected_stockout_days, 1)} seviyesine indiriyor`}. Grafikte nominal teslim süreleri kullanılır.` : row.noOrder?.kind === 'NOT_NEEDED' ? 'Mevcut stok bu dönem için yeterli.' : `Güncel planda sipariş yok; bileşen beklenen ${days(cr.chosen.expected_stockout_days, 1)} stoksuz kalır.`}</Hint>
        </Card>
        <Card>
          <Head title="Karar gerekçesi">{hit ? <Tag t={LEVELS[hit.level!].tone}>{hit.rule_id}</Tag> : note ? <Tag t="y">{note.rule_id} · Yöneticiye bildirim</Tag> : <RowLevel r={row} />}</Head>
          <h2>{hit ? `${LEVELS[hit.level!].label} incelemesi gerekiyor.` : ordered ? `${row.source} · ${int(row.qty)} adet` : row.noOrder?.title}</h2>
          <p style={{ margin: 0 }}>{hit?.explanation ?? (note ? `${c.reasons[0] ?? ''} ${note.explanation}`.trim() : undefined) ?? c.reasons[0] ?? (c.delta !== null ? `Bu plan, ikinci en iyi plandan toplam yükte ${usd(c.delta)} daha düşük.` : 'Seçilen plan uygulanabilir planlar içinde en düşük toplam yükü veriyor.')}</p>
          <Spread>
            <KV k="Kritiklik">{CRIT[comp.criticality_level]}</KV><KV k="Mevcut sipariş">{ordered ? usd(row.cost) : 'Yok'}</KV>
            <KV k="Beklenen ceza">{usd(cr.chosen.expected_penalty_usd)}</KV><KV k="Yoldaki sevkiyat">{eff.in_transit_delayed ? `${int(eff.in_transit_delayed.quantity)} adet · ${numAuto(eff.in_transit_delayed.revised_eta_days)}. gün` : 'Yok'}</KV>
          </Spread>
          <Button icon={GitCompare} to={`/stok/${cid}/mudahale`}>Müdahaleyi karşılaştır</Button>
          {ordered && <TextLink to={`/karar/${cid}/gerekce`}>Kararın gerekçesini aç</TextLink>}
        </Card>
      </Grid>
    </Page>
  );
}

export function Projection() {
  const e = useEngine();
  const { query } = useRoute();
  const full = e.o.horizon;
  const hz = query.get('gun') === '7' ? 7 : full;
  const off = new Set((query.get('gizli') ?? '').split(',').filter(Boolean));
  const ids = e.data.components.map((c) => c.id);
  const series = useMemo(() => stockSeries(e.result, e.eff, ids.filter((i) => !off.has(i)), hz), [e, hz, query]); // eslint-disable-line react-hooks/exhaustive-deps
  const first = [...e.result.components].filter((c) => c.chosen.expected_stockout_days > 0).sort((a, b) => b.chosen.expected_stockout_days - a.chosen.expected_stockout_days)[0];
  return (
    <Page title="Stok projeksiyonu" sub={`Stok yönetimi / ${days(hz)} tahmin, güncel sipariş planıyla`} backTo="/stok">
      <Card className="grow">
        <Head title="Bileşen bazında stok miktarı"><Tabs label="Dönem" value={String(hz)} onChange={(v) => setQuery({ gun: v === '7' ? '7' : null })} items={[{ id: String(full), label: days(full) }, { id: '7', label: '7 gün' }]} /></Head>
        <Legend items={ids.map((id) => ({ id, label: id, color: colorOf(e.data, id) }))} off={off} onToggle={(id) => { const n = new Set(off); if (n.has(id)) n.delete(id); else n.add(id); setQuery({ gizli: [...n].join(',') || null }); }} />
        <StockProjectionChart series={series} horizon={hz} height={300} />
        <div className="between"><small>Dikey eksen · Adet</small><small>Yatay eksen · Gün</small></div>
        {first ? <Hint t={first.chosen.lines.length ? 'y' : 'r'} title={`${first.component_id}: beklenen stoksuz süre ${days(first.chosen.expected_stockout_days, 1)}`}>{first.chosen.lines.length === 0 ? `Bu bileşene sipariş ayrılamadı; stok ${numAuto(first.stockout_day, 1)}. günde bitiyor.` : 'Beklenen süre, gecikme olasılığını da hesaba katar; grafik teslimatların zamanında geldiği durumu çizer.'}</Hint> : <Hint title="Beklenen açık yok">Güncel planda hiçbir bileşen için stoksuz süre beklenmiyor.</Hint>}
        {first && <TextLink to={`/stok/${first.component_id}/mudahale`}>Müdahaleyi karşılaştır</TextLink>}
      </Card>
    </Page>
  );
}

export function Intervention({ id }: { id: string }) {
  const e = useEngine();
  const { cid, cr } = usePickComponent(e, id);
  const daily = e.eff.components.find((c) => c.id === cid)!.daily_consumption;
  const v = useMemo(() => intervention(e.result, cid, daily), [e, cid, daily]);
  const p = v.plan;
  const series = [
    ...(p ? [{ id: 'mudahale', label: planSummary(p, false), color: '#396450', points: v.points, fill: true }] : []),
    { id: 'yok', label: 'Sipariş yok', color: '#c46a58', points: drawn(cr.chart?.no_order ?? [], daily, e.o.horizon) },
  ];
  return (
    <Page title="Müdahale karşılaştırması" sub={`${cid} / ${v.isChosen ? 'Önerilen sipariş ile siparişsiz durum' : 'Alternatif ikmal senaryosu'}`} backTo={`/stok/${cid}`}>
      <Grid cols="1.7fr 1fr" className="grow">
        <Card>
          <Head title="Siparişin stoka etkisi"><ComponentPicker e={e} value={cid} to={(x) => { window.location.replace(`#/stok/${x}/mudahale`); }} /></Head>
          <Legend items={series} />
          <StockProjectionChart series={series} horizon={e.o.horizon} height={260} />
          <small>Stok miktarı (adet) · Başlangıçtan itibaren gün</small>
          <Hint title="Varsayım">Teslimatlar nominal sürede, tüketim günde {numAuto(daily)} adet. Gecikme riski çizime dahil değil, sağdaki beklenen sürelere dahildir.</Hint>
        </Card>
        <Card>
          <h2>Müdahale özeti</h2>
          {!p ? <EmptyState title="Uygulanabilir sipariş yok" icon={TriangleAlert}>Bu bileşeni üretebilen aktif kaynak bulunamadı.</EmptyState> : (
            <>
              <Big label="Önlenen stoksuz süre" value={days(v.avoided, 1)} />
              <Spread>
                <KV k="Sipariş">{int(p.lines.reduce((a, l) => a + l.qty, 0))} adet</KV><KV k="Tutar">{usd(p.cost_usd)}</KV>
                <KV k="İlk teslim">{numAuto(Math.min(...p.lines.map((l) => l.lead_time_days)))}. gün</KV>
                <KV k="Müdahalesiz">{days(v.noOrder?.expected_stockout_days, 1)} açık</KV><KV k="Müdahaleli">{days(p.expected_stockout_days, 1)} açık</KV>
              </Spread>
              {v.isChosen ? <Hint title="Güncel planda">Bu sipariş önerilen planın parçası.</Hint> : <Hint t="y" icon={Wallet} title="Alternatif plan">{v.inBudget ? 'Bütçeye sığıyor ancak toplam yükü daha yüksek.' : `Diğer siparişlerle birlikte bütçeyi ${usd(v.over)} aşıyor.`}</Hint>}
            </>
          )}
          <Button icon={SlidersHorizontal} to="/simulasyon">Simülasyonu aç</Button>
        </Card>
      </Grid>
    </Page>
  );
}
