/**
 * Rearline arayüzü: her adres birden çok motor durumunda çökmeden çizilir; metinlerde uzun tire, NaN,
 * ondalık nokta ve eski marka adı bulunmaz. Ekrandaki sayılar motor sonucuyla aynıdır.
 */
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { resolvePage } from '../RearlineApp';
import { parseHash } from '../router';
import { usd } from '../format';
import { decisionStore, effectiveData, parseSession } from '../../store/useDecisionStore';
import { useUiStore } from '../../store/useUiStore';
import { rankByTue, stockRows, supplierRows, systemRecords } from '../../store/views';

const ss = (s: unknown, get: () => unknown) => { (s as { getServerState: () => unknown }).getServerState = get; };
ss(decisionStore, () => decisionStore.getState());
ss(useUiStore, () => useUiStore.getState());

const st = () => decisionStore.getState();
const CMP = ['CMP-101', 'CMP-102', 'CMP-103', 'CMP-104', 'CMP-105'];
const ROUTES = [
  '/', '/kriz', '/kriz/aktif', '/kriz/yeni', '/kriz/DIS-PORT-01', '/kriz/DIS-PORT-01/etki', '/kriz/YOK',
  '/stok', '/stok/projeksiyon', ...CMP.flatMap((c) => [`/stok/${c}`, `/stok/${c}/mudahale`]),
  '/ag', '/ag/tedarikciler', '/ag/tedarikciler/SUP-01', '/ag/tedarikciler/SUP-04', '/ag/tedarikciler/YOK', '/ag/karsilastirma', '/ag/tue', '/ag/rotalar',
  '/karar', '/karar/siparisler', '/karar/butce', '/karar/ozet', ...CMP.flatMap((c) => [`/karar/${c}/alternatifler`, `/karar/${c}/gerekce`, `/karar/${c}/bolunmus`]),
  '/simulasyon', '/simulasyon/parametreler', '/simulasyon/karsilastirma', '/simulasyon/butce', '/simulasyon/duyarlilik', '/simulasyon/stres', '/simulasyon/kararlilik', '/simulasyon/kayitli',
  '/onay', '/onay/otonom', '/onay/ek-butce', '/onay/agac', '/onay/kriz/CMP-101', ...CMP.map((c) => `/onay/${c}`),
  '/analiz', '/analiz/finans', '/analiz/risk', '/analiz/rapor', '/gecmis', '/gecmis/A-9999',
  '/ayarlar', '/ayarlar/kullanicilar', '/ayarlar/kurallar', '/ayarlar/yanit', '/onay?m=yanit', '/ayarlar/veri', '/ayarlar/profil', '/yardim', '/veri', '/veri?s=stok', '/veri?s=sorgu', '/veri?s=gecmis', '/veri?s=gecmis&c=CMP-105', '/veri?s=tedarikci', '/veri?s=karar', '/metodoloji',
  ...['yukleniyor', 'kayit-yok', 'plan-yok', 'baglanti', 'eski-veri', 'yetki', 'hata', 'oturum', 'hesaplaniyor', 'acilis'].map((x) => `/durum/${x}`), '/boyle-bir-sayfa-yok',
];
const html = (r: string) => renderToString(<>{resolvePage(parseHash(`#${r}`))}</>);
const text = (r: string) => {
  const h = html(r);
  const attrs = [...h.matchAll(/(?:title|aria-label|placeholder)="([^"]*)"/g)].map((m) => m[1]);
  return [h.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, ' '), ...attrs].join(' ').replace(/&#x27;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ');
};
const DECIMAL_DOT = /(?<![\dv.:-])\d+\.(?:\d{1,2}|\d{4,})(?![\d.])/g;
const STOPPED = ['SUP-02', 'SUP-03', 'SUP-04', 'SUP-06'];

beforeEach(() => { st().reset(); decisionStore.setState({ audit: [] }); });
afterAll(() => st().reset());

const STATES: [string, () => void][] = [
  ['başlangıç', () => undefined],
  ['bütçe 0', () => st().setParam('governance_rules.total_emergency_budget_usd', 0)],
  ['bütçe 500.000', () => st().setParam('governance_rules.total_emergency_budget_usd', 500000)],
  ['TEST-1C', () => st().applyPreset('TEST-1C')],
  ['pandemi rejimi', () => st().setRegime('pandemi')],
  ['tüm tedarikçiler kesintide', () => STOPPED.forEach((s) => st().setSupplierStatus(s, 'DISRUPTED'))],
  ['kesinti 0 gün', () => st().setDisruptionDays(0)],
];

