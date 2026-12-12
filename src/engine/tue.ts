/**
 * TEDARİKÇİ UYGUNLUK ENDEKSİ (TUE) - TÜBİTAK 2209-A yönteminin uyarlaması
 * OECD (2008) bileşik endeks: 4 boyut (Maliyet, Zaman, Risk, Kapasite) -> 8 alt grup -> değişkenler.
 * Min-max normalizasyon (yüksek = uygun), EW (%25'er) ana model, BAP (tue.weights.json) duyarlılık modeli.
 * Tutarlılık: EW-BAP Spearman korelasyonu + öneri değişim analizi.
 * Percentile sınıflandırma KULLANILMAZ (5 bileşen, 6 tedarikçi); mutlak eşikler kullanılır.
 */
export interface TueScore {
  supplier_id: string;
  component_id: string;
  dims: { cost: number; time: number; risk: number; capacity: number };
  ew: number;
  bap: number;
}

/** TODO(A5) */
export function computeTue(): TueScore[] {
  return [];
}

export function spearman(a: number[], b: number[]): number {
  const rank = (x: number[]) => {
    const idx = x.map((v, i) => [v, i] as const).sort((p, q) => p[0] - q[0]);
    const r = new Array(x.length);
    idx.forEach(([, i], k) => (r[i] = k + 1));
    return r as number[];
  };
  const ra = rank(a), rb = rank(b), n = a.length;
  const d2 = ra.reduce((s, v, i) => s + (v - rb[i]) ** 2, 0);
  return n > 1 ? 1 - (6 * d2) / (n * (n * n - 1)) : 1;
}
