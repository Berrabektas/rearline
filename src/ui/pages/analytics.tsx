import { ArrowRight, Boxes, Check, Factory, FileText, GitFork, Pencil, Search, ShieldCheck, Siren, SlidersHorizontal, User, Wallet } from 'lucide-react';
import { Big, Button, Card, DataTable, EmptyState, Grid, Head, Hint, Item, KV, LevelTag, Metrics, SearchBar, Spread, Tabs, Tag, TextLink } from '../components';
import { DonutChart } from '../charts/DonutChart';
import { RangeChart } from '../charts/RangeChart';
import { StockProjectionChart } from '../charts/StockProjectionChart';
import { clockText, Page } from '../layout/AppShell';
import { setQuery, useRoute } from '../router';
import { budgetMetrics, EndLegend, LEAD_ENDS, LevelSplit, LoadChart, LinesTable, useEngine, usedText, type Engine } from './shared';
import { delayedLead, levelGroups, loadRows, LEVELS, recordView, riskPct, systemRecords, stockSeries, type RecordView } from '../../store/views';
import { useDecisionStore } from '../../store/useDecisionStore';
import { decisionQueue } from '../../engine/selectors';
import { days, int, numAuto, pct, usd } from '../format';
import type { KpiValue } from '../../types/contract';

const kpiText = (k: KpiValue) => (k.basis === 'no_data' || !Number.isFinite(k.value) ? 'Veri yok' : k.unit === '%' ? pct(k.value, 1) : `${numAuto(k.value, 2)} ${k.unit ?? ''}`.trim());
const KT = { OK: { t: 'g', l: 'Hedefte' }, WARN: { t: 'y', l: 'Sınırda' }, BAD: { t: 'r', l: 'Hedef dışı' } } as const;

export function Performance() {
  const e = useEngine();
  const { o } = e;
  const kpis = useDecisionStore((s) => s.kpis);
  const { query } = useRoute();
  const targets = query.get('g') === 'hedef';
  const g = levelGroups(e.rows);
  const n = e.rows.length || 1;
  const load = loadRows(e.result);
  const saved = load[0].penalty - o.objective;
  return (
    <Page title="Performans göstergeleri" sub="Analizler / Merkez operasyon">
      <Metrics items={[
        { icon: Boxes, tone: 'g', label: 'Siparişli bileşen', value: `${o.orderedComponents} / ${o.componentCount}`, note: 'Plan 01', to: '/karar/siparisler' }, { icon: Wallet, dark: true, label: 'Bütçe kullanımı', value: usedText(o.usedPct), note: `${usd(o.remaining)} kaldı`, to: '/analiz/finans' },
        { icon: Factory, tone: 'v', label: 'Aktif kaynak', value: pct((100 * o.activeSuppliers.length) / (o.supplierCount || 1), 1), note: `${o.activeSuppliers.length} / ${o.supplierCount}`, to: '/ag/tedarikciler' }, { icon: ShieldCheck, tone: 'y', label: 'Otonom karar', value: pct((100 * g[0].ids.length) / n, 1), note: `${g[0].ids.length} / ${n}`, to: '/onay/otonom' },
      ]} />
      <Grid cols="1.55fr 1fr" className="grow">
        <Card>
          <Head title={targets ? 'Hedef göstergeleri' : 'Plan toplam yükü ne kadar azaltıyor?'}><div className="row"><Tabs label="Gösterge görünümü" value={targets ? 'hedef' : 'plan'} onChange={(v) => setQuery({ g: v === 'hedef' ? v : null })} items={[{ id: 'plan', label: 'Maliyet' }, { id: 'hedef', label: 'Hedefler' }]} /><TextLink to="/analiz/finans">Finansal analiz</TextLink></div></Head>
          {!targets && <LoadChart rows={load} label="Toplam beklenen yük" rowHeight={58} />}
          {targets && <DataTable rows={kpis} rowKey={(k) => k.id} cols={[{ h: 'Gösterge', c: (k) => <>{k.name ?? k.id}{k.baseline && <small>{k.baseline}</small>}</> }, { h: 'Değer', c: (k) => <b>{kpiText(k)}</b> }, { h: 'Hedef', c: (k) => `${k.direction === 'higher_better' ? '≥' : '≤'} ${k.unit === '%' ? pct(k.target, 1) : `${numAuto(k.target)} ${k.unit ?? ''}`}` }, { h: 'Dayanak', c: (k) => ({ computed: 'Hesaplanan', estimated: 'Tahmini', measured: 'Ölçülen', no_data: 'Kayıt yok' })[k.basis ?? 'computed'] }, { h: 'Durum', c: (k) => (k.basis === 'no_data' ? <Tag>Veri yok</Tag> : <Tag t={KT[k.status].t}>{KT[k.status].l}</Tag>) }]} />}
          <Hint title={saved > 0 ? `Güncel plan toplam yükü ${usd(saved)} azaltıyor` : 'Planın önceliği'}>Beklenen toplam yükün {pct(o.penaltyShare, 1)} kadarını stoksuz kalma cezası oluşturuyor.</Hint><TextLink to="/analiz/risk">Risk analizini aç</TextLink>
        </Card>
        <Card><h2>Bileşen bazında yetki</h2><DonutChart size={210} center={int(n)} caption="bileşen" slices={g.map((x, i) => ({ label: x.label, value: x.ids.length, color: ['#396450', '#d9af69', '#c46a58', '#c9d0cb'][i], text: int(x.ids.length) }))} /><Spread><LevelSplit e={e} /></Spread><TextLink to="/analiz/rapor">Raporu aç</TextLink></Card>
      </Grid>
    </Page>
  );
}

