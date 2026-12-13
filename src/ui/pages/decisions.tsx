import { ArrowRight, ArrowUpRight, Check, Coins, FileText, GitFork, Info, ShieldCheck, Siren, SlidersHorizontal, Timer, TriangleAlert, User, Wallet, type LucideIcon } from 'lucide-react';
import { Bar, Big, Button, Card, DataTable, EmptyState, Grid, Head, Hint, IcoBox, Item, KV, LevelTag, Metrics, Spread, Tag, TextLink } from '../components';
import { BarChart } from '../charts/BarChart';
import { DonutChart } from '../charts/DonutChart';
import { Page } from '../layout/AppShell';
import { navigate, useRoute } from '../router';
import { budgetMetrics, ComponentPicker, gapText, LinesTable, PlanTable, ProtectionCard, RowLevel, useEngine, usePickComponent, type Engine } from './shared';
import { authorityPaths, budgetPoints, choiceView, levelGroups, LEVELS, lineChecks, lineKey, planTitle, riskPct, SHARE, suggestedBudget, type Check as LineCheck } from '../../store/views';
import { planSummary } from '../../engine/selectors';
import { days, int, usd } from '../format';
import type { StrategyAlternative } from '../../types/contract';

export function DecisionCenter() {
  const e = useEngine();
  if (e.o.noSupplier) { return <Page title="Karar merkezi" sub="Senaryo 01 / Uygun plan yok"><Metrics items={budgetMetrics(e)} /><Card className="grow center"><IcoBox i={TriangleAlert} t="r" className="xl" /><h1>Uygun plan bulunamadı</h1><p style={{ margin: 0, maxWidth: 520 }}>Bütün tedarikçiler kesintide. Ek bütçe tek başına kapasite açığını gideremez.</p><Tag t="r">R-05 · Koruma mümkün değil</Tag><Button icon={ArrowRight} to="/ag">Tedarik ağını aç</Button></Card></Page>; }
  return (
    <Page title="Karar merkezi" sub="Senaryo 01 / Bütçe içindeki en düşük beklenen toplam yük">
      <Metrics items={budgetMetrics(e)} />
      <Grid cols="1.82fr 1fr" className="grow">
        <Card><Head title="Önerilen tedarik planı"><TextLink to="/karar/siparisler">Tüm siparişler</TextLink></Head><PlanTable e={e} /><div className="between mt-auto"><Button icon={FileText} to="/karar/ozet">Karar özeti</Button><TextLink to={`/karar/${e.rows.find((r) => r.lines.length)?.id ?? e.rows[0].id}/alternatifler`}>Alternatifleri karşılaştır</TextLink></div></Card>
        <ProtectionCard e={e} />
      </Grid>
    </Page>
  );
}

