import { useEffect, useRef, useState } from 'react';
import type { AuthorityLevel } from '../../types/contract';

export const LEVEL_LABEL: Record<AuthorityLevel, string> = { 0: 'Otonom', 1: 'Yönetici', 2: 'Kriz Masası' };

/** Seviye renkleri: Otonom yeşil, Yönetici amber, Kriz Masası kırmızı */
export const LEVEL_TONE: Record<AuthorityLevel, string> = {
  0: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/50',
  1: 'bg-amber-500/15 text-amber-300 border-amber-500/50',
  2: 'bg-red-500/15 text-red-300 border-red-500/60',
};

export const LEVEL_DOT: Record<AuthorityLevel, string> = { 0: 'bg-emerald-400', 1: 'bg-amber-400', 2: 'bg-red-400' };

/**
 * Yetki rozeti. Seviye değişince renk 300 ms'de geçer ve kısa bir halka ile vurgulanır,
 * böylece "Otonom -> Yönetici" değişimi gözle fark edilir.
 */
export function LevelBadge({ level, size = 'sm', title }: { level: AuthorityLevel; size?: 'xs' | 'sm'; title?: string }) {
  const prev = useRef(level);
  const [flash, setFlash] = useState(false);
  useEffect(() => {
    if (prev.current !== level) {
      prev.current = level;
      setFlash(true);
      const t = setTimeout(() => setFlash(false), 900);
      return () => clearTimeout(t);
    }
  }, [level]);
  const pad = size === 'xs' ? 'px-1.5 py-0 text-[10px]' : 'px-2 py-0.5 text-xs';
  return (
    <span
      title={title}
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded border font-medium transition-colors duration-300 ${pad} ${LEVEL_TONE[level]} ${flash ? 'level-flash' : ''}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full transition-colors duration-300 ${LEVEL_DOT[level]}`} />
      {LEVEL_LABEL[level]}
    </span>
  );
}