export function Finance() {
  const e = useEngine();
  const { o } = e;
  const rows = e.result.components.map((c) => ({ id: c.component_id, label: c.component_id, cost: c.chosen.cost_usd, penalty: c.chosen.expected_penalty_usd, to: `/karar/${c.component_id}/gerekce` }));
  const top = [...rows].sort((a, b) => b.penalty - a.penalty)[0];
  return (
    <Page title="Finansal analiz" sub="Analizler / Sipariş maliyetleri ve beklenen yük" backTo="/analiz">
      <Metrics items={budgetMetrics(e)} />
      <Grid cols="1.18fr 1fr" className="grow">
        <Card><Head title="Bileşen bazında toplam yük"><TextLink to="/karar/siparisler">Siparişler</TextLink></Head><LoadChart rows={rows} label="Bileşen bazında sipariş ve beklenen ceza" />{top && top.penalty > 0 && <Hint t="y" title={`En yüksek ceza · ${top.id}`}>Beklenen cezanın {pct((100 * top.penalty) / o.penalty, 1)} kadarı bu bileşenden geliyor.</Hint>}</Card>
        <Card><h2>Bütçe özeti</h2><Big label="Toplam beklenen yük" value={usd(o.objective)} /><Spread><KV k="Sipariş maliyeti">{usd(o.total)}</KV><KV k="Beklenen ceza">{usd(o.penalty)}</KV><KV k="Acil bütçeden kalan">{usd(o.remaining)}</KV></Spread><Hint title="Ceza bütçeden düşülmez.">Acil bütçeyi yalnızca sipariş maliyeti sınırlar.</Hint><TextLink to="/simulasyon/butce">Bütçe eğrisini aç</TextLink></Card>
      </Grid>
    </Page>
  );
}

export function Risk() {
  const e = useEngine();
  const { o } = e;
  const act = [...o.activeSuppliers].sort((a, b) => a.route_disruption_risk - b.route_disruption_risk);
  const w = [...e.result.components].sort((a, b) => b.chosen.expected_stockout_days - a.chosen.expected_stockout_days)[0];
  const lim = e.result.authority.effective_params ?? {};
  const crit = o.uncovered.some((c) => c.component_id === w.component_id);
  return (
    <Page title="Risk analizi" sub="Analizler / Tedarik ve stok riskleri" backTo="/analiz">
      <Grid cols="1.5fr 1fr" className="grow">
        <Card>
          <Head title="Gecikme riski"><TextLink to="/ag/karsilastirma">Kaynakları karşılaştır</TextLink></Head>
          <DataTable rows={act} rowKey={(s) => s.id} to={(s) => `/ag/tedarikciler/${s.id}`} empty={<EmptyState title="Aktif kaynak yok" icon={Factory} />} cols={[{ h: 'Kaynak', c: (s) => s.id }, { h: 'Olasılık', c: (s) => riskPct(s.route_disruption_risk) }, { h: 'Normal', c: (s) => days(s.lead_time_days) }, { h: 'Gecikmeli', c: (s) => days(delayedLead(s.lead_time_days)) }]} />
          <h3>Teslimat, {w.component_id} stoğu bitmeden yetişiyor mu?</h3>
          <EndLegend ends={LEAD_ENDS} />
          <RangeChart label="Normal ve gecikmeli teslim" ends={LEAD_ENDS} fmt={(v) => days(v, 1)} refs={[{ value: w.dos_days, label: `${w.component_id} stoğu ${days(w.dos_days, 1)}`, color: '#c46a58' }]} rows={act.map((s) => ({ id: s.id, label: s.id, a: s.lead_time_days, b: delayedLead(s.lead_time_days), to: `/ag/tedarikciler/${s.id}` }))} />
        </Card>
        <Card>
          <h2>Öncelikli stok riski</h2><Tag t={crit ? 'r' : 'y'}>{w.component_id}</Tag><Big label="Beklenen stoksuz süre" value={days(w.chosen.expected_stockout_days, 1)} />
          <StockProjectionChart series={stockSeries(e.result, e.eff, [w.component_id], o.horizon)} horizon={o.horizon} height={150} /><small>Adet · Gün</small>
          {crit ? <Hint t="r" title="Kriz Masası">Kritik eşik {days(lim.critical_max_expected_stockout_days)}. R-04 tetiklendi.</Hint> : <Hint title="Kritik eşik aşılmadı">Bu bileşen için R-04 tetiklenmedi.</Hint>}
          <Button icon={ArrowRight} to={crit ? `/onay/kriz/${w.component_id}` : `/stok/${w.component_id}`}>İncele</Button>
        </Card>
      </Grid>
    </Page>
  );
}