export function OrderPlan() {
  const e = useEngine();
  const lines = e.rows.flatMap((r) => r.lines);
  const split = e.rows.find((r) => r.split);
  const none = e.o.uncovered.filter((c) => c.chosen.lines.length === 0);
  const left = e.rows.filter((r) => r.noOrder && r.noOrder.kind !== 'NOT_NEEDED' && !none.some((c) => c.component_id === r.id));
  return (
    <Page title="Önerilen sipariş planı" sub="Karar merkezi / Plan 01" backTo="/karar">
      <Card className="grow">
        <Head title={`${lines.length} sipariş satırı`}>{split && <TextLink to={`/karar/${split.id}/bolunmus`}>Bölünmüş siparişi aç</TextLink>}</Head>
        <DataTable rows={lines} rowKey={lineKey} to={(l) => `/karar/${l.component_id}/gerekce?satir=${l.supplier_id}`} empty={<EmptyState title="Sipariş önerilmiyor" icon={Wallet}>Bütçe veya kapasite hiçbir siparişe izin vermiyor.</EmptyState>} cols={[
          { h: 'Bileşen', c: (l) => l.component_id }, { h: 'Tedarikçi', c: (l) => l.supplier_id }, { h: 'Adet', c: (l) => int(l.qty) }, { h: 'Teslim', c: (l) => days(l.lead_time_days) }, { h: 'Tutar', c: (l) => usd(l.cost_usd) },
          { h: 'Yetki', c: (l) => <LevelTag level={e.result.authority.line_levels[lineKey(l)] ?? 0} /> }]} />
        <div className="between"><h3>Toplam sipariş tutarı</h3><h2>{usd(e.o.total)}</h2></div><div className="rule" />
        {none.length > 0 ? <Hint t="r" title={`${none.map((c) => c.component_id).join(', ')} için sipariş oluşturulmadı.`}>Beklenen stoksuz süre {days(none[0].chosen.expected_stockout_days, 1)}. R-04 gereği Kriz Masası incelemesi gerekli.</Hint> : left.length === 0 && <Hint title="Bütün kritik bileşenler planda">Kritik bileşenlerin tamamı için sipariş öneriliyor.</Hint>}
        {left.length > 0 && <Hint t="y" title={`${left.map((r) => r.id).join(', ')}: ${left[0].noOrder!.label.toLocaleLowerCase('tr')}, sipariş yok.`}>Beklenen stoksuz süre {left.map((r) => days(e.result.components.find((c) => c.component_id === r.id)!.chosen.expected_stockout_days, 1)).join(', ')}. {left.some((r) => r.rules.includes('R-08')) ? 'R-08 gereği yöneticiye bildirildi; onay istenmez.' : 'Kritik önemde olmayan bileşen onaya düşmez, stok sayfasından izlenir.'}</Hint>}
        <div className="between mt-auto">{lines[0] ? <TextLink to={`/karar/${lines[0].component_id}/gerekce`}>Gerekçeyi incele</TextLink> : <span />}<Button icon={ArrowRight} to="/onay">Onay merkezine git</Button></div>
      </Card>
    </Page>
  );
}

const STRAT: Record<StrategyAlternative['strategy'], { icon: LucideIcon; text: string }> = { FAST: { icon: Timer, text: 'En kısa teslim süresi.' }, ECONOMIC: { icon: Coins, text: 'En düşük sipariş maliyeti.' }, SAFE: { icon: ShieldCheck, text: 'En düşük gecikme olasılığı.' } };
const NAME: Record<StrategyAlternative['strategy'], string> = { FAST: 'Hızlı', ECONOMIC: 'Ekonomik', SAFE: 'Güvenli' };

export function Alternatives({ id }: { id: string }) {
  const e = useEngine();
  const { cid, cr } = usePickComponent(e, id);
  const alts = cr.alternatives ?? [];
  const qty = cr.chosen.lines.reduce((a, l) => a + l.qty, 0) || cr.need_bridge;
  const groups = new Map<string, string[]>();
  alts.forEach((a) => { if (a.plan) { const k = planSummary(a.plan); groups.set(k, [...(groups.get(k) ?? []), NAME[a.strategy]]); } });
  const twin = [...groups.entries()].find(([, v]) => v.length > 1);
  const c = choiceView(e.result, cid);
  return (
    <Page title="Alternatif planlar" sub={`Karar merkezi / ${cid} · ${int(qty)} adet`} backTo="/karar">
      <ComponentPicker e={e} value={cid} to={(x) => { window.location.replace(`#/karar/${x}/alternatifler`); }} />
      <div className="rl-grid g3 grow">
        {alts.map((a) => {
          const p = a.plan; const S = STRAT[a.strategy];
          return (
            <Card key={a.strategy} dark={a.same_as_chosen}>
              <div className="between"><IcoBox i={S.icon} t="g" /><Tag t={a.same_as_chosen ? 'g' : 'n'}>{a.same_as_chosen ? 'Seçili' : 'Alternatif'}</Tag></div>
              <div><h1>{NAME[a.strategy]}</h1><p>{S.text}</p></div>
              {p ? (
                <>
                  <Big label={p.lines.map((l) => `${l.supplier_id} × ${int(l.qty)}`).join(' + ')} value={usd(p.cost_usd)} />
                  <Spread><KV k="Son teslim">{days(Math.max(...p.lines.map((l) => l.lead_time_days)))}</KV><KV k="En yüksek risk">{riskPct(p.max_route_risk)}</KV><KV k="Beklenen stoksuz süre">{days(p.expected_stockout_days, 1)}</KV><KV k="Yetki">{LEVELS[Math.max(a.component_level, 0, ...Object.values(a.line_levels))].label}</KV></Spread>
                  <Button alt icon={ArrowUpRight} to={a.same_as_chosen ? `/karar/${cid}/gerekce` : '/simulasyon'}>{a.same_as_chosen ? 'Gerekçeyi aç' : 'Simüle et'}</Button>
                </>
              ) : <EmptyState title="Uygulanamıyor">Aktif kapasite bu strateji için yeterli değil.</EmptyState>}
            </Card>
          );
        })}
      </div>
      <Hint title={twin ? `${twin[1].join(' ve ')} stratejileri aynı planı öneriyor.` : cr.chosen.lines.length === 0 ? 'Bu bileşen için sipariş önerilmiyor.' : 'Stratejiler farklı planlar öneriyor.'}>{c.reasons[0] ?? (c.delta !== null ? `Seçilen plan, ikinci en iyi plandan (${planSummary(c.other)}) toplam yükte ${usd(c.delta)} daha düşük.` : 'Bütçe içinde başka uygulanabilir plan yok.')}</Hint>
    </Page>
  );
}

