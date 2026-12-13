/**
 * Tarayıcı içi SQLite (sql.js). Veritabanı, motorun o an gördüğü veriden (What-If + küresel stres) kurulur;
 * parametre değişince yeniden kurulur. Ekran görünüm sonuçlarını buradan okur, SQL yazmaz.
 * sql.js yalnızca Veritabanı ekranı açılınca yüklenir.
 */
import { create } from 'zustand';
import type { Database, SqlJsStatic } from 'sql.js';
import type { GovernanceRuleFile, Scenario1Data } from '../types/contract';
import { buildDatabase } from '../db/build';
import { actions, dashboardKpis, orderStatus, readOnlyQuery, riskWeights, stockStatus, tableCounts, viewNames, voyageRisk, type QueryResult } from '../db/queries';

export interface DbSnapshot {
  kpis: ReturnType<typeof dashboardKpis>;
  stock: ReturnType<typeof stockStatus>;
  voyages: ReturnType<typeof voyageRisk>;
  orders: ReturnType<typeof orderStatus>;
  actions: ReturnType<typeof actions>;
  weights: ReturnType<typeof riskWeights>;
  tables: ReturnType<typeof tableCounts>;
  views: string[];
  builtAt: number;
}

interface DbState {
  status: 'idle' | 'loading' | 'ready' | 'error';
  error: string | null;
  snap: DbSnapshot | null;
  /** Veriyi veritabanına yazar ve görünümleri okur. Aynı veri için tekrar kurmaz. */
  sync: (data: Scenario1Data, rules: GovernanceRuleFile) => Promise<void>;
  /** Yalnızca okuma sorgusu; hata metni döner */
  run: (sql: string) => { ok: true; result: QueryResult } | { ok: false; error: string };
  /** sqlite dosyası olarak indirilecek bayt dizisi */
  exportBytes: () => Uint8Array | null;
}

let sqlPromise: Promise<SqlJsStatic> | null = null;
let db: Database | null = null;
let builtFrom: { data: Scenario1Data; rules: GovernanceRuleFile } | null = null;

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

export const useDbStore = create<DbState>((set) => ({
  status: 'idle',
  error: null,
  snap: null,
  sync: async (data, rules) => {
    if (builtFrom && builtFrom.data === data && builtFrom.rules === rules && db) return;
    set((s) => ({ status: s.snap ? s.status : 'loading', error: null }));
    try {
      const SQL = await loadSql();
      const next = buildDatabase(SQL, data, rules);
      db?.close();
      db = next;
      builtFrom = { data, rules };
      set({
        status: 'ready',
        snap: { kpis: dashboardKpis(db), stock: stockStatus(db), voyages: voyageRisk(db), orders: orderStatus(db), actions: actions(db), weights: riskWeights(db), tables: tableCounts(db), views: viewNames(db), builtAt: Date.now() },
      });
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
