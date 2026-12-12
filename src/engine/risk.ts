/**
 * RİSK MODELİ (iki durumlu)
 * Her sipariş satırında rota riski r olasılığıyla teslim süresi delay_multiplier katına çıkar.
 * En fazla 3 satır olduğundan tüm durumlar (en çok 8) tek tek hesaplanır.
 * Çıktı: beklenen stok tükenme günü E[SO]. Ceza = E[SO] x daily_stockout_penalty_usd.
 * Altın referans: prototip -> expected_stockout()
 */
import type { Component } from '../types/contract';
import type { SimLine } from './projection';

/** TODO(A2) */
export function expectedStockoutDays(c: Component, lines: Omit<SimLine, 'delayFactor'>[], horizonDays: number, delayMultiplier: number): number {
  return 0;
}
