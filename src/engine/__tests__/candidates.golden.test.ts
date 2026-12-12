/**
 * ADAY LİSTESİ ALTIN TESTİ
 * Prototipin candidates() çıktısı (fixtures/prototype-candidates.json, `npm run prototip:export` ile üretilir)
 * TS generateCandidates() çıktısıyla aday aday karşılaştırılır:
 * sayı, sıra, strateji/seviye etiketi, satırlar (tedarikçi, miktar), maliyet, E[SO], ceza, en yüksek risk.
 * Fark varsa test hepsini listeler (ilk farkta durmaz).
 */
import { describe, it, expect } from 'vitest';
import fixture from './fixtures/prototype-candidates.json';
import { scenario1, extensions, cloneScenario, applyChange } from '../data';
import { generateCandidates, needLevels } from '../candidates';
import { horizonOf } from '../projection';
import type { CandidatePlan } from '../../types/contract';

interface ProtoCand { label: string; lines: [string, number][]; cost: number; so: number; pen: number; risk: number }
interface ProtoComp { component_id: string; need_bridge: number; need_full: number; candidates: ProtoCand[] }
interface ProtoScenario { name: string; changes: Record<string, number>; components: ProtoComp[] }

const STRAT: Record<string, string> = { HIZLI: 'FAST', EKONOMIK: 'ECONOMIC', GUVENLI: 'SAFE' };
const LEVEL: Record<string, string> = { K50: 'B50', K75: 'B75', KOPRU: 'BRIDGE', TAM: 'FULL' };

/** Prototip etiketi -> TS aday kimliği. 'SIPARIS YOK' -> 'CMP-xxx|NONE', 'HIZLI-KOPRU' -> 'CMP-xxx|FAST|BRIDGE' */
function protoId(cid: string, label: string): string {
  if (label === 'SIPARIS YOK') return `${cid}|NONE`;
  const [s, l] = label.split('-');
  return `${cid}|${STRAT[s]}|${LEVEL[l]}`;
}

function diffCandidate(cid: string, i: number, p: ProtoCand, t: CandidatePlan | undefined): string[] {
  const at = `${cid} aday#${i} (${p.label})`;
  if (!t) return [`${at}: TS'de yok`];
  const out: string[] = [];
  const pid = protoId(cid, p.label);
  if (t.id !== pid) out.push(`${at}: kimlik prototip=${pid} TS=${t.id}`);
  const pl = JSON.stringify(p.lines);
  const tl = JSON.stringify(t.lines.map((l) => [l.supplier_id, l.qty]));
  if (pl !== tl) out.push(`${at}: satırlar prototip=${pl} TS=${tl}`);
  if (p.cost !== t.cost_usd) out.push(`${at}: maliyet prototip=${p.cost} TS=${t.cost_usd}`);
  if (p.so !== t.expected_stockout_days) out.push(`${at}: E[SO] prototip=${p.so} TS=${t.expected_stockout_days}`);
  if (p.pen !== t.expected_penalty_usd) out.push(`${at}: ceza prototip=${p.pen} TS=${t.expected_penalty_usd}`);
  if (p.risk !== t.max_route_risk) out.push(`${at}: risk prototip=${p.risk} TS=${t.max_route_risk}`);
  return out;
}

/**
 * BİLİNEN FARKLAR (karar bekliyor, kendiliğinden düzeltilmedi)
 * ONDALIK: E[SO] x ceza = tam 90240,5. Python round() yarımı çifte yuvarlar (90240), JS Math.round yukarı (90241).
 * Paket senaryolarında (BAŞLANGIÇ, TEST-1A/B/C) ve JURI-ORNEK'te fark YOK.
 * Liste tam eşleşmeli: fark kaybolursa veya yeni fark çıkarsa test kırmızı olur.
 */
const KNOWN_DIFFS: Record<string, string[]> = {
  ONDALIK: ['CMP-101 aday#8 (EKONOMIK-TAM): ceza prototip=90240 TS=90241'],
};

const scenarios = (fixture as unknown as { scenarios: ProtoScenario[] }).scenarios;

describe('Aday listesi prototiple birebir', () => {
  it('fixture tüm senaryoları içeriyor (başlangıç + TEST-1A/B/C + ek kontroller)', () => {
    const names = scenarios.map((s) => s.name);
    for (const t of ['BASLANGIC', ...scenario1.stress_test_presets.map((p) => p.id)]) expect(names).toContain(t);
  });

  for (const sc of scenarios) {
    it(`${sc.name}: aday sayısı, sıra, miktar, maliyet, E[SO], ceza, risk`, () => {
      const d = cloneScenario();
      for (const [k, v] of Object.entries(sc.changes)) applyChange(d, k, v);
      const diffs: string[] = [];
      for (const pc of sc.components) {
        const c = d.components.find((x) => x.id === pc.component_id)!;
        const n = needLevels(c, horizonOf(c, extensions.planning_horizon_fallback_days));
        if (n.bridge !== pc.need_bridge || n.full !== pc.need_full) {
          diffs.push(`${c.id}: ihtiyaç prototip=${pc.need_bridge}/${pc.need_full} TS=${n.bridge}/${n.full}`);
        }
        const ts = generateCandidates(d, c, extensions);
        if (ts.length !== pc.candidates.length) {
          diffs.push(`${c.id}: aday sayısı prototip=${pc.candidates.length} TS=${ts.length}`);
        }
        pc.candidates.forEach((p, i) => diffs.push(...diffCandidate(c.id, i, p, ts[i])));
      }
      expect(diffs).toEqual(KNOWN_DIFFS[sc.name] ?? []);
    });
  }
});

describe('Aday planların TS eklentileri (prototipte olmayan alanlar)', () => {
  const d = cloneScenario();
  const all = d.components.flatMap((c) => generateCandidates(d, c, extensions));

  it('bölünmüş siparişlerin her satırında split_reason CAPACITY, tek satırlıda yok', () => {
    for (const p of all) {
      for (const l of p.lines) expect(l.split_reason).toBe(p.lines.length > 1 ? 'CAPACITY' : undefined);
    }
  });

  it('fiyat sapması referansı ACTIVE tedarikçilerin en düşük birim fiyatı', () => {
    const p = all.find((x) => x.id === 'CMP-105|FAST|BRIDGE')!;
    const dev = Object.fromEntries(p.lines.map((l) => [l.supplier_id, l.price_deviation_pct]));
    expect(dev['SUP-02']).toBeCloseTo(100 * (2600 / 2050 - 1), 9); // SUP-05 (1700) DISRUPTED, referans değil
    expect(dev['SUP-06']).toBe(0);
  });

  it('kesintideki tedarikçiler (SUP-01, SUP-05) hiçbir adayda yok', () => {
    for (const p of all) for (const l of p.lines) expect(['SUP-01', 'SUP-05']).not.toContain(l.supplier_id);
  });

  it('uç durum: tüm tedarikçiler kesintide -> yalnızca "sipariş yok", çökme yok', () => {
    const z = cloneScenario();
    for (const s of z.suppliers) s.status = 'DISRUPTED';
    for (const c of z.components) {
      const r = generateCandidates(z, c, extensions);
      expect(r.map((x) => x.id)).toEqual([`${c.id}|NONE`]);
    }
  });
});