const CHECK_ICON: Record<LineCheck['icon'], LucideIcon> = { time: Timer, risk: ShieldCheck, price: Coins, cost: Check };
export const Checks = ({ e, line }: { e: Engine; line: Parameters<typeof lineChecks>[1] }) => <Spread>{lineChecks(e.result, line).map((c) => <Item key={c.key} icon={c.ok ? CHECK_ICON[c.icon] : TriangleAlert} tone={c.ok ? 'g' : 'y'} title={c.title} detail={c.detail} />)}</Spread>;

export function Rationale({ id }: { id: string }) {
  const e = useEngine();
  const { cid, cr, row } = usePickComponent(e, id);
  const { query } = useRoute();
  const c = choiceView(e.result, cid);
  const line = row.lines.find((l) => l.supplier_id === query.get('satir')) ?? row.lines[0];
  const path = authorityPaths(e.result).find((p) => p.target === (line ? lineKey(line) : cid))!;
  const lim = e.data.governance_rules.auto_approve_budget_limit;
  if (!line) {
    return (
      <Page title="Kararın gerekçesi" sub={`Karar merkezi / ${cid}`} backTo="/karar">
        <Card className="grow center"><IcoBox i={Info} t={row.level > 0 ? LEVELS[row.level].tone : row.noOrder?.tone ?? 'n'} className="xl" /><h1>{cid}: {row.noOrder?.title.replace(/\.$/, '')}</h1><p style={{ margin: 0, maxWidth: 560, fontSize: 16 }}>{c.reasons[0] ?? 'Bütçe içindeki en düşük toplam yük, bu bileşene sipariş ayırmadan elde ediliyor.'} Beklenen stoksuz süre {days(cr.chosen.expected_stockout_days, 1)}.</p>{row.rules.includes('R-08') ? <Tag t="y">R-08 · Yöneticiye bildirim</Tag> : <RowLevel r={row} />}<div className="row"><Button icon={ArrowRight} to={`/karar/${cid}/alternatifler`}>Alternatif planlar</Button><Button alt to={`/stok/${cid}`}>Bileşen detayı</Button></div></Card>
      </Page>
    );
  }
  return (
    <Page title="Kararın gerekçesi" sub={`Karar merkezi / ${cid}`} backTo="/karar">
      <Grid cols="1.54fr 1fr" className="grow">
        <Card>
          <Head title={`Neden ${line.supplier_id} seçildi?`}><Tag t={LEVELS[path.final].tone}>{path.raisedBy ?? path.rule} · {LEVELS[path.final].label}</Tag></Head>
          {row.split && <div className="tabs" role="tablist" aria-label="Sipariş satırı">{row.lines.map((l) => <button key={l.supplier_id} type="button" role="tab" aria-selected={l === line} onClick={() => navigate(`/karar/${cid}/gerekce?satir=${l.supplier_id}`, true)}>{l.supplier_id}</button>)}</div>}
          <h2>{int(line.qty)} adet · {usd(line.cost_usd)}</h2>
          <Checks e={e} line={line} />
          <Hint t={LEVELS[path.final].tone} title="Yetki sonucu">{path.hits.find((h) => h.rule_id === (path.raisedBy ?? path.rule))?.explanation ?? `${path.rule} uygulandı.`}</Hint>
        </Card>
        <Card>
          <h2>İkinci en iyi planla karşılaştırma</h2>
          {c.other ? <><p style={{ margin: 0 }}>{planTitle(c.other)} · {planSummary(c.other, false)}. Toplam yükte {usd(c.delta)} daha pahalı.</p><DataTable rows={c.rows} rowKey={(r) => r.label} cols={[{ h: 'Ölçüt', c: (r) => r.label }, { h: 'Seçilen', c: (r) => r.a }, { h: 'İkinci', c: (r) => r.b }, { h: 'Fark', c: (r) => r.diff }]} dense /></> : <EmptyState title="Başka plan yok">Bütçe içinde başka uygulanabilir plan bulunmuyor.</EmptyState>}
          {c.reasons.map((r) => <Hint key={r} sm t="n" title="Bağlayıcı kısıt">{r}</Hint>)}
          <div className="spacer" />
          <Hint t="y" title="Limit değişirse">{line.cost_usd > lim ? `Otonomi limiti ${usd(line.cost_usd)} ve üzerine çıkarsa tutar koşulu sağlanır.` : `Otonomi limiti ${usd(line.cost_usd)} altına inerse karar Yönetici seviyesine geçer.`}</Hint>
          <Button icon={SlidersHorizontal} to="/simulasyon/karsilastirma?b=TEST-1C">Limit testini aç</Button>
          <TextLink to={`/onay/agac?satir=${encodeURIComponent(path.target)}`}>Kuralları incele</TextLink>
        </Card>
      </Grid>
    </Page>
  );
}

