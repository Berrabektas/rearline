import { useEffect, useRef, useState } from 'react';
import type { AuthorityLevel, StockStatus } from '../../types/contract';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

export const LEVEL_LABEL: Record<AuthorityLevel, string> = { 0: 'Otonom', 1: 'Yönetici', 2: 'Kriz Masası' };
export const LEVEL_VARIANT = { 0: 'otonom', 1: 'yonetici', 2: 'kriz' } as const;
export const STATUS_VARIANT: Record<StockStatus, 'otonom' | 'yonetici' | 'kriz'> = { NORMAL: 'otonom', UYARI: 'yonetici', KRITIK: 'kriz' };
const DOT: Record<'otonom' | 'yonetici' | 'kriz', string> = { otonom: 'bg-otonom', yonetici: 'bg-yonetici', kriz: 'bg-kriz' };

/** Yetki rozeti (Badge varyantı). Seviye değişince kısa halka vurgusu. */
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
  const v = LEVEL_VARIANT[level];
  return (
    <Badge variant={v} title={title} className={cn(size === 'xs' && 'h-[18px] px-1.5 text-[11px]', flash && 'level-flash')}>
      <span className={cn('size-1.5 rounded-full', DOT[v])} />
      {LEVEL_LABEL[level]}
    </Badge>
  );
}

/** Stok durumu rozeti: Normal yeşil, Uyarı amber, Kritik kırmızı */
export function StatusBadge({ status, label }: { status: StockStatus; label: string }) {
  return <Badge variant={STATUS_VARIANT[status]} className="h-[18px] px-1.5 text-[11px]">{label}</Badge>;
}
