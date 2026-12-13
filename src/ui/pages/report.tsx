import { useMemo, useState, type ReactNode } from 'react';
import { Circle, CircleCheck, Download, FileText, Sheet } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Card, DataTable, Grid, Head, Hint, Ico, IcoBox, Modal, ModalHead, Select, Tag, TextLink, Toggle } from '../components';
import { AuthorityMap, LEVEL_COLOR } from '../charts/AuthorityMap';
import { RangeChart } from '../charts/RangeChart';
import { Legend, StockProjectionChart } from '../charts/StockProjectionChart';
import { clockText, Page } from '../layout/AppShell';
import { setQuery, useRoute } from '../router';
import { EndLegend, gapText, LoadChart, OUT_ENDS, RowLevel, useEngine, usedText, type Engine } from './shared';
import { useRecords } from './analytics';
import { authorityMap, budgetOptions, changedParams, colorOf, focusIds, levelGroups, LEVELS, loadRows, recordView, regimeViews, stockoutRows, stockSeries, undecided } from '../../store/views';
import { useUiStore } from '../../store/useUiStore';
import { days, int, numAuto, usd } from '../format';
import type { AuditRecord } from '../../types/contract';

// ---------------------------------------------------------------- yönetici raporu
const today = () => new Date().toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
function csv(e: Engine, withReasons: boolean, withLog: boolean, log: AuditRecord[]): string {
  const q = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  const L: (string | number)[][] = [['Rearline yönetici raporu', today()], ['Olay', e.o.eventId], [], ['Bileşen', 'Tedarikçi', 'Adet', 'Teslim (gün)', 'Tutar ($)', 'Yetki', 'Kural']];
  for (const r of e.rows) {
    if (!r.lines.length) L.push([r.id, 'Sipariş yok', 0, '', 0, undecided(r) ? r.noOrder!.label : LEVELS[r.level].label, r.rules.join(' ')]);
    for (const l of r.lines) L.push([r.id, l.supplier_id, l.qty, numAuto(l.lead_time_days), l.cost_usd, LEVELS[e.result.authority.line_levels[`${l.component_id}:${l.supplier_id}`] ?? 0].label, r.rules.join(' ')]);
  }
  L.push([], ['Acil bütçe ($)', e.o.budget], ['Sipariş maliyeti ($)', e.o.total], ['Beklenen ceza ($)', Math.round(e.o.penalty)], ['Koruma bütçesi ($)', e.o.protection ?? 'Mümkün değil'], ['Ek bütçe ihtiyacı ($)', e.o.gap ?? 'Mümkün değil']);
  if (withReasons) { L.push([], ['Kural', 'Hedef', 'Gerekçe']); for (const h of e.result.authority.hits) L.push([h.rule_id, h.target_id, h.explanation]); }
  if (withLog) { L.push([], ['Kayıt', 'Zaman', 'İşlem', 'Kapsam', 'Not']); for (const a of log) { const v = recordView(a); L.push([a.id, new Date(a.timestamp).toLocaleString('tr-TR'), v.label, v.scope, v.summary]); } }
  return `﻿${L.map((r) => r.map(q).join(';')).join('\r\n')}`;
}


const chunk = <T,>(a: T[], n: number): T[][] => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
const Met = ({ k, v, note, dark }: { k: string; v: string; note: string; dark?: boolean }) => <Card dark={dark}><div className="sub">{k}</div><b>{v}</b><small>{note}</small></Card>;
const Title = ({ t, children }: { t: string; children: ReactNode }) => <div className="rtitle"><h1>{t}</h1><p>{children}</p></div>;

