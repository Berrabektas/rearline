import { lazy, Suspense, useMemo, Component, type ReactNode } from 'react';
import { ArrowRight, ArrowUpRight, Award, Check, Clock, Coins, Columns2, Factory, Plane, Route as RouteIcon, ShieldCheck, Ship, TrainFront, Truck, Unplug, Warehouse, type LucideIcon } from 'lucide-react';
import { Bar, Button, Card, DataTable, EmptyState, Grid, Head, Hint, IcoBox, Item, KV, LevelTag, Metrics, Port, Skeleton, Spread, Tabs, Tag, TextLink, type Col } from '../components';
import { SupplyNetwork } from '../charts/SupplyNetwork';
import { DonutChart } from '../charts/DonutChart';
import { Page } from '../layout/AppShell';
import { navigate, setQuery, useRoute } from '../router';
import { ComponentPicker, useEngine, usePickComponent, type Engine } from './shared';
import { MODE, rankByTue, riskPct, routeOptions, supplierDims, supplierRows, type SupplierRow } from '../../store/views';
import { effective } from '../../store/useDecisionStore';
import { tueView } from '../../engine/selectors';
import { days, int, num, pct, usd } from '../format';

const Network3D = lazy(() => import('../network/SupplyNetwork3D'));
const useSuppliers = (e: Engine, model: 'EW' | 'BAP' = 'EW') => useMemo(() => supplierRows(e.result, effective(e.data, e.regime), model), [e, model]);
const score = (v: number | null) => (v === null ? '-' : num(v, 0));
const MODE_ICON: Record<string, LucideIcon> = { SEA: Ship, AIR: Plane, ROAD: Truck, RAIL: TrainFront, MULTIMODAL: TrainFront };

class Guard3D extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? <EmptyState title="3B görünüm açılamadı">Tarayıcı WebGL desteklemiyor olabilir. 2B görünüm aynı bilgiyi gösterir.</EmptyState> : this.props.children; }
}

export function Network() {
  const e = useEngine();
  const { query } = useRoute();
  const rows = useSuppliers(e);
  const { o } = e;
  const cid = query.get('c') ?? undefined;
  const d3 = query.get('g') === '3b';
  return (
    <Page title="Tedarik ağı" sub="Merkez operasyon / Şematik bağlantı haritası">
      <Grid cols="1.98fr 1fr" className="grow">
        <Card>
          <Head title="Tedarik akışı"><div className="row"><Tabs label="Görünüm" value={d3 ? '3b' : '2b'} onChange={(v) => setQuery({ g: v === '3b' ? '3b' : null })} items={[{ id: '2b', label: '2B' }, { id: '3b', label: '3B' }]} /><TextLink to="/ag/tedarikciler">Tedarikçileri aç</TextLink></div></Head>
          <div className="tabs" role="tablist" aria-label="Bileşen filtresi">{[undefined, ...e.data.components.map((c) => c.id)].map((c) => <button key={c ?? 'all'} type="button" role="tab" aria-selected={c === cid} onClick={() => setQuery({ c: c ?? null })}>{c ?? 'Tümü'}</button>)}</div>
          {d3 ? <Guard3D><Suspense fallback={<Skeleton h={420} w="100%" />}><div className="net3d grow"><Network3D /></div></Suspense></Guard3D> : <SupplyNetwork rows={rows} data={e.data} componentId={cid} />}
          <div className="legend"><span><i style={{ background: '#396450' }} />Aktif bağlantı</span><span><i style={{ background: '#c46a58' }} />Kesintide</span><span>Kalın çizgi: plandaki sipariş</span></div>
        </Card>
        <Card>
          <Head title="Ana aktarma limanı"><Tag t="r">Kapalı</Tag></Head><Port h={185} />
          <Spread><KV k="Kayıt">{o.eventId}</KV><KV k="Kesinti süresi">{days(o.delayDays)}</KV><KV k="Pasif kaynaklar">{o.disrupted.map((s) => s.id).join(', ') || 'Yok'}</KV></Spread>
          <Hint t={o.noSupplier ? 'r' : 'g'} title="Alternatif hat">{o.noSupplier ? 'Aktif kaynak kalmadı, tedarik sürdürülemiyor.' : `${o.activeSuppliers.length} kaynak üzerinden tedarik sürdürülebilir.`}</Hint>
          <Button icon={RouteIcon} to={`/ag/rotalar${cid ? `?c=${cid}` : ''}`}>Rotaları karşılaştır</Button>
        </Card>
      </Grid>
    </Page>
  );
}

