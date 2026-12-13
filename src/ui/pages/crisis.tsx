import { useMemo, useState } from 'react';
import { Anchor, ArrowRight, ArrowUpRight, Boxes, CalendarClock, CalendarDays, ChartLine, Factory, Flag, PackageX, Play, Plus, ShieldAlert, Siren, Trash2, TriangleAlert, Truck, type LucideIcon } from 'lucide-react';
import { toast } from 'sonner';
import { Big, Button, Card, DataTable, EmptyState, Grid, Head, Hint, IcoBox, Item, KV, Metrics, Port, Select, Spread, Tabs, Tag, TextArea, TextField, TextLink, type Col } from '../components';
import { Page, useWorkspace } from '../layout/AppShell';
import { navigate, setQuery, useRoute } from '../router';
import { RangeChart, type RangeEnd } from '../charts/RangeChart';
import { EndLegend, gapText, StockTable, useEngine, type Engine } from './shared';
import { useDecisionStore } from '../../store/useDecisionStore';
import { useUiStore } from '../../store/useUiStore';
import { crisisData, evaluate, overview, stockoutRows, timeline, type TimelineItem } from '../../store/views';
import { scenario1 } from '../../engine/data';
import { days, int, parseTr, usd } from '../format';

const crisisMetrics = ({ o }: Engine) => [
  { icon: CalendarDays, tone: 'r' as const, label: 'Kesinti süresi', value: days(o.delayDays), note: 'Ana liman', to: `/kriz/${o.eventId}` },
  { icon: Boxes, tone: 'g' as const, label: 'İzlenen bileşen', value: int(o.componentCount), note: days(o.horizon), to: '/stok' },
  { icon: Factory, tone: 'y' as const, label: 'Devre dışı', value: `${o.disrupted.length} / ${o.supplierCount}`, note: 'Tedarikçi', to: '/ag/tedarikciler?durum=kesinti' },
  { icon: ShieldAlert, dark: true, label: 'Koruma açığı', value: gapText(o.gap), note: o.gap === 0 ? 'Sağlandı' : 'R-05', to: '/karar/butce' },
];
interface Row { id: string; name: string; days: number; state: 'Aktif' | 'Taslak' }

export function EmptyCrises() {
  const ws = useWorkspace();
  return <Page title="Kriz merkezi" sub={`Kriz kayıtları / ${ws.name}`}><Card className="grow center"><Port h={210} /><h1>Henüz kriz kaydı yok</h1><p style={{ margin: 0, fontSize: 16 }}>Kesintileri izlemek için ilk kriz kaydınızı oluşturun.</p><Button icon={Plus} to="/kriz/yeni">Yeni kriz tanımla</Button></Card></Page>;
}