// ---------------------------------------------------------------- karar geçmişi
/** Kullanıcı kayıtları + güncel planın sistem kayıtları, yeniden eskiye */
export const useRecords = (e: Engine) => { const at = useDecisionStore((s) => s.lastChangeAt); return [...systemRecords(e.result, e.audit, at), ...e.audit].sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp)); };
const recIcon = (v: RecordView) => (v.group === 'sim' ? SlidersHorizontal : v.rec.event === 'OVERRIDE' ? Pencil : v.rec.target_id === 'PORTFOLIO' ? Wallet : Check);
export function HistoryPage() {
  const e = useEngine();
  const { query } = useRoute();
  const tab = (query.get('f') ?? 'tumu') as 'tumu' | 'onay' | 'sim' | 'sistem';
  const q = query.get('q') ?? '';
  const all = useRecords(e).map(recordView);
  const t = q.trim().toLocaleLowerCase('tr-TR');
  const rows = all.filter((v) => (tab === 'tumu' || v.group === tab) && (!t || `${v.rec.id} ${v.scope} ${v.label} ${v.summary}`.toLocaleLowerCase('tr-TR').includes(t)));
  const pend = decisionQueue(e.result, e.audit).filter((i) => i.level > 0 && !i.record);
  return (
    <Page title="Karar geçmişi" sub="Merkez operasyon / İşlem kayıtları">
      <Grid cols="1.95fr 1fr" className="grow">
        <Card>
          <Head title="Oturum kayıtları"><Tabs label="Kayıt türü" value={tab} onChange={(v) => setQuery({ f: v === 'tumu' ? null : v })} items={[{ id: 'tumu', label: 'Tümü' }, { id: 'onay', label: 'Onay' }, { id: 'sim', label: 'Simülasyon' }, { id: 'sistem', label: 'Sistem' }]} /></Head>
          <SearchBar label="Kayıt ara" value={q} placeholder="Kayıt numarası veya bileşen" onChange={(v) => setQuery({ q: v || null })} />
          <DataTable rows={rows} rowKey={(v) => v.rec.id} to={(v) => `/gecmis/${v.rec.id}`} empty={<EmptyState title={all.length ? 'Aramaya uyan kayıt yok' : 'Henüz kayıt yok'} icon={Search}>{all.length ? 'Filtreyi veya arama metnini değiştirin.' : 'Onay, müdahale ve simülasyon değişiklikleri yapıldıkça burada listelenir.'}</EmptyState>} cols={[{ h: 'Kayıt', c: (v) => <span style={{ whiteSpace: 'nowrap' }}>{v.rec.id}</span> }, { h: 'Saat', c: (v) => clockText(Date.parse(v.rec.timestamp)) }, { h: 'Kapsam', c: (v) => <span style={{ whiteSpace: 'nowrap' }}>{v.scope}</span> }, { h: 'İşlem', c: (v) => <>{v.label}{v.group !== 'onay' && <small style={{ maxWidth: 210, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{v.summary}</small>}</> }, { h: 'Durum', c: (v) => <Tag t={v.tone}>{v.state}</Tag> }]} />
        </Card>
        <Card>
          <h2>{pend.length ? 'Bekleyen kararlar' : 'Son değişiklikler'}</h2>
          {pend.length ? <Spread>{pend.slice(0, 5).map((i) => <Item key={i.key} icon={i.level === 2 ? Siren : User} tone={LEVELS[i.level].tone} title={i.kind === 'PORTFOLIO' ? 'Ek bütçe talebi' : i.key.replace(':', ' · ')} detail={`${LEVELS[i.level].label} · ${i.detail}`} to={i.kind === 'PORTFOLIO' ? '/onay/ek-butce' : `/onay/${i.component_id}`} right={<Tag t={LEVELS[i.level].tone}>{i.rule_ids.join(', ')}</Tag>} />)}</Spread> : all.length ? <Spread>{all.slice(0, 4).map((v) => <Item key={v.rec.id} icon={recIcon(v)} tone={v.tone} title={`${clockText(Date.parse(v.rec.timestamp))} · ${v.state}`} detail={`${v.scope} · ${v.label}`} to={`/gecmis/${v.rec.id}`} />)}</Spread> : <EmptyState title="Kayıt yok" />}
          <small>Kayıtlar sekme açık kaldıkça saklanır. Sistem kayıtları güncel plana aittir.</small>
          <TextLink to="/analiz/rapor">Raporu aç</TextLink>
        </Card>
      </Grid>
    </Page>
  );
}

export function RecordPage({ id }: { id: string }) {
  const e = useEngine();
  const rec = useRecords(e).find((a) => a.id === id);
  if (!rec) return <Page title="Karar kaydı" sub="Karar geçmişi" backTo="/gecmis"><Card className="grow"><EmptyState title={`${id} kaydı bulunamadı`} icon={FileText}>Kayıtlar sekme kapanınca silinir; sistem kayıtları plan değişince yenilenir.</EmptyState></Card></Page>;
  const v = recordView(rec);
  const cid = rec.target_id.split(':')[0];
  const plan = e.result.components.find((c) => c.component_id === cid)?.candidates.find((p) => p.id === rec.recommended_plan_id);
  const line = plan?.lines.filter((l) => !rec.target_id.includes(':') || l.supplier_id === rec.target_id.split(':')[1]);
  const before = rec.kpi_before ?? {}; const after = rec.kpi_after ?? {};
  const kp = e.result.kpis.filter((k) => before[k.id] !== undefined && after[k.id] !== undefined && Math.abs(before[k.id] - after[k.id]) > 1e-9);
  return (
    <Page title="Karar kaydı" sub={`Karar geçmişi / ${rec.id}`} backTo="/gecmis">
      <Grid cols="1.6fr 1fr" className="grow">
        <Card>
          <Head title={`${v.scope} · ${v.label}`}><Tag t={v.tone}>{v.state}</Tag></Head>
          <div><KV k="İşlem zamanı">{new Date(rec.timestamp).toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short' })}</KV><KV k="Yetkili birim">{rec.actor_role}</KV>{rec.level !== undefined && <KV k="Yetki seviyesi"><LevelTag level={rec.level} /></KV>}{rec.handler && rec.event === 'ESCALATE' && <KV k="Yeni sorumlu">{rec.handler}</KV>}{rec.preset_name && <KV k="Senaryo">{rec.preset_name}</KV>}</div>
          {line && line.length > 0 && <><h3>{rec.event === 'APPROVE' ? 'Onaylanan satır' : 'Önerilen satır'}</h3><LinesTable lines={line} /></>}
          {rec.changes && rec.changes.length > 0 && <><h3>{rec.event === 'POLICY_CHANGE' ? 'Değişen koşullar' : 'Değişen parametreler'}</h3><DataTable dense rows={rec.changes} rowKey={(c) => c.path} cols={[{ h: 'Parametre', c: (c) => c.label }, { h: 'Önceki', c: (c) => c.from }, { h: 'Yeni', c: (c) => c.to }]} /></>}
          {rec.reason && <Hint title={rec.no_response && rec.event !== 'OVERRIDE' ? 'Yanıtsızlık koşulu' : rec.event === 'APPROVE' ? 'İnceleme notu' : rec.event === 'OVERRIDE' ? 'Müdahale gerekçesi' : 'Kural gerekçesi'}>{rec.reason}</Hint>}
          {rec.alternative_summary && <Hint t="n" title="Sıradaki plan">{rec.alternative_summary}</Hint>}
        </Card>
        <Card>
          <h2>Karar zinciri</h2>
          <Spread>
            {rec.rule_ids.map((r) => <Item key={r} icon={r === 'R-06' ? GitFork : r === 'R-05' ? Wallet : User} tone={r === 'R-04' || r === 'R-10' ? 'r' : r === 'R-01' ? 'g' : 'y'} title={`${r} · ${useDecisionStore.getState().rules.rules.find((x) => x.id === r)?.result.label ?? ''}`} detail={r === 'R-08' ? 'Onay istemeyen bildirim kuralı.' : r === 'R-06' ? 'Bölme gerekçesini kaydeden kural.' : 'Yetki seviyesini belirleyen kural.'} />)}
            <Item icon={recIcon(v)} tone={v.tone} title={v.state} detail={`${rec.id} · ${clockText(Date.parse(rec.timestamp))}`} />
          </Spread>
          {kp.length > 0 && <><h3>Gösterge etkisi</h3><div>{kp.map((k) => <KV key={k.id} k={k.name ?? k.id}><span className="sub" style={{ fontWeight: 430 }}>{numAuto(before[k.id], 1)} → </span>{numAuto(after[k.id], 1)} {k.unit}</KV>)}</div></>}
          <TextLink to="/gecmis">Geçmişe dön</TextLink>
        </Card>
      </Grid>
    </Page>
  );
}