export function Suppliers() {
  const e = useEngine();
  const rows = useSuppliers(e);
  const { query } = useRoute();
  const f = query.get('durum') ?? 'tumu';
  const top = rankByTue(rows)[0];
  const act = rows.filter((r) => r.active).length;
  const cols: Col<SupplierRow>[] = [
    { h: 'Tedarikçi', c: (r) => <>{r.s.id}<small>{r.s.name}</small></> }, { h: 'Durum', c: (r) => <Tag t={r.active ? 'g' : 'r'}>{r.active ? 'Aktif' : 'Kesintide'}</Tag> }, { h: 'Rota', c: (r) => MODE[r.s.route_mode] ?? r.s.route_mode },
    { h: 'Teslim süresi', c: (r) => days(r.s.lead_time_days) }, { h: 'Gecikme riski', c: (r) => riskPct(r.s.route_disruption_risk) }, { h: 'TÜE / 100', c: (r) => score(r.tue) },
  ];
  return (
    <Page title="Tedarikçiler" sub="Tedarik ağı / Kaynak durumu ve uygunluk" backTo="/ag">
      <Metrics items={[
        { icon: Factory, tone: 'n', label: 'Tedarikçiler', value: int(rows.length), note: 'Toplam', to: '/ag/tedarikciler' },
        { icon: Check, tone: 'g', label: 'Aktif', value: int(act), note: pct((100 * act) / (rows.length || 1), 1), to: '/ag/tedarikciler?durum=aktif' },
        { icon: Unplug, tone: 'r', label: 'Kesintide', value: int(rows.length - act), note: 'Ana liman', to: '/ag/tedarikciler?durum=kesinti' },
        { icon: Award, dark: true, label: 'En yüksek TÜE', value: top ? `${score(top.tue)} / 100` : '-', note: top?.s.id ?? 'Aktif kaynak yok', to: '/ag/tue' },
      ]} />
      <Card className="grow">
        <Head title="Tüm tedarikçiler"><div className="row"><Tabs label="Durum" value={f} onChange={(v) => setQuery({ durum: v === 'tumu' ? null : v })} items={[{ id: 'tumu', label: 'Tümü' }, { id: 'aktif', label: 'Aktif' }, { id: 'kesinti', label: 'Kesintide' }]} /><Button icon={Columns2} to="/ag/karsilastirma">Karşılaştır</Button></div></Head>
        <DataTable cols={cols} rows={rows.filter((r) => f === 'tumu' || (f === 'aktif') === r.active)} rowKey={(r) => r.s.id} to={(r) => `/ag/tedarikciler/${r.s.id}`} empty={<EmptyState title="Bu durumda tedarikçi yok" />} />
        <div className="between mt-auto"><small>Kesintideki kaynakların teslim süresi ve riski planlamaya girmez.</small><TextLink to="/ag/tue">Endeks yöntemini incele</TextLink></div>
      </Card>
    </Page>
  );
}

