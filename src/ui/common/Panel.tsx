import type { ReactNode } from 'react';
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';

/** Tüm paneller için ortak kart: başlık 14 px medium, sağda isteğe bağlı eylem/özet */
export function Panel({ title, right, children, className = '', contentClassName = '' }: {
  title: ReactNode; right?: ReactNode; children: ReactNode; className?: string; contentClassName?: string;
}) {
  return (
    <Card className={cn('gap-3 py-4 shadow-[var(--shadow-card)] ring-border', className)}>
      <CardHeader className="px-4">
        <CardTitle className="text-sm font-medium">{title}</CardTitle>
        {right && <CardAction className="text-xs text-muted-foreground">{right}</CardAction>}
      </CardHeader>
      <CardContent className={cn('px-4', contentClassName)}>{children}</CardContent>
    </Card>
  );
}

/** Açıklama 12 px muted */
export function Muted({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={cn('text-xs text-muted-foreground', className)}>{children}</div>;
}

/** Bölüm etiketi (kart içinde) */
export function SectionLabel({ children }: { children: ReactNode }) {
  return <div className="text-[11px] font-medium text-muted-foreground">{children}</div>;
}
