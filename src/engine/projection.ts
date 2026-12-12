/**
 * STOK PROJEKSİYONU
 * Ne yapar: Her bileşen için 0,25 günlük adımlarla planlama ufku boyunca stok simülasyonu.
 * Gecikmeli sevkiyat yeni ETA'da, yeni sipariş satırları teslim süresi (x gecikme çarpanı) sonunda gelir.
 * Altın referans: prototip/s1_karar_motoru_prototip.py -> simulate()
 *
 * Prototiple birebir aynı kurallar:
 *  - Varış zamanı t_k, [t, t+adım) aralığına düşen adımda stoğa eklenir (adım başında).
 *  - Aynı zamana düşen varışlar toplanır. Ufuk sonuna (H) veya sonrasına düşen varış hiç gelmez.
 *  - Her adımda tüketim = günlük tüketim x adım. Stok yetmezse eksik kısım gün cinsinden tükenmeye eklenir.
 */
import type { Component, Supplier, ProjectionPoint, StockStatus, GovernanceRulesRaw } from '../types/contract';

export function daysOfSupply(c: Component): number {
  return c.daily_consumption > 0 ? c.current_stock / c.daily_consumption : Infinity;
}

export function stockStatus(c: Component, g: GovernanceRulesRaw): StockStatus {
  const dos = daysOfSupply(c);
  if (dos <= g.critical_days_of_supply_threshold) return 'KRITIK';
  if (dos <= g.warning_days_of_supply_threshold) return 'UYARI';
  return 'NORMAL';
}

/** Bileşenin planlama ufku: target_coverage_days (yoksa yedek değer). */
export function horizonOf(c: Component, fallbackDays: number): number {
  return c.target_coverage_days ?? fallbackDays;
}

export interface SimLine {
  supplier: Supplier;
  qty: number;
  delayFactor: number; // 1 = zamanında, 2 = risk gerçekleşti
}

export interface SimResult {
  /** Stoğun karşılayamadığı toplam gün (E[SO] hesabının girdisi) */
  stockoutDays: number;
  /** Adım sonu stok seviyeleri (gün 0 dahil), grafik için */
  points: ProjectionPoint[];
  /** Stoğun ilk kez sıfıra düştüğü gün; hiç düşmezse null */
  firstStockoutDay: number | null;
}

const EPS = 1e-9;

export function simulate(c: Component, lines: SimLine[], horizonDays: number, step = 0.25): SimResult {
  let s = c.current_stock;
  const dd = c.daily_consumption;
  let so = 0;

  // Varış zamanı -> miktar (prototipteki dict ile aynı: ekleme sırası korunur, aynı anahtar toplanır)
  const arrivals = new Map<number, number>();
  const it = c.in_transit_delayed;
  if (it) arrivals.set(it.revised_eta_days, (arrivals.get(it.revised_eta_days) ?? 0) + it.quantity);
  for (const l of lines) {
    const t = l.supplier.lead_time_days * l.delayFactor;
    arrivals.set(t, (arrivals.get(t) ?? 0) + l.qty);
  }

  const points: ProjectionPoint[] = [{ day: 0, stock: s }];
  let firstStockoutDay: number | null = null;
  let t = 0;
  while (t < horizonDays - EPS) {
    for (const [k, q] of [...arrivals]) {
      if (t <= k && k < t + step) {
        s += q;
        arrivals.delete(k);
      }
    }
    const use = dd * step;
    if (s >= use) {
      s -= use;
    } else {
      // Prototipte dd = 0 olamaz (bölme hatası); burada çökmemek için korunur
      if (dd > 0) so += (use - s) / dd;
      if (firstStockoutDay === null) firstStockoutDay = dd > 0 ? t + s / dd : t;
      s = 0;
    }
    t += step;
    points.push({ day: t, stock: s });
  }
  return { stockoutDays: so, points, firstStockoutDay };
}
