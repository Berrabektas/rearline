/**
 * ADAY PLAN ÜRETİMİ
 * İhtiyaç seviyeleri: köprünün %50, %75, %100'ü ve TAM (köprü + güvenlik stoğu). Miktarlar Math.ceil ile yukarı yuvarlanır.
 * Ufuk: bileşenin target_coverage_days alanı.
 * Köprü = günlük tüketim x min(gecikmeli sevkiyatın yeni ETA'sı, ufuk) - mevcut stok.
 * Stratejiler: FAST (teslim süresi), ECONOMIC (birim fiyat), SAFE (rota riski) sırasıyla doldur.
 * Kapasite dolunca sıradaki tedarikçiye geç -> bölünmüş sipariş, split_reason = 'CAPACITY'.
 * 'Sipariş yok' da her zaman bir aday.
 * Fiyat sapması: referans = aynı bileşen için ACTIVE tedarikçilerin en düşük birim fiyatı.
 * Altın referans: prototip -> candidates()
 */
import type { Scenario1Data, Component, CandidatePlan, Extensions } from '../types/contract';

export function needLevels(c: Component, horizonDays: number): { bridge: number; full: number } {
  const T = c.in_transit_delayed ? Math.min(c.in_transit_delayed.revised_eta_days, horizonDays) : horizonDays;
  const bridge = Math.max(0, Math.ceil(c.daily_consumption * T - c.current_stock - 1e-9));
  const full = Math.max(0, Math.ceil(c.daily_consumption * T + c.safety_stock - c.current_stock - 1e-9));
  return { bridge, full };
}

/** TODO(A2) */
export function generateCandidates(d: Scenario1Data, c: Component, ext: Extensions): CandidatePlan[] {
  return [];
}
