import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Building2, Check, Circle, CircleCheck, Clock3, Eye, EyeOff, LoaderCircle, LockKeyhole, LogIn, Mail, MailCheck, Play, TimerReset } from 'lucide-react';
import { Link, navigate } from '../router';
import { AuthLayout } from '../layout/AuthLayout';
import { Button, Hint, Ico, IcoBox, Item, Track } from '../components';
import { useUiStore, WORKSPACES } from '../../store/useUiStore';
import { useDecisionStore } from '../../store/useDecisionStore';

const BackToLogin = () => <div className="row center"><Link to="/giris" className="link"><Ico i={ArrowLeft} s={17} />Giriş ekranına dön</Link></div>;
const isMail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());

/** Açılış: yazı tipi ve uygulama hazır olana kadar görünür (yapay bekleme yok) */
export function Splash({ progress = 61 }: { progress?: number }) {
  return (
    <div className="rl"><div className="auth"><div className="col center" style={{ gap: 18 }}>
      <img src="/rearline/brand/rearline.svg" width={95} height={95} alt="Rearline" /><div className="word" style={{ fontSize: 49 }}>Rearline</div>
      <div style={{ width: 260, marginTop: 20 }}><Track p={progress} /><p style={{ marginTop: 12 }}>Uygulama yükleniyor…</p></div>
    </div></div></div>
  );
}

/** Demo giriş: parola doğrulanmaz, saklanmaz, hiçbir yere gönderilmez */
export function Login() {
  const signIn = useUiStore((s) => s.signIn);
  const twoStep = useUiStore((s) => s.prefs.twoStep);
  const [mail, setMail] = useState('');
  const [pw, setPw] = useState('');
  const [show, setShow] = useState(false);
  const [err, setErr] = useState<{ mail?: string; pw?: string }>({});
  const setupDone = useUiStore((s) => s.setupDone);
  // İlk girişte şirket yanıtsızlık koşullarını belirler; sonraki girişlerde doğrudan panele geçilir
  const demo = () => { if (!setupDone) { navigate('/giris/kurulum'); return; } signIn('merkez'); navigate('/'); };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const x = { mail: isMail(mail) ? undefined : 'Geçerli bir e-posta adresi girin.', pw: pw ? undefined : 'Demo için herhangi bir metin yazın.' };
    setErr(x); setPw('');
    if (!x.mail && !x.pw) navigate(twoStep ? '/giris/dogrulama' : '/giris/alan');
  };
  return (
    <AuthLayout title="Giriş yap">
      <div><h1>Giriş yap</h1><p>Devam etmek için hesabınıza giriş yapın.</p></div>
      <form onSubmit={submit} className="col" style={{ gap: 20 }} noValidate autoComplete="off">
        <label>Kurumsal e-posta<span className={`field${err.mail ? ' err' : ''}`}><Ico i={Mail} s={19} /><input type="email" placeholder="ad@firma.com" value={mail} onChange={(e) => setMail(e.target.value)} /></span>{err.mail && <span className="err-msg" role="alert">{err.mail}</span>}</label>
        <label>Şifre<span className={`field${err.pw ? ' err' : ''}`}><Ico i={LockKeyhole} s={19} /><input type={show ? 'text' : 'password'} placeholder="••••••••" value={pw} autoComplete="off" onChange={(e) => setPw(e.target.value)} /><button type="button" aria-label={show ? 'Şifreyi gizle' : 'Şifreyi göster'} onClick={() => setShow(!show)}><Ico i={show ? EyeOff : Eye} s={17} /></button></span>{err.pw && <span className="err-msg" role="alert">{err.pw}</span>}</label>
        <div className="between"><label className="check"><input type="checkbox" defaultChecked />Beni hatırla</label><Link to="/giris/sifre" className="link">Şifremi unuttum</Link></div>
        <Button full type="submit">Giriş yap</Button>
      </form>
      <div className="row"><div className="rule grow" /><small>veya</small><div className="rule grow" /></div>
      <Button full alt icon={Play} onClick={demo}>Demo olarak devam et</Button>
      <small style={{ textAlign: 'center' }}>Demo sürüm: gerçek şifrenizi yazmayın. Girilen bilgi saklanmaz ve gönderilmez.</small>
    </AuthLayout>
  );
}

