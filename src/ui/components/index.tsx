/** REARLINE ortak bileşenleri. Görünüm styles/components.css'te; hiçbir bileşen iş hesabı yapmaz. */
import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type CSSProperties, type InputHTMLAttributes, type ReactNode } from 'react';
import { ArrowUpRight, Check, ChevronDown, Info, Search, X, type LucideIcon } from 'lucide-react';
import { Link, navigate } from '../router';
import { LEVELS, type Tone } from '../../store/views';

const SW = 1.65;
export const Ico = ({ i: I, s = 20, className, style }: { i: LucideIcon; s?: number; className?: string; style?: CSSProperties }) => <I size={s} strokeWidth={SW} className={className} style={style} aria-hidden />;
export const IcoBox = ({ i, t = 'n', className = '' }: { i: LucideIcon; t?: Tone | 'dark'; className?: string }) => <div className={`ico ${t} ${className}`}><Ico i={i} s={className.includes('xl') ? 37 : 20} /></div>;

type BtnProps = { to?: string; icon?: LucideIcon; alt?: boolean; full?: boolean; danger?: boolean; children: ReactNode } & ButtonHTMLAttributes<HTMLButtonElement>;
export function Button({ to, icon, alt, full, danger, children, className = '', ...rest }: BtnProps) {
  const c = `btn${alt ? ' alt' : ''}${full ? ' full' : ''}${danger ? ' danger' : ''} ${className}`;
  const inner = <>{icon && <Ico i={icon} s={17} />}{children}</>;
  return to ? <Link to={to} className={c}>{inner}</Link> : <button type="button" className={c} {...rest}>{inner}</button>;
}
export function TextLink({ to, icon, children, onClick }: { to?: string; icon?: LucideIcon; children: ReactNode; onClick?: () => void }) {
  const inner = <>{icon && <Ico i={icon} s={16} />}<span>{children}</span>{!icon && <Ico i={ArrowUpRight} s={16} />}</>;
  return to ? <Link to={to} className="link">{inner}</Link> : <button type="button" className="link" onClick={onClick}>{inner}</button>;
}
export function IconButton({ i, label, onClick }: { i: LucideIcon; label: string; onClick: () => void }) {
  return <button type="button" className="icb" aria-label={label} title={label} onClick={onClick}><Ico i={i} s={20} /></button>;
}

export function Card({ children, className = '', style, dark }: { children: ReactNode; className?: string; style?: CSSProperties; dark?: boolean }) {
  return <section className={`card ${dark ? 'dark' : ''} ${className}`} style={style}>{children}</section>;
}
export const Grid = ({ cols, children, className = '', style }: { cols: string; children: ReactNode; className?: string; style?: CSSProperties }) => (
  <div className={`rl-grid ${className}`} style={{ gridTemplateColumns: cols, ...style }}>{children}</div>
);
export const Head = ({ title, children }: { title: ReactNode; children?: ReactNode }) => <div className="between"><h2>{title}</h2>{children}</div>;

/** Değer değişince kısa süreli vurgu (What-If etkisi) */
export function Flash({ v, children }: { v: string | number; children?: ReactNode }) {
  const prev = useRef(v);
  const [n, setN] = useState(0);
  useEffect(() => { if (prev.current !== v) { prev.current = v; setN((x) => x + 1); } }, [v]);
  return <span key={n} className={n ? 'flash' : undefined}>{children ?? v}</span>;
}

export interface MetricProps { icon: LucideIcon; tone?: Tone; label: string; value: string; note?: ReactNode; dark?: boolean; to?: string }
export function MetricCard({ icon, tone = 'n', label, value, note, dark, to }: MetricProps) {
  const c = `card metric${dark ? ' dark' : ''}`;
  const inner = <><div className="row"><IcoBox i={icon} t={dark ? 'dark' : tone} />{label}</div><div className="between"><div className="num"><Flash v={value} /></div>{note !== undefined && <small>{note}</small>}</div></>;
  return to ? <Link to={to} className={c}>{inner}</Link> : <div className={c}>{inner}</div>;
}
export const Metrics = ({ items }: { items: MetricProps[] }) => <div className="metrics" style={items.length === 4 ? undefined : { gridTemplateColumns: `repeat(${items.length}, 1fr)` }}>{items.map((m) => <MetricCard key={m.label} {...m} />)}</div>;

export const Tag = ({ t = 'n', children, title }: { t?: Tone; children: ReactNode; title?: string }) => <span className={`tag ${t}`} title={title}>{children}</span>;
export const LevelTag = ({ level }: { level: number }) => <Tag t={LEVELS[level].tone}>{LEVELS[level].label}</Tag>;