export function SplitOrder({ id }: { id: string }) {
  const e = useEngine();
  const { cid, row } = usePickComponent(e, id);
  const n = row.lines.length;
  const hit = e.result.authority.hits.find((h) => h.rule_id === 'R-06' && h.target_id.startsWith(`${cid}:`));
  if (n < 2) return <Page title="Bölünmüş sipariş" sub={`Karar merkezi / ${cid}`} backTo="/karar"><Card className="grow center"><IcoBox i={GitFork} t="n" className="xl" /><h1>Bu sipariş bölünmedi</h1><p style={{ margin: 0 }}>Güncel planda {cid} için {n === 0 ? 'sipariş önerilmiyor' : `tek kaynak kullanılıyor: ${row.source}`}.</p><Button icon={ArrowRight} to="/karar/siparisler">Sipariş planına dön</Button></Card></Page>;
  return (
    <Page title="Bölünmüş sipariş" sub={`Karar merkezi / ${cid} · ${int(row.qty)} adet`} backTo="/karar">
      <Grid cols="1.64fr 1fr" className="grow">
        <Card>
          <Head title="Sipariş dağılımı"><Tag t="y">R-06 · {row.lines.some((l) => l.split_reason === 'LEAD_TIME') ? 'Teslim süresi' : 'Kapasite'}</Tag></Head>
          <LinesTable lines={row.lines} e={e} level />
          <div className="between"><h3>Toplam · {int(row.qty)} adet</h3><h2>{usd(row.cost)}</h2></div><div className="rule" />
          <h3>Tedarikçi payı</h3><Spread>{row.lines.map((l, i) => <Bar key={l.supplier_id} label={l.supplier_id} value={`${int(l.qty)} adet`} width={(100 * l.qty) / row.qty} color={SHARE[i]} />)}</Spread>
        </Card>
        <Card>
          <h2>Neden {n} tedarikçi?</h2><p style={{ margin: 0 }}>{hit?.explanation ?? `Tek kaynağın kapasitesi ${int(row.qty)} adedi karşılamıyor. Miktar, kullanılabilir kapasiteye göre ${n} siparişe ayrıldı.`}</p>
          <DonutChart size={190} center={int(row.qty)} caption="adet" slices={row.lines.map((l, i) => ({ label: l.supplier_id, value: l.qty, color: SHARE[i], text: int(l.qty) }))} />
          <Hint t={LEVELS[row.level].tone} title={`${LEVELS[row.level].label} incelemesi`}>Bölme gerekçesi R-06 kapsamında kayda alınır.</Hint>
          <Button icon={ArrowRight} to={`/onay/${cid}`}>İncelemeye git</Button>
        </Card>
      </Grid>
    </Page>
  );
}

