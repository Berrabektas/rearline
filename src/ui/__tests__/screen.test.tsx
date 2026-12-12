/**
 * EKRAN DUMAN TESTİ: App sunucu tarafında HTML'e çevrilir; çökme yok, beklenen metinler var.
 * Ekran hesap yapmaz: gösterilen değerler store/runEngine sonucundan gelir.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { renderToString } from 'react-dom/server';
import App from '../../App';
import { useDecisionStore, decisionStore } from '../../store/useDecisionStore';

// zustand sunucu çiziminde varsayılan olarak İLK durumu kullanır; testte güncel durumu okusun
(decisionStore as unknown as { getServerState: () => unknown }).getServerState = () => decisionStore.getState();

const html = () => renderToString(<App />).replace(/<!-- -->/g, '').replace(/\xA0/g, ' ');
/** Etiketler çıkarılmış düz metin (plan satırları ayrı bölünmez span'lerde) */
const text = (h: string) => h.replace(/<[^>]+>/g, '');

describe('ana ekran', () => {
  beforeEach(() => {
    useDecisionStore.getState().reset();
    useDecisionStore.getState().selectComponent('CMP-105');
  });

  it('başlangıç: ek bütçe rozeti, 5 kart, varsayılan seçili bileşen 105, yedek uyarısı yok, uzun tire yok', () => {
    const h = html();
    expect(h).toContain('+132.300 $');
    expect(h).toContain('Ek bütçe gerekli (R-05)');
    expect(h).toContain('2/5'); // kritik bileşen
    expect(h).toContain('349.930 $');
    for (const id of ['CMP-101', 'CMP-102', 'CMP-103', 'CMP-104', 'CMP-105']) expect(h).toContain(id);
    expect(h).toContain('Plan karşılaştırması · CMP-105');
    expect(text(h)).toContain('SUP-02 x40 + SUP-04 x25 + SUP-06 x12');
    expect(h).not.toContain('Yedek kurallar kullanılıyor');
    expect(h).not.toContain('\u2014');
  });

  it('TEST-1C: 103 satırı Otonom -> Yönetici (R-02)', () => {
    useDecisionStore.getState().selectComponent('CMP-103');
    const before = html();
    expect(before).toMatch(/Satır seviyesi: <span[^>]*>Otonom<\/span> \(R-01\)/);
    useDecisionStore.getState().applyPreset('TEST-1C');
    const after = html();
    expect(after).toMatch(/Satır seviyesi: <span[^>]*>Yönetici<\/span> \(R-02\)/);
    expect(after).toContain('30.000 $'); // otonom limit kutusu ve kural metni
  });

  it('TEST-1A: 105 satırlarında "Otonom -> R-04 ile Kriz Masası"', () => {
    useDecisionStore.getState().applyPreset('TEST-1A');
    const h = html();
    expect(h).toMatch(/Satır seviyesi: <span[^>]*>Otonom<\/span> \(R-01\) → R-04 ile/);
  });

  it('Jüri sorusu: 105 SUP-02 + SUP-06, 103 siparişsiz, buton aktif', () => {
    useDecisionStore.getState().applyPreset('JURI');
    const h = html();
    expect(text(h)).toContain('SUP-02 x40 + SUP-06 x37');
    expect(h).toContain('Jüri sorusu');
    expect(useDecisionStore.getState().data.governance_rules.auto_approve_budget_limit).toBe(40000);
  });

  it('uç durumlar ekranı çökertmez: bütçe 0, tüm tedarikçiler kesintide', () => {
    useDecisionStore.getState().setParam('governance_rules.total_emergency_budget_usd', 0);
    expect(() => html()).not.toThrow();
    for (const s of ['SUP-02', 'SUP-03', 'SUP-04', 'SUP-06']) useDecisionStore.setState((st) => {
      const d = structuredClone(st.data); d.suppliers.find((x) => x.id === s)!.status = 'DISRUPTED'; return { data: d };
    });
    useDecisionStore.getState().setParam('governance_rules.total_emergency_budget_usd', 350000);
    const h = html();
    expect(h).toContain('kapasite yüzünden mümkün değil');
  });
});

