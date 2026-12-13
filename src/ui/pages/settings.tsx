import { useState, type ReactNode } from 'react';
import { ArrowUpRight, BookOpen, Boxes, Check, ChevronRight, CircleHelp, CircleUserRound, Database, Factory, FileJson, Hourglass, LayoutDashboard, LockKeyhole, LogOut, Mail, RefreshCw, Search, Settings as Cog, UserX, ShieldCheck, Siren, SlidersHorizontal, Users, type LucideIcon } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Card, DataTable, EmptyState, Grid, Head, Hint, Ico, Item, SearchBar, Select, Spread, StatePage, Tag, TextField, TextLink, Toggle } from '../components';
import { clockText, initials, Page, STALE_MS, useWorkspace } from '../layout/AppShell';
import { navigate, useRoute } from '../router';
import { useEngine } from './shared';
import { ruleText, SCOPE_LABEL, shortResult } from '../../store/views';
import { useDecisionStore } from '../../store/useDecisionStore';
import { ROLES, ROLE_LEVEL, useUiStore, type Role } from '../../store/useUiStore';

const NAV: { to: string; label: string; icon: LucideIcon }[] = [
  { to: '/ayarlar', label: 'Genel ayarlar', icon: Cog }, { to: '/ayarlar/kullanicilar', label: 'Kullanıcılar ve roller', icon: Users }, { to: '/ayarlar/kurallar', label: 'Karar kuralları', icon: SlidersHorizontal }, { to: '/ayarlar/yanit', label: 'Yanıtsızlık koşulları', icon: UserX },
  { to: '/ayarlar/veri', label: 'Veri kaynakları', icon: Database }, { to: '/ayarlar/profil', label: 'Kullanıcı profili', icon: CircleUserRound }, { to: '/yardim', label: 'Yardım merkezi', icon: CircleHelp },
];
export function SettingsPage({ title, sub, children }: { title: string; sub: string; children: ReactNode }) {
  const { path } = useRoute();
  const signOut = useUiStore((s) => s.signOut);
  return (
    <Page title={title} sub={sub}>
      <Grid cols="minmax(250px, 345px) 1fr" className="grow">
        <Card className="setnav"><h2>Çalışma alanı</h2><Spread>{NAV.map((n) => <Item key={n.to} icon={n.icon} tone={path === n.to ? 'g' : 'n'} title={n.label} to={n.to} right={<Ico i={ChevronRight} s={17} />} />)}</Spread><div className="rule" /><TextLink icon={LogOut} onClick={() => { signOut(); navigate('/giris'); }}>Oturumu kapat</TextLink></Card>
        {children}
      </Grid>
    </Page>
  );
}
const SwitchLine = ({ t, d, on, set }: { t: string; d: string; on: boolean; set: (v: boolean) => void }) => <div className="line"><div className="between"><div><b>{t}</b><p>{d}</p></div><Toggle label={t} on={on} onChange={set} /></div></div>;
const one = (v: string) => [{ value: v, label: v }];

export function GeneralSettings() {
  const { prefs, setPrefs } = useUiStore();
  const ws = useWorkspace();
  const f = () => undefined;
  return (
    <SettingsPage title="Genel ayarlar" sub={`${ws.name} / Tercihler`}>
      <Card>
        <h2>Bölge ve görünüm</h2>
        <div className="g2"><Select label="Arayüz dili" value="Türkçe" onChange={f} disabled options={one('Türkçe')} /><Select label="Para birimi" value="USD · Amerikan doları" onChange={f} disabled options={one('USD · Amerikan doları')} /><Select label="Saat dilimi" value="İstanbul (UTC+3)" onChange={f} disabled options={one('İstanbul (UTC+3)')} /><Select label="Tarih biçimi" value="GG.AA.YYYY" onChange={f} disabled options={one('GG.AA.YYYY')} /></div>
        <small>Bölge ayarları senaryo verisiyle birlikte sabittir.</small>
        <div className="rule" /><h2>Bildirimler</h2>
        <div><SwitchLine t="Acil stok uyarıları" d="Stok acil sınıra indiğinde bildirim al." on={prefs.critical} set={(critical) => setPrefs({ critical })} /><SwitchLine t="Onay talepleri" d="Yetki alanındaki yeni taleplerden haberdar ol." on={prefs.approvals} set={(approvals) => setPrefs({ approvals })} /><SwitchLine t="Günlük özet" d="Demo sürümde e-posta gönderilmez; yalnızca tercih saklanır." on={prefs.daily} set={(daily) => setPrefs({ daily })} /></div>
        <div className="spacer" /><Hint sm t="n" icon={Check} title="Tercihler otomatik kaydedilir">Bu tarayıcıda saklanır.</Hint>
      </Card>
    </SettingsPage>
  );
}

