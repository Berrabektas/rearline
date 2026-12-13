/**
 * Veritabanı ekranı: veritabanı hazırken her sekme çizilir, sayılar görünümlerden gelir,
 * metinlerde uzun tire, NaN ve ondalık nokta yoktur. (Rota testi veritabanı yüklenmeden iskeleti çizer.)
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import initSqlJs, { type SqlJsStatic } from 'sql.js';
import { resolvePage } from '../RearlineApp';
import { parseHash, setServerHash } from '../router';
import { decisionStore } from '../../store/useDecisionStore';
import { useUiStore } from '../../store/useUiStore';
import { dbStore, snapshotOf, useDbStore } from '../../store/useDbStore';
import { systemRecords } from '../../store/views';
import { buildDatabase } from '../../db/build';
import type { AuditRecord } from '../../types/contract';

const ss = (s: unknown, get: () => unknown) => { (s as { getServerState: () => unknown }).getServerState = get; };
ss(decisionStore, () => decisionStore.getState());
ss(useUiStore, () => useUiStore.getState());
ss(dbStore, () => dbStore.getState());

let SQL: SqlJsStatic;
const load = (audit: AuditRecord[] = []) => {
  const st = decisionStore.getState();
  const db = buildDatabase(SQL, st.data, st.rules, { result: st.result, audit, system: systemRecords(st.result, audit, 0) });
  useDbStore.setState({ status: 'ready', error: null, snap: snapshotOf(db) });
  db.close();
};
const text = (r: string) => {
  setServerHash(`#${r}`); // sekme ve seçim adres sorgusundan okunur
  return renderToString(<>{resolvePage(parseHash(`#${r}`))}</>).replace(/<!-- -->/g, '').replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/&amp;/g, '&').replace(/&gt;/g, '>').replace(/\s+/g, ' ');
};
const TABS = ['', '?s=stok', '?s=gecmis', '?s=gecmis&c=CMP-105', '?s=siparis', '?s=tedarikci', '?s=sefer', '?s=karar', '?s=sema'];
const clean = (t: string) => {
  expect(t).not.toMatch(/—|NaN|undefined|Infinity|\[object/);
  // Ondalık nokta yok (binlik ayırıcı nokta, tarih, grafik ekseninde gün.ay ve saat serbest); rearline.test.tsx ile aynı ifade
  const dots = [...t.replace(/\d{2}\.\d{2}\.\d{4}/g, '').matchAll(/(?<![\dv.:-])\d+\.(?:\d{1,2}|\d{4,})(?![\d.])/g)].map((m) => m[0]).filter((x) => !/^([01]?\d|2[0-3])\.[0-5]\d$/.test(x) && !/^(0[1-9]|[12]\d|3[01])\.(0[1-9]|1[0-2])$/.test(x));
  expect(dots).toEqual([]);
};

beforeAll(async () => {
  SQL = await initSqlJs();
  decisionStore.getState().reset();
  load();
});
afterAll(() => { setServerHash('#/'); decisionStore.getState().reset(); useDbStore.setState({ status: 'idle', snap: null }); });

describe('Veritabanı ekranı, veritabanı hazır', () => {
  it('her sekme çizilir ve metinler temiz', () => {
    for (const t of TABS) clean(text(`/veri${t}`));
  });

  it('stok geçmişi: ortalama, Monte Carlo bandı ve defter tutarlılığı', () => {
    const t = text('/veri?s=gecmis');
    expect(t).toContain('9 / gün');
    expect(t).toContain('±%10 içinde');
    expect(t).toContain('Tutarlı');
    expect(t).toContain('CMP-101 · son 90 gün stok bakiyesi');
    expect(text('/veri?s=gecmis&c=CMP-105')).toContain('CMP-105 · son 90 gün stok bakiyesi');
  });

  it('tedarikçiler: ölçülen oran, puan ve darboğaz payı', () => {
    const t = text('/veri?s=tedarikci');
    expect(t).toContain('%62'); // SUP-01 güvenilirlik puanı
    expect(t).toContain('Kesintide');
    expect(t).toContain('Geçmiş maliyet tabanı');
    expect(t).toContain('Sipariş yok'); // CMP-101 siparişsiz
  });

  it('siparişler: açık siparişler ve son teslimler', () => {
    const t = text('/veri?s=siparis');
    expect(t).toContain('PO-2026-1201');
    expect(t).toContain('Son teslimler');
  });

  it('karar kaydı: insan kararı yokken veri yok, geri alma sonrası isabet', () => {
    expect(text('/veri?s=karar')).toContain('Veri yok');
    const st = decisionStore.getState();
    const c = st.result.components.find((x) => x.chosen.lines.some((l) => (st.result.authority.line_levels[`${l.component_id}:${l.supplier_id}`] ?? 0) === 0))!;
    const l = c.chosen.lines.find((x) => (st.result.authority.line_levels[`${x.component_id}:${x.supplier_id}`] ?? 0) === 0)!;
    load([{ id: 'A-1', timestamp: '2026-12-05T09:30:00.000Z', event: 'OVERRIDE', target_id: `${l.component_id}:${l.supplier_id}`, recommended_plan_id: c.chosen.id, rule_ids: ['R-01'], actor_role: 'Operatör', level: 0, reason: 'Fiyat teyit edilmedi' }]);
    const t = text('/veri?s=karar');
    expect(t).toContain('Geri alma / red');
    expect(t).toContain('Fiyat teyit edilmedi');
    expect(t).toContain('%50');
    clean(t);
    load();
  });

  it('şema: yeni tablolar ve görünümler listede', () => {
    const t = text('/veri?s=sema');
    for (const x of ['Stok hareketleri', 'Karar kaydı', 'Motor planı (satır)', 'v_consumption_stats', 'v_decision_kpis']) expect(t).toContain(x);
  });
});