export function CrisisCenter() {
  const e = useEngine();
  const { o } = e;
  const ws = useWorkspace();
  const { query } = useRoute();
  const drafts = useUiStore((s) => s.crises);
  const tab = (query.get('durum') ?? 'tumu') as 'tumu' | 'aktif' | 'taslak';
  if (!ws.hasData && drafts.length === 0) return <EmptyCrises />;
  const all: Row[] = [...(ws.hasData ? [{ id: o.eventId, name: 'Ana aktarma limanı kapalı', days: o.delayDays, state: 'Aktif' as const }] : []), ...drafts.map((d) => ({ id: d.id, name: d.name, days: d.days, state: 'Taslak' as const }))];
  const rows = all.filter((r) => tab === 'tumu' || (tab === 'aktif') === (r.state === 'Aktif'));
  const cols: Col<Row>[] = [{ h: 'Kayıt', c: (r) => r.id }, { h: 'Olay', c: (r) => r.name }, { h: 'Süre', c: (r) => days(r.days) }, { h: 'Durum', c: (r) => <Tag t={r.state === 'Aktif' ? 'r' : 'n'}>{r.state}</Tag> }];
  return (
    <Page title="Kriz merkezi" sub="Açık operasyon kesintileri ve taslaklar">
      <Metrics items={crisisMetrics(e)} />
      <Grid cols="1.75fr 1fr" className="grow">
        <Card>
          <Head title="Kesinti kayıtları"><Button icon={Plus} to="/kriz/yeni">Yeni kriz</Button></Head>
          <Tabs label="Kayıt durumu" value={tab} onChange={(v) => setQuery({ durum: v === 'tumu' ? null : v })} items={[{ id: 'tumu', label: 'Tümü' }, { id: 'aktif', label: 'Aktif' }, { id: 'taslak', label: `Taslak${drafts.length ? ` · ${drafts.length}` : ''}` }]} />
          <DataTable cols={cols} rows={rows} rowKey={(r) => r.id} to={(r) => `/kriz/${r.id}`} empty={<EmptyState title="Bu durumda kayıt yok" icon={Siren}>Yeni bir kesinti tanımlayarak etkisini önceden görebilirsiniz.</EmptyState>} />
          <div className="spacer" />
          <Hint t="y" title="1 açık kayıt">Ana aktarma limanındaki kesinti öncelikli. Geçmiş kesinti kaydı bu senaryo verisinde yer almıyor.</Hint>
          <TextLink to={`/kriz/${o.eventId}`}>Aktif kaydı aç</TextLink>
        </Card>
        <Card>
          <Head title="Ana aktarma limanı"><Tag t="r">Aktif</Tag></Head>
          <Port h={190} />
          <Spread><KV k="Kayıt">{o.eventId}</KV><KV k="Tahmini süre">{days(o.delayDays)}</KV><KV k="Etkilenen kaynak">{o.disrupted.length} tedarikçi</KV></Spread>
          <Button icon={ChartLine} to={`/kriz/${o.eventId}/etki`}>Etki analizi</Button>
        </Card>
      </Grid>
    </Page>
  );
}

const TL: Record<TimelineItem['icon'], LucideIcon> = { anchor: Anchor, out: PackageX, truck: Truck, open: CalendarClock, end: Flag };
export function CrisisDetail({ id }: { id: string }) {
  const e = useEngine();
  const draft = useUiStore((s) => s.crises.find((c) => c.id === id));
  const { o } = e;
  if (draft) return <DraftDetail id={id} />;
  return (
    <Page title="Kriz detayı" sub={`Kriz merkezi / ${o.eventId}`} backTo="/kriz">
      <Card className="slim"><div className="between"><div className="row"><IcoBox i={Siren} t="r" /><div><h2>Ana aktarma limanı kapalı</h2><p>{o.eventId} · {days(o.delayDays)} boyunca {o.disrupted.length} tedarikçi devre dışı.</p></div></div><div className="row"><Tag t="r">Aktif kesinti</Tag><Button icon={ArrowUpRight} to="/kriz/aktif">Bekleyen kararlar</Button></div></div></Card>
      <Grid cols="1.35fr 1fr" className="grow">
        <Card><h2>Kesinti zaman çizelgesi</h2><Spread>{timeline(e.result, e.eff).map((t) => <Item key={t.title} icon={TL[t.icon]} tone={t.tone} title={`Gün ${int(Math.floor(t.day))} · ${t.title}`} detail={t.detail} />)}</Spread><Button icon={ArrowRight} to={`/kriz/${o.eventId}/etki`}>Etki analizini aç</Button></Card>
        <Card><h2>Kesintinin kapsamı</h2><Port h={200} /><Spread><KV k="Kaynak">Ana aktarma limanı</KV><KV k="Etkilenen rota">Deniz yolu</KV><KV k="Kullanılabilir tedarikçi">{o.activeSuppliers.length} / {o.supplierCount}</KV></Spread><TextLink to="/ag">Tedarik ağına git</TextLink></Card>
      </Grid>
    </Page>
  );
}

