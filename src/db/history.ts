/**
 * Geçmiş veri üreticisi: yarışma verisinden 365 günlük stok hareketi ve teslim edilmiş sipariş geçmişi türetir.
 * Sentetiktir ama yarışma verisiyle birebir tutarlıdır:
 *  - her bileşenin günlük tüketim ortalaması tam olarak senaryodaki daily_consumption değeridir,
 *  - geçmişin sonundaki stok bakiyesi tam olarak senaryodaki current_stock değeridir (geriye doğru kurulur, bakiye hiç eksiye düşmez),
 *  - her tedarikçinin zamanında teslim oranı round(reliability_score x sipariş sayısı) / sipariş sayısıdır,
 *  - sipariş süresi tedarikçinin lead_time_days değeri, fiyatlar güncel teklif ±price_noise_pct.
 * Sabit tohumludur: aynı girdi her zaman aynı çıktıyı verir. Sonuç src/db/seed/history.json olarak saklanır
 * (npm run db:history). Test, saklanan dosyanın bu üreticinin çıktısıyla aynı olduğunu denetler.
 * Buradaki sayılar iş kuralı eşiği değil, sentetik veri üretim ayarıdır; dosyanın "generator" alanına da yazılır.
 */
import type { Scenario1Data } from '../types/contract';

export const HISTORY_CONFIG = {
  /** Geçmiş uzunluğu (gün); simülasyon gününden bir gün önce biter */
  days: 365,
  seed: 20261205,
  /** Günlük tüketim gürültüsü (standart sapma, % ortalama) */
  noise_pct: 8,
  /** Teslimlerin bu payı bileşenin en ucuz tedarikçisinden (kriz öncesi olağan kaynak) */
  primary_share: 0.6,
  /** Geçmiş birim fiyatın güncel tekliften en çok sapması (%) */
  price_noise_pct: 3,
  /** Yolda sevkiyatı olmayan bileşende olağan sipariş büyüklüğü = günlük tüketim x bu kadar gün */
  cycle_days: 12,
} as const;

export interface HistoryOrder {
  order_code: string;
  component_id: string;
  supplier_id: string;
  quantity: number;
  unit_cost_usd: number;
  ordered_on: string;
  due_on: string;
  delivered_on: string;
}
export interface HistorySeed {
  _not: string;
  generator: typeof HISTORY_CONFIG & { source: string };
  start_on: string;
  end_on: string;
  /** Geçmişin ilk günü başındaki bakiye (devir) */
  opening: Record<string, number>;
  /** Günlük tüketim, start_on'dan başlayarak gün gün */
  consumption: Record<string, number[]>;
  orders: HistoryOrder[];
}

