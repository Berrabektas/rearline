import { useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { useDecisionStore } from '../../store/useDecisionStore';
import { scenario1 } from '../../engine/data';
import { Panel } from '../common/Panel';
import { Slider } from '@/components/ui/slider';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { cn } from '@/lib/utils';
import { usd, num, int, days, pct, editable, parseTr } from '../format';

type Fmt = 'usd' | 'num' | 'int' | 'risk' | 'pct' | 'days';

function show(v: number, f: Fmt): string {
  if (f === 'usd') return usd(v);
  if (f === 'int') return int(v);
  if (f === 'risk') return num(v, 2);
  if (f === 'pct') return pct(v, 1);
  if (f === 'days') return days(v);
  return num(v, v % 1 === 0 ? 0 : 1);
}

/** tr-TR sayı kutusu: "0,08" ya da "50.000" yazılabilir; geçerli her girişte motor anında yeniden hesaplar. */
function TrNumberInput({ value, onCommit, changed, label }: { value: number; onCommit: (v: number) => void; changed: boolean; label: string }) {
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? editable(value);
  const invalid = draft !== null && parseTr(draft) === null;
  return (
    <Input
      type="text"
      inputMode="decimal"
      aria-label={label}
      aria-invalid={invalid || undefined}
      value={shown}
      onFocus={() => setDraft(editable(value))}
      onBlur={() => setDraft(null)}
      onChange={(e) => {
        setDraft(e.target.value);
        const v = parseTr(e.target.value);
        if (v !== null && v >= 0) onCommit(v);
      }}
      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      className={cn('h-7 w-24 px-2 text-right text-xs tabular-nums', changed && 'border-primary/60 font-medium')}
    />
  );
}

/** Kaydırıcı + sayı kutusu. Değişiklik anında setParam ile motora gider. */
function Field({ label, path, value, original, min, max, step, fmt }: {
  label: string; path: string; value: number; original: number; min: number; max: number; step: number; fmt: Fmt;
}) {
  const setParam = useDecisionStore((s) => s.setParam);
  const changed = Math.abs(value - original) > 1e-9;
  return (
    <div className="space-y-2 py-1.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <label className={cn('min-w-0', changed ? 'font-medium' : 'text-muted-foreground')}>
          {label}
          {changed && (
            <button className="ml-1.5 text-[11px] font-normal text-muted-foreground underline hover:text-foreground" onClick={() => setParam(path, original)} title="Paket değerine dön">
              paket: {show(original, fmt)}
            </button>
          )}
        </label>
        <TrNumberInput value={value} onCommit={(v) => setParam(path, v)} changed={changed} label={label} />
      </div>
      <Slider min={min} max={Math.max(max, value)} step={step} value={[value]} onValueChange={([v]) => setParam(path, v)} aria-label={label} />
    </div>
  );
}

function Group({ title, children, open: initial = true, tag, sub }: { title: string; children: ReactNode; open?: boolean; tag?: string; sub?: string }) {
  const [open, setOpen] = useState(initial);
  return (
    <Collapsible open={open} onOpenChange={setOpen} className="border-t py-2 first:border-t-0 first:pt-0">
      <CollapsibleTrigger className="flex w-full items-center justify-between gap-2 text-left text-sm font-medium">
        <span className="min-w-0 truncate">{title}</span>
        <span className="flex shrink-0 items-center gap-1">
          {tag && <Badge variant="kriz" className="h-[18px] px-1.5 text-[10px]">{tag}</Badge>}
          <ChevronDown className={cn('size-4 text-muted-foreground transition-transform', open && 'rotate-180')} />
        </span>
      </CollapsibleTrigger>
      {sub && <div className="truncate text-xs text-muted-foreground">{sub}</div>}
      <CollapsibleContent forceMount className="data-[state=closed]:hidden">{children}</CollapsibleContent>
    </Collapsible>
  );
}

/** Seçili bileşenin tüketimi ve stoğu, tedarikçilerin süre/kapasite/fiyat/riski, yönetişim eşikleri ve bütçe */
export default function WhatIfPanel() {
  const data = useDecisionStore((s) => s.data);
  const cid = useDecisionStore((s) => s.selectedComponentId);
  const c = data.components.find((x) => x.id === cid);
  const c0 = scenario1.components.find((x) => x.id === cid);
  if (!c || !c0) return null;
  const g = data.governance_rules;
  const g0 = scenario1.governance_rules;
  const sups = data.suppliers.filter((s) => cid in s.capabilities);

  return (
    <Panel title="What-If" right="Anında yeniden hesaplanır">
      <Group title="Yönetişim eşikleri ve bütçe">
        <Field label="Otonom onay limiti ($)" path="governance_rules.auto_approve_budget_limit" value={g.auto_approve_budget_limit} original={g0.auto_approve_budget_limit}
          min={0} max={g0.auto_approve_budget_limit * 4} step={1000} fmt="usd" />
        <Field label="Yönetici onay limiti ($)" path="governance_rules.manager_approve_budget_limit" value={g.manager_approve_budget_limit} original={g0.manager_approve_budget_limit}
          min={0} max={g0.manager_approve_budget_limit * 3} step={5000} fmt="usd" />
        <Field label="Otonom için en yüksek risk" path="governance_rules.max_acceptable_risk_for_auto" value={g.max_acceptable_risk_for_auto} original={g0.max_acceptable_risk_for_auto}
          min={0} max={1} step={0.01} fmt="risk" />
        <Field label="Otonom için en yüksek fiyat sapması (%)" path="governance_rules.max_budget_overrun_percent_for_auto" value={g.max_budget_overrun_percent_for_auto} original={g0.max_budget_overrun_percent_for_auto}
          min={0} max={100} step={1} fmt="pct" />
        <Field label="Acil bütçe ($)" path="governance_rules.total_emergency_budget_usd" value={g.total_emergency_budget_usd} original={g0.total_emergency_budget_usd}
          min={0} max={g0.total_emergency_budget_usd * 3} step={5000} fmt="usd" />
      </Group>

      <Group title={`Bileşen ${cid}`}>
        <Field label="Günlük tüketim (adet)" path={`${cid}.daily_consumption`} value={c.daily_consumption} original={c0.daily_consumption}
          min={0} max={Math.max(1, c0.daily_consumption * 3)} step={0.5} fmt="num" />
        <Field label="Mevcut stok (adet)" path={`${cid}.current_stock`} value={c.current_stock} original={c0.current_stock}
          min={0} max={Math.max(10, c0.current_stock * 3)} step={1} fmt="int" />
      </Group>

      {sups.map((s) => {
        const s0 = scenario1.suppliers.find((x) => x.id === s.id)!;
        const cap = s.capabilities[cid];
        const cap0 = s0.capabilities[cid] ?? cap;
        const off = s.status !== 'ACTIVE';
        return (
          <Group key={s.id} title={`${s.id} · ${s.route_mode}`} sub={s.name} open={false} tag={off ? 'Kesintide' : undefined}>
            <Field label="Teslim süresi (gün)" path={`${s.id}.lead_time_days`} value={s.lead_time_days} original={s0.lead_time_days}
              min={0} max={Math.max(20, s0.lead_time_days * 2)} step={0.5} fmt="days" />
            <Field label={`Kapasite (${cid}, adet)`} path={`${s.id}.capabilities.${cid}.max_capacity`} value={cap.max_capacity} original={cap0.max_capacity}
              min={0} max={Math.max(10, cap0.max_capacity * 3)} step={1} fmt="int" />
            <Field label={`Birim fiyat (${cid}, $)`} path={`${s.id}.capabilities.${cid}.unit_cost`} value={cap.unit_cost} original={cap0.unit_cost}
              min={0} max={cap0.unit_cost * 2.5} step={10} fmt="usd" />
            <Field label="Rota riski" path={`${s.id}.route_disruption_risk`} value={s.route_disruption_risk} original={s0.route_disruption_risk}
              min={0} max={1} step={0.01} fmt="risk" />
          </Group>
        );
      })}
    </Panel>
  );
}
