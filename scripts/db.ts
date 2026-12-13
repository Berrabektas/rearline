/**
 * Veritabanı komutları (sunucu gerekmez):
 *   npm run db:build    -> db/rearline.db dosyasını yazar (sqlite3 veya DB Browser ile açılabilir)
 *   npm run db:report   -> görünümleri terminalde tablo olarak gösterir
 *   npm run db:query -- "SELECT * FROM v_stock_status"
 *   npm run db:history  -> sentetik geçmişi (src/db/seed/history.json) yeniden üretir
 * Plan tabloları motorun başlangıç sonucuyla doldurulur; karar kaydı boştur (kararlar tarayıcıda verilir).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import initSqlJs from 'sql.js';
import { buildDatabase } from '../src/db/build';
import {
  actions, consumptionStats, costBaseline, dashboardKpis, decisionKpis, orderStatus, readOnlyQuery, stockStatus, supplierPerformance, tableCounts, voyageRisk,
} from '../src/db/queries';
import { governanceRules, scenario1 } from '../src/engine/data';
import { runEngine } from '../src/engine';

const [cmd = 'report', ...rest] = process.argv.slice(2);
const SQL = await initSqlJs();
const db = buildDatabase(SQL, scenario1, governanceRules, { result: runEngine(scenario1) });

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
  console.log('\nTüketim geçmişi'); console.table(consumptionStats(db).map((c) => ({ bilesen: c.component_id, gun: c.history_days, ortalama: c.hist_mean, varsayim: c.assumption, en_buyuk_sapma_pct: c.max_window_dev_pct, mc_bandi_pct: c.mc_consumption_pct, emniyet_alti_gun: c.days_below_safety, defter_farki: c.ledger_gap })));
  console.log('\nSefer riski'); console.table(voyageRisk(db).map((v) => ({ sefer: v.voyage_id, gemi: v.vessel_name, durum: v.status, hava: v.weather_score, sikisiklik: v.congestion_score, gecikme: v.delay_score, risk: v.risk_score, seviye: v.risk_level, gecikme_gun: v.delay_days })));
  console.log('\nAçık siparişler'); console.table(orderStatus(db).map((o) => ({ kod: o.order_code, bilesen: o.component_id, tedarikci: o.supplier_id, sefer: o.voyage_id, adet: o.quantity, durum: o.status, beklenen: o.expected_on, gecikme: o.delay_days, risk: o.risk_level })));
  console.log('\nTedarikçi performansı'); console.table(supplierPerformance(db).map((p) => ({ tedarikci: p.supplier_id, durum: p.status, teslim: p.delivered_orders, zamaninda: p.on_time_rate, guvenilirlik: p.reliability_score, ort_gecikme: p.avg_delay_when_late, gercek_sure: p.avg_actual_lead_days, soz: p.lead_time_days })));
  console.log('\nMaliyet tabanı'); console.table(costBaseline(db).map((c) => ({ bilesen: c.component_id, gecmis_birim: c.hist_unit_cost, kesintideki_pay_pct: c.hist_disrupted_share_pct, plan_adet: c.plan_qty, plan_birim: c.plan_unit_cost, fark_pct: c.plan_vs_hist_pct })));
  console.log('\nKarar KPI'); console.table([decisionKpis(db)]);
  console.log('\nAksiyon önerileri'); for (const a of actions(db)) console.log(`[${a.priority}] ${a.target_id} · ${a.action}\n    ${a.reason}`);
}
db.close();