const OUT_ENDS: [RangeEnd, RangeEnd] = [{ label: 'Siparişsiz', color: '#9aa59d' }, { label: 'Güncel planla', color: '#396450' }];
export function ImpactAnalysis() {
  const e = useEngine();
  const { o } = e;
  const w = o.uncovered[0];
  return (
    <Page title="Etki analizi" sub={`${o.eventId} / Operasyon üzerindeki etkiler`} backTo={`/kriz/${o.eventId}`}>
      <Metrics items={crisisMetrics(e)} />
      <Grid cols="1.62fr 1fr" className="grow">
        <Card>
          <h2>Stok ve tedarik etkisi</h2><StockTable e={e} dense />
          <h3>Beklenen stoksuz gün: plan ne kadar kapatıyor?</h3><EndLegend ends={OUT_ENDS} />
          <RangeChart label="Beklenen stoksuz gün" ends={OUT_ENDS} fmt={(v) => days(v, 1)} rows={stockoutRows(e.result)} rowHeight={32} />
          {w ? <Hint t="r" icon={TriangleAlert} title={`Öncelikli bileşen · ${w.component_id}`}>Güncel plan altında {days(w.chosen.expected_stockout_days, 1)} stoksuz kalması bekleniyor.</Hint> : <Hint title="Kritik bileşenler korunuyor">Güncel planda kritik bileşenlerin beklenen stoksuz süresi sınırın altında.</Hint>}
          <TextLink to="/stok/projeksiyon">Stok projeksiyonunu aç</TextLink>
        </Card>
        <Card>
          <h2>Mali etki</h2><Big label="Beklenen ceza" value={usd(o.penalty)} />
          <Spread><KV k="Sipariş planı">{usd(o.total)}</KV><KV k="Toplam beklenen yük">{usd(o.objective)}</KV><KV k="Koruma bütçesi">{o.protection === null ? 'Mümkün değil' : usd(o.protection)}</KV><KV k="Mevcut bütçe">{usd(o.budget)}</KV></Spread>
          <Button icon={ArrowRight} to="/karar">Karar merkezine git</Button>
        </Card>
      </Grid>
    </Page>
  );
}

const TYPES = ['Liman kapanması', 'Kara yolu kısıtlaması', 'Tedarikçi kapasite kaybı', 'Gümrük gecikmesi'];
const SCOPES = ['Tam kesinti', 'Kısmi kesinti'];

/** Taslak önizlemesi motorla hesaplanır; güncel plan yalnızca "Simülasyona uygula" ile değişir */
function Preview({ suppliers, delay }: { suppliers: string[]; delay: number }) {
  const r = useMemo(() => { const d = crisisData(scenario1, suppliers, delay); return overview(evaluate(d), d); }, [suppliers, delay]);
  return <><KV k="Aktif kalacak kaynak">{r.activeSuppliers.length} / {r.supplierCount}</KV><KV k="Plan tutarı">{usd(r.total)}</KV><KV k="Beklenen ceza">{usd(r.penalty)}</KV><KV k="Koruma açığı">{gapText(r.gap)}</KV></>;
}