export function Forgot() {
  const [mail, setMail] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  return (
    <AuthLayout title="Şifremi unuttum">
      <div><h1>Şifremi unuttum</h1><p>{sent ? 'Demo sürümde e-posta gönderilmez. Gerçek kurulumda sıfırlama bağlantısı bu adrese iletilir.' : 'Şifrenizi sıfırlamak için kurumsal e-posta adresinize bir bağlantı göndereceğiz.'}</p></div>
      {sent ? <Hint icon={MailCheck} title={mail}>Akış tamamlandı. Giriş ekranından demo olarak devam edebilirsiniz.</Hint> : (
        <form className="col" onSubmit={(e) => { e.preventDefault(); if (isMail(mail)) setSent(true); else setErr('Geçerli bir e-posta adresi girin.'); }} noValidate>
          <label>Kurumsal e-posta<span className={`field${err ? ' err' : ''}`}><Ico i={Mail} s={19} /><input type="email" placeholder="ad@firma.com" value={mail} onChange={(e) => { setMail(e.target.value); setErr(null); }} /></span>{err && <span className="err-msg" role="alert">{err}</span>}</label>
          <Button full type="submit">Sıfırlama bağlantısı gönder</Button>
        </form>
      )}
      <BackToLogin />
    </AuthLayout>
  );
}

export function TwoStep() {
  const [code, setCode] = useState<string[]>(Array(6).fill(''));
  const [left, setLeft] = useState(42);
  const [err, setErr] = useState(false);
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  useEffect(() => { refs.current[0]?.focus(); const t = setInterval(() => setLeft((x) => Math.max(0, x - 1)), 1000); return () => clearInterval(t); }, []);
  const put = (i: number, v: string) => {
    const d = v.replace(/\D/g, '');
    const n = [...code];
    if (d.length > 1) d.slice(0, 6 - i).split('').forEach((x, k) => { n[i + k] = x; }); else n[i] = d;
    setCode(n); setErr(false);
    if (d) refs.current[Math.min(5, i + d.length)]?.focus();
  };
  const submit = (e: React.FormEvent) => { e.preventDefault(); if (code.every(Boolean)) navigate('/giris/alan'); else setErr(true); };
  return (
    <AuthLayout title="İki aşamalı doğrulama">
      <div><h1>İki aşamalı doğrulama</h1><p>Kurumsal adresinize gönderilen 6 haneli doğrulama kodunu girin.</p></div>
      <form onSubmit={submit} className="col" style={{ gap: 24 }}>
        <div className="between">{code.map((c, i) => <input key={i} ref={(el) => { refs.current[i] = el; }} className="code" inputMode="numeric" maxLength={6} aria-label={`${i + 1}. hane`} value={c} onChange={(e) => put(i, e.target.value)} onKeyDown={(e) => { if (e.key === 'Backspace' && !c) refs.current[i - 1]?.focus(); }} />)}</div>
        {err && <span className="err-msg" role="alert" style={{ margin: 0 }}>6 hanenin tamamını girin.</span>}
        <div className="between"><small>Demo: herhangi 6 rakam geçerlidir.</small>{left > 0 ? <small>Yeniden gönder · 00.{String(left).padStart(2, '0')}</small> : <button type="button" className="link" onClick={() => setLeft(42)}>Yeniden gönder</button>}</div>
        <Button full type="submit">Doğrula</Button>
      </form>
      <BackToLogin />
    </AuthLayout>
  );
}