export function SupplierProfile({ id }: { id: string }) {
  const e = useEngine();
  const rows = useSuppliers(e);
  const r = rows.find((x) => x.s.id === id);
  if (!r) return <Page title="Tedarikçi profili" sub="Tedarikçiler" backTo="/ag/tedarikciler"><Card className="grow"><EmptyState title={`${id} bulunamadı`} icon={Factory}>Bu kimlikte bir tedarikçi kaydı yok.</EmptyState></Card></Page>;
  const ranked = rankByTue(rows);
  const rank = ranked.findIndex((x) => x.s.id === id);
  const dims = supplierDims(e.result, id);
  const caps = r.components.map((c) => ({ c, cap: r.s.capabilities[c], o: r.orders.find((x) => x.line.component_id === c) }));
  const split = r.orders.find((o) => e.rows.find((x) => x.id === o.line.component_id)?.split);
  return (
    <Page title="Tedarikçi profili" sub={`Tedarikçiler / ${id}`} backTo="/ag/tedarikciler">
      <Grid cols="1fr 1.6fr" className="grow">
        <Card>
          <IcoBox i={Factory} t={r.active ? 'g' : 'r'} /><div className="between"><h1>{id}</h1><Tag t={r.active ? 'g' : 'r'}>{r.active ? 'Aktif' : 'Kesintide'}</Tag></div>
          <p style={{ margin: 0 }}>{r.s.name} · {MODE[r.s.route_mode]} · {r.s.region}</p>
          <DonutChart size={180} center={r.tue === null ? '-' : score(r.tue)} caption="TÜE / 100" slices={r.tue === null ? [] : [{ label: 'TÜE', value: r.tue, color: '#396450', text: score(r.tue) }, { label: 'Kalan', value: 100 - r.tue, color: '#dce8df', text: score(100 - r.tue) }]} />
          <Spread><KV k="Teslim süresi">{days(r.s.lead_time_days)}</KV><KV k="Gecikme riski">{riskPct(r.s.route_disruption_risk)}</KV><KV k="Endeks sırası">{rank < 0 ? 'Sıralama dışı' : `${rank + 1} / ${ranked.length}`}</KV></Spread>
          <TextLink to="/ag/tue">Endeksi incele</TextLink>
        </Card>
        <Card>
          <h2>Üretebildiği bileşenler ve önerilen siparişler</h2>
          <DataTable rows={caps} rowKey={(x) => x.c} to={(x) => `/stok/${x.c}`} dense cols={[{ h: 'Bileşen', c: (x) => x.c }, { h: 'Birim fiyat', c: (x) => usd(x.cap.unit_cost) }, { h: 'Kapasite', c: (x) => int(x.cap.max_capacity) }, { h: 'Plandaki adet', c: (x) => (x.o ? int(x.o.line.qty) : '-') }, { h: 'Yetki', c: (x) => (x.o ? <LevelTag level={x.o.level} /> : <span className="sub">Plan dışı</span>) }]} />
          <h2>Uygunluk profili</h2>
          {dims.length ? <Spread>{dims.map((d, i) => <Bar key={d.key} label={d.label} value={`${num(d.value, 0)} / 100`} width={d.value} color={['#396450', '#9ebcab', '#9396c1', '#d9af69'][i]} />)}</Spread> : <EmptyState title="Puan hesaplanmadı">Kesintideki tedarikçiler endekste puanlanmaz.</EmptyState>}
          {split && <><Hint title="Bölünmüş sipariş">{split.line.component_id} talebinin {int(split.line.qty)} adedi bu kaynağa ayrıldı.</Hint><TextLink to={`/karar/${split.line.component_id}/bolunmus`}>Dağılımı incele</TextLink></>}
        </Card>
      </Grid>
    </Page>
  );
}

const CMP_COLOR = (i: number, n: number) => (i === 0 ? '#396450' : i === n - 1 ? '#d9af69' : '#9ebcab');
export function SupplierCompare() {
  const e = useEngine();
  const rows = useSuppliers(e);
  const { query } = useRoute();
  const ranked = rankByTue(rows);
  const sel = (query.get('s') ?? '').split(',').filter((x) => ranked.some((r) => r.s.id === x));
  const list = (sel.length ? ranked.filter((r) => sel.includes(r.s.id)) : ranked).slice(0, 4);
  const top = list[0];
  if (!top) return <Page title="Tedarikçi karşılaştırması" sub="Tedarikçiler / Aktif kaynaklar" backTo="/ag/tedarikciler"><Card className="grow"><EmptyState title="Karşılaştırılacak aktif kaynak yok" icon={Factory}>Bütün tedarikçiler kesintide.</EmptyState></Card></Page>;
  const best = (f: (r: SupplierRow) => number) => Math.min(...list.map(f));
  const metrics: { label: string; f: (r: SupplierRow) => ReactNode; best?: (r: SupplierRow) => boolean }[] = [
    { label: 'Teslim süresi', f: (r) => days(r.s.lead_time_days), best: (r) => r.s.lead_time_days === best((x) => x.s.lead_time_days) },
    { label: 'Gecikme olasılığı', f: (r) => riskPct(r.s.route_disruption_risk), best: (r) => r.s.route_disruption_risk === best((x) => x.s.route_disruption_risk) },
    { label: 'Gecikmeli teslim', f: (r) => days(r.delayed), best: (r) => r.delayed === best((x) => x.delayed) },
    { label: 'TÜE', f: (r) => `${score(r.tue)} / 100`, best: (r) => r === top },
  ];
  const byLead = [...list].sort((a, b) => a.s.lead_time_days - b.s.lead_time_days);
  const maxLead = Math.max(...list.map((r) => r.delayed));
  const toggle = (id: string) => { const cur = list.map((r) => r.s.id); const n = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]; if (n.length >= 2) setQuery({ s: n.join(',') }); };
  return (
    <Page title="Tedarikçi karşılaştırması" sub="Tedarikçiler / Aktif kaynaklar" backTo="/ag/tedarikciler">
      <Card>
        <Head title={`${list.length} kaynağın karşılaştırması`}><div className="row wrap" style={{ gap: 7 }}>{ranked.map((r) => { const on = list.includes(r); return <button key={r.s.id} type="button" aria-pressed={on} className={`tag ${on ? 'g' : 'n'}`} title={on ? 'Karşılaştırmadan çıkar' : 'Karşılaştırmaya ekle'} onClick={() => toggle(r.s.id)}>{r.s.id}</button>; })}</div></Head>
        <DataTable rows={metrics} rowKey={(m) => m.label} cols={[{ h: 'Ölçüt', c: (m) => m.label }, ...list.map((r): Col<(typeof metrics)[number]> => ({ h: r.s.id, c: (m) => (m.best?.(r) ? <Tag t="g">{m.f(r)}</Tag> : m.f(r)) }))]} />
      </Card>
      <Grid cols="1.6fr 1fr" className="grow">
        <Card><h2>Teslim süresi</h2><Spread>{byLead.map((r, i) => <Bar key={r.s.id} label={r.s.id} to={`/ag/tedarikciler/${r.s.id}`} value={`${days(r.s.lead_time_days)} · gecikirse ${days(r.delayed)}`} width={(100 * r.s.lead_time_days) / maxLead} color={CMP_COLOR(i, byLead.length)} />)}</Spread></Card>
        <Card><Tag t="g">En yüksek uygunluk</Tag><h1>{top.s.id}</h1><p style={{ margin: 0 }}>{top.s.name}. {top === byLead[0] ? 'En kısa teslim süresine de sahip. ' : `En hızlı kaynak ise ${byLead[0].s.id}. `}Kapasitesi tek başına tüm talebi karşılamayabilir; plan bu yüzden bölünebilir.</p><div className="spacer" /><Button icon={ArrowUpRight} to={`/ag/tedarikciler/${top.s.id}`}>Profili görüntüle</Button></Card>
      </Grid>
    </Page>
  );
}