describe('A5 panelleri', () => {
  beforeEach(() => {
    useDecisionStore.getState().reset();
    useDecisionStore.getState().selectComponent('CMP-105');
  });
  it('KPI şeridi, neden bu plan, karar kuyruğu, ek bütçe eğrisi başlığı, stok grafiği başlığı', () => {
    const h = html();
    expect(h).toContain('Kriz Karar Süresi');
    expect(h).toContain('tahmini (SLA)');
    expect(h).toContain('As-Is: 36-48 saat');
    expect(h).toContain('veri yok');
    expect(h).toContain('Neden bu plan · CMP-105');
    expect(h).toContain('Kapasite');
    expect(h).toContain('Karar kuyruğu ve denetim izi');
    expect(h).toContain('Ek bütçe eğrisi (R-05)');
    expect(h).toContain('Koruma bütçesi 482.300 $');
    expect(h).toContain('Stok projeksiyonu · CMP-105');
    expect(h).not.toContain('\u2014');
  });
  it('TEST-1C sonrası: aktif değişiklik şeridi ve son değişiklik özeti', () => {
    useDecisionStore.getState().applyPreset('TEST-1C');
    const h = html();
    expect(h).toContain('Aktif değişiklikler:');
    expect(h).toMatch(/Otonom limit <span[^>]*>50\.000 \$<\/span> → <span[^>]*>30\.000 \$<\/span>/);
    expect(h).toContain('(TEST-1C)');
    expect(h).toContain('Değişen yetki seviyeleri');
  });
  it('bütçe 500.000: R-05 yok, ek bütçe eğrisi gizli', () => {
    useDecisionStore.getState().setParam('governance_rules.total_emergency_budget_usd', 500000);
    expect(html()).not.toContain('Ek bütçe eğrisi (R-05)');
  });
});

describe('duyarlılık paneli', () => {
  it('butonla çalışır: özet cümle, 8 çubuk, işaretler, kırılma noktası; veri değişince eski uyarısı', () => {
    useDecisionStore.getState().reset();
    useDecisionStore.getState().selectComponent('CMP-103');
    expect(html()).toContain('Duyarlılık analizini çalıştır');
    useDecisionStore.getState().runSensitivity();
    const s = useDecisionStore.getState();
    expect(s.sensitivity!.result.bars).toHaveLength(8);
    expect(s.breakPoint!.component_id).toBe('CMP-103');
    let h = html();
    expect(h).toContain('Kararı en çok etkileyen değişken:');
    expect(h).toContain('yetki değişir');
    expect(h).toContain('Kırılma noktası · CMP-103');
    useDecisionStore.getState().computeBreakPoint('GOVERNANCE.auto_approve_budget_limit');
    h = html();
    expect(h).toMatch(/Azalışta: <span[^>]*>-%12,\d<\/span> değişimde yetki seviyesi değişiyor/);
    useDecisionStore.getState().setParam('CMP-101.daily_consumption', 10);
    expect(html()).toContain('Parametreler değişti');
  });
});

