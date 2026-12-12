/** Yanıtsızlık koşulları: kurulum adımı, ayar ekranı ve Onay merkezi penceresi. Sonuçlar engine/noResponse.ts'ten gelir. */
import { useMemo, useState } from 'react';
import { ArrowRight, Check, CheckCheck, Pencil, RotateCcw, UserX } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Card, DataTable, EmptyState, Head, Hint, KV, LevelTag, Modal, ModalHead, Select, Tag, TextArea, TextLink, Toggle } from '../components';
import { NumberField } from '../components/Slider';
import { AuthLayout } from '../layout/AuthLayout';
import { navigate } from '../router';
import { DemoNote, useEngine, type Engine } from './shared';
import { SettingsPage } from './settings';
import { NO_RESPONSE_LABEL, noResponseCases, policyChanges, type NoResponseCase } from '../../engine/noResponse';
import { noResponseDefaults, noResponseDeputies } from '../../engine/data';
import { useDecisionStore } from '../../store/useDecisionStore';
import { ROLE_LEVEL, useUiStore } from '../../store/useUiStore';
import { riskPct, type Tone } from '../../store/views';
import type { NoResponseAction, NoResponsePolicy } from '../../types/contract';
import { days, pct, usd } from '../format';

const TONE: Record<NoResponseAction, Tone> = { APPLY: 'g', DEPUTY: 'v', CRISIS: 'r', HOLD: 'n' };
const opts = (a: NoResponseAction[]) => a.map((v) => ({ value: v, label: NO_RESPONSE_LABEL[v] }));
const names = (a: string[]) => a.map((v) => ({ value: v, label: v }));
const caseName = (c: NoResponseCase) => (c.key === 'PORTFOLIO' ? 'Ek bütçe' : c.key);

function CasesTable({ cases }: { cases: NoResponseCase[] }) {
  return <DataTable dense rows={cases} rowKey={(c) => c.key} empty={<EmptyState title="Bekleyen karar yok" icon={CheckCheck}>Bütün kararlar işlendi.</EmptyState>} cols={[
    { h: 'Karar', c: (c) => <span className="nowrap">{caseName(c)}</span> }, { h: 'Yetki', c: (c) => <LevelTag level={c.level} /> }, { h: 'Yanıt gelmezse', c: (c) => <Tag t={TONE[c.action]}>{NO_RESPONSE_LABEL[c.action]}</Tag> }, { h: <div style={{ textAlign: 'left' }}>Neden</div>, c: (c) => <div style={{ textAlign: 'left', whiteSpace: 'normal' }}>{c.reason}</div> },
  ]} />;
}

function PolicyForm({ p, set, max }: { p: NoResponsePolicy; set: (x: Partial<NoResponsePolicy>) => void; max: number }) {
  const d = noResponseDefaults;
  return (
    <>
      <div className="between"><div><h3>Yönetici yanıt vermezse</h3><p>Üç sınır da sağlanırsa siparişi sistem uygular. Stok, teslimattan sonra bu paydan uzun yetiyorsa karar bekletilir.</p></div><Toggle label="Koşullar sağlanırsa sistem uygulasın" on={p.auto_enabled} onChange={(auto_enabled) => set({ auto_enabled })} /></div>
      {p.auto_enabled && (
        <div className="g2">
          <NumberField label="En yüksek toplam tutar" format={usd} value={p.max_amount_usd} base={d.max_amount_usd} max={max} onChange={(max_amount_usd) => set({ max_amount_usd })} />
          <NumberField label="En yüksek rota riski" format={riskPct} scale={100} value={p.max_route_risk} base={d.max_route_risk} max={1} onChange={(max_route_risk) => set({ max_route_risk })} />
          <NumberField label="En yüksek fiyat sapması" format={(v) => pct(v, 1)} value={p.max_price_deviation_pct} base={d.max_price_deviation_pct} max={100} onChange={(max_price_deviation_pct) => set({ max_price_deviation_pct })} />
          <NumberField label="Bekletmek için stok payı" format={(v) => days(v, 1)} value={p.wait_if_slack_over_days} base={d.wait_if_slack_over_days} max={60} onChange={(wait_if_slack_over_days) => set({ wait_if_slack_over_days })} />
        </div>
      )}
      <div className="g2">
        <Select label={p.auto_enabled ? 'Koşul sağlanmazsa' : 'Karar ne olsun?'} value={p.manager_else} onChange={(v) => set({ manager_else: v as NoResponsePolicy['manager_else'] })} options={opts(['CRISIS', 'DEPUTY', 'HOLD'])} />
        {p.manager_else === 'DEPUTY' && <Select label="Yönetici vekili" value={p.manager_deputy} onChange={(manager_deputy) => set({ manager_deputy })} options={names(noResponseDeputies.manager)} />}
      </div>
      <div className="rule" />
      <div><h3>Kriz Masası yanıt vermezse</h3><p>Kriz Masası kararını ve ek bütçeyi sistem hiçbir zaman kendisi onaylamaz.</p></div>
      <div className="g2">
        <Select label="Karar ne olsun?" value={p.crisis_else} onChange={(v) => set({ crisis_else: v as NoResponsePolicy['crisis_else'] })} options={opts(['DEPUTY', 'HOLD'])} />
        {p.crisis_else === 'DEPUTY' && <Select label="Kriz Masası vekili" value={p.crisis_deputy} onChange={(crisis_deputy) => set({ crisis_deputy })} options={names(noResponseDeputies.crisis)} />}
      </div>
    </>
  );
}
/** Sistem, Yönetici limitini aşan bir tutarı zaten uygulayamaz (o kararlar Kriz Masası'nındır) */
const useMax = () => useDecisionStore((s) => s.data.governance_rules.manager_approve_budget_limit);

