/**
 * KÜRESEL STRES REJİMLERİ (WEF GRPS/EOS, VIX, GSCPI, GPR)
 * Endekse doğrudan eklenmez; regimes.json'daki çarpanlarla motor GİRDİLERİNİ değiştirir
 * (rota riski, tüketim, kapasite, fiyat, nakliye). Motor aynıdır; "normal" rejim girdiyi değiştirmez.
 * Kesintideki tedarikçiler de çarpılır (zaten plana girmezler). Orijinal veri asla değişmez.
 */
import type { Scenario1Data, Supplier, Regime, RegimeModifier } from '../types/contract';

function supplierMatches(s: Supplier, w: RegimeModifier['where']): boolean {
  if (!w) return true;
  if (w.route_mode && !w.route_mode.includes(s.route_mode)) return false;
  if (w.region_not_starts_with && s.region.startsWith(w.region_not_starts_with)) return false;
  return true;
}

function scaled(v: number, m: RegimeModifier): number {
  let x = v * m.factor;
  if (m.round === 'floor') x = Math.floor(x + 1e-9);
  if (m.max !== undefined) x = Math.min(m.max, x);
  return x;
}

/** Rejimi uygular ve yeni bir kopya döndürür. Rejim yoksa ya da çarpanı yoksa girdinin kendisi döner. */
export function applyRegime(d: Scenario1Data, regime: Regime | undefined | null): Scenario1Data {
  if (!regime || regime.modifiers.length === 0) return d;
  const out = structuredClone(d);
  for (const m of regime.modifiers) {
    if (m.target === 'COMPONENT') {
      for (const c of out.components) {
        const rec = c as unknown as Record<string, number>;
        if (typeof rec[m.field] === 'number') rec[m.field] = scaled(rec[m.field], m);
      }
    } else {
      for (const s of out.suppliers) {
        if (!supplierMatches(s, m.where)) continue;
        if (m.target === 'SUPPLIER') {
          const rec = s as unknown as Record<string, number>;
          if (typeof rec[m.field] === 'number') rec[m.field] = scaled(rec[m.field], m);
        } else {
          for (const cap of Object.values(s.capabilities)) {
            const rec = cap as unknown as Record<string, number>;
            if (typeof rec[m.field] === 'number') rec[m.field] = scaled(rec[m.field], m);
          }
        }
      }
    }
  }
  return out;
}

/** Denetim izi ve ekran için çarpanların okunur özeti */
export function regimeChanges(regime: Regime): { path: string; label: string; from: string; to: string }[] {
  return regime.modifiers.map((m, i) => ({
    path: `regime.${regime.id}.${i}`,
    label: m.label ?? `${m.target}.${m.field}`,
    from: 'x1',
    to: `x${String(m.factor).replace('.', ',')}`,
  }));
}