const addDays = (iso: string, days: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

/** mulberry32: küçük, deterministik sözde rastgele üreteç */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateHistory(scenario: Scenario1Data, cfg = HISTORY_CONFIG): HistorySeed {
  const rnd = rng(cfg.seed);
  const normal = () => (rnd() + rnd() + rnd() + rnd() - 2) * Math.sqrt(3); // ortalama 0, standart sapma 1
  const N = cfg.days;
  const sim = scenario.simulation_date;
  const start = addDays(sim, -N);
  const dayOf = (i: number) => addDays(start, i);

  const consumption: Record<string, number[]> = {};
  const opening: Record<string, number> = {};
  type Receipt = { component_id: string; supplier_id: string; quantity: number; day: number };
  const receipts: Receipt[] = [];

  for (const c of scenario.components) {
    const m = c.daily_consumption;
    // 1) Günlük tüketim: gürültülü, sonra toplam tam olarak m x N olacak şekilde düzeltilir (ortalama = m)
    const q = Array.from({ length: N }, () => Math.max(0, Math.round(m * (1 + (cfg.noise_pct / 100) * normal()))));
    let diff = Math.round(m * N) - q.reduce((a, b) => a + b, 0);
    while (diff !== 0) {
      const i = Math.floor(rnd() * N);
      if (diff > 0) { q[i]++; diff--; } else if (q[i] > 0) { q[i]--; diff++; }
    }
    consumption[c.id] = q;

    // 2) Teslimler: bugünkü stoktan geriye doğru. Bakiye her gün tüketim kadar artar (geriye giderken);
    //    teslim öncesi bakiye taban seviyesine inecekse o gün teslim yazılır.
    const caps = scenario.suppliers
      .filter((s) => s.capabilities[c.id])
      .map((s) => ({ id: s.id, cost: s.capabilities[c.id].unit_cost, cap: s.capabilities[c.id].max_capacity }))
      .sort((a, b) => a.cost - b.cost || a.id.localeCompare(b.id));
    if (!caps.length) { opening[c.id] = c.current_stock + q.reduce((a, b) => a + b, 0); continue; }
    const others = caps.slice(1);
    let rr = 0;
    const base = c.in_transit_delayed?.quantity ?? Math.round((m * cfg.cycle_days) / 10) * 10;
    const next = () => {
      const s = others.length && rnd() >= cfg.primary_share ? others[rr++ % others.length] : caps[0];
      const qty = Math.max(1, Math.min(s.cap, Math.round((base * (0.9 + 0.2 * rnd())) / 5) * 5));
      const floor = c.safety_stock * (0.5 + 0.6 * rnd());
      return { s, qty, floor };
    };
    let plan = next();
    let close = c.current_stock;
    for (let d = N - 1; d >= 0; d--) {
      let open = close + q[d];
      if (open - plan.qty >= plan.floor) {
        open -= plan.qty;
        receipts.push({ component_id: c.id, supplier_id: plan.s.id, quantity: plan.qty, day: d });
        plan = next();
      }
      close = open;
    }
    opening[c.id] = close;
  }

  // 3) Zamanında teslim: her tedarikçide round(güvenilirlik x n) sipariş zamanında, kalanı 1 gün ve üstü gecikmeli
  const orders: Omit<HistoryOrder, 'order_code'>[] = [];
  for (const s of scenario.suppliers) {
    const mine = receipts.filter((r) => r.supplier_id === s.id).sort((a, b) => a.day - b.day || a.component_id.localeCompare(b.component_id));
    const n = mine.length;
    const late = new Set<number>();
    const order = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    order.slice(0, n - Math.round(s.reliability_score * n)).forEach((i) => late.add(i));
    const maxDelay = Math.max(1, Math.round((1 - s.reliability_score) * 10));
    mine.forEach((r, i) => {
      const delay = late.has(i) ? 1 + Math.floor(rnd() * maxDelay) : 0;
      const delivered = dayOf(r.day);
      const due = addDays(delivered, -delay);
      const unit = s.capabilities[r.component_id].unit_cost;
      orders.push({
        component_id: r.component_id, supplier_id: s.id, quantity: r.quantity,
        unit_cost_usd: Math.round(unit * (1 + (cfg.price_noise_pct / 100) * (2 * rnd() - 1))),
        ordered_on: addDays(due, -Math.round(s.lead_time_days)), due_on: due, delivered_on: delivered,
      });
    });
  }

  // 4) Sipariş kodu: verilme tarihine göre, yıl içinde sıra numarası (açık siparişler PO-2026-1201'den başlar)
  orders.sort((a, b) => a.ordered_on.localeCompare(b.ordered_on) || a.component_id.localeCompare(b.component_id) || a.supplier_id.localeCompare(b.supplier_id));
  const perYear: Record<string, number> = {};
  const coded = orders.map((o) => {
    const y = o.ordered_on.slice(0, 4);
    perYear[y] = (perYear[y] ?? 0) + 1;
    return { order_code: `PO-${y}-${String(perYear[y]).padStart(4, '0')}`, ...o };
  });

  return {
    _not: 'Sentetik geçmiş: src/db/history.ts tarafından yarışma verisinden üretildi (npm run db:history). Elle değiştirmeyin. Ortalama tüketim, son bakiye ve zamanında teslim oranı yarışma verisiyle tutarlıdır.',
    generator: { ...cfg, source: scenario.scenario_id },
    start_on: start,
    end_on: dayOf(N - 1),
    opening,
    consumption,
    orders: coded,
  };
}