describe.each(STATES)('bütün adresler: %s', (_, go) => {
  it('çökmez, metinler temiz', () => {
    go();
    const bad: string[] = [];
    for (const r of ROUTES) {
      const t = text(r);
      const hit = t.match(/—|NaN|undefined|Infinity|\[object|AUTODEFENSE/);
      if (hit) bad.push(`${r}: ${t.slice(Math.max(0, hit.index! - 40), hit.index! + 30)}`);
      // Saat (22.41) ve tarih ekranda noktalıdır; yalnızca ondalık sayılar aranır
      for (const m of t.matchAll(DECIMAL_DOT)) if (!t.slice(m.index! - 6, m.index!).includes('Sürüm') && !/^([01]?\d|2[0-3])\.[0-5]\d$/.test(m[0])) bad.push(`${r}: ondalık nokta "${t.slice(Math.max(0, m.index! - 30), m.index! + 12)}"`);
    }
    expect(bad).toEqual([]);
  }, 60000);
});

describe('ekran motor sonucunu gösterir', () => {
  it('başlangıç: altın değerler', () => {
    const t = text('/karar');
    for (const x of ['349.930 $', '480.976 $', '132.300 $', '482.300 $', '203.250 $', '43.700 $', 'R-05']) expect(t).toContain(x);
    expect(usd(st().result.portfolio.total_cost_usd)).toBe('349.930 $');
  });
  it('bütçe 500.000: 492.060 ve koruma sağlandı', () => {
    st().setParam('governance_rules.total_emergency_budget_usd', 500000);
    expect(text('/simulasyon')).toContain('492.060 $');
    expect(text('/simulasyon')).toContain('Kritik koruma sağlandı');
    expect(text('/onay/ek-butce')).toContain('Ek bütçe gerekmiyor');
  });
  it('tüm tedarikçiler kesintide: uygun plan bulunamadı', () => {
    STOPPED.forEach((s) => st().setSupplierStatus(s, 'DISRUPTED'));
    expect(text('/karar')).toContain('Uygun plan bulunamadı');
    expect(text('/karar')).toContain('R-05');
  });
  it('TÜE puanı 0-100 aralığında gösterilir', () => {
    const top = rankByTue(supplierRows(st().result, st().data))[0];
    expect(top.tue!).toBeGreaterThan(1);
    expect(top.tue!).toBeLessThanOrEqual(100);
    expect(text('/ag/tedarikciler')).toContain(`${Math.round(top.tue!)} / 100`);
  });
});

describe('yeni senaryo eylemleri', () => {
  it('kesinti süresi yoldaki sevkiyatı da kaydırır; paketteki 12 gün başlangıçla aynı', () => {
    const base = st().result.portfolio.total_cost_usd;
    st().setDisruptionDays(2);
    const d = st().data;
    expect(d.disruption_event.expected_delay_days).toBe(2);
    expect(st().result.portfolio.total_cost_usd).not.toBe(base);
    st().setDisruptionDays(12);
    expect(st().result.portfolio.total_cost_usd).toBe(base);
  });
  it('tedarikçi kesintiye alınınca plana girmez', () => {
    st().setSupplierStatus('SUP-04', 'DISRUPTED');
    expect(st().result.components.flatMap((c) => c.chosen.lines).some((l) => l.supplier_id === 'SUP-04')).toBe(false);
  });
  it('senaryo yükleme ve sıfırlama', () => {
    st().setParam('governance_rules.total_emergency_budget_usd', 500000);
    const saved = structuredClone(st().data);
    st().reset();
    expect(st().result.portfolio.total_cost_usd).toBe(349930);
    st().loadScenario(saved, 'Bütçe testi');
    expect(st().result.portfolio.total_cost_usd).toBe(492060);
    const n = st().audit.length;
    st().reset();
    expect(st().audit.length).toBe(n + 1);
    st().reset();
    expect(st().audit.length).toBe(n + 1);
  });
});

describe('sistem kayıtları (denetim izi)', () => {
  const recs = () => systemRecords(st().result, st().audit, st().lastChangeAt);
  it('otonom satırlar ve R-06 bölünme gerekçesi geçmişte görünür', () => {
    expect(recs().filter((r) => r.event === 'AUTO_EXECUTE').map((r) => r.target_id).sort()).toEqual(['CMP-103:SUP-04', 'CMP-104:SUP-04']);
    expect(recs().some((r) => r.rule_ids.includes('R-06') && r.target_id.startsWith('CMP-105') && !!r.reason)).toBe(true);
    expect(text('/gecmis')).toContain('Otonom karar');
    expect(text('/gecmis/S-103-SUP-04')).toContain('R-01');
  });
  it('geri alınan satır ve yetkisi yükselen satır otonom listeden çıkar', () => {
    expect(st().decide('REVERT', 'CMP-103:SUP-04', 'deneme').ok).toBe(true);
    expect(recs().some((r) => r.target_id === 'CMP-103:SUP-04')).toBe(false);
    st().applyPreset('TEST-1C');
    expect(recs().some((r) => r.event === 'AUTO_EXECUTE' && r.target_id === 'CMP-103:SUP-04')).toBe(false);
  });
});

describe('ek bütçe onayı', () => {
  it('bütçe değişince eski onay geçerli sayılmaz', () => {
    expect(st().decide('APPROVE', 'PORTFOLIO').ok).toBe(true);
    expect(text('/onay/ek-butce')).toContain('Onaylandı');
    st().setParam('governance_rules.total_emergency_budget_usd', 400000);
    expect(text('/onay/ek-butce')).not.toContain('Onaylandı');
  });
});

describe('küresel stres ekran değerleri', () => {
  it('pandemide gösterilen tüketim, gösterilen stok ömrüyle tutarlı', () => {
    st().setRegime('pandemi');
    for (const r of stockRows(st().result, effectiveData(st()))) expect(r.stock / r.daily).toBeCloseTo(r.dos, 1);
    expect(effectiveData(st())).toBe(effectiveData(st()));
  });
});

describe('oturum kaydı', () => {
  it('geçerli kayıt okunur; bozuk, eksik veya başka veriye ait kayıt yok sayılır', () => {
    const ok = { data: st().data, regime: 'normal', audit: [], lastChangeAt: 1, activePreset: null, lastPreset: null };
    expect(parseSession(JSON.stringify(ok))?.regime).toBe('normal');
    for (const bad of [null, '', '{', '{}', JSON.stringify({ ...ok, regime: 'yok' }), JSON.stringify({ ...ok, data: { ...ok.data, suppliers: [] } })]) expect(parseSession(bad)).toBeNull();
  });
});