/** Raporun sayfaları. Her sayfa bir soruyu yanıtlar; bütün sayılar motor sonucudur. */
function usePages(e: Engine, reasons: boolean, records: AuditRecord[] | null): { id: string; name: string; body: ReactNode }[] {
  const { o } = e;
  const load = useMemo(() => loadRows(e.result), [e.result]);
  const opts = useMemo(() => budgetOptions(e.result), [e.result]);
  const map = useMemo(() => authorityMap(e.result), [e.result]);
  const focus = useMemo(() => focusIds(e.result), [e.result]);
  const regimes = useMemo(() => regimeViews(e.data, e.rows[0].id, e.regime), [e]);
  // What-If açıksa rapor gerçek planla karışmasın
  const ch = changedParams(e.data).length;
  const sim = [ch > 0 && `Simülasyon · ${ch} değişiklik`, e.regime !== 'normal' && `Küresel stres · ${regimes.find((x) => x.active)?.label ?? ''}`].filter(Boolean).join(' · ');
  const saved = load[0].penalty - o.objective;
  const groups = levelGroups(e.rows);
  const w = o.uncovered[0];
  const worst = [...regimes].sort((a, b) => b.objective - a.objective)[0];
  const normal = regimes.find((x) => x.id === 'normal') ?? regimes[0];
  const so = stockoutRows(e.result);
  const closed = so.filter((x) => x.a > 0.05 && x.b < 0.05).length;
  const lev = e.result.authority.hits.filter((h) => h.level !== undefined || h.flag === 'NOTIFY_MANAGER');
  const out: { id: string; name: string; body: ReactNode }[] = [
    { id: 'ozet', name: 'Özet', body: (
      <>
        <Card className="rcover"><img src="/rearline/illustrations/liman.png" alt="" /><div><div className="row wrap" style={{ gap: 7 }}><Tag t="r">{o.eventId} · {days(o.delayDays)}</Tag>{sim && <Tag t="v">{sim}</Tag>}</div><h1>Ana aktarma limanı kesintisi</h1><p>{o.supplierCount} tedarikçiden {o.disrupted.length} tanesi kullanılamıyor. Güncel plan {o.componentCount} bileşenden {o.orderedComponents} tanesi için sipariş öneriyor.</p></div></Card>
        <div className="rmets"><Met dark k="Toplam beklenen yük" v={usd(o.objective)} note="Sipariş + beklenen ceza" /><Met k="Sipariş planı" v={usd(o.total)} note={`Bütçe kullanımı ${usedText(o.usedPct)}`} /><Met k="Beklenen ceza" v={usd(o.penalty)} note={`${days(o.horizon)} için`} /><Met k="Koruma açığı" v={gapText(o.gap)} note={o.gap === 0 ? 'Koruma sağlandı' : o.gap === null ? 'R-05 · kapasite yetersiz' : 'R-05 · ek bütçe'} /></div>
        <Card style={{ flex: '0.8 1 0' }}><Head title="Plan ne kazandırıyor?">{saved > 0 && <Tag t="g">{usd(saved)} daha az yük</Tag>}</Head><LoadChart rows={load.slice(0, 2)} label="Toplam beklenen yük" /></Card>
        <Card className="grow">
          <Head title="Yönetimden beklenen karar"><Tag t={o.gap === 0 ? 'g' : 'r'}>{o.gap === 0 ? 'Karar gerekmiyor' : 'R-05'}</Tag></Head>
          {o.gap === 0 ? <Hint title="Kritik koruma sağlandı">Acil bütçe, kritik bileşenlerin korunması için yeterli.</Hint>
            : o.gap === null ? <Hint t="r" title="Kapasite yetmiyor">Kritik koruma mevcut kapasiteyle mümkün değil. Ek bütçe tek başına yeterli olmaz, kaynak kapasitesi de artmalı.</Hint>
            : <><p style={{ margin: 0 }}>Kritik bileşenleri korumak için en az <b className="ink">{usd(o.gap)}</b> ek bütçe gerekiyor.{w && ` Aksi halde ${w.component_id} beklenen ${days(w.chosen.expected_stockout_days, 1)} stoksuz kalır.`}</p>
              <LoadChart label="Ek bütçe seçenekleri" rowHeight={40} rows={[{ id: 'plan', label: 'Ek bütçe yok', cost: o.total, penalty: o.penalty }, ...opts.map((x) => ({ id: x.id, label: `+${usd(x.extra)}`, cost: x.total, penalty: x.penalty }))]} /></>}
        </Card>
      </>) },
    { id: 'plan', name: 'Plan ve yetki', body: (
      <>
        <Title t="Ne sipariş ediyoruz, kim onaylıyor?">{groups.map((g) => `${g.label} ${g.ids.length}`).join(' · ')} bileşen</Title>
        <Card style={{ flex: 'none' }}><h2>Önerilen sipariş planı</h2>
          <DataTable dense rows={e.rows} rowKey={(r) => r.id} cols={[
            { h: 'Bileşen', c: (r) => <span className="nowrap">{r.id}</span> }, { h: 'Tedarikçi ve adet', c: (r) => (r.lines.length ? r.lines.map((l) => `${l.supplier_id} × ${int(l.qty)}`).join(', ') : r.noOrder?.kind === 'BUDGET' ? 'Sipariş yok (bütçe yetmedi)' : 'Sipariş yok') }, { h: 'Tutar', c: (r) => <span className="nowrap">{usd(r.cost)}</span> },
            { h: 'Stoksuz', c: (r) => <span className="nowrap">{days(so.find((x) => x.id === r.id)?.b ?? NaN, 1)}</span> }, { h: 'Yetki', c: (r) => <RowLevel r={r} /> }]} />
        </Card>
        <Card className="grow"><Head title="Siparişler yetki sınırlarının neresinde?"><div className="legend">{LEVELS.map((l, i) => <span key={l.label}><i style={{ background: LEVEL_COLOR[i] }} />{l.label}</span>)}</div></Head><AuthorityMap {...map} /><small>Yatay: sipariş tutarı (bin $) · Dikey: rota riski · Zemin, kural sınırlarıdır</small></Card>
        <div className="g3" style={{ display: 'grid', flex: 'none', gridTemplateColumns: `repeat(${groups.length}, 1fr)` }}>{groups.map((g) => <Card key={g.label}><div className="between"><Tag t={g.tone}>{g.label}</Tag><h2>{g.ids.length}</h2></div><p style={{ margin: 0, fontSize: 13 }}>{g.ids.join(', ') || 'Bileşen yok'}</p></Card>)}</div>
      </>) },
    { id: 'stok', name: 'Stok ve dayanıklılık', body: (
      <>
        <Title t="Stok yetiyor mu, koşullar ağırlaşırsa ne olur?">{closed > 0 ? `Plan, ${closed} bileşende beklenen stoksuz süreyi tamamen kapatıyor.` : 'Plan, hiçbir bileşende stoksuz süreyi tamamen kapatamıyor.'}</Title>
        <Card className="grow"><Head title="Güncel planla stok (adet)"><Legend items={focus.map((id) => ({ id, label: id, color: colorOf(e.data, id) }))} /></Head><StockProjectionChart series={stockSeries(e.result, e.eff, focus, o.horizon)} horizon={o.horizon} height={190} /><small>Stoğu en önce biten üç bileşen · Yatay eksen gün</small></Card>
        <Card className="grow"><Head title="Beklenen stoksuz gün"><EndLegend ends={OUT_ENDS} /></Head><RangeChart label="Beklenen stoksuz gün" ends={OUT_ENDS} fmt={(v) => days(v, 1)} rows={so} rowHeight={32} /></Card>
        <Card className="grow"><Head title="Küresel stres altında toplam yük">{worst.objective > normal.objective && <Tag t="y">En ağır: {worst.label}, +{usd(worst.objective - normal.objective)}</Tag>}</Head><LoadChart label="Rejimlere göre toplam yük" rowHeight={36} rows={regimes.map((x) => ({ id: x.id, label: x.label, cost: x.total, penalty: x.penalty }))} /></Card>
      </>) },
  ];
  if (reasons) chunk(lev, 9).forEach((hs, i) => out.push({ id: `gerekce${i || ''}`, name: i ? `Karar gerekçeleri (${i + 1})` : 'Karar gerekçeleri', body: (
    <><Title t="Kararların gerekçesi">Her satırda tetiklenen kural, değer ve eşik yer alır.</Title>
      <Card><div>{hs.map((h) => <div className="rreason" key={`${h.rule_id}${h.target_id}`}><div><Tag t={h.level === undefined ? 'y' : LEVELS[h.level].tone}>{h.rule_id} · {h.level === undefined ? 'Bildirim' : LEVELS[h.level].label}</Tag><b style={{ display: 'block' }}>{h.target_id === 'PORTFOLIO' ? 'Plan' : h.target_id.replace(':', ' · ')}</b></div><p>{h.explanation.replace(/ \$/g, '\u00a0$')}</p></div>)}</div></Card></>) }));
  if (records?.length) chunk(records, 24).forEach((rs, i) => out.push({ id: `islem${i || ''}`, name: i ? `İşlem geçmişi (${i + 1})` : 'İşlem geçmişi', body: (
    <><Title t="İşlem geçmişi">Bu oturumdaki onay, simülasyon ve sistem kayıtları.</Title>
      <Card><DataTable dense rows={rs} rowKey={(a) => a.id} cols={[{ h: 'Kayıt', c: (a) => a.id }, { h: 'Saat', c: (a) => clockText(Date.parse(a.timestamp)) }, { h: 'Kapsam', c: (a) => recordView(a).scope }, { h: 'İşlem', c: (a) => recordView(a).label }, { h: 'Durum', c: (a) => { const v = recordView(a); return <Tag t={v.tone}>{v.state}</Tag>; } }]} /></Card></>) }));
  return out;
}

