import { useEffect, useLayoutEffect, useRef, useState } from 'react';

/** Sunucuda (testlerde) layout etkisi yoktur */
const useIsoLayout = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/** Grafik alanının gerçek ölçüsü: yazılar ölçeklenip bozulmasın diye SVG piksel ölçüsünde çizilir */
export function useSize<T extends HTMLElement>(w0: number, h0: number) {
  const ref = useRef<T>(null);
  const [size, set] = useState({ w: w0, h: h0 });
  useIsoLayout(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => { const w = Math.round(el.clientWidth); const h = Math.round(el.clientHeight); if (w > 0 && h > 0) set((s) => (s.w === w && s.h === h ? s : { w, h })); };
    read();
    const o = new ResizeObserver(read);
    o.observe(el);
    return () => o.disconnect();
  }, []);
  return { ref, ...size };
}

/** 0'dan başlayan, yuvarlak aralıklı eksen değerleri */
export function ticks(max: number, n = 4): number[] {
  if (!(max > 0)) return [0, 1];
  const raw = max / n;
  const m = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].map((x) => x * m).find((x) => x >= raw - 1e-9)!;
  return Array.from({ length: n + 1 }, (_, i) => i * step);
}
