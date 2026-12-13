import { useMemo, useState } from 'react';
import { ArrowRight, ArrowUpRight, Check, CheckCheck, Circle, CircleCheck, ClipboardCheck, Eye, FileText, GitBranch, GitFork, Pencil, Plus, RotateCcw, Send, Siren, SlidersHorizontal, TriangleAlert, UserRound, UserX, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { Big, Button, Card, DataTable, EmptyState, Grid, Head, Hint, Ico, IcoBox, Item, KV, LevelTag, Metrics, Modal, ModalHead, Select, Spread, Tabs, Tag, TextArea, TextLink, TextField } from '../components';
import { AuthorityMap, LEVEL_COLOR } from '../charts/AuthorityMap';
import { AuthorityTree } from '../charts/AuthorityTree';
import { StockProjectionChart } from '../charts/StockProjectionChart';
import { Page } from '../layout/AppShell';
import { decisionQueue } from '../../engine/selectors';
import { Link, navigate, setQuery, useRoute } from '../router';
import { Checks } from './decisions';
import { DemoNote, gapText, LinesTable, LoadChart, RowLevel, RuleInfo, StateTag, useEngine, usePickComponent, type Engine } from './shared';
import { authorityMap, authorityPaths, budgetOptions, budgetPoints, levelGroups, LEVELS, lineKey, stockSeries, suggestedBudget, undecided, type PlanRow } from '../../store/views';
import { useDecisionStore } from '../../store/useDecisionStore';
import { ROLE_LEVEL, useUiStore } from '../../store/useUiStore';
import { noResponseCases, NO_RESPONSE_LABEL } from '../../engine/noResponse';
import { NoResponseModal, RevertModal } from './noResponse';
import { days, int, usd } from '../format';

const reviewLink = (r: PlanRow) => (undecided(r) ? `/stok/${r.id}` : r.level === 0 ? `/onay/otonom?c=${r.id}` : r.level === 2 && r.lines.length === 0 ? `/onay/kriz/${r.id}` : `/onay/${r.id}`);

export function ApprovalCenter() {
  const e = useEngine();
  const { query } = useRoute();
  const f = query.get('f') === 'bekleyen' ? 'bekleyen' : 'tumu';
  const g = levelGroups(e.rows);
  const map = useMemo(() => authorityMap(e.result), [e.result]);
  const rows = [...e.rows].sort((a, b) => b.level - a.level || b.cost - a.cost).filter((r) => f === 'tumu' || r.pending);
  return (
    <Page title="Onay merkezi" sub="Plan 01 / Bileşen bazında yetki dağılımı">
      <Metrics items={[
        { icon: Check, tone: 'g', label: 'Otonom', value: int(g[0].ids.length), note: 'Bileşen', to: '/onay/otonom' }, { icon: UserRound, tone: 'y', label: 'Yönetici', value: int(g[1].ids.length), note: 'Bileşen' },
        { icon: Siren, tone: 'r', label: 'Kriz Masası', value: int(g[2].ids.length), note: 'Bileşen' }, { icon: Wallet, dark: true, label: 'Ek bütçe talebi', value: e.o.gap === 0 ? 'Yok' : gapText(e.o.gap), note: 'R-05', to: '/onay/ek-butce' },
      ]} />
      <Card className="grow">
        <Head title="Karar kuyruğu"><div className="row"><Tabs label="Kuyruk" value={f} onChange={(v) => setQuery({ f: v === 'bekleyen' ? v : null })} items={[{ id: 'tumu', label: 'Tümü' }, { id: 'bekleyen', label: `Bekleyenler · ${e.rows.filter((r) => r.pending).length}` }]} /><Button alt icon={GitBranch} to="/onay/agac">Yetki ağacı</Button><Button alt icon={UserX} onClick={() => setQuery({ m: 'yanit' })}>Yanıt gelmezse</Button></div></Head>
        <DataTable rows={rows} rowKey={(r) => r.id} to={reviewLink} empty={<EmptyState title="Bekleyen karar yok" icon={CheckCheck}>Bütün kararlar işlendi.</EmptyState>} cols={[
          { h: 'Bileşen', c: (r) => r.id }, { h: 'Yetki', c: (r) => <RowLevel r={r} /> }, { h: 'Kural', c: (r) => r.rules.join(', ') || '-' }, { h: 'Tutar', c: (r) => (r.lines.length ? usd(r.cost) : 'Sipariş yok') }, { h: 'Durum', c: (r) => <StateTag r={r} /> },
          { h: 'İşlem', c: (r) => <Link to={reviewLink(r)} className="link" onClick={(x) => x.stopPropagation()}>{r.pending ? 'İncele' : 'Detay'}<Ico i={ArrowUpRight} s={16} /></Link> }]} />
        <div className="between mt-auto"><TextLink to="/onay/otonom">Otonom işlemler</TextLink>{e.o.gap !== 0 && <Button icon={Wallet} to="/onay/ek-butce">Ek bütçe talebine git</Button>}</div>
      </Card>
      <Card>
        <Head title="Siparişler yetki sınırlarının neresinde?"><div className="legend">{LEVELS.map((l, i) => <span key={l.label}><i style={{ background: LEVEL_COLOR[i] }} />{l.label}</span>)}</div></Head>
        <AuthorityMap {...map} />
        <small>Yatay: sipariş tutarı (bin $) · Dikey: rota riski · Zemin kural sınırlarını, nokta rengi kararın yetkisini gösterir. Fiyat sapması veya bileşen kuralı yetkiyi ayrıca yükseltebilir.</small>
      </Card>
      {query.get('m') === 'yanit' && <NoResponseModal e={e} onClose={() => setQuery({ m: null })} />}
    </Page>
  );
}

/** Rol kapsamı ve bağlantı denetimi: onay düğmeleri neden kapalı? */
function useCanDecide(level: number): { ok: boolean; why: string | null } {
  const role = useUiStore((s) => s.profile.role);
  const online = useUiStore((s) => s.online);
  if (!online) return { ok: false, why: 'Bağlantı yok. Onay işlemleri durduruldu.' };
  if (ROLE_LEVEL[role] < level) return { ok: false, why: `${role} rolü ${LEVELS[level].label} seviyesindeki kararı onaylayamaz. Kullanıcı menüsünden demo rolünü değiştirebilirsiniz.` };
  return { ok: true, why: null };
}

export function Autonomous() {
  const e = useEngine();
  const { query } = useRoute();
  const g = e.data.governance_rules;
  const lines = e.rows.flatMap((r) => r.lines).filter((l) => (e.result.authority.line_levels[lineKey(l)] ?? 0) === 0);
  const sel = lines.find((l) => lineKey(l) === query.get('satir')) ?? lines.find((l) => l.component_id === query.get('c')) ?? lines[0];
  const [undo, setUndo] = useState(false);
  const rec = sel && e.rows.flatMap((r) => r.items).find((i) => i.key === lineKey(sel))?.record;
  if (!sel) return <Page title="Otonom kararlar" sub="Onay merkezi / R-01 ile eşleşen satırlar" backTo="/onay"><Card className="grow"><EmptyState title="Otonom işleme uygun satır yok" icon={ClipboardCheck}>Güncel limitlerle bütün satırlar insan onayına gidiyor.</EmptyState></Card></Page>;
  const total = lines.reduce((a, l) => a + l.cost_usd, 0);
  return (
    <Page title="Otonom kararlar" sub="Onay merkezi / R-01 ile eşleşen satırlar" backTo="/onay">
      <Grid cols="1.58fr 1fr" className="grow">
        <Card>
          <Head title="Otonom işleme uygun"><Tag t="g">{lines.length} satır</Tag></Head>
          <Big label="Toplam tutar" value={usd(total)} />
          <DataTable rows={lines} rowKey={lineKey} selected={lineKey(sel)} to={(l) => `/onay/otonom?satir=${encodeURIComponent(lineKey(l))}`} cols={[{ h: 'Bileşen', c: (l) => l.component_id }, { h: 'Kaynak', c: (l) => l.supplier_id }, { h: 'Adet', c: (l) => int(l.qty) }, { h: 'Tutar', c: (l) => usd(l.cost_usd) }]} />
          <div className="rule" /><h3>Kontrol sonuçları</h3>
          <Spread><Item icon={Check} tone="g" title="Tutar sınırı sağlandı" detail={`Her satır ${usd(g.auto_approve_budget_limit)} limitinin içinde.`} /><Item icon={Check} tone="g" title="Risk sınırı sağlandı" detail={`Gecikme olasılıkları en fazla %${int(g.max_acceptable_risk_for_auto * 100)}.`} /><Item icon={Check} tone="g" title="Fiyat sapması uygun" detail={`Referans birim fiyattan sapma en fazla %${int(g.max_budget_overrun_percent_for_auto)}.`} /></Spread>
        </Card>
        <Card>
          <Head title={`${sel.component_id} · R-01`}>{rec ? <Tag t="v">Geri alındı</Tag> : <Tag t="g">Uygun</Tag>}</Head>
          <Checks e={e} line={sel} />
          {rec ? <Hint t="v" title={`Kayıt ${rec.id}`}>{rec.reason}</Hint> : <Hint sm t="n" title="Geri alınabilir">Plan değişmediği sürece gerekçe yazarak geri alabilirsiniz.</Hint>}
          <Button icon={ArrowRight} to={`/karar/${sel.component_id}/gerekce?satir=${sel.supplier_id}`}>Gerekçeyi incele</Button>
          {!rec && <TextLink icon={RotateCcw} onClick={() => setUndo(true)}>Otonom işlemi geri al</TextLink>}
        </Card>
      </Grid>
      {undo && <RevertModal keys={[lineKey(sel)]} title="Otonom işlemi geri al" summary={`${sel.component_id} · ${sel.supplier_id}, ${int(sel.qty)} adet, ${usd(sel.cost_usd)}`} onClose={() => setUndo(false)} />}
    </Page>
  );
}

const ACTIONS = ['Yeniden değerlendirme', 'Miktar değişikliği', 'Tedarikçi değişikliği', 'Siparişin durdurulması'];
const REASONS = ['Tedarikçi kapasitesi güncellendi', 'Fiyat pazarlığı gerekli', 'Teslim süresi teyit edilemedi', 'Operasyon önceliği değişti'];

export function Review({ id }: { id: string }) {
  const e = useEngine();
  const { cid, row, cr } = usePickComponent(e, id);
  const { query } = useRoute();
  const decide = useDecisionStore((s) => s.decide);
  const policy = useUiStore((s) => s.noResponse);
  const esc = row.items[0]?.escalation ?? null;
  // Kriz Masası'na çıkarılan karar artık o seviyenin yetkisini ister
  const can = useCanDecide(Math.max(row.level, esc?.level ?? 0));
  const nr = noResponseCases(e.result, e.audit, policy).find((c) => c.key === cid);
  const sys = row.items.filter((i) => i.record?.no_response === 'APPLY' && i.record.event === 'APPROVE');
  const [undo, setUndo] = useState(false);
  const [note, setNote] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const m = query.get('m');
  const open = row.items.filter((i) => i.level > 0 && !i.record);
  const recs = row.items.map((i) => i.record).filter((x) => !!x);
  const n = row.lines.length;
  const close = () => setQuery({ m: null });
  const approve = () => {
    for (const i of open) { const r = decide('APPROVE', i.key, note); if (!r.ok) { setErr(r.message ?? 'İşlem yapılamadı'); return; } }
    setQuery({ m: 'sonuc' });
  };
  return (
    <Page title={`${LEVELS[row.level].label} onayı`} sub={`Onay merkezi / ${cid}`} backTo="/onay">
      <Grid cols="1.65fr 1fr" className="grow">
        <Card>
          <Head title={`${cid} · ${n ? `${int(row.qty)} adet` : 'sipariş yok'}`}><LevelTag level={row.level} /></Head>
          <LinesTable lines={row.lines} />
          <div className="between"><h3>Sipariş toplamı</h3><h2>{usd(row.cost)}</h2></div><div className="rule" />
          <RuleInfo e={e} r={row} />
          {row.split ? <TextLink to={`/karar/${cid}/bolunmus`}>Dağılımı incele</TextLink> : <TextLink to={`/karar/${cid}/gerekce`}>Gerekçeyi incele</TextLink>}
        </Card>
        <Card>
          {open.length > 0 ? (
            <>
              <div><h2>Kararınızı kaydedin</h2><p>{n > 1 ? `${n} satır birlikte değerlendirilecek.` : n === 1 ? 'Tek satırlık sipariş değerlendirilecek.' : 'Siparişsiz kalma kararı değerlendirilecek.'}</p></div>
              <TextArea label="İnceleme notu" value={note} onChange={setNote} placeholder="İsteğe bağlı not" />
              {esc && <Hint t="v" icon={UserX} title={`Yanıt gelmedi · sorumlu: ${esc.handler}`}>{esc.reason}</Hint>}
              <Hint t="y" title="Onay bekliyor">Beklenen stoksuz süre {days(cr.chosen.expected_stockout_days, 1)}. Onay, karar geçmişine işlenir.</Hint>
              {nr && !esc && <Hint sm t="n" icon={UserX} title={`Yanıt gelmezse: ${NO_RESPONSE_LABEL[nr.action]}`}>{nr.reason}</Hint>}
              <DemoNote />
              <div className="spacer" />
              {!can.ok && <Hint t="r" sm icon={TriangleAlert} title="Onaylayamazsınız">{can.why}</Hint>}
              {err && <span className="err-msg" role="alert">{err}</span>}
              <Button full icon={Check} disabled={!can.ok} onClick={approve}>Planı onayla</Button>
              <Button full alt icon={Pencil} disabled={!can.ok} onClick={() => setQuery({ m: 'mudahale' })}>Değişiklik iste</Button>
            </>
          ) : (
            <>
              <Head title="Karar kaydı"><StateTag r={row} /></Head>
              {recs.length === 0 ? <EmptyState title="Onay gerekmiyor" icon={CheckCheck}>Bu bileşenin bütün satırları otonom sınırlar içinde.</EmptyState> : <Spread>{recs.map((r) => <Item key={r!.id} icon={r!.event === 'APPROVE' ? Check : Pencil} tone={r!.event === 'APPROVE' ? 'g' : 'y'} title={r!.id} detail={r!.reason ?? r!.target_id.replace(':', ' · ')} to={`/gecmis/${r!.id}`} right={<Ico i={ArrowUpRight} s={18} />} />)}</Spread>}
            </>
          )}
          {sys.length > 0 && <><Hint t="v" icon={UserX} title="Sistem uyguladı">Yönetici bu kararı sonradan geri alabilir.</Hint><Button alt icon={RotateCcw} disabled={!can.ok} onClick={() => setUndo(true)}>Kararı geri al</Button></>}
          <TextLink to="/onay">Kuyruğa dön</TextLink>
        </Card>
      </Grid>
      {undo && <RevertModal keys={sys.map((i) => i.key)} title="Kararı geri al" summary={`${cid} · ${int(row.qty)} adet, ${usd(row.cost)}`} onClose={() => setUndo(false)} />}
      {m === 'mudahale' && open.length > 0 && <OverrideModal cid={cid} keys={open.map((i) => i.key)} onClose={close} />}
      {m === 'sonuc' && recs.length > 0 && <ResultModal e={e} row={row} ids={recs.map((r) => r!.id)} approved={recs.every((r) => r!.event === 'APPROVE')} onClose={close} />}
    </Page>
  );
}

function OverrideModal({ cid, keys, onClose }: { cid: string; keys: string[]; onClose: () => void }) {
  const decide = useDecisionStore((s) => s.decide);
  const [a, setA] = useState(ACTIONS[0]);
  const [r, setR] = useState(REASONS[0]);
  const [t, setT] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const send = () => {
    if (!t.trim()) { setErr('Açıklama zorunlu.'); return; }
    for (const k of keys) { const x = decide('REJECT', k, `${a} · ${r}: ${t.trim()}`); if (!x.ok) { setErr(x.message ?? 'İşlem yapılamadı'); return; } }
    setQuery({ m: 'sonuc' });
  };
  return (
    <Modal label="Manuel müdahale" onClose={onClose}>
      <ModalHead title="Manuel müdahale" onClose={onClose} /><p style={{ margin: 0 }}>{cid} · Sistem önerisinde değişiklik isteyin.</p>
      <Select label="İşlem" value={a} onChange={setA} options={ACTIONS.map((v) => ({ value: v, label: v }))} /><Select label="Değişiklik nedeni" value={r} onChange={setR} options={REASONS.map((v) => ({ value: v, label: v }))} />
      <TextArea label="Zorunlu açıklama" value={t} error={err} onChange={(v) => { setT(v); setErr(null); }} placeholder="Örn. SUP-02 kapasitesini teyit edip miktarları yeniden hesaplayın." />
      <Hint t="y" title="Kayıt oluşturulacak">İlk öneri ve müdahale gerekçesi birlikte saklanır. Önerilen plan kendiliğinden değişmez.</Hint>
      <div className="between"><Button alt onClick={onClose}>İptal</Button><Button icon={Send} onClick={send}>İncelemeye gönder</Button></div>
    </Modal>
  );
}

function ResultModal({ row, ids, approved, onClose }: { e: Engine; row: PlanRow; ids: string[]; approved: boolean; onClose: () => void }) {
  return (
    <Modal label="İşlem sonucu" onClose={onClose}>
      <div className="col center" style={{ gap: 14 }}><IcoBox i={approved ? CheckCheck : Pencil} t={approved ? 'g' : 'y'} /><h1>{approved ? 'Plan onaylandı' : 'Değişiklik istendi'}</h1><p style={{ margin: 0 }}>{row.id} için {row.lines.length || 1} {row.lines.length ? 'sipariş satırı' : 'karar'} {LEVELS[row.level].label} seviyesinde {approved ? 'onaylandı' : 'incelemeye alındı'}. Demo: dış sisteme sipariş gönderilmedi.</p></div>
      <div><KV k="Karar kaydı">{ids.join(', ')}</KV><KV k="Toplam">{usd(row.cost)}</KV><KV k="Yetki">{LEVELS[row.level].label}</KV></div>
      <div className="between"><TextLink to="/onay">Kuyruğa dön</TextLink><Button icon={FileText} to={`/gecmis/${ids[ids.length - 1]}`}>Kaydı görüntüle</Button></div>
    </Modal>
  );
}

export function CrisisDesk({ id }: { id: string }) {
  const e = useEngine();
  const { cid, cr, row } = usePickComponent(e, id);
  const test = suggestedBudget(budgetPoints(e.result));
  const setParam = useDecisionStore((s) => s.setParam);
  const series = useMemo(() => stockSeries(e.result, e.eff, [cid], e.o.horizon), [e, cid]);
  const hit = e.result.authority.hits.find((h) => h.target_id === cid && h.level !== undefined);
  return (
    <Page title="Kriz Masası" sub="Onay merkezi / Kritik inceleme" backTo="/onay">
      <Grid cols="1.6fr 1fr" className="grow">
        <Card>
          <Head title={`${cid} · Stok durumu`}><Tag t={hit ? LEVELS[hit.level!].tone : 'g'}>{hit?.rule_id ?? 'Kural tetiklenmedi'}</Tag></Head>
          <Big label="Beklenen stoksuz süre" value={days(cr.chosen.expected_stockout_days, 1)} />
          <StockProjectionChart series={series} horizon={e.o.horizon} height={190} zone /><small>Stok (adet) · Planlama dönemi (gün)</small>
          {hit ? <Hint t="r" title="Bileşen kuralı devrede">{hit.explanation}</Hint> : <Hint title="Kriz Masası kararı gerekmiyor">Güncel planda bu bileşen koruma sınırının içinde.</Hint>}
        </Card>
        <Card>
          <Head title="Çözüm seçenekleri"><StateTag r={row} /></Head>
          <Spread>
            <Item icon={Wallet} tone="g" title="Ek bütçe talep et" detail={e.o.gap === null ? 'Kapasite de yetersiz; bütçe tek başına çözmüyor.' : e.o.gap === 0 ? 'Koruma zaten bütçe içinde.' : `${usd(e.o.gap)} ile koruma eşiğine ulaşın.`} to="/onay/ek-butce" right={<Ico i={ArrowUpRight} s={19} />} />
            {test && test.budget !== e.o.budget && <Item icon={SlidersHorizontal} tone="v" title="Simülasyonda dene" detail={`${usd(test.budget)} bütçe testini uygulayın.`} onClick={() => { setParam('governance_rules.total_emergency_budget_usd', test.budget); navigate('/simulasyon'); }} right={<Ico i={ArrowUpRight} s={19} />} />}
            <Item icon={GitBranch} tone="y" title="Yetkiyi incele" detail={`${row.rules.join(', ') || 'Kural'} gerekçelerini görüntüleyin.`} to={`/onay/agac?satir=${encodeURIComponent(row.lines[0] ? lineKey(row.lines[0]) : cid)}`} right={<Ico i={ArrowUpRight} s={19} />} />
            <Item icon={ClipboardCheck} tone="n" title={row.pending ? 'Kararı kaydet' : 'Karar kaydını gör'} detail="Mevcut planla devam etme kararını işleyin." to={`/onay/${cid}`} right={<Ico i={ArrowUpRight} s={19} />} />
          </Spread>
          <Button icon={Plus} to="/onay/ek-butce">Ek bütçe talebi oluştur</Button>
        </Card>
      </Grid>
    </Page>
  );
}

export function BudgetRequestPage() {
  const e = useEngine();
  const { o } = e;
  const { query } = useRoute();
  const { budgetRequests, addBudgetRequest } = useUiStore();
  const decide = useDecisionStore((s) => s.decide);
  const setParam = useDecisionStore((s) => s.setParam);
  const can = useCanDecide(2);
  const w = o.uncovered[0];
  const options = useMemo(() => budgetOptions(e.result), [e.result]);
  const last = budgetRequests.find((x) => options.some((y) => y.target === x.target));
  const opt = options.find((x) => (last ? x.target === last.target : x.id === query.get('tutar'))) ?? options[0];
  const [min, best] = options;
  const [edited, setReason] = useState<string | null>(null);
  const reason = edited ?? (`Mevcut bütçe ${w ? `${w.component_id} için ${days(w.chosen.expected_stockout_days, 1)} stok açığı bırakıyor` : 'kritik bileşenleri korumaya yetmiyor'}. ${opt?.id === 'enuygun' ? 'Toplam beklenen yükü en düşük seviyeye indirmek' : 'Asgari koruma bütçesine ulaşmak'} için ek kaynak talep ediyorum.`);
  const [err, setErr] = useState<string | null>(null);
  const prev = query.get('m') === 'onizle';
  // Yalnızca güncel bütçe ve koruma tutarı için verilmiş onay geçerlidir; bütçe değişirse karar yeniden açılır
  const rec = decisionQueue(e.result, e.audit).find((i) => i.key === 'PORTFOLIO')?.record;
  const decided = rec?.event === 'APPROVE' ? rec : undefined;
  if (o.gap === 0) return <Page title="Ek bütçe talebi" sub="Kriz Masası / R-05" backTo="/onay"><Card className="grow center"><IcoBox i={CheckCheck} t="g" className="xl" /><h1>Ek bütçe gerekmiyor</h1><p style={{ margin: 0, maxWidth: 520, fontSize: 16 }}>Acil bütçe ({usd(o.budget)}), en düşük koruma maliyetini ({usd(o.protection)}) karşılıyor.</p><Button icon={ArrowRight} to="/simulasyon/butce">Bütçe analizine git</Button></Card></Page>;
  const impossible = o.gap === null;
  const target = opt?.target ?? o.budget;
  const extra = opt?.extra ?? o.gap;
  const send = () => {
    addBudgetRequest({ amount: extra!, target, reason: reason.trim(), event: o.eventId });
    setQuery({ m: null }); toast('Talep taslağı kaydedildi', { description: `${usd(extra)} · Kriz Masası` });
  };
  const approve = () => { const r = decide('APPROVE', 'PORTFOLIO', `${usd(extra)} ek bütçe. ${last?.reason ?? ''}`.trim()); if (r.ok) toast('Ek bütçe talebi onaylandı', { description: 'Demo: gerçek bütçe aktarımı yapılmadı.' }); else setErr(r.message ?? 'İşlem yapılamadı'); };
  return (
    <Page title="Ek bütçe talebi" sub="Kriz Masası / R-05" backTo="/onay">
      <Grid cols="1.5fr 1fr" className="grow">
        <Card>
          <Head title="Talep bilgileri"><Tag t={decided ? 'g' : last ? 'n' : 'y'}>{decided ? 'Onaylandı' : last ? 'Onay bekliyor' : 'Taslak'}</Tag></Head>
          <TextField label="İlgili olay" readOnly value={`${o.eventId} · Ana aktarma limanı`} />
          {best && <div role="radiogroup" aria-label="Talep edilecek tutar" className="g2">{options.map((x) => <button key={x.id} type="button" role="radio" aria-checked={x === opt} disabled={!!last} className="hint" style={{ textAlign: 'left', background: x === opt ? '#e9f3ec' : '#f6f7f5', boxShadow: x === opt ? 'inset 0 0 0 1.5px #315747' : undefined }} onClick={() => setQuery({ tutar: x.id === 'enuygun' ? x.id : null })}><Ico i={x === opt ? CircleCheck : Circle} s={20} /><div><b>{x.label} · {usd(x.extra)}</b><p>Toplam yük {usd(x.total + x.penalty)}</p></div></button>)}</div>}
          <div className="g2"><TextField label="Ek bütçe" readOnly icon={Wallet} value={impossible ? 'Hesaplanamadı' : usd(extra)} /><TextField label="İnceleme birimi" readOnly value="Kriz Masası" /></div>
          <TextArea label="Gerekçe" value={last?.reason ?? reason} error={err} onChange={(v) => { setReason(v); setErr(null); }} />
          {impossible ? <Hint t="r" title="Bütçe tek başına yetmiyor">Kritik bileşenleri koruyacak kapasite bulunmuyor. Önce kaynak durumunu kontrol edin.</Hint> : <Hint title="Dayanak · R-05">Gerekli koruma maliyeti acil bütçeyi aşıyor. {best ? `${usd(best.extra - min.extra)} fazla talep edilirse toplam yük ${usd(min.total + min.penalty - best.total - best.penalty)} daha düşer.` : 'Tutar motorun hesapladığı asgari koruma bütçesinden gelir.'}</Hint>}
          {last && !decided && <Hint t="y" title={`${last.id} · Kriz Masası onayında`}>{can.ok ? 'Talebi bu rolle onaylayabilirsiniz.' : can.why}</Hint>}
          <DemoNote />
          <div className="between mt-auto"><TextLink to="/onay">Kuyruğa dön</TextLink>{decided ? <Button icon={FileText} to={`/gecmis/${decided.id}`}>Kaydı görüntüle</Button> : last ? <Button icon={Check} disabled={!can.ok} onClick={approve}>Talebi onayla</Button> : <Button icon={Eye} disabled={impossible} onClick={() => { if (!reason.trim()) { setErr('Gerekçe zorunlu.'); return; } setQuery({ m: 'onizle' }); }}>Talep önizlemesi</Button>}</div>
        </Card>
        <Card>
          <h2>Bütçe etkisi</h2><Big label="Talep sonrası bütçe" value={impossible ? 'Hesaplanamadı' : usd(target)} />
          <LoadChart label="Bütçe seçeneklerine göre toplam yük" selected={opt?.id} rowHeight={44} rows={[{ id: 'plan', label: 'Mevcut', cost: o.total, penalty: o.penalty }, ...options.map((x) => ({ id: x.id, label: x.id === 'asgari' ? 'Asgari' : 'En uygun', cost: x.total, penalty: x.penalty }))]} /><div className="rule" />
          <Spread><KV k="Ek kaynak">{impossible ? gapText(null) : usd(extra)}</KV><KV k="Talep sonrası koruma açığı">{impossible ? 'Sürer' : usd(0)}</KV></Spread>
          {!impossible && <Button alt icon={SlidersHorizontal} onClick={() => { setParam('governance_rules.total_emergency_budget_usd', target); navigate('/simulasyon'); }}>Bu bütçeyi simüle et</Button>}
          <TextLink to="/simulasyon/butce">Bütçe analizine git</TextLink>
        </Card>
      </Grid>
      {prev && !impossible && <Modal label="Talep önizlemesi" onClose={() => setQuery({ m: null })}><ModalHead title="Talep önizlemesi" onClose={() => setQuery({ m: null })} /><div><KV k="Olay">{o.eventId}</KV><KV k="Ek bütçe">{usd(extra)}</KV><KV k="Talep sonrası bütçe">{usd(target)}</KV><KV k="İnceleme birimi">Kriz Masası</KV></div><Hint t="n" title="Gerekçe">{reason}</Hint><DemoNote /><div className="between"><Button alt onClick={() => setQuery({ m: null })}>Düzenle</Button><Button icon={Send} onClick={send}>Talebi kaydet</Button></div></Modal>}
    </Page>
  );
}

export function TreePage() {
  const e = useEngine();
  const { query } = useRoute();
  const paths = authorityPaths(e.result);
  const p = paths.find((x) => x.target === query.get('satir')) ?? paths.find((x) => x.line) ?? paths[0];
  const extra = [{ id: 'R-04', icon: Siren, t: 'Bileşen' }, { id: 'R-05', icon: Wallet, t: 'Plan' }, { id: 'R-06', icon: GitFork, t: 'Bölme' }, { id: 'R-07', icon: TriangleAlert, t: 'Eşik' }, { id: 'R-08', icon: UserRound, t: 'Bildirim' }, { id: 'R-09', icon: UserRound, t: 'Toplam tutar' }, { id: 'R-10', icon: Siren, t: 'Toplam tutar' }];
  const TXT: Record<string, string> = { 'R-04': 'Kritik bileşende beklenen açık sınırı aşarsa tüm satırlar Kriz Masası’na gider.', 'R-05': 'Koruma mümkün değilse veya bütçeyi aşıyorsa ek bütçe talebi oluşur.', 'R-06': 'Kapasite veya süre gerekçesi kaydedilir.', 'R-07': 'Tutar veya risk sınırına çok yakın değerler işaretlenir.', 'R-08': 'Önemi Yüksek bileşen stoksuz kalırsa yöneticiye bildirilir.', 'R-09': 'Bölünmüş siparişin toplamı otonom limiti aşarsa yönetici onayı gerekir.', 'R-10': 'Bölünmüş siparişin toplamı yönetici limitini aşarsa Kriz Masası’na gider.' };
  return (
    <Page title="Yetki karar ağacı" sub="Onay merkezi / Satır, bileşen ve plan kuralları" backTo="/onay">
      <Grid cols="1.65fr 1fr" className="grow">
        <Card>
          <Head title="Satır için ilk yetki seviyesi"><TextLink to="/ayarlar/kurallar">Eşikleri gör</TextLink></Head>
          <div style={{ maxWidth: 360 }}><Select label="Karar satırı" value={p.target} onChange={(v) => setQuery({ satir: v })} options={paths.map((x) => ({ value: x.target, label: x.line ? `${x.line.component_id} · ${x.line.supplier_id} · ${usd(x.line.cost_usd)}` : `${x.target} · sipariş yok` }))} /></div>
          <AuthorityTree path={p} />
          <Hint t={LEVELS[p.final].tone} title={<>{p.title} · {p.rule && <>{p.rule} </>}{p.raisedBy && p.line ? `→ ${p.raisedBy} ile ${LEVELS[p.final].label}` : LEVELS[p.final].label}</>}>{p.line ? p.hits.find((h) => h.rule_id === p.rule)?.explanation : `Satır yok; seviyeyi ${p.raisedBy ?? 'bileşen kuralı'} belirliyor.`}</Hint>
        </Card>
        <Card>
          <h2>Ek kontroller</h2>
          <Spread>{extra.map((x) => { const h = p.hits.find((y) => y.rule_id === x.id); return <Item key={x.id} icon={x.icon} tone={h ? (x.id === 'R-06' ? 'g' : x.id === 'R-04' || x.id === 'R-10' ? 'r' : 'y') : 'n'} title={`${x.id} · ${x.t}`} detail={h?.explanation ?? TXT[x.id]} right={<Tag t={h ? (x.id === 'R-06' ? 'g' : x.id === 'R-04' || x.id === 'R-10' ? 'r' : 'y') : 'n'}>{h ? 'Tetiklendi' : 'Yok'}</Tag>} />; })}</Spread>
          <TextLink to="/gecmis">Karar geçmişini aç</TextLink>
        </Card>
      </Grid>
    </Page>
  );
}