const TEAM: { n: string; role: Role; ws: string; ok: boolean }[] = [{ n: 'Deniz Kaya', role: 'Analist', ws: 'Merkez operasyon', ok: true }, { n: 'Ekin Aras', role: 'Kriz Masası', ws: 'Merkez operasyon', ok: true }, { n: 'Can Işık', role: 'Gözlemci', ws: 'Merkez operasyon', ok: false }];
const SCOPE: Record<number, string> = { 2: 'Bütün kararları onaylar', 1: 'Yönetici seviyesine kadar onaylar', [-1]: 'Görüntüler, onaylayamaz' };
export function NoAccess() {
  const role = useUiStore((s) => s.profile.role);
  return <Page title="Kullanıcılar ve roller" sub="Ayarlar / Rol denetimi"><StatePage icon={LockKeyhole} tone="y" title="Bu sayfa için yetkiniz yok" text="Ekip üyelerini yönetmek için yönetici yetkisi gerekiyor. Erişim ihtiyacınızı çalışma alanı yöneticisine bildirin." tag={<Tag>Mevcut rol · {role}</Tag>}><Button icon={CircleUserRound} to="/ayarlar/profil">Profilimi görüntüle</Button><Button alt to="/">Genel bakış</Button></StatePage></Page>;
}
export function UsersPage() {
  const p = useUiStore((s) => s.profile);
  if (ROLE_LEVEL[p.role] < 1) return <NoAccess />;
  const rows = [{ n: `${p.first} ${p.last}`, role: p.role, ws: 'Merkez operasyon', ok: true }, ...TEAM];
  return (
    <SettingsPage title="Kullanıcılar ve roller" sub="Ayarlar / Ekip erişimi">
      <Card>
        <Head title="Ekip üyeleri"><Tag t="v">Örnek kişiler</Tag></Head>
        <DataTable rows={rows} rowKey={(r) => r.n} cols={[{ h: 'Kullanıcı', c: (r) => { const [a, b = ''] = r.n.split(' '); return <div className="row"><div className="avatar">{initials(a, b)}</div>{r.n}</div>; } }, { h: 'Yetki', c: (r) => r.role }, { h: 'Karar kapsamı', c: (r) => SCOPE[ROLE_LEVEL[r.role]] }, { h: 'Durum', c: (r) => <Tag t={r.ok ? 'g' : 'y'}>{r.ok ? 'Aktif' : 'Davet edildi'}</Tag> }]} />
        <div className="spacer" /><Hint title="Rol kapsamı">Kullanıcının rolü, hangi kararları inceleyip onaylayabileceğini belirler. Demo sürümde kullanıcı daveti gönderilmez; rolünüzü profil sayfasından değiştirebilirsiniz.</Hint><TextLink to="/ayarlar/kurallar">Yetki kurallarını aç</TextLink>
      </Card>
    </SettingsPage>
  );
}

export function RulesPage() {
  const rules = useDecisionStore((s) => s.rules);
  const fb = useDecisionStore((s) => s.fallbackUsed);
  const e = useEngine();
  const hits = e.result.authority.hits;
  return (
    <SettingsPage title="Karar kuralları" sub="Ayarlar / Senaryo 01">
      <Card>
        <Head title="Yönetişim kuralları"><div className="row"><small>Sürüm {rules.version.split(' ')[0]}</small><Tag>Salt okunur</Tag></div></Head>
        <DataTable rows={rules.rules} rowKey={(r) => r.id} cols={[{ h: 'Kod', c: (r) => r.id }, { h: 'Düzey', c: (r) => SCOPE_LABEL[r.scope] }, { h: 'Koşul', c: (r) => ruleText(r, e.result.authority.effective_params ?? {}) }, { h: 'Tetiklenme', c: (r) => hits.filter((h) => h.rule_id === r.id).length || '-' }, { h: 'Sonuç', c: (r) => shortResult(r) }]} />
        {(fb.rules.length > 0 || fb.params.length > 0) && <Hint t="y" title="Yedek kurallar kullanılıyor">{[...fb.rules, ...fb.params].join(', ')}</Hint>}
        <div className="spacer" /><Hint title="Kural önceliği">R-04, R-09 ve R-10 satırın ilk yetki düzeyini yukarı çekebilir. R-05 planın tamamına uygulanır. R-08 yalnızca bildirimdir.</Hint>
        <div className="between"><div className="row"><TextLink to="/onay/agac">Yetki ağacını aç</TextLink><TextLink to="/ayarlar/yanit">Yanıtsızlık koşulları</TextLink></div><Button icon={SlidersHorizontal} to="/simulasyon/parametreler">Parametreleri test et</Button></div>
      </Card>
    </SettingsPage>
  );
}