export function BudgetShortfall() {
  const e = useEngine();
  const { o } = e;
  const test = suggestedBudget(budgetPoints(e.result));
  const lim = e.result.authority.effective_params?.critical_max_expected_stockout_days;
  return (
    <Page title="Bütçe yetersizliği" sub="Karar merkezi / Kritik koruma koşulu" backTo="/karar">
      <Grid cols="1.65fr 1fr" className="grow">
        <Card>
          <Head title="Koruma bütçesi"><Tag t={o.gap === 0 ? 'g' : 'r'}>{o.gap === 0 ? 'Sağlandı' : 'R-05'}</Tag></Head>
          <Big label="Gerekli ek bütçe" value={gapText(o.gap)} />
          <BarChart label="Bütçe karşılaştırması" fmt={usd} refs={[{ value: o.budget, label: `Acil bütçe ${usd(o.budget)}`, color: '#c46a58' }]} rows={[
            { id: 'plan', label: 'Mevcut plan', v: o.total, color: '#396450' }, ...(o.protection !== null ? [{ id: 'prot', label: 'Asgari koruma', v: o.protection, color: '#9396c1' }] : []), ...(test && test.budget > o.budget ? [{ id: 'test', label: 'Test bütçesi', v: test.budget, color: '#9ebcab' }] : []),
          ].map((x) => ({ id: x.id, label: x.label, text: usd(x.v), parts: [{ label: x.label, value: x.v, color: x.color }] }))} />
          <Hint title="Koruma koşulu">Her kritik bileşende beklenen stoksuz süre {days(lim)} altında kalmalı.</Hint>
          <TextLink to="/simulasyon/butce">Bütçe eğrisini aç</TextLink>
        </Card>
        <ProtectionCard e={e} />
      </Grid>
    </Page>
  );
}

export function DecisionSummary() {
  const e = useEngine();
  const G = [Check, User, Siren, Info];
  return (
    <Page title="Karar özeti" sub="Plan 01 / Onay öncesi değerlendirme" backTo="/karar">
      <Metrics items={budgetMetrics(e)} />
      <Grid cols="1.65fr 1fr" className="grow">
        <Card><h2>Plan özeti</h2><PlanTable e={e} dense /><div className="spacer" /><Hint title={`Beklenen toplam yük · ${usd(e.o.objective)}`}>{usd(e.o.total)} sipariş maliyeti ve {usd(e.o.penalty)} beklenen ceza.</Hint><TextLink to="/karar/siparisler">Sipariş satırları</TextLink></Card>
        <Card><h2>Yetki dağılımı</h2><Spread>{levelGroups(e.rows).map((g, i) => <Item key={g.label} icon={G[i]} tone={g.tone} title={g.label} detail={g.ids.join(', ') || 'Bileşen yok'} right={<b>{g.ids.length}</b>} />)}</Spread><Button icon={ArrowRight} to="/onay">Onay merkezine git</Button><TextLink to="/analiz/rapor">Yönetici raporunu aç</TextLink></Card>
      </Grid>
    </Page>
  );
}