export function NewCrisis() {
  const add = useUiStore((s) => s.addCrisis);
  const [f, setF] = useState(() => ({ name: 'Ana aktarma limanı kapalı', type: TYPES[0], scope: SCOPES[0], start: scenario1.simulation_date, days: String(scenario1.disruption_event.expected_delay_days), suppliers: scenario1.disruption_event.affected_supplier_ids, note: '' }));
  const [touched, setTouched] = useState(false);
  const up = (p: Partial<typeof f>) => setF({ ...f, ...p });
  const n = parseTr(f.days);
  const dErr = n === null || n < 1 || n > 60 ? '1 ile 60 gün arasında bir değer girin.' : null;
  const nErr = f.name.trim() ? null : 'Olay adı zorunlu.';
  const save = () => {
    setTouched(true);
    if (dErr || nErr) return;
    const id = add({ name: f.name.trim(), type: f.type, scope: f.scope, start: f.start, days: n!, suppliers: f.suppliers, note: f.note });
    toast('Kriz taslağı kaydedildi', { description: id });
    navigate(`/kriz/${id}`);
  };
  return (
    <Page title="Yeni kriz tanımla" sub="Kesintiyi tanımlayın ve etkilenen kaynakları seçin." backTo="/kriz">
      <Grid cols="1.55fr 1fr" className="grow">
        <Card>
          <h2>Kesinti bilgileri</h2>
          <TextField label="Olay adı" value={f.name} error={touched ? nErr : null} onChange={(e) => up({ name: e.target.value })} />
          <div className="g2"><Select label="Kesinti türü" value={f.type} onChange={(type) => up({ type })} options={TYPES.map((v) => ({ value: v, label: v }))} /><Select label="Kapsam" value={f.scope} onChange={(scope) => up({ scope })} options={SCOPES.map((v) => ({ value: v, label: v }))} /></div>
          <div className="g2"><TextField label="Başlangıç tarihi" type="date" value={f.start} onChange={(e) => up({ start: e.target.value })} /><TextField label="Tahmini süre (gün)" inputMode="numeric" value={f.days} error={dErr} onChange={(e) => up({ days: e.target.value })} /></div>
          <div className="rule" /><h3>Etkilenen kaynaklar</h3>
          <div><div className="label">Tedarikçiler</div><div className="row wrap" style={{ marginTop: 10, gap: 8 }}>{scenario1.suppliers.map((s) => { const on = f.suppliers.includes(s.id); return <button key={s.id} type="button" className={`tag ${on ? 'r' : 'n'}`} aria-pressed={on} title={s.name} onClick={() => up({ suppliers: on ? f.suppliers.filter((x) => x !== s.id) : [...f.suppliers, s.id].sort() })}>{s.id}{on ? ' · kesintide' : ''}</button>; })}</div></div>
          <TextArea label="Açıklama" value={f.note} placeholder="Kesintinin kapsamını kısaca yazın." onChange={(note) => up({ note })} />
          <div className="between mt-auto"><TextLink to="/kriz" icon={ArrowUpRight}>Vazgeç</TextLink><Button icon={ArrowRight} onClick={save}>Etkiyi önizle</Button></div>
        </Card>
        <Card>
          <h2>Kriz önizlemesi</h2><Port h={170} />
          <Spread><KV k="Olay türü">{f.type}</KV><KV k="Tahmini süre">{dErr ? '-' : days(n)}</KV><Preview suppliers={f.suppliers} delay={dErr ? scenario1.disruption_event.expected_delay_days : n!} /></Spread>
          <Hint t="y" title="Taslak">Önizleme karar motoruyla hesaplanır ve güncel planı değiştirmez.</Hint>
        </Card>
      </Grid>
    </Page>
  );
}

function DraftDetail({ id }: { id: string }) {
  const c = useUiStore((s) => s.crises.find((x) => x.id === id))!;
  const remove = useUiStore((s) => s.removeCrisis);
  const loadScenario = useDecisionStore((s) => s.loadScenario);
  const d = useMemo(() => crisisData(scenario1, c.suppliers, c.days), [c]);
  const r = useMemo(() => evaluate(d), [d]);
  const o = overview(r, d);
  return (
    <Page title="Kriz taslağı" sub={`Kriz merkezi / ${c.id}`} backTo="/kriz">
      <Card className="slim"><div className="between"><div className="row"><IcoBox i={Siren} t="y" /><div><h2>{c.name}</h2><p>{c.type} · {c.scope} · {days(c.days)} · {c.suppliers.join(', ') || 'Kaynak seçilmedi'}</p></div></div><div className="row"><Tag>Taslak</Tag><Button icon={Play} onClick={() => { loadScenario(d, `Kriz taslağı: ${c.name}`); navigate('/simulasyon'); }}>Simülasyona uygula</Button></div></div></Card>
      <Grid cols="1.35fr 1fr" className="grow">
        <Card><h2>Beklenen etki</h2><Spread>{timeline(r, d).map((t) => <Item key={t.title} icon={TL[t.icon]} tone={t.tone} title={`Gün ${int(Math.floor(t.day))} · ${t.title}`} detail={t.detail} />)}</Spread>{c.note && <Hint t="n" title="Açıklama">{c.note}</Hint>}</Card>
        <Card><h2>Mali etki</h2><Big label="Beklenen ceza" value={usd(o.penalty)} /><Spread><KV k="Sipariş planı">{usd(o.total)}</KV><KV k="Kullanılabilir tedarikçi">{o.activeSuppliers.length} / {o.supplierCount}</KV><KV k="Koruma açığı">{gapText(o.gap)}</KV></Spread><Button alt icon={Trash2} onClick={() => { remove(id); navigate('/kriz'); }}>Taslağı sil</Button></Card>
      </Grid>
    </Page>
  );
}