export function Hint({ t = 'g', icon = Info, title, children, sm }: { t?: Tone; icon?: LucideIcon; title: ReactNode; children?: ReactNode; sm?: boolean }) {
  return <div className={`hint ${t}${sm ? ' sm' : ''}`}><Ico i={icon} s={21} /><div><b>{title}</b>{children && <p>{children}</p>}</div></div>;
}
export const Big = ({ label, value, note }: { label: ReactNode; value: string; note?: ReactNode }) => <div><div className="sub">{label}</div><div className="big"><Flash v={value} /></div>{note && <p>{note}</p>}</div>;

/** Etiket / değer satırı */
export const KV = ({ k, children }: { k: ReactNode; children: ReactNode }) => <div className="line"><div className="between"><div className="sub">{k}</div><b>{children}</b></div></div>;
/** Simgeli liste satırı; to verilirse tıklanabilir */
export function Item({ icon, tone = 'n', title, detail, right, to, onClick }: { icon: LucideIcon; tone?: Tone; title: ReactNode; detail?: ReactNode; right?: ReactNode; to?: string; onClick?: () => void }) {
  const inner = <div className="between"><div className="row"><IcoBox i={icon} t={tone} /><div><b>{title}</b>{detail && <p>{detail}</p>}</div></div>{right}</div>;
  if (to) return <Link to={to} className="line" onClick={onClick}>{inner}</Link>;
  return onClick ? <button type="button" className="line" onClick={onClick}>{inner}</button> : <div className="line">{inner}</div>;
}
export const Spread = ({ children, className = '' }: { children: ReactNode; className?: string }) => <div className={`spread ${className}`}>{children}</div>;

export function Bar({ label, value, width, color = 'var(--pine)', to }: { label: ReactNode; value: ReactNode; width: number; color?: string; to?: string }) {
  return (
    <div style={{ padding: '7px 0' }}>
      <div className="between"><b>{to ? <Link to={to}>{label}</Link> : label}</b><div className="sub">{value}</div></div>
      <div className="track" style={{ marginTop: 9 }}><i style={{ width: `${Math.min(100, Math.max(0, width))}%`, background: color }} /></div>
    </div>
  );
}
export const Track = ({ p }: { p: number }) => <div className="track"><i style={{ width: `${Math.min(100, Math.max(0, p))}%`, background: '#406953' }} /></div>;

