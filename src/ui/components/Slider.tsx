import { useEffect, useState } from 'react';
import { editable, parseTr } from '../format';

export interface SliderProps { label: string; value: number; base: number; min: number; max: number; step: number; format: (v: number) => string; onChange: (v: number) => void; scale?: number }

/** Parametre kaydırıcısı: sürüklerken motor anında çalışır; kutuya değer de yazılabilir. base farklıysa mor gösterilir. */
export function Slider({ label, value, base, min, max, step, format, onChange, scale = 1 }: SliderProps) {
  const [text, setText] = useState<string | null>(null);
  useEffect(() => setText(null), [value]);
  const commit = () => {
    if (text === null) return;
    const v = parseTr(text);
    if (v !== null && v >= 0 && v / scale !== value) onChange(v / scale);
    setText(null);
  };
  const top = Math.max(max, value);
  const p = ((value - min) / (top - min)) * 100;
  const changed = Math.abs(value - base) > 1e-9;
  return (
    <div>
      <div className="between">
        <b>{label}</b>
        <input className={`valbox${changed ? ' changed' : ''}`} aria-label={`${label} değeri`} title={changed ? `Başlangıç: ${format(base)}` : 'Değer yazabilirsiniz'} value={text ?? format(value)}
          onFocus={(e) => { setText(editable(value * scale)); requestAnimationFrame(() => e.target.select()); }} onChange={(e) => setText(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') setText(null); }} />
      </div>
      <input type="range" aria-label={label} aria-valuetext={format(value)} min={min} max={top} step={step} value={value} style={{ '--p': `${p}%` } as React.CSSProperties} onChange={(e) => onChange(Number(e.target.value))} />
    </div>
  );
}

/** Sayı kutusu: Enter ya da odak kaybında motora gönderilir */
export function NumberField({ label, value, base, format, scale = 1, onChange, min = 0, max = Infinity, hint }: { label: string; value: number; base: number; format: (v: number) => string; scale?: number; onChange: (v: number) => void; min?: number; max?: number; hint?: string }) {
  const [text, setText] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { setText(null); setErr(null); }, [value]);
  const commit = () => {
    if (text === null) return;
    const v = parseTr(text);
    if (v === null) { setErr('Geçerli bir sayı girin.'); return; }
    const x = v / scale;
    if (x < min || x > max) { setErr(`${format(min)} ile ${Number.isFinite(max) ? format(max) : 'üst sınır yok'} arasında olmalı.`); return; }
    setErr(null); setText(null);
    if (x !== value) onChange(x);
  };
  const changed = Math.abs(value - base) > 1e-9;
  return (
    <label>
      <span className="between"><span>{label}</span>{changed && <small style={{ color: 'var(--purple)' }}>Başlangıç {format(base)}</small>}</span>
      <span className={`field${err ? ' err' : ''}`}>
        <input value={text ?? format(value)} inputMode="decimal" onFocus={(e) => { setText(editable(value * scale)); requestAnimationFrame(() => e.target.select()); }} onChange={(e) => setText(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { setText(null); setErr(null); } }} />
      </span>
      {err ? <span className="err-msg" role="alert">{err}</span> : hint && <small style={{ fontWeight: 430 }}>{hint}</small>}
    </label>
  );
}