describe('TUE paneli', () => {
  it('sıralama, 4 boyut, kesintideki tedarikçi gri ve puansız, EW/BAP anahtarı, Spearman, öneri değişimi', () => {
    useDecisionStore.getState().reset();
    useDecisionStore.getState().setTueModel('EW');
    useDecisionStore.getState().selectComponent('CMP-101');
    let h = html();
    expect(h).toContain('Tedarikçi uygunluk endeksi · CMP-101');
    expect(h).toContain('Kararın ana ölçütü değildir');
    for (const d of ['Maliyet', 'Zaman', 'Risk', 'Kapasite']) expect(h).toContain(d);
    expect(h).toContain('kesintide, puanlanmadı'); // SUP-01 kesintide
    expect(h).toContain('Spearman korelasyonu:');
    expect(h).toMatch(/Öneri değişimi: <span[^>]*>var\. EW birincisi SUP-03, BAP birincisi SUP-02/);
    expect(h).toContain('Eşitlik bozucu bu çözümde seçimi değiştirmedi.');
    // EW sırası: SUP-03 önce; BAP'a geçince SUP-02 önce
    const order = (x: string) => [...x.matchAll(/<span class="font-medium">(SUP-\d+)<\/span>/g)].map((m) => m[1]);
    expect(order(h).slice(0, 2)).toEqual(['SUP-03', 'SUP-02']);
    useDecisionStore.getState().setTueModel('BAP');
    h = html();
    expect(h).toContain('Model: BAP (uzman ağırlığı)');
    expect(order(h).slice(0, 2)).toEqual(['SUP-02', 'SUP-03']);
    expect(order(h).slice(-1)).toEqual(['SUP-01']); // kesintideki en sonda
    useDecisionStore.getState().setTueModel('EW');
  });

  it('bütçe 300.000 $: eşitlik bozucunun değiştirdiği plan ekranda gerekçesiyle görünür', () => {
    useDecisionStore.getState().reset();
    useDecisionStore.getState().setParam('governance_rules.total_emergency_budget_usd', 300000);
    expect(html()).toMatch(/Eşitlik bozucu devrede: CMP-102 için .+ yerine TUE&#x27;si daha yüksek SUP-04 x43/);
    useDecisionStore.getState().reset();
  });
});

describe('küresel stres', () => {
  it('başlıkta dört rejim; seçilince aktif değişiklik şeridinde ve denetim izinde görünür', () => {
    useDecisionStore.getState().reset();
    let h = html();
    for (const l of ['Küresel stres', 'Normal', 'Jeopolitik', 'Pandemi', 'Finansal']) expect(h).toContain(l);
    useDecisionStore.getState().setRegime('jeopolitik');
    h = html();
    expect(h).toMatch(/Küresel stres: <span[^>]*>Jeopolitik<\/span>/);
    expect(h).toContain('Rejim değişti: Küresel stres: Normal → Jeopolitik (taslak çarpanlar)');
    useDecisionStore.getState().reset();
  });
});

describe('tedarik ağı', () => {
  it('SVG: depo, tedarikçiler, kesinti etiketi, plan miktarları; plan kartına gelince hayalet plan', () => {
    useDecisionStore.getState().reset();
    useDecisionStore.getState().selectComponent('CMP-105');
    let h = html();
    expect(h).toContain('Tedarik ağı · CMP-105');
    expect(h).toContain('>Depo</text>');
    expect(h).toContain('Kesintide');
    for (const q of ['x40', 'x25', 'x12']) expect(h).toContain(`>${q}</text>`);
    const eco = useDecisionStore.getState().result.components.find((c) => c.component_id === 'CMP-105')!.alternatives!.find((a) => a.strategy === 'ECONOMIC')!.plan!;
    useDecisionStore.getState().setHoveredPlan(eco.id);
    h = html();
    expect(h).toContain('Üzerine gelinen: ');
    expect(h).toContain('>x12 / x70</text>'); // SUP-06: seçilen 12, aday 70
    useDecisionStore.getState().setHoveredPlan(null);
  });
});

describe('kararlılık testi', () => {
  it('butonla çalışır: ilerleme, özet cümle, bileşen satırları; veri değişince eski uyarısı', async () => {
    useDecisionStore.getState().reset();
    expect(html()).toContain('Kararlılık testini çalıştır');
    const p = useDecisionStore.getState().runStability();
    expect(useDecisionStore.getState().stabilityProgress).not.toBeNull();
    await p;
    const s = useDecisionStore.getState();
    expect(s.stabilityProgress).toBeNull();
    expect(s.stability!.result.runs).toBe(500);
    const h = text(html());
    expect(h).toMatch(/Onay seviyesi 500 senaryonun %100(&#x27;|')ünde aynı./);
    expect(h).toContain('Tedarikçi seçimi bütçe sıkılığı nedeniyle hassas: %16 aynı (bileşen bazında %33-80).');
    expect(h).toContain('Bu yüzden tedarikçi seçimi insan onayına bırakılıyor.');
    expect(h).toContain('Aralıklar: tüketim ±%10, teslim süresi ±%20, risk ±%20 · 500 koşu · tohum 42');
    for (const c of ['CMP-101', 'CMP-105']) expect(h).toContain(c);
    useDecisionStore.getState().setParam('CMP-101.daily_consumption', 10);
    expect(html()).toContain('sonuç eski veriye ait');
  }, 30000);
});

describe('bekleyen kararlar', () => {
  it('başlangıç: 4 Yönetici · 2 Kriz Masası; kuyrukta CMP-101 ve ek bütçe talebi; onaylanınca sayaç düşer', () => {
    useDecisionStore.getState().reset();
    let h = text(html());
    expect(h).toContain('4 Yönetici · 2 Kriz Masası');
    expect(h).toContain('CMP-101 siparişsiz');
    expect(h).toContain('Ek bütçe talebi');
    expect(useDecisionStore.getState().decide('APPROVE', 'PORTFOLIO').ok).toBe(true);
    expect(useDecisionStore.getState().decide('REJECT', 'CMP-101', 'Kriz masası kabul etti').ok).toBe(true);
    h = text(html());
    expect(h).toContain('4 Yönetici · 0 Kriz Masası');
  });
});