// ---------------------------------------------------------------- tablo
export interface Col<T> { h: ReactNode; c: (r: T) => ReactNode }
export function DataTable<T>({ cols, rows, rowKey, to, dense, empty, selected }: { cols: Col<T>[]; rows: T[]; rowKey: (r: T) => string; to?: (r: T) => string | null; dense?: boolean; empty?: ReactNode; selected?: string }) {
  if (rows.length === 0) return <>{empty ?? <EmptyState title="Kayıt bulunamadı" />}</>;
  return (
    <div className={`tablewrap${dense ? ' dense' : ''}`}>
      <table>
        <thead><tr>{cols.map((c, i) => <th key={i}>{c.h}</th>)}</tr></thead>
        <tbody>
          {rows.map((r) => {
            const href = to?.(r);
            const k = rowKey(r);
            return (
              <tr key={k} className={`${href ? 'click' : ''}${selected === k ? ' sel' : ''}`} tabIndex={href ? 0 : undefined} onClick={href ? () => navigate(href) : undefined} onKeyDown={href ? (e) => { if (e.key === 'Enter') navigate(href); } : undefined}>
                {cols.map((c, i) => <td key={i}>{c.c(r)}</td>)}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// ---------------------------------------------------------------- form
export function Field({ label, icon, error, children, hint }: { label: string; icon?: LucideIcon; error?: string | null; children: ReactNode; hint?: ReactNode }) {
  return <label>{label}<span className={`field${error ? ' err' : ''}`}>{children}{icon && <Ico i={icon} s={17} />}</span>{error ? <span className="err-msg" style={{ display: 'block' }} role="alert">{error}</span> : hint && <small style={{ display: 'block', marginTop: 5, fontWeight: 430 }}>{hint}</small>}</label>;
}
export const TextField = ({ label, icon, error, hint, ...p }: { label: string; icon?: LucideIcon; error?: string | null; hint?: ReactNode } & InputHTMLAttributes<HTMLInputElement>) => <Field label={label} icon={icon} error={error} hint={hint}><input {...p} /></Field>;
export function TextArea({ label, value, onChange, placeholder, error }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; error?: string | null }) {
  return <Field label={label} error={error}><textarea value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} /></Field>;
}
export function Select({ label, value, onChange, options, disabled }: { label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; disabled?: boolean }) {
  return <Field label={label} icon={ChevronDown}><select value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)}>{options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></Field>;
}
export const Toggle = ({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) => <button type="button" role="switch" aria-checked={on} aria-label={label} className="toggle" onClick={() => onChange(!on)} />;
export function Tabs<T extends string>({ value, onChange, items, label }: { value: T; onChange: (v: T) => void; items: { id: T; label: ReactNode }[]; label: string }) {
  return <div className="tabs" role="tablist" aria-label={label}>{items.map((i) => <button key={i.id} type="button" role="tab" aria-selected={i.id === value} onClick={() => onChange(i.id)}>{i.label}</button>)}</div>;
}
export function SearchBar({ label, value, onChange, placeholder }: { label?: string; value: string; onChange: (v: string) => void; placeholder: string }) {
  const id = useId();
  return <div>{label && <label htmlFor={id}>{label}</label>}<span className="field"><input id={id} aria-label={label ?? placeholder} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} /><Ico i={Search} s={17} /></span></div>;
}

// ---------------------------------------------------------------- pencere, çekmece
export function Modal({ onClose, children, drawer, label, width }: { onClose?: () => void; children: ReactNode; drawer?: boolean; label: string; width?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const el = ref.current;
    const list = () => [...(el?.querySelectorAll<HTMLElement>('a[href],button:not(:disabled),input,select,textarea,[tabindex="0"]') ?? [])];
    if (!el?.contains(document.activeElement)) (el?.querySelector<HTMLElement>('[autofocus],input,textarea') ?? el)?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); close.current?.(); }
      if (e.key !== 'Tab') return;
      const f = list();
      if (!f.length) return;
      const a = document.activeElement;
      if (e.shiftKey && (a === f[0] || a === el)) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && a === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    };
    document.addEventListener('keydown', key);
    const ov = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', key); document.body.style.overflow = ov; prev?.focus?.({ preventScroll: true }); };
  }, []);
  return (
    <div className="overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose?.(); }}>
      <div ref={ref} className={`card dialog${drawer ? ' drawer' : ''}`} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1} style={{ outline: 0, ...(width ? { width } : {}) }}>{children}</div>
    </div>
  );
}
export const Drawer = (p: { onClose: () => void; children: ReactNode; label: string }) => <Modal drawer {...p} />;
export const ModalHead = ({ title, onClose }: { title: string; onClose: () => void }) => <div className="between"><h2>{title}</h2><IconButton i={X} label="Kapat" onClick={onClose} /></div>;

/** Açılır menü: dışarı tıklayınca ve Esc ile kapanır */
export function Dropdown({ trigger, children, className, label, up }: { trigger: ReactNode; children: (close: () => void) => ReactNode; className: string; label: string; up?: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const out = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', out); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', out); document.removeEventListener('keydown', esc); };
  }, [open]);
  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button type="button" className={className} aria-haspopup="menu" aria-expanded={open} aria-label={label} onClick={() => setOpen(!open)}>{trigger}</button>
      {open && <div className="menu" role="menu" style={up ? { top: 'auto', bottom: 0, right: 'auto', left: 'calc(100% + 12px)' } : undefined}>{children(() => setOpen(false))}</div>}
    </div>
  );
}
export const MenuCheck = ({ on }: { on: boolean }) => (on ? <Ico i={Check} s={16} className="mla" /> : null);

// ---------------------------------------------------------------- durumlar
export function EmptyState({ title, children, icon }: { title: string; children?: ReactNode; icon?: LucideIcon }) {
  return <div className="empty">{icon && <IcoBox i={icon} t="n" />}<h3>{title}</h3>{children && <p style={{ marginTop: 0, maxWidth: 420 }}>{children}</p>}</div>;
}
/** Tam sayfa durum kartı (plan yok, izin yok, hata) */
export function StatePage({ icon, tone, title, text, tag, children, extra }: { icon: LucideIcon; tone: Tone; title: string; text: string; tag?: ReactNode; children: ReactNode; extra?: ReactNode }) {
  return (
    <Card className="grow center">
      <div className="col center" style={{ gap: 23 }}>
        <IcoBox i={icon} t={tone} className="xl" />
        <h1>{title}</h1>
        <div style={{ fontSize: 16, maxWidth: 515 }}><p style={{ margin: 0 }}>{text}</p></div>
        {tag}{extra}
        <div className="row wrap center">{children}</div>
      </div>
    </Card>
  );
}
export const Skeleton = ({ h, w }: { h: number; w: string }) => <div className="skeleton" style={{ height: h, width: w }} />;
export const Port = ({ h }: { h: number }) => <img className="port" src="/rearline/illustrations/liman.png" alt="" style={{ height: h }} />;