export function DataSources() {
  const e = useEngine();
  const { loadedAt, patch, online } = useUiStore();
  const rules = useDecisionStore((s) => s.rules);
  const stale = Date.now() - loadedAt > STALE_MS;
  const t = clockText(loadedAt);
  const tone = stale || !online ? 'y' as const : 'g' as const;
  return (
    <SettingsPage title="Veri kaynakları" sub="Ayarlar / Veri güncelliği">
      <Card>
        <div><Head title="Veri kaynakları"><Tag t={tone}>{!online ? 'Bağlantı yok' : stale ? 'Güncel değil' : 'Güncel'}</Tag></Head><p>Son okuma · {new Date(loadedAt).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })}, {t}</p></div>
        <Spread>
          <Item icon={Boxes} tone={tone} title="Stok verileri" detail={`${e.data.components.length} bileşen · Senaryo 01`} right={<Tag t={tone}>{t}</Tag>} to="/stok" /><Item icon={Factory} tone={tone} title="Tedarikçi kayıtları" detail={`${e.o.supplierCount} kaynak · ${e.o.activeSuppliers.length} aktif`} right={<Tag t={tone}>{t}</Tag>} to="/ag/tedarikciler" />
          <Item icon={Siren} tone={tone} title="Kesintiler" detail={`1 aktif olay · ${e.o.eventId}`} right={<Tag t={tone}>{t}</Tag>} to="/kriz" /><Item icon={FileJson} tone={tone} title="Karar kuralları" detail={`${rules.rules[0]?.id} ile ${rules.rules[rules.rules.length - 1]?.id} arası ${rules.rules.length} kural`} right={<Tag t={tone}>{t}</Tag>} to="/ayarlar/kurallar" />
        </Spread>
        <Item icon={Database} tone={tone} title="Veritabanı" detail="SQLite · stok, sipariş, sefer ve risk görünümleri" right={<Tag t="g">Tarayıcıda</Tag>} to="/veri" />
        <Hint title="Veri kapsamı">Bu çalışma alanında yarışma paketinin senaryo dosyaları ve deniz lojistiği test verisi kullanılıyor. Veriler tarayıcıdaki SQLite veritabanına yazılır; canlı bir ERP bağlantısı yok.</Hint>
        <Button alt icon={RefreshCw} disabled={!online} onClick={() => { patch({ loadedAt: Date.now() }); toast('Senaryo dosyaları yeniden okundu'); }}>Kaynakları kontrol et</Button>
      </Card>
    </SettingsPage>
  );
}

export function ProfilePage() {
  const { profile, setProfile, prefs, setPrefs } = useUiStore();
  const ws = useWorkspace();
  const [f, setF] = useState({ first: profile.first, last: profile.last });
  const dirty = f.first !== profile.first || f.last !== profile.last;
  const bad = !f.first.trim() || !f.last.trim();
  return (
    <SettingsPage title="Kullanıcı profili" sub="Hesabım / Kişisel bilgiler">
      <Card>
        <div className="row"><div className="avatar" style={{ width: 74, height: 74, fontSize: 24 }}>{initials(f.first, f.last)}</div><div><h2>{profile.first} {profile.last}</h2><p>{profile.role} · {ws.name}</p></div></div><div className="rule" />
        <div className="g2"><TextField label="Ad" value={f.first} error={f.first.trim() ? null : 'Ad boş olamaz.'} onChange={(e) => setF({ ...f, first: e.target.value })} /><TextField label="Soyad" value={f.last} error={f.last.trim() ? null : 'Soyad boş olamaz.'} onChange={(e) => setF({ ...f, last: e.target.value })} /></div>
        <div className="g2"><TextField label="Kurumsal e-posta" icon={Mail} readOnly value="demo hesabı" /><Select label="Demo rolü" value={profile.role} onChange={(role) => setProfile({ role: role as Role })} options={ROLES.map((r) => ({ value: r, label: r }))} /></div>
        <div className="rule" /><h2>Oturum ve güvenlik</h2>
        <div><SwitchLine t="İki aşamalı doğrulama" d="Demo girişinde doğrulama adımını göster." on={prefs.twoStep} set={(twoStep) => setPrefs({ twoStep })} /></div><TextLink to="/giris/sifre">Şifreyi sıfırla</TextLink>
        <div className="spacer" /><Button icon={Check} disabled={!dirty || bad} onClick={() => { setProfile({ first: f.first.trim(), last: f.last.trim() }); toast('Profil kaydedildi'); }}>Profili kaydet</Button>
      </Card>
    </SettingsPage>
  );
}

