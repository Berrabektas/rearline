/**
 * Tarayıcı içi SQLite (sql.js). Veritabanı, motorun o an gördüğü veriden (What-If + küresel stres) kurulur;
 * parametre değişince yeniden kurulur. Yalnızca karar değişince (onay, geri alma) plan ve karar kaydı tabloları
 * yeniden yazılır. Ekran görünüm sonuçlarını buradan okur, SQL yazmaz.
 * sql.js yalnızca Veritabanı ekranı açılınca yüklenir.
 */
import { createStore, useStore } from 'zustand';
import type { Database, SqlJsStatic } from 'sql.js';
import type { AuditRecord, DecisionResult, GovernanceRuleFile, Scenario1Data } from '../types/contract';
import { buildDatabase, writeDecisionData } from '../db/build';
import {
  actions, consumptionStats, costBaseline, dashboardKpis, decisionKpis, decisionLog, orderStatus, readOnlyQuery, recentDeliveries, riskWeights,
  stockBalanceSeries, stockStatus, supplierPerformance, tableCounts, viewNames, voyageRisk, type QueryResult,
} from '../db/queries';
import { systemRecords } from './views';

export interface DbSnapshot {
  kpis: ReturnType<typeof dashboardKpis>;
  stock: ReturnType<typeof stockStatus>;
  voyages: ReturnType<typeof voyageRisk>;
  orders: ReturnType<typeof orderStatus>;
  actions: ReturnType<typeof actions>;
  weights: ReturnType<typeof riskWeights>;
  tables: ReturnType<typeof tableCounts>;
  consumption: ReturnType<typeof consumptionStats>;
  balances: ReturnType<typeof stockBalanceSeries>;
  suppliers: ReturnType<typeof supplierPerformance>;
  deliveries: ReturnType<typeof recentDeliveries>;
  costs: ReturnType<typeof costBaseline>;
  decisions: ReturnType<typeof decisionKpis>;
  log: ReturnType<typeof decisionLog>;
  views: string[];
  builtAt: number;
}

interface DbState {
  status: 'idle' | 'loading' | 'ready' | 'error';
  error: string | null;
  snap: DbSnapshot | null;
  /** Veriyi, motor planını ve karar kaydını veritabanına yazar ve görünümleri okur. Aynı girdi için tekrar kurmaz. */
  sync: (input: SyncInput) => Promise<void>;
  /** Yalnızca okuma sorgusu; hata metni döner */
  run: (sql: string) => { ok: true; result: QueryResult } | { ok: false; error: string };
  /** sqlite dosyası olarak indirilecek bayt dizisi */
  exportBytes: () => Uint8Array | null;
}

export interface SyncInput {
  data: Scenario1Data;
  rules: GovernanceRuleFile;
  result: DecisionResult;
  audit: AuditRecord[];
  /** Sistem kayıtlarının zamanı (son değişiklik) */
  at: number;
}

let sqlPromise: Promise<SqlJsStatic> | null = null;
let db: Database | null = null;
let builtFrom: SyncInput | null = null;

/** Görünümleri okuyup ekranın anlık görüntüsünü üretir */
export function snapshotOf(d: Database): DbSnapshot {
  return {
    kpis: dashboardKpis(d), stock: stockStatus(d), voyages: voyageRisk(d), orders: orderStatus(d), actions: actions(d), weights: riskWeights(d),
    tables: tableCounts(d), views: viewNames(d), consumption: consumptionStats(d), balances: stockBalanceSeries(d), suppliers: supplierPerformance(d),
    deliveries: recentDeliveries(d), costs: costBaseline(d), decisions: decisionKpis(d), log: decisionLog(d), builtAt: Date.now(),
  };
}

async function loadSql(): Promise<SqlJsStatic> {
  if (!sqlPromise) {
    sqlPromise = (async () => {
      const [{ default: initSqlJs }, { default: wasmUrl }] = await Promise.all([import('sql.js'), import('sql.js/dist/sql-wasm.wasm?url')]);
      return initSqlJs({ locateFile: () => wasmUrl });
    })();
    sqlPromise.catch(() => { sqlPromise = null; });
  }
  return sqlPromise;
}

export const dbStore = createStore<DbState>()((set) => ({
  status: 'idle',
  error: null,
  snap: null,
  sync: async (input) => {
    const prev = builtFrom;
    const sameData = !!db && !!prev && prev.data === input.data && prev.rules === input.rules;
    if (sameData && prev.result === input.result && prev.audit === input.audit) return;
    set((s) => ({ status: s.snap ? s.status : 'loading', error: null }));
    try {
      const system = systemRecords(input.result, input.audit, input.at);
      const decisions = { result: input.result, audit: input.audit, system };
      if (sameData && db) {
        writeDecisionData(db, decisions);
      } else {
        const SQL = await loadSql();
        const next = buildDatabase(SQL, input.data, input.rules, decisions);
        db?.close();
        db = next;
      }
      builtFrom = input;
      set({ status: 'ready', snap: snapshotOf(db!) });
    } catch (e) {
      set({ status: 'error', error: e instanceof Error ? e.message : String(e) });
    }
  },
  run: (sql) => {
    if (!db) return { ok: false, error: 'Veritabanı henüz hazır değil.' };
    try {
      return { ok: true, result: readOnlyQuery(db, sql) };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) };
    }
  },
  exportBytes: () => db?.export() ?? null,
}));

/** React hook: useDbStore((s) => s.snap). getState/setState da üzerinde (useDecisionStore ile aynı kalıp). */
export const useDbStore = Object.assign(
  <T = DbState>(selector: (s: DbState) => T = (s) => s as unknown as T): T => useStore(dbStore, selector),
  dbStore,
);