const DIM_ROWS: { k: 'time' | 'cost' | 'risk' | 'capacity'; i: LucideIcon; t: string; d: string }[] = [
  { k: 'time', i: Clock, t: 'Teslim hızı', d: 'Kısa teslim süresi daha yüksek puan alır.' }, { k: 'cost', i: Coins, t: 'Maliyet avantajı', d: 'Düşük birim maliyet ve nakliye payı avantaj sağlar.' },
  { k: 'risk', i: ShieldCheck, t: 'Güvenilirlik', d: 'Düşük rota riski ve güvenilir geçmiş puanı artırır.' }, { k: 'capacity', i: Warehouse, t: 'Kapasite', d: 'İhtiyacı karşılama gücü ve ürün çeşitliliği.' },
];
export function SuitabilityIndex() {
  const e = useEngine();
  const { query } = useRoute();
  const model = query.get('m') === 'BAP' ? 'BAP' as const : 'EW' as const;
  const { cid } = usePickComponent(e, query.get('c') ?? e.data.components[2]?.id);
  const v = tueView(e.result, e.data, cid, model);
  const active = v?.rows.filter((r) => r.value !== null) ?? [];
  const last = (ids: (string | null)[]) => ids[ids.length - 1] ?? '-';
  const t = e.result.tue?.find((x) => x.component_id === cid);
  const same = t && t.rank_ew.join() === t.rank_bap.join();
  return (
    <Page title="Tedarikçi Uygunluk Endeksi" sub={`Tedarikçiler / ${cid} için aktif kaynakların sıralaması`} backTo="/ag/tedarikciler">
      <Grid cols="1.5fr 1fr" className="grow">
        <Card>
          <Head title="TÜE sıralaması"><Tabs label="Ağırlık yöntemi" value={model} onChange={(m) => setQuery({ m: m === 'BAP' ? 'BAP' : null })} items={[{ id: 'EW', label: 'Eşit ağırlık' }, { id: 'BAP', label: 'BAP' }]} /></Head>
          <ComponentPicker e={e} value={cid} to={(c) => setQuery({ c })} />
          {active.length ? <Spread>{active.map((r, i) => <Bar key={r.score.supplier_id} to={`/ag/tedarikciler/${r.score.supplier_id}`} label={`${r.score.supplier_id}${r.in_plan ? ' · planda' : ''}`} value={`${num(r.value!, 0)} / 100`} width={r.value!} color={CMP_COLOR(i, active.length)} />)}</Spread> : <EmptyState title="Aktif kaynak yok" icon={Factory}>Bu bileşeni üretebilen bütün kaynaklar kesintide.</EmptyState>}
          <div className="rule" /><h3>Yöntem karşılaştırması</h3>
          <DataTable dense rowKey={(r) => r.m} rows={[{ m: 'Eşit ağırlık', l: t?.rank_ew ?? [] }, { m: 'BAP', l: t?.rank_bap ?? [] }]} cols={[{ h: 'Yöntem', c: (r) => r.m }, { h: 'İlk sırada', c: (r) => r.l[0] ?? '-' }, { h: 'Son sırada', c: (r) => last(r.l) }]} />
          <TextLink to="/ag/karsilastirma">Kaynakları karşılaştır</TextLink>
        </Card>
        <Card>
          <h2>Puan nasıl hesaplanır?</h2><p style={{ margin: 0 }}>Her ölçüt 0 ile 100 arasına dönüştürülür. Seçilen ağırlıklarla tek bir uygunluk puanı hesaplanır.</p>
          <Spread>{DIM_ROWS.map((d) => <Item key={d.k} icon={d.i} tone="g" title={d.t} detail={d.d} right={v && <Tag>{pct(v.weights[d.k] * 100, 0)}</Tag>} />)}</Spread>
          <Hint t={same ? 'g' : 'y'} title={`Spearman sıra korelasyonu · ${v?.spearman === null || !v ? '-' : num(v.spearman, 2)}`}>{same ? 'İki yöntem bu bileşende aynı sıralamayı üretiyor.' : 'İki yöntem bu bileşende farklı sıralama üretiyor; seçim ağırlığa duyarlı.'}</Hint>
        </Card>
      </Grid>
    </Page>
  );
}

