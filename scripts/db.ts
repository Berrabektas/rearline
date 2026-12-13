/**
 * Veritabanı komutları (sunucu gerekmez):
 *   npm run db:build    -> db/rearline.db dosyasını yazar (sqlite3 veya DB Browser ile açılabilir)
 *   npm run db:report   -> görünümleri terminalde tablo olarak gösterir
 *   npm run db:query -- "SELECT * FROM v_stock_status"
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import initSqlJs from 'sql.js';
import { buildDatabase } from '../src/db/build';
import { actions, dashboardKpis, orderStatus, readOnlyQuery, stockStatus, tableCounts, voyageRisk } from '../src/db/queries';
import { governanceRules, scenario1 } from '../src/engine/data';

const [cmd = 'report', ...rest] = process.argv.slice(2);
const SQL = await initSqlJs();
const db = buildDatabase(SQL, scenario1, governanceRules);

if (cmd === 'build') {
  const out = resolve(process.cwd(), 'db/rearline.db');
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, Buffer.from(db.export()));
  console.log(`Yazıldı: ${out}`);
  console.table(tableCounts(db));
} else if (cmd === 'query') {
  const r = readOnlyQuery(db, rest.join(' '));
  console.table(r.rows.map((row) => Object.fromEntries(r.columns.map((c, i) => [c, row[i]]))));
  if (r.truncated) console.log('İlk 200 satır gösterildi.');
} else {
  console.log('\nGösterge özeti'); console.table([dashboardKpis(db)]);
  console.log('\nStok durumu'); console.table(stockStatus(db).map((s) => ({ bilesen: s.component_id, stok: s.on_hand, emniyet: s.safety_stock, ysn: s.reorder_point, stok_omru: s.days_of_supply, durum: s.stock_status, tukenme: s.stockout_on, yoldaki: s.inbound_qty, gelis: s.next_expected_on })));
  console.log('\nSefer riski'); console.table(voyageRisk(db).map((v) => ({ sefer: v.voyage_id, gemi: v.vessel_name, durum: v.status, hava: v.weather_score, sikisiklik: v.congestion_score, gecikme: v.delay_score, risk: v.risk_score, seviye: v.risk_level, gecikme_gun: v.delay_days })));
  console.log('\nSipariş durumu'); console.table(orderStatus(db).map((o) => ({ kod: o.order_code, bilesen: o.component_id, tedarikci: o.supplier_id, sefer: o.voyage_id, adet: o.quantity, durum: o.status, beklenen: o.expected_on, gecikme: o.delay_days, risk: o.risk_level })));
  console.log('\nAksiyon önerileri'); for (const a of actions(db)) console.log(`[${a.priority}] ${a.target_id} · ${a.action}\n    ${a.reason}`);
}
db.close();