export function Report() {
  const e = useEngine();
  const { query } = useRoute();
  const loadedAt = useUiStore((s) => s.loadedAt);
  const open = query.get('m') === 'aktar';
  const [fmt, setFmt] = useState<'pdf' | 'csv'>('pdf');
  const [reasons, setReasons] = useState(true);
  const [log, setLog] = useState(false);
  const records = useRecords(e);
  const pages = usePages(e, reasons, log ? records : null);
  const close = () => setQuery({ m: null });
  const file = `Rearline-Plan-01.${fmt}`;
  const run = () => {
    if (fmt === 'pdf') { close(); setTimeout(() => window.print(), 80); return; }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv(e, reasons, log, records)], { type: 'text/csv;charset=utf-8' }));
    a.download = file; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    close(); toast('Dosya indirildi', { description: file });
  };
  return (
    <Page title="Yönetici raporu" sub="Analizler / Günlük operasyon özeti" backTo="/analiz">
      {/* Kenar boşluksuz A4 yalnızca rapor açıkken geçerlidir; adlandırılmış sayfa her tarayıcıda çalışmaz */}
      <style>{'@page { size: A4; margin: 0; }'}</style>
      <Grid cols="minmax(0, 1fr) 320px" className="rgrid">
        <div className="report">
          {pages.map((p, i) => (
            <article className="rpage" key={p.id} id={`rapor-${p.id}`} aria-label={`Sayfa ${i + 1}: ${p.name}`}>
              <div className="rhead"><img src="/rearline/brand/rearline-yatay.svg" alt="Rearline" /><small>{today()} · Plan 01</small></div>
              {p.body}
              <div className="rfoot"><small>Merkez operasyon · veri saati {clockText(loadedAt)} · Demo çalışma alanı</small><small>{i + 1} / {pages.length}</small></div>
            </article>
          ))}
        </div>
        <Card className="rside no-print">
          <h2>Rapor içeriği</h2>
          <div>{pages.map((p, i) => <button key={p.id} type="button" className="line" onClick={() => document.getElementById(`rapor-${p.id}`)?.scrollIntoView({ behavior: 'smooth' })}><div className="between"><span>{p.name}</span><b>{i + 1}</b></div></button>)}</div>
          <div className="between">Karar gerekçeleri<Toggle label="Karar gerekçelerini rapora ekle" on={reasons} onChange={setReasons} /></div>
          <div className="between">İşlem geçmişi<Toggle label="İşlem geçmişini rapora ekle" on={log} onChange={setLog} /></div>
          <small>Önizleme, PDF çıktısıyla aynıdır.</small>
          <Button icon={Download} onClick={() => setQuery({ m: 'aktar' })}>Dışa aktar</Button><TextLink to="/karar">Karar merkezini aç</TextLink>
        </Card>
      </Grid>
      {open && (
        <Modal label="Raporu dışa aktar" onClose={close}>
          <ModalHead title="Raporu dışa aktar" onClose={close} /><Select label="Rapor" value="plan" onChange={() => undefined} options={[{ value: 'plan', label: 'Yönetici raporu · Senaryo 01' }]} /><h3>Dosya biçimi</h3>
          <div className="g2" role="radiogroup" aria-label="Dosya biçimi">{([['pdf', 'PDF', FileText, 'g'], ['csv', 'Excel (CSV)', Sheet, 'n']] as const).map(([id, l, i, t]) => <button key={id} type="button" role="radio" aria-checked={fmt === id} className="row" onClick={() => setFmt(id)}><IcoBox i={i} t={t} /><b>{l}</b><Ico i={fmt === id ? CircleCheck : Circle} s={19} className="mla" /></button>)}</div>
          <div className="rule" /><div className="between">Karar gerekçelerini ekle<Toggle label="Karar gerekçelerini ekle" on={reasons} onChange={setReasons} /></div><div className="between">İşlem geçmişini ekle<Toggle label="İşlem geçmişini ekle" on={log} onChange={setLog} /></div>
          <p style={{ margin: 0 }}>{file}{fmt === 'pdf' && ' · tarayıcının yazdırma penceresinden "PDF olarak kaydet" seçilir.'}</p>
          <div className="between"><Button alt onClick={close}>İptal</Button><Button icon={Download} onClick={run}>{fmt === 'pdf' ? 'PDF oluştur' : 'CSV indir'}</Button></div>
        </Modal>
      )}
    </Page>
  );
}