const GUIDE: { i: LucideIcon; tone: 'g' | 'y' | 'v' | 'n'; t: string; d: string; to: string }[] = [
  { i: Hourglass, tone: 'g', t: 'Stok ömrü nedir?', d: 'Mevcut stok miktarının günlük tüketim miktarına oranıdır.', to: '/stok' },
  { i: ShieldCheck, tone: 'y', t: 'Karar neden Kriz Masası’na gitti?', d: 'Satır ve bileşen kurallarını yetki ağacında inceleyin.', to: '/onay/agac' },
  { i: UserX, tone: 'y', t: 'Karar sahibi yanıt vermezse ne olur?', d: 'Şirketinizin kurulumda belirlediği koşullar uygulanır.', to: '/ayarlar/yanit' },
  { i: SlidersHorizontal, tone: 'v', t: 'Bütçe testini nasıl yorumlarım?', d: 'Başlangıç planı ile güncel sonuçları yan yana görün.', to: '/simulasyon/karsilastirma' },
  { i: BookOpen, tone: 'g', t: 'TÜE neyi gösterir?', d: 'Aktif tedarikçilerin ölçütlere göre uygunluk puanını gösterir.', to: '/ag/tue' },
  { i: LayoutDashboard, tone: 'n', t: 'Tek ekran konsolu', d: 'Bütün motor çıktılarını tek sayfada gösteren teknik görünüm.', to: '/konsol' },
];
const STATES: [string, string][] = [['Açılış', '/durum/acilis'], ['Hazırlanıyor', '/durum/hazirlik'], ['Yükleniyor', '/durum/yukleniyor'], ['Kayıt yok', '/durum/kayit-yok'], ['Plan yok', '/durum/plan-yok'], ['Hesaplanıyor', '/durum/hesaplaniyor'], ['Bağlantı kesildi', '/durum/baglanti'], ['Veri eski', '/durum/eski-veri'], ['Yetki yok', '/durum/yetki'], ['Sistem hatası', '/durum/hata'], ['Oturum doldu', '/durum/oturum']];
export function HelpPage() {
  const [q, setQ] = useState('');
  const t = q.trim().toLocaleLowerCase('tr-TR');
  const list = GUIDE.filter((g) => `${g.t} ${g.d}`.toLocaleLowerCase('tr-TR').includes(t));
  return (
    <SettingsPage title="Yardım merkezi" sub="Rearline / Kullanım rehberi">
      <Card>
        <h2>Nasıl yardımcı olabiliriz?</h2><SearchBar label="Rehberlerde ara" value={q} onChange={setQ} placeholder="Örn. Stok ömrü nasıl hesaplanır?" />
        {list.length ? <Spread>{list.map((g) => <Item key={g.t} icon={g.i} tone={g.tone} title={g.t} detail={g.d} to={g.to} right={<Ico i={ArrowUpRight} s={19} />} />)}</Spread> : <EmptyState title="Rehber bulunamadı" icon={Search} />}
        <div className="rule" /><div><h3 style={{ marginBottom: 10 }}>Durum ekranları (önizleme)</h3><div className="row wrap" style={{ gap: 7 }}>{STATES.map(([l, to]) => <button key={to} type="button" className="tag n" onClick={() => navigate(to)}>{l}</button>)}</div></div>
        <TextLink to="/">Genel bakışa dön</TextLink>
      </Card>
    </SettingsPage>
  );
}