export function WorkspaceSelect() {
  const { workspace, patch, profile, setupDone } = useUiStore();
  const [sel, setSel] = useState(workspace);
  return (
    <AuthLayout title="Çalışma alanı seçin">
      <div><h1>Çalışma alanı seçin</h1><p>Devam etmek istediğiniz operasyonu seçin.</p></div>
      <div className="col" style={{ gap: 4 }} role="radiogroup" aria-label="Çalışma alanı">
        {WORKSPACES.map((w) => <button key={w.id} type="button" role="radio" aria-checked={sel === w.id} className={`field pick${sel === w.id ? ' active' : ''}`} onClick={() => setSel(w.id)}><IcoBox i={Building2} t="g" /><div><b>{w.name}</b><p style={{ margin: 0, fontSize: 13 }}>{w.detail}{w.hasData ? ` · ${profile.role}` : ''}</p></div><Ico i={sel === w.id ? CircleCheck : Circle} s={19} className="mla" /></button>)}
      </div>
      <Button full icon={ArrowRight} onClick={() => { patch({ workspace: sel }); navigate(setupDone ? '/giris/hazirlik' : '/giris/kurulum'); }}>Devam et</Button>
      <BackToLogin />
    </AuthLayout>
  );
}

/** Gerçek hazırlık adımları: senaryo verisi bellekte mi, motor sonucu üretildi mi. Adımlar bitince panele geçilir. */
export function Preparing({ hold = false }: { hold?: boolean }) {
  const data = useDecisionStore((s) => s.data);
  const result = useDecisionStore((s) => s.result);
  const { signIn, workspace } = useUiStore();
  const ws = WORKSPACES.find((w) => w.id === workspace) ?? WORKSPACES[0];
  const steps = [data.components.length > 0, result.components.every((c) => c.projection_chosen.length > 0), result.portfolio.combinations_evaluated > 0];
  const [done, setDone] = useState(hold ? 1 : 0);
  useEffect(() => {
    if (hold) return;
    const t = requestAnimationFrame(() => {
      if (done < steps.length && steps[done]) setDone(done + 1);
      else { signIn(); navigate('/', true); }
    });
    return () => cancelAnimationFrame(t);
  }, [done, hold]); // eslint-disable-line react-hooks/exhaustive-deps
  const st = (i: number) => (i < done ? { icon: Check, tone: 'g' as const } : i === done ? { icon: LoaderCircle, tone: 'y' as const } : { icon: Clock3, tone: 'n' as const });
  const days = Math.max(0, ...result.components.map((c) => c.chart?.planning_horizon_days ?? 0));
  return (
    <AuthLayout title="Sistem hazırlanıyor">
      <div><h1>Sistem hazırlanıyor</h1><p>{ws.name} · Senaryo 01</p></div>
      <Track p={((done + (hold ? 0.95 : 0)) / steps.length) * 100} />
      <div>
        <Item {...st(0)} title="Senaryo verileri alındı" detail={`${data.components.length} bileşen, ${data.suppliers.length} tedarikçi`} />
        <Item {...st(1)} title="Stoklar analiz ediliyor" detail={`${days} günlük projeksiyon`} />
        <Item {...st(2)} title="Karar planı oluşturuluyor" detail={`${result.portfolio.combinations_total ?? result.portfolio.combinations_evaluated} plan kombinasyonu`} />
      </div>
    </AuthLayout>
  );
}

export function Expired() {
  return (
    <AuthLayout title="Oturum süresi doldu">
      <IcoBox i={TimerReset} t="y" />
      <div><h1>Oturum süresi doldu</h1><p>Hareketsizlik nedeniyle oturumunuz kapatıldı. Devam etmek için tekrar giriş yapın.</p></div>
      <Button full icon={LogIn} to="/giris">Tekrar giriş yap</Button>
      <div className="row center"><Link to="/giris" className="link">Başka bir hesap kullan</Link></div>
    </AuthLayout>
  );
}
