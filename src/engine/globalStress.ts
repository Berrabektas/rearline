/**
 * KÜRESEL STRES REJİMLERİ (hocanın önerisi: WEF GRPS/EOS, VIX, GSCPI, GPR)
 * Endekse doğrudan eklenmez; regimes.json'daki çarpanlarla girdileri değiştirir
 * (deniz rotası riski, tüketim, teslim süresi, nakliye maliyeti). Motor aynıdır.
 */
import type { Scenario1Data } from '../types/contract';

/** TODO(A6) */
export function applyRegime(d: Scenario1Data, regimeId: string): Scenario1Data {
  return d;
}