export function NoResponseSettings() {
  const e = useEngine();
  const { noResponse, saveNoResponse, profile } = useUiStore();
  const [p, setP] = useState(noResponse);
  const max = useMax();
  const diff = policyChanges(noResponse, p);
  const cases = useMemo(() => noResponseCases(e.result, e.audit, p), [e, p]);
  const can = ROLE_LEVEL[profile.role] >= 1;
  return (
    <SettingsPage title="Yanıtsızlık koşulları" sub="Ayarlar / Karar sahibi yanıt vermezse">
      <Card>
        <Head title="Şirket koşulları"><Tag t={diff.length ? 'y' : 'g'}>{diff.length ? 'Kaydedilmedi' : 'Geçerli'}</Tag></Head>
        {can ? <PolicyForm p={p} set={(x) => setP({ ...p, ...x })} max={max} /> : (
          <><div><KV k="Sistem uygulaması">{p.auto_enabled ? `${usd(p.max_amount_usd)} tutara, ${riskPct(p.max_route_risk)} riske, ${pct(p.max_price_deviation_pct, 1)} sapmaya kadar` : 'Kapalı'}</KV><KV k="Koşul sağlanmazsa">{NO_RESPONSE_LABEL[p.manager_else]}</KV><KV k="Kriz Masası yanıt vermezse">{NO_RESPONSE_LABEL[p.crisis_else]}</KV></div><Hint t="y" title="Salt okunur">Koşulları yalnızca Yönetici ve Kriz Masası rolleri değiştirebilir.</Hint></>
        )}
        <div className="rule" /><div><h3>Bugünkü planda sonuç</h3><p>{diff.length ? 'Kaydetmeden önceki önizleme.' : 'Geçerli koşullarla.'}</p></div>
        <CasesTable cases={cases} />
        {can && <div className="between"><TextLink icon={RotateCcw} onClick={() => setP(noResponseDefaults)}>Başlangıç önerisine dön</TextLink><Button icon={Check} disabled={diff.length === 0} onClick={() => { saveNoResponse(p); toast('Yanıtsızlık koşulları kaydedildi', { description: `${diff.length} değişiklik karar geçmişine yazıldı.` }); }}>Koşulları kaydet</Button></div>}
      </Card>
    </SettingsPage>
  );
}

/** Kurulum adımı: şirket sisteme geçerken koşullarını bir kez belirler */
export function NoResponseSetup() {
  const { noResponse, saveNoResponse } = useUiStore();
  const [p, setP] = useState(noResponse);
  const max = useMax();
  return (
    <AuthLayout title="Yanıtsızlık koşulları">
      <div><h1>Yanıt gelmezse ne olsun?</h1><p>Kriz anında karar sahibine ulaşılamazsa sistem sizin koşullarınızı uygular. Sonra Ayarlar’dan değiştirebilirsiniz.</p></div>
      <PolicyForm p={p} set={(x) => setP({ ...p, ...x })} max={max} />
      <Button full icon={ArrowRight} onClick={() => { saveNoResponse(p); navigate('/giris/hazirlik'); }}>Koşulları kaydet ve başla</Button>
    </AuthLayout>
  );
}

export function NoResponseModal({ e, onClose }: { e: Engine; onClose: () => void }) {
  const policy = useUiStore((s) => s.noResponse);
  const apply = useDecisionStore((s) => s.applyNoResponse);
  const cases = noResponseCases(e.result, e.audit, policy);
  const fresh = cases.filter((c) => !(c.last && c.last.no_response === c.action && c.last.handler === c.handler));
  return (
    <Modal label="Yanıt gelmezse" onClose={onClose} width={860}>
      <ModalHead title="Yanıt gelmezse" onClose={onClose} /><p style={{ margin: 0 }}>Karar sahibine ulaşılamadığında şirketinizin koşulları bekleyen kararlara böyle uygulanır.</p>
      <CasesTable cases={cases} />
      {cases.length > 0 && fresh.length === 0 && <Hint t="n" title="Koşullar zaten uygulandı">Kalan kararlar yeni sorumlularının yanıtını bekliyor.</Hint>}
      <DemoNote />
      <div className="between"><TextLink icon={Pencil} to="/ayarlar/yanit">Koşulları değiştir</TextLink><Button icon={UserX} disabled={fresh.length === 0} onClick={() => { const done = apply(policy); onClose(); toast('Yanıtsızlık koşulları uygulandı', { description: `${done.length} karar işlendi, gerekçeleri karar geçmişinde.` }); }}>Yanıt gelmedi olarak işle</Button></div>
    </Modal>
  );
}

/** Sistemin verdiği kararı (otonom ya da yanıtsızlık koşuluyla) gerekçeyle geri alma */
export function RevertModal({ keys, title, summary, onClose }: { keys: string[]; title: string; summary: string; onClose: () => void }) {
  const decide = useDecisionStore((s) => s.decide);
  const [why, setWhy] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const run = () => {
    for (const k of keys) { const r = decide('REVERT', k, why); if (!r.ok) { setErr(r.message ?? 'İşlem yapılamadı'); return; } }
    onClose(); toast('Karar geri alındı');
  };
  return (
    <Modal label={title} onClose={onClose}>
      <ModalHead title={title} onClose={onClose} /><p style={{ margin: 0 }}>{summary}</p>
      <TextArea label="Zorunlu açıklama" value={why} error={err} onChange={(v) => { setWhy(v); setErr(null); }} placeholder="Örn. Tedarikçi teyidi alınamadı" /><DemoNote />
      <div className="between"><Button alt onClick={onClose}>İptal</Button><Button danger icon={RotateCcw} onClick={run}>Geri al</Button></div>
    </Modal>
  );
}