export function Routes() {
  const e = useEngine();
  const { query } = useRoute();
  const rows = useSuppliers(e);
  const { cid } = usePickComponent(e, query.get('c') ?? e.rows.find((r) => r.lines.length > 0)?.id);
  const v = useMemo(() => routeOptions(e.result, effective(e.data, e.regime), cid), [e, cid]);
  const gain = v.fastest && v.cheapest ? v.cheapest.s.lead_time_days - v.fastest.s.lead_time_days : 0;
  return (
    <Page title="Alternatif rotalar" sub={`Tedarik ağı / ${cid} için rota seçenekleri`} backTo="/ag">
      <Grid cols="1.65fr 1fr" className="grow">
        <Card><Head title="Alternatif bağlantılar"><ComponentPicker e={e} value={cid} to={(c) => setQuery({ c })} /></Head><SupplyNetwork rows={rows} data={e.data} componentId={cid} /><div className="legend"><span><i style={{ background: '#396450' }} />Kullanılabilir</span><span><i style={{ background: '#c46a58' }} />Kapalı</span></div></Card>
        <Card>
          <h2>{int(v.need)} adet için seçenekler</h2>
          <Spread>{v.options.map((o) => <Item key={o.s.id} icon={MODE_ICON[o.s.route_mode] ?? Truck} tone={!o.active ? 'r' : o.inPlan ? 'g' : 'n'} title={`${o.s.id} · ${MODE[o.s.route_mode]}`} detail={o.active ? `${days(o.s.lead_time_days)} · ${riskPct(o.s.route_disruption_risk)} risk${o.covers ? '' : ` · en çok ${int(o.qty)} adet`}${o.inPlan ? ' · planda' : ''}` : `${days(e.o.delayDays)} kesinti`} right={o.active ? <b className="nowrap">{usd(o.cost)}</b> : <Tag t="r">Kapalı</Tag>} to={`/ag/tedarikciler/${o.s.id}`} />)}</Spread>
          {v.fastest ? <Hint title={`En hızlı tam seçenek: ${v.fastest.s.id}`}>{v.cheapest === v.fastest ? 'Aynı zamanda en düşük maliyetli tam seçenek.' : `En ucuz tam rota ${v.cheapest!.s.id}; ${gain > 0 ? `${days(gain)} daha yavaş, ` : ''}${usd(v.fastest.cost - v.cheapest!.cost)} daha ucuz.`}</Hint> : <Hint t="y" title="Tek kaynak yetmiyor">Hiçbir aktif kaynak miktarın tamamını karşılamıyor; sipariş bölünmeli.</Hint>}
          <Button icon={ArrowRight} onClick={() => navigate(`/karar/${cid}/alternatifler`)}>Alternatif planları aç</Button>
        </Card>
      </Grid>
    </Page>
  );
}
