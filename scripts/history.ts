/**
 * Sentetik geçmişi yeniden üretir ve src/db/seed/history.json dosyasına yazar.
 *   npm run db:history
 * Üretici sabit tohumludur; yarışma verisi değişmedikçe dosya aynı kalır.
 */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { generateHistory } from '../src/db/history';
import { scenario1 } from '../src/engine/data';

const h = generateHistory(scenario1);
const out = resolve(process.cwd(), 'src/db/seed/history.json');
// Okunur ama kısa: başlık girintili, tüketim dizisi ve her sipariş tek satır
const { orders, consumption, ...head } = h;
const body = JSON.stringify(head, null, 2).slice(0, -2);
const cons = Object.entries(consumption).map(([k, v]) => `    ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n');
const ords = orders.map((o) => `    ${JSON.stringify(o)}`).join(',\n');
writeFileSync(out, `${body},\n  "consumption": {\n${cons}\n  },\n  "orders": [\n${ords}\n  ]\n}\n`);

console.log(`Yazıldı: ${out}`);
console.log(`${h.start_on} .. ${h.end_on}, ${h.orders.length} teslim edilmiş sipariş`);
const by: Record<string, { n: number; late: number }> = {};
for (const o of h.orders) {
  const b = (by[o.supplier_id] ??= { n: 0, late: 0 });
  b.n++;
  if (o.delivered_on > o.due_on) b.late++;
}
console.table(Object.entries(by).map(([id, b]) => ({ id, siparis: b.n, zamaninda: b.n - b.late, oran: +((b.n - b.late) / b.n).toFixed(3), guvenilirlik: scenario1.suppliers.find((s) => s.id === id)?.reliability_score })));
