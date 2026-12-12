import { useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { cn } from '@/lib/utils';

/**
 * Tek satır özet + "Ayrıntı" ile açılan içerik. İçerik kapalıyken de DOM'da (gizli) kalır:
 * ekran testleri ve ondalık nokta denetimi tüm metni görür.
 */
export function Details({ summary, children, label = 'Ayrıntı', className = '' }: { summary?: ReactNode; children: ReactNode; label?: string; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Collapsible open={open} onOpenChange={setOpen} className={cn('text-xs', className)}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 text-muted-foreground">{summary}</div>
        <CollapsibleTrigger className="inline-flex shrink-0 items-center gap-0.5 rounded-md px-1 text-xs font-medium text-foreground/70 hover:text-foreground">
          {label}
          <ChevronDown className={cn('size-3.5 transition-transform', open && 'rotate-180')} />
        </CollapsibleTrigger>
      </div>
      <CollapsibleContent forceMount className="pt-2 data-[state=closed]:hidden">
        {children}
      </CollapsibleContent>
    </Collapsible>
  );
}
