import { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, ChartBar, ChartLine, Check, Clock, Columns2, GitBranch, Globe, Layers, LoaderCircle, Minus, Play, Plus, RefreshCw, Repeat, RotateCcw, Save, Settings2, ShieldAlert, ShieldCheck, Siren, SlidersHorizontal, Trash2, User, Users, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { Bar, Big, Button, Card, DataTable, EmptyState, Grid, Head, Hint, IconButton, IcoBox, Item, KV, LevelTag, Metrics, Modal, ModalHead, Spread, Tabs, Tag, TextField, TextLink, Toggle, Track, Flash } from '../components';
import { NumberField, Slider } from '../components/Slider';
import { BudgetCurveChart } from '../charts/BudgetCurveChart';
import { TornadoChart } from '../charts/TornadoChart';
import { DonutChart } from '../charts/DonutChart';
import { Page } from '../layout/AppShell';
import { navigate, setQuery, useRoute } from '../router';
import { ComponentPicker, gapText, LoadChart, StockCard, useEngine, usePickComponent } from './shared';
import { baseline, budgetPoints, changedParams, compareResults, evaluate, levelGroups, overview, regimeViews, riskPct, runsOf, scenarioRefs, SHARE, signed, suggestedBudget, tornadoRows, type ScenarioRef } from '../../store/views';
import { REGIMES, useDecisionStore } from '../../store/useDecisionStore';
import { useUiStore } from '../../store/useUiStore';
import { scenario1 } from '../../engine/data';
import { days, int, numAuto, pct, pctIn, usd } from '../format';
import { diffResults } from '../../engine/selectors';

const G0 = scenario1.governance_rules;

export function Simulation() {
  const e = useEngine();
  const { o } = e;
  const { setParam, setDisruptionDays, reset } = useDecisionStore();
  const { saveScenario } = useUiStore();
  const { query } = useRoute();
  const g = e.data.governance_rules;
  const base = overview(baseline(), scenario1);
  const changed = changedParams(e.data).length > 0 || e.regime !== 'normal';
  const groups = levelGroups(e.rows);
  const saving = query.get('m') === 'kaydet';
  const d = diffResults(baseline(), e.result);
  const delta = (a: number, b: number) => (Math.abs(a - b) < 0.5 ? 'Başlangıçla aynı' : `Başlangıca göre ${signed(a - b, usd)}`);
  const ICON = [Check, User, Siren, Minus];
  return (
    <Page title="Simülasyon" sub="What-If / Parametrelerle planın etkisini inceleyin.">
      <Grid cols="1fr 1.53fr 1fr" className="grow">
        <Card>
          <Head title="Parametreler"><IconButton i={Settings2} label="Tüm parametreler" onClick={() => navigate('/simulasyon/parametreler')} /></Head>
          <Spread>
            <Slider label="Acil bütçe" value={g.total_emergency_budget_usd} base={G0.total_emergency_budget_usd} min={0} max={600000} step={10000} format={usd} onChange={(v) => setParam('governance_rules.total_emergency_budget_usd', v)} />
            <Slider label="Kesinti süresi" value={e.data.disruption_event.expected_delay_days} base={scenario1.disruption_event.expected_delay_days} min={0} max={30} step={1} format={(v) => days(v)} onChange={setDisruptionDays} />
            <Slider label="Otonomi limiti" value={g.auto_approve_budget_limit} base={G0.auto_approve_budget_limit} min={0} max={100000} step={1000} format={usd} onChange={(v) => setParam('governance_rules.auto_approve_budget_limit', v)} />
            <Slider label="Yönetici limiti" value={g.manager_approve_budget_limit} base={G0.manager_approve_budget_limit} min={0} max={500000} step={10000} format={usd} onChange={(v) => setParam('governance_rules.manager_approve_budget_limit', v)} />
            <Slider label="Risk sınırı" value={g.max_acceptable_risk_for_auto} base={G0.max_acceptable_risk_for_auto} min={0} max={1} step={0.01} scale={100} format={(v) => riskPct(v)} onChange={(v) => setParam('governance_rules.max_acceptable_risk_for_auto', v)} />
            <Slider label="Fiyat sapması" value={g.max_budget_overrun_percent_for_auto} base={G0.max_budget_overrun_percent_for_auto} min={0} max={50} step={1} format={(v) => pct(v, 1)} onChange={(v) => setParam('governance_rules.max_budget_overrun_percent_for_auto', v)} />
          </Spread>
          <Button alt icon={SlidersHorizontal} to="/simulasyon/parametreler">Tüm parametreler</Button>
          <div className="between"><TextLink icon={RotateCcw} onClick={() => { reset(); toast('Başlangıç verisine dönüldü'); }}>Başlangıca dön</TextLink><TextLink icon={Save} onClick={() => setQuery({ m: 'kaydet' })}>Kaydet</TextLink></div>
        </Card>
        <div className="col">
          <Card>
            <Head title="Plan sonuçları"><Tag t={changed ? 'v' : 'g'}>{changed ? 'Simülasyon' : 'Başlangıç planı'}</Tag></Head>
            <Big label="Plan tutarı" value={usd(o.total)} note={delta(o.total, base.total)} />
            <Track p={o.usedPct} />
            <div className="between"><div className="sub">Beklenen ceza</div><b><Flash v={usd(o.penalty)} /></b></div>
            <div className="between"><div className="sub">Toplam beklenen yük</div><b><Flash v={usd(o.objective)} /></b></div>
            <div className="between"><div className="sub">Kalan bütçe</div><b><Flash v={usd(o.remaining)} /></b></div>
          </Card>
          <StockCard e={e} linkText="Detay" className="grow" height={150} />
        </div>
        <Card>
          <h2>Karar etkisi</h2>
          {o.noSupplier ? <Hint t="r" icon={ShieldAlert} title="Uygun plan bulunamadı">Bütün tedarikçiler kesintide.</Hint> : o.gap === 0 ? <Hint icon={ShieldCheck} title="Kritik koruma sağlandı">Koruma bu bütçede zorunlu koşul olarak uygulanıyor.</Hint> : <Hint t="r" icon={ShieldAlert} title="Koruma sağlanamadı">{o.uncovered[0] ? `${o.uncovered[0].component_id} için beklenen açık ${days(o.uncovered[0].chosen.expected_stockout_days, 1)}.` : 'Koruma koşulu bütçeye sığmıyor.'}</Hint>}
          <Spread>
            {[...groups].reverse().map((x) => <Item key={x.label} icon={ICON[x.level]} tone={x.tone} title={x.label} detail={<Flash v={x.ids.join(', ') || 'Bileşen yok'} />} right={<b>{x.ids.length}</b>} to={x.ids.length ? '/onay' : undefined} />)}
            <Item icon={Wallet} tone={o.gap === 0 ? 'g' : 'y'} title={o.gap === 0 ? 'Ek bütçe gerekmiyor' : o.gap === null ? 'Kapasite yetersiz' : <Flash v={`${usd(o.gap)} açık`} />} detail="Ek bütçe · R-05" to="/simulasyon/butce" />
          </Spread>
          <small>{changed ? `Başlangıca göre ${d.plans.length} bileşenin planı, ${d.levels.length} satırın yetkisi değişti.` : 'Bir parametreyi değiştirdiğinizde sonuçlar anında güncellenir.'}</small>
          <Button icon={Columns2} to="/simulasyon/karsilastirma">Karşılaştır</Button>
          <TextLink to="/simulasyon/kayitli">Senaryolarım</TextLink>
        </Card>
      </Grid>
      {saving && <SaveModal onSave={(n) => { saveScenario(n, e.data, e.regime); toast('Senaryo kaydedildi', { description: n }); setQuery({ m: null }); }} onClose={() => setQuery({ m: null })} />}
    </Page>
  );
}
function SaveModal({ onSave, onClose }: { onSave: (n: string) => void; onClose: () => void }) {
  const [n, setN] = useState('');
  const [err, setErr] = useState<string | null>(null);
  return <Modal label="Senaryoyu kaydet" onClose={onClose}><ModalHead title="Senaryoyu kaydet" onClose={onClose} /><form className="col" onSubmit={(ev) => { ev.preventDefault(); if (n.trim()) onSave(n.trim()); else setErr('Senaryoya bir ad verin.'); }}><TextField label="Senaryo adı" autoFocus value={n} error={err} placeholder="Örn. Bütçe testi" onChange={(ev) => { setN(ev.target.value); setErr(null); }} hint="Parametreler bu tarayıcıda saklanır." /><div className="between"><Button alt onClick={onClose}>İptal</Button><Button icon={Save} type="submit">Kaydet</Button></div></form></Modal>;
}

type PTab = 'genel' | 'bilesen' | 'tedarikci';
export function Parameters() {
  const e = useEngine();
  const { o } = e;
  const { setParam, setDisruptionDays, setSupplierStatus, reset } = useDecisionStore();
  const { query } = useRoute();
  const tab = (query.get('t') ?? 'genel') as PTab;
  const g = e.data.governance_rules;
  const gov = (k: keyof typeof G0) => ({ value: g[k] as number, base: G0[k] as number, onChange: (v: number) => setParam(`governance_rules.${k}`, v) });
  const ch = changedParams(e.data);
  const b0 = overview(baseline(), scenario1);
  const { cid, comp } = usePickComponent(e, query.get('c') ?? undefined);
  const c0 = scenario1.components.find((c) => c.id === cid)!;
  const sid = e.data.suppliers.some((s) => s.id === query.get('s')) ? query.get('s')! : e.data.suppliers[0].id;
  const s = e.data.suppliers.find((x) => x.id === sid)!;
  const s0 = scenario1.suppliers.find((x) => x.id === sid)!;
  const crisisRisk = e.result.authority.effective_params?.crisis_risk_threshold;
  return (
    <Page title="Parametreler" sub="Simülasyon / Senaryo 01 · değişiklikler anında hesaplanır" backTo="/simulasyon">
      <Grid cols="1.4fr 1fr" className="grow">
        <Card>
          <Head title="Senaryo ayarları"><Tabs label="Parametre grubu" value={tab} onChange={(t) => setQuery({ t: t === 'genel' ? null : t })} items={[{ id: 'genel', label: 'Genel' }, { id: 'bilesen', label: 'Bileşenler' }, { id: 'tedarikci', label: 'Tedarikçiler' }]} /></Head>
          {tab === 'genel' && <>
            <h3>Operasyon</h3>
            <div className="g2"><NumberField label="Acil bütçe" format={usd} {...gov('total_emergency_budget_usd')} /><NumberField label="Liman kesintisi" format={(v) => days(v)} value={e.data.disruption_event.expected_delay_days} base={scenario1.disruption_event.expected_delay_days} max={60} onChange={setDisruptionDays} /></div>
            <div className="rule" /><h3>Yetki eşikleri</h3>
            <div className="g2"><NumberField label="Otonom sipariş limiti" format={usd} {...gov('auto_approve_budget_limit')} /><NumberField label="Yönetici sipariş limiti" format={usd} {...gov('manager_approve_budget_limit')} /><NumberField label="Otonom risk sınırı" format={riskPct} scale={100} max={1} {...gov('max_acceptable_risk_for_auto')} /><NumberField label="Fiyat sapması" format={(v) => pct(v, 1)} max={100} {...gov('max_budget_overrun_percent_for_auto')} /></div>
            <div className="rule" /><h3>Stok eşikleri</h3>
            <div className="g2"><NumberField label="Acil stok sınırı" format={(v) => days(v)} max={60} {...gov('critical_days_of_supply_threshold')} /><NumberField label="İzleme sınırı" format={(v) => days(v)} max={60} {...gov('warning_days_of_supply_threshold')} /></div>
            <small>Yönetici risk sınırı ({crisisRisk === undefined ? '-' : riskPct(crisisRisk)}) kural dosyasından gelir, buradan değiştirilemez.</small>
          </>}
          {tab === 'bilesen' && <>
            <ComponentPicker e={e} value={cid} to={(c) => setQuery({ c })} /><h3>{comp.name}</h3>
            <div className="g2">
              <NumberField label="Mevcut stok" format={(v) => `${int(v)} adet`} value={comp.current_stock} base={c0.current_stock} onChange={(v) => setParam(`${cid}.current_stock`, v)} />
              <NumberField label="Günlük tüketim" format={(v) => `${numAuto(v)} adet`} value={comp.daily_consumption} base={c0.daily_consumption} min={0.1} onChange={(v) => setParam(`${cid}.daily_consumption`, v)} />
              <NumberField label="Güvenlik stoğu" format={(v) => `${int(v)} adet`} value={comp.safety_stock} base={c0.safety_stock} onChange={(v) => setParam(`${cid}.safety_stock`, v)} />
            </div>
            <div className="rule" /><h3>Kaynak bazında kapasite ve fiyat</h3>
            <div className="g2">{e.data.suppliers.filter((x) => x.capabilities[cid] && x.status === 'ACTIVE').map((x) => <NumberField key={x.id} label={`${x.id} kapasitesi`} format={(v) => `${int(v)} adet`} value={x.capabilities[cid].max_capacity} base={scenario1.suppliers.find((y) => y.id === x.id)!.capabilities[cid].max_capacity} hint={`Birim fiyat ${usd(x.capabilities[cid].unit_cost)}`} onChange={(v) => setParam(`${x.id}.capabilities.${cid}.max_capacity`, Math.floor(v))} />)}</div>
          </>}
          {tab === 'tedarikci' && <>
            <div className="tabs" role="tablist" aria-label="Tedarikçi">{e.data.suppliers.map((x) => <button key={x.id} type="button" role="tab" aria-selected={x.id === sid} onClick={() => setQuery({ s: x.id })}>{x.id}</button>)}</div>
            <div className="between"><div><h3>{s.name}</h3><p>{s.region} · {s.status === 'ACTIVE' ? 'plana dahil' : 'kesintide, plana girmiyor'}</p></div><div className="row"><span className="sub">Aktif</span><Toggle label={`${sid} aktif`} on={s.status === 'ACTIVE'} onChange={(v) => setSupplierStatus(sid, v ? 'ACTIVE' : 'DISRUPTED')} /></div></div>
            <div className="g2">
              <NumberField label="Teslim süresi" format={(v) => days(v)} value={s.lead_time_days} base={s0.lead_time_days} min={0.25} max={60} onChange={(v) => setParam(`${sid}.lead_time_days`, v)} />
              <NumberField label="Gecikme riski" format={riskPct} scale={100} max={1} value={s.route_disruption_risk} base={s0.route_disruption_risk} onChange={(v) => setParam(`${sid}.route_disruption_risk`, v)} />
              <NumberField label="Sabit nakliye" format={usd} value={s.fixed_shipping_cost_usd} base={s0.fixed_shipping_cost_usd} onChange={(v) => setParam(`${sid}.fixed_shipping_cost_usd`, v)} />
            </div>
            <div className="rule" /><h3>Kapasite</h3>
            <div className="g2">{Object.entries(s.capabilities).map(([c, cap]) => <NumberField key={c} label={`${c} kapasitesi`} format={(v) => `${int(v)} adet`} value={cap.max_capacity} base={s0.capabilities[c].max_capacity} onChange={(v) => setParam(`${sid}.capabilities.${c}.max_capacity`, Math.floor(v))} />)}</div>
          </>}
          <div className="between mt-auto"><TextLink icon={RotateCcw} onClick={reset}>Sıfırla</TextLink><Button icon={Check} to="/simulasyon">Sonuçları aç</Button></div>
        </Card>
        <Card>
          <h2>Neler değişti?</h2>
          <Big label="Plan tutarı" value={usd(o.total)} />
          <Tag t={ch.length ? 'v' : 'n'}>{ch.length ? `${ch.length} parametre değişti` : 'Başlangıç değerleri'}</Tag>
          {ch.length > 0 && <div style={{ maxHeight: 180, overflowY: 'auto' }}>{ch.map((c) => <KV key={c.path} k={c.label}><span className="sub" style={{ fontWeight: 430 }}>{c.from} → </span>{c.to}</KV>)}</div>}
          <Spread><KV k="Önceki plan">{usd(b0.total)}</KV><KV k="Beklenen ceza"><Flash v={usd(o.penalty)} /></KV><KV k="Asgari koruma">{o.protection === null ? 'Mümkün değil' : usd(o.protection)}</KV><KV k="Koruma açığı"><Flash v={gapText(o.gap)} /></KV></Spread>
          {o.gap === 0 ? <Hint title="Koruma zorunlu">Bütçe, kritik bileşenleri koruyan en düşük maliyetli planı karşılıyor.</Hint> : <Hint t="y" title="Koruma sağlanmıyor">{o.gap === null ? 'Kapasite kritik bileşenleri korumaya yetmiyor.' : `Kritik koruma için bütçe ${usd(o.gap)} artmalı.`}</Hint>}
          <TextLink to="/ayarlar/kurallar">Kuralları incele</TextLink>
        </Card>
      </Grid>
    </Page>
  );
}

export function Compare() {
  const e = useEngine();
  const saved = useUiStore((s) => s.saved);
  const { query } = useRoute();
  const refs = useMemo(() => scenarioRefs(e.data, e.regime, saved), [e, saved]);
  const live = changedParams(e.data).length > 0 || e.regime !== 'normal';
  const a = refs.find((r) => r.id === query.get('a')) ?? refs[0];
  const b = refs.find((r) => r.id === query.get('b')) ?? (live ? refs[1] : refs.find((r) => r.id === 'TEST-1C') ?? refs[1]);
  const oa = overview(evaluate(a.data, a.regime), a.data); const ob = overview(evaluate(b.data, b.regime), b.data);
  const rows = useMemo(() => compareResults(a, b), [a, b]);
  const side = ({ r, o, dark, q }: { r: ScenarioRef; o: typeof oa; dark?: boolean; q: 'a' | 'b' }) => (
    <Card dark={dark}>
      <div className="between"><h2>{r.name}</h2><select aria-label={q === 'a' ? 'Sol senaryo' : 'Sağ senaryo'} value={r.id} onChange={(ev) => setQuery({ [q]: ev.target.value })} className="tag n" style={{ border: 0, font: 'inherit', fontSize: 12.5, cursor: 'pointer', maxWidth: 190, ...(dark ? { color: '#fff' } : {}) }}>{refs.map((x) => <option key={x.id} value={x.id} style={{ color: '#191a1c' }}>{x.name}</option>)}</select></div>
      <Big label="Acil bütçe" value={usd(o.budget)} />
      <div className="between"><div className="sub">Plan tutarı</div><b>{usd(o.total)}</b></div><div className="between"><div className="sub">Beklenen ceza</div><b>{usd(o.penalty)}</b></div><div className="between"><div className="sub">Kalan</div><b>{usd(o.remaining)}</b></div>
      <div className="between"><div className="sub">Kritik koruma</div><Tag t={o.gap === 0 ? 'g' : 'r'}>{o.gap === 0 ? 'Zorunlu' : o.gap === null ? 'Mümkün değil' : 'Yetersiz'}</Tag></div>
    </Card>
  );
  return (
    <Page title="Senaryo karşılaştırması" sub="Simülasyon / İki senaryonun motor sonuçları yan yana" backTo="/simulasyon">
      <div className="rl-grid g2">{side({ r: a, o: oa, q: 'a' })}{side({ r: b, o: ob, dark: true, q: 'b' })}</div>
      <Card style={{ gap: 10 }}><h2>Toplam beklenen yük</h2><LoadChart rowHeight={40} label="İki senaryonun toplam yükü" rows={[{ id: 'a', label: a.name, cost: oa.total, penalty: oa.penalty }, { id: 'b', label: b.name, cost: ob.total, penalty: ob.penalty }]} /></Card>
      <Card className="grow" style={{ gap: 12 }}>
        <Head title={`Farklar · ${b.name}`}><TextLink to="/karar">Karar merkezini aç</TextLink></Head>
        <DataTable rows={rows} rowKey={(r) => r.label} dense cols={[{ h: 'Ölçüt', c: (r) => r.label }, { h: a.name, c: (r) => <span>{r.a}</span> }, { h: b.name, c: (r) => <span style={{ fontWeight: r.changed ? 600 : 450 }}>{r.b}</span> }, { h: 'Yetki', c: (r) => (r.la === undefined ? '' : r.la === r.lb ? <LevelTag level={r.la} /> : <span className="row" style={{ justifyContent: 'flex-end', gap: 5 }}><LevelTag level={r.la} />→<LevelTag level={r.lb!} /></span>) }]} />
        <div className="between mt-auto"><TextLink to="/simulasyon/parametreler">Parametreler</TextLink><div className="row">{b.id !== 'live' && <LoadButton r={b} />}<Button icon={ChartLine} to="/simulasyon/butce">Bütçe analizini aç</Button></div></div>
      </Card>
    </Page>
  );
}
function LoadButton({ r }: { r: ScenarioRef }) {
  const { applyPreset, reset, loadScenario } = useDecisionStore();
  return <Button alt icon={Play} onClick={() => { if (r.kind === 'base') reset(); else if (r.kind === 'preset') applyPreset(r.id); else loadScenario(r.data, r.name, r.regime); toast('Senaryo simülasyona yüklendi', { description: r.name }); navigate('/simulasyon'); }}>Simülasyona yükle</Button>;
}

export function BudgetOptimization() {
  const e = useEngine();
  const { query } = useRoute();
  const setParam = useDecisionStore((s) => s.setParam);
  const pts = useMemo(() => budgetPoints(e.result), [e]);
  const metric = query.get('olcut') === 'ceza' ? 'penalty' as const : query.get('olcut') === 'yuk' ? 'load' as const : 'gap' as const;
  const sel = pts.find((p) => p.budget === Number(query.get('b'))) ?? suggestedBudget(pts);
  const prot = e.o.protection;
  return (
    <Page title="Bütçe optimizasyonu" sub="Simülasyon / Ek bütçe ve kritik bileşen koruması" backTo="/simulasyon">
      <Grid cols="1.76fr 1fr" className="grow">
        <Card>
          <Head title={metric === 'gap' ? 'Bütçe arttıkça koruma açığı' : metric === 'load' ? 'Bütçe arttıkça toplam yük' : 'Bütçe arttıkça beklenen ceza'}><Tabs label="Ölçüt" value={metric} onChange={(m) => setQuery({ olcut: m === 'penalty' ? 'ceza' : m === 'load' ? 'yuk' : null })} items={[{ id: 'gap', label: 'Koruma açığı' }, { id: 'penalty', label: 'Beklenen ceza' }, { id: 'load', label: 'Toplam yük' }]} /></Head>
          {metric === 'load' ? <><LoadChart rows={pts.map((x) => ({ id: String(x.budget), label: usd(x.budget), cost: x.total, penalty: x.penalty }))} label="Bütçeye göre toplam yük" selected={String(sel?.budget)} onSelect={(b) => setQuery({ b })} /><small>Solda acil bütçe · Bir satıra tıklayarak o bütçeyi inceleyin</small></> : <>
          <div className="legend"><span><i style={{ background: '#396450' }} />{metric === 'gap' ? 'Asgari koruma için kalan açık (bin $)' : 'Beklenen ceza (bin $)'}</span><span><i style={{ background: '#9396c1' }} />Koruma eşiği</span></div>
          <BudgetCurveChart points={pts} metric={metric} protection={prot} selected={sel?.budget ?? null} onSelect={(b) => setQuery({ b: String(b) })} />
          <small>Yatay eksen · Acil bütçe (bin $) · Bir noktaya tıklayarak o bütçeyi inceleyin</small>
          </>}
          {prot === null ? <Hint t="r" title="Koruma eşiği hesaplanamadı">Kapasite yetersiz olduğu için hiçbir bütçe kritik bileşenlerin tamamını korumuyor.</Hint> : <Hint title={`Koruma eşiği · ${usd(prot)}`}>Bu eşiğe ulaşıldığında kritik bileşenlerin korunması zorunlu hale gelir.</Hint>}
        </Card>
        {sel ? (
          <Card>
            <h2>{usd(sel.budget)} bütçe testi</h2>
            <Big label="Önerilen plan" value={usd(sel.total)} />
            <Spread><KV k="Kalan bütçe">{usd(sel.budget - sel.total)}</KV><KV k="Beklenen ceza">{usd(sel.penalty)}</KV><KV k="Koruma koşulu"><Tag t={sel.protected ? 'g' : 'r'}>{sel.protected ? 'Sağlandı' : 'Yetersiz'}</Tag></KV><KV k="Ek bütçe talebi">{sel.gap === null ? 'Mümkün değil' : sel.gap === 0 ? 'Yok' : usd(sel.gap)}</KV></Spread>
            {prot !== null && <p style={{ margin: 0 }}>En düşük koruma maliyeti {usd(prot)}. Beklenen ceza da hesaba katıldığında bu bütçede seçilen plan {usd(sel.total)} tutuyor.</p>}
            <Button icon={Play} disabled={sel.budget === e.o.budget} onClick={() => { setParam('governance_rules.total_emergency_budget_usd', sel.budget); navigate('/simulasyon'); }}>{sel.budget === e.o.budget ? 'Güncel bütçe' : 'Bu bütçeyi simüle et'}</Button>
            <TextLink to="/simulasyon/karsilastirma">Testleri karşılaştır</TextLink>
          </Card>
        ) : <Card><EmptyState title="Bütçe noktası yok" /></Card>}
      </Grid>
    </Page>
  );
}

export function Sensitivity() {
  const e = useEngine();
  const st = useDecisionStore();
  const { query } = useRoute();
  const shock = query.get('sok') === '10' ? 10 : 25;
  const s = st.sensitivity;
  const fresh = !!s && s.forData === e.data && s.forRegime === e.regime;
  const [busy, setBusy] = useState(false);
  // Önce "hesaplanıyor" çizilir, sonra 33 motor koşusu yapılır
  useEffect(() => {
    if (fresh) return;
    setBusy(true);
    const t = setTimeout(() => { st.runSensitivity(); setBusy(false); }, 30);
    return () => clearTimeout(t);
  }, [fresh]); // eslint-disable-line react-hooks/exhaustive-deps
  const rows = useMemo(() => (s ? tornadoRows(s.result.bars, shock) : []), [s, shock]);
  const sel = rows.find((r) => r.param === query.get('p')) ?? rows[0];
  const bar = s?.result.bars.find((b) => b.param === sel?.param);
  const f = (v: number) => (Math.abs(v) < 0.05 ? '%0' : `${v > 0 ? '+' : '−'}${pct(Math.abs(v), 1)}`);
  return (
    <Page title="Duyarlılık analizi" sub="Simülasyon / Sonuçların parametre değişimine duyarlılığı" backTo="/simulasyon">
      <Grid cols="1.8fr 1fr" className="grow">
        <Card>
          <Head title="Beklenen toplam yükte değişim"><Tabs label="Şok büyüklüğü" value={String(shock)} onChange={(v) => setQuery({ sok: v === '10' ? '10' : null })} items={[{ id: '25', label: '±%25' }, { id: '10', label: '±%10' }]} /></Head>
          <div className="legend"><span><i style={{ background: '#9ebcab' }} />Azalma</span><span><i style={{ background: '#396450' }} />Artış</span>{(busy || !fresh) && <span><LoaderCircle size={14} className="spin" />Hesaplanıyor</span>}</div>
          {rows.length ? <TornadoChart rows={rows} shock={shock} selected={sel?.param ?? ''} onSelect={(p) => setQuery({ p })} /> : <EmptyState title="Hesaplanıyor" icon={LoaderCircle}>Motor her parametre için yeniden çalıştırılıyor.</EmptyState>}
          <Hint title="Grafiği okuma">Her satırda tek parametre %{shock} azaltılır ve artırılır. Uzun çubuklar, toplam yükün o parametreye daha duyarlı olduğunu gösterir.</Hint>
        </Card>
        {sel && s ? (
          <Card>
            <Tag t={sel === rows[0] ? 'g' : 'n'}>{sel === rows[0] ? 'En etkili parametre' : `${rows.indexOf(sel) + 1}. sırada`}</Tag>
            <h2>{sel.label}</h2>
            <Big label="Toplam yükte değişim aralığı" value={`${f(Math.min(sel.low, sel.high))} / ${f(Math.max(sel.low, sel.high))}`} />
            <Spread><KV k={`%${shock} azalırsa`}>{usd(sel.lowUsd)}</KV><KV k={`%${shock} artarsa`}>{usd(sel.highUsd)}</KV><KV k="Plan değişimi">{sel.plan ? 'Evet' : 'Hayır'}</KV><KV k="Yetki değişimi">{sel.auth ? 'Evet' : 'Hayır'}</KV><KV k="Kararı değiştiren en küçük şok">{bar?.break_pct ? `±${pct(bar.break_pct, 0)}` : 'Yok'}</KV></Spread>
            <small>Başlangıç yükü {usd(s.result.base_objective_usd)} · {s.result.runs} motor koşusu</small>
            <Button icon={ChartLine} to="/simulasyon/butce">Bütçe eğrisini aç</Button>
          </Card>
        ) : <Card><EmptyState title="Hesaplanıyor" /></Card>}
      </Grid>
    </Page>
  );
}

const RTONE = ['g', 'y', 'r'] as const;
export function StressTest() {
  const e = useEngine();
  const { query } = useRoute();
  const setRegime = useDecisionStore((s) => s.setRegime);
  const { cid } = usePickComponent(e, query.get('c') ?? 'CMP-105');
  const v = useMemo(() => regimeViews(e.data, cid, e.regime), [e, cid]);
  const worst = [...v].sort((a, b) => b.objective - a.objective)[0];
  const active = v.find((x) => x.active);
  const shown = active && active.id !== 'normal' ? active : worst;
  const p = e.result.authority.effective_params ?? {};
  return (
    <Page title="Küresel stres testi" sub={`Simülasyon / ${cid} ve tüm plan için stres rejimleri`} backTo="/simulasyon">
      <ComponentPicker e={e} value={cid} to={(c) => setQuery({ c })} />
      <div className="metrics">
        {v.map((x) => (
          <Card key={x.id} style={x.active ? { boxShadow: 'inset 0 0 0 1.5px #315747' } : undefined}>
            <div className="between"><IcoBox i={Globe} t={RTONE[x.level]} /><LevelTag level={x.level} /></div>
            <div><h2>{x.label}</h2><p>{x.id === 'normal' ? 'Mevcut koşullar' : x.objective > v[0].objective ? `Yük ${signed(x.objective - v[0].objective, usd)} · ${x.changes} plan değişti` : `Yük artmıyor · ${x.changes} plan değişti`}</p></div>
            <div><KV k="Plan tutarı">{usd(x.total)}</KV><KV k="Beklenen ceza">{usd(x.penalty)}</KV><KV k="En yüksek rota riski">{riskPct(x.maxRisk)}</KV></div>
            <Button alt={!x.active} className="mt-auto" disabled={x.active} onClick={() => { setRegime(x.id); toast(`Küresel stres: ${x.label}`); }}>{x.active ? 'Uygulanıyor' : 'Uygula'}</Button>
          </Card>
        ))}
      </div>
      <Grid cols="1.6fr 1fr" className="grow">
        <Card><h2>Toplam beklenen yük</h2><LoadChart rows={v.map((x) => ({ id: x.id, label: x.label, cost: x.total, penalty: x.penalty }))} label="Rejimlere göre toplam beklenen yük" selected={active?.id} /></Card>
        <Card>
          <h2>Yetki etkisi</h2><p style={{ margin: 0 }}>Risk {riskPct(p.max_acceptable_risk_for_auto ?? NaN)} üzerinde otonom onay kapanır, {riskPct(p.crisis_risk_threshold ?? NaN)} üzerinde Kriz Masası devreye girer.</p>
          <Hint t={worst.id === 'normal' ? 'g' : 'r'} title={`En ağır koşul · ${worst.label}`}>{cid}: {worst.plan}</Hint>
          <p style={{ margin: 0, fontSize: 13 }}><b className="ink">{shown.label}:</b> {shown.rationale || 'Gerekçe girilmemiş'}</p>
          <div className="between"><TextLink to="/onay/agac">Yetki ağacını aç</TextLink><small>{v.some((x) => x.draft) ? 'Çarpanlar taslak' : 'Çarpanlar senaryo varsayımıdır'}</small></div>
        </Card>
      </Grid>
    </Page>
  );
}

/** Uzun hesap penceresi: ilerleme motorun gerçek koşu sayısıdır */
export function RecalcDialog({ title, text, done, total, steps, note }: { title: string; text: string; done: number; total: number; steps: string[]; note: string }) {
  const at = Math.min(steps.length - 1, Math.floor((done / total) * steps.length));
  return (
    <Modal label={title}>
      <div className="row"><IcoBox i={RefreshCw} t="g" /><h2>{title}</h2></div><p style={{ margin: 0 }}>{text}</p><Track p={(100 * done) / total} />
      <div>{steps.map((s, i) => <Item key={s} icon={i < at ? Check : i === at ? LoaderCircle : Clock} tone={i < at ? 'g' : i === at ? 'y' : 'n'} title={s} />)}</div><small>{note}</small>
    </Modal>
  );
}

export function Stability() {
  const e = useEngine();
  const st = useDecisionStore();
  const s = st.stability;
  const stale = !!s && (s.forData !== e.data || s.forRegime !== e.regime);
  const pr = st.stabilityProgress;
  const r = s?.result;
  const worst = r ? [...r.components].sort((a, b) => a.same_plan_pct - b.same_plan_pct)[0] : null;
  return (
    <Page title="Karar kararlılığı" sub="Simülasyon / Monte Carlo · sabit tohumlu tekrarlar" backTo="/simulasyon">
      {r ? (
        <>
          <Metrics items={[
            { icon: Repeat, tone: 'g', label: 'Deneme', value: int(r.runs), note: `Sabit tohum ${r.seed}` },
            { icon: ShieldCheck, dark: true, label: 'Plan korundu', value: pct(r.same_portfolio_pct, 1), note: `${int(runsOf(r, r.same_portfolio_pct))} tekrar` },
            { icon: GitBranch, tone: 'y', label: 'Plan değişti', value: pct(100 - r.same_portfolio_pct, 1), note: `${int(r.runs - runsOf(r, r.same_portfolio_pct))} tekrar` },
            { icon: Users, tone: 'v', label: 'Yetki değişti', value: pct(100 - r.same_portfolio_level_pct, 1), note: `${int(r.runs - runsOf(r, r.same_portfolio_level_pct))} tekrar` },
          ]} />
          <Grid cols="1fr 1.55fr" className="grow">
            <Card>
              <Head title="Plan dağılımı"><Button alt icon={RefreshCw} onClick={() => void st.runStability()}>Yeniden çalıştır</Button></Head>
              <DonutChart size={240} center={pct(r.same_portfolio_pct, 1)} caption="aynı plan" slices={[{ label: 'Aynı plan', value: r.same_portfolio_pct, color: '#396450', text: pct(r.same_portfolio_pct, 1) }, { label: 'Farklı plan', value: 100 - r.same_portfolio_pct, color: '#d9af69', text: pct(100 - r.same_portfolio_pct, 1) }]} />
              <div className="legend"><span><i style={{ background: '#396450' }} />Aynı plan</span><span><i style={{ background: '#d9af69' }} />Farklı plan</span></div>
              <p style={{ margin: 0 }}>Her tekrarda tüketim ±{pct(r.ranges.consumption_pct, 0)}, teslim süresi ±{pct(r.ranges.lead_time_pct, 0)} ve rota riski ±{pct(r.ranges.risk_pct, 0)} aralığında değişir. Aynı tedarikçi kümesi, aynı plan sayılır.</p>
            </Card>
            <Card>
              <h2>Hangi kararlar değişti?</h2>
              {stale && <Hint t="y" sm title="Sonuç eski veriye ait">Parametreler değişti. Yeniden çalıştırarak güncelleyin.</Hint>}
              <Spread>{r.components.map((c, i) => <Bar key={c.component_id} label={c.component_id} to={`/stok/${c.component_id}`} value={`${int(r.runs - runsOf(r, c.same_plan_pct))} tekrarda farklı · yetki ${int(r.runs - runsOf(r, c.same_level_pct))}`} width={100 - c.same_plan_pct} color={SHARE[i]} />)}</Spread>
              {worst && <Hint t={worst.sensitive ? 'y' : 'g'} title={worst.sensitive ? `En duyarlı bileşen · ${worst.component_id}` : 'Plan kararlı'}>{worst.top_alternative ? `Güncel plan (${worst.base_plan}) tekrarların ${pctIn(worst.same_plan_pct)} korundu. En sık alternatif: ${worst.top_alternative.plan} (${pct(worst.top_alternative.pct, 1)}).` : 'Bütün tekrarlarda aynı plan seçildi.'}</Hint>}
              <TextLink to="/simulasyon/stres">Stres koşullarını aç</TextLink>
            </Card>
          </Grid>
        </>
      ) : (
        <Card className="grow center"><IcoBox i={Repeat} t="v" className="xl" /><h1>Karar ne kadar sağlam?</h1><p style={{ margin: 0, maxWidth: 520, fontSize: 16 }}>Girdiler küçük oranlarda rastgele değiştirilir ve motor her seferinde yeniden çalışır. Sonuç, önerilen planın ne sıklıkta aynı kaldığını gösterir.</p><Button icon={Play} onClick={() => void st.runStability()}>Analizi başlat</Button></Card>
      )}
      {pr && <RecalcDialog title="Plan yeniden hesaplanıyor" text={`${int(pr.done)} / ${int(pr.total)} tekrar tamamlandı.`} done={pr.done} total={pr.total} steps={['Girdiler rastgele değiştiriliyor', 'Uygun planlar karşılaştırılıyor', 'Yetki kuralları değerlendiriliyor']} note="Yeni sonuçlar hazır olana kadar önceki plan korunur." />}
    </Page>
  );
}

export function SavedScenarios() {
  const e = useEngine();
  const { saved, removeScenario } = useUiStore();
  const { applyPreset, reset, loadScenario, activePreset } = useDecisionStore();
  const refs = useMemo(() => scenarioRefs(e.data, e.regime, saved), [e, saved]);
  const ch = changedParams(e.data).length > 0 || e.regime !== 'normal';
  const rows = refs.filter((r) => r.kind !== 'live' || (ch && !activePreset)).map((r) => ({ r, o: overview(evaluate(r.data, r.regime), r.data), active: r.kind === 'live' || (r.kind === 'base' ? !ch : r.id === activePreset) }));
  const load = (r: ScenarioRef) => { if (r.kind === 'base') reset(); else if (r.kind === 'preset') applyPreset(r.id); else loadScenario(r.data, r.name, r.regime); toast('Senaryo yüklendi', { description: r.name }); navigate('/simulasyon'); };
  const last = rows.find((x) => x.active) ?? rows[0];
  return (
    <Page title="Kayıtlı senaryolar" sub="Simülasyon / Merkez operasyon" backTo="/simulasyon">
      <Card>
        <Head title="Senaryo arşivi"><Button icon={Plus} to="/simulasyon">Yeni simülasyon</Button></Head>
        <DataTable rows={rows} rowKey={(x) => x.r.id} dense cols={[
          { h: 'Senaryo', c: (x) => <>{x.r.kind === 'base' ? 'Senaryo 01 · Başlangıç' : x.r.name}<small>{x.r.note}{x.r.regime !== 'normal' ? ` · ${REGIMES.find((g) => g.id === x.r.regime)?.label}` : ''}</small></> }, { h: 'Bütçe', c: (x) => usd(x.o.budget) }, { h: 'Kesinti', c: (x) => days(x.o.delayDays) }, { h: 'Plan tutarı', c: (x) => usd(x.o.total) }, { h: 'Beklenen ceza', c: (x) => usd(x.o.penalty) },
          { h: 'Durum', c: (x) => <Tag t={x.active ? 'g' : x.r.kind === 'saved' ? 'n' : 'v'}>{x.active ? 'Aktif' : x.r.kind === 'saved' ? 'Kayıtlı' : 'Hazır'}</Tag> },
          { h: 'İşlem', c: (x) => <div className="row" style={{ justifyContent: 'flex-end' }}>{!x.active && <button type="button" className="link" onClick={() => load(x.r)}>Yükle</button>}{x.r.kind === 'saved' && <IconButton i={Trash2} label={`${x.r.name} senaryosunu sil`} onClick={() => removeScenario(x.r.id)} />}{x.r.kind === 'live' && <button type="button" className="link" onClick={() => navigate('/simulasyon?m=kaydet')}>Kaydet</button>}</div> }]} />
      </Card>
      <Grid cols="1.4fr 1fr" className="grow">
        <Card><Head title="Aktif senaryo ve başlangıç"><TextLink to="/simulasyon/karsilastirma">Sonuçları aç</TextLink></Head><Spread><Item icon={Layers} tone="g" title="Senaryo 01" detail="Başlangıç planı" right={<b>{usd(rows[0].o.total)}</b>} /><Item icon={Wallet} tone="g" title={last.r.kind === 'base' ? 'Güncel ayarlar' : last.r.name} detail={last.o.gap === 0 ? 'Koruma zorunlu' : `Koruma açığı ${gapText(last.o.gap)}`} right={<b>{usd(last.o.total)}</b>} /></Spread></Card>
        <Card><h2>Analizler</h2><Spread>
          <Item icon={ChartBar} tone="g" title="Duyarlılık analizi" right={<ArrowUpRight size={19} strokeWidth={1.65} />} to="/simulasyon/duyarlilik" /><Item icon={Globe} tone="y" title="Küresel stres testi" right={<ArrowUpRight size={19} strokeWidth={1.65} />} to="/simulasyon/stres" /><Item icon={Repeat} tone="v" title="Karar kararlılığı" right={<ArrowUpRight size={19} strokeWidth={1.65} />} to="/simulasyon/kararlilik" /></Spread></Card>
      </Grid>
    </Page>
  );
}
