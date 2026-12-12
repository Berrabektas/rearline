/**
 * ALTIN TESTLER
 * Beklenen değerler Python prototipinden (prototip/s1_karar_motoru_prototip.py) alındı.
 * TypeScript motoru bitince it.todo'lar gerçek teste çevrilir.
 */
import { describe, it, expect } from 'vitest';
import { scenario1 } from '../data';
import { needLevels } from '../candidates';
import { daysOfSupply } from '../projection';

describe('Başlangıç durumu (bölüm 2.1)', () => {
  it('stok ömrü ve köprü ihtiyaçları', () => {
    const exp: Record<string, { dos: number; bridge: number; full: number }> = {
      'CMP-101': { dos: 4.0, bridge: 90, full: 108 },
      'CMP-102': { dos: 5.5, bridge: 85, full: 105 },
      'CMP-103': { dos: 7.0, bridge: 140, full: 180 },
      'CMP-104': { dos: 12.0, bridge: 16, full: 32 },
      'CMP-105': { dos: 3.0, bridge: 77, full: 91 },
    };
    for (const c of scenario1.components) {
      expect(daysOfSupply(c)).toBeCloseTo(exp[c.id].dos, 1);
      expect(needLevels(c, 14)).toEqual({ bridge: exp[c.id].bridge, full: exp[c.id].full });
    }
  });
});

describe('Portföy ve yetki (prototip çıktıları)', () => {
  it.todo('BAŞLANGIÇ: toplam 349.930 $, beklenen ceza 480.976 $, koruma bütçesi 482.300 $ -> R-05; 101 siparişsiz (R-04); 103 SUP-04 x140 OTONOM; 105 SUP-02 x40 + SUP-04 x25 + SUP-06 x12 YÖNETİCİ');
  it.todo('TEST-1A: toplam 348.060 $, koruma bütçesi 660.890 $; 105 SUP-06 x70 + SUP-04 x20, E[SO] 3.83 -> R-04 KRİZ MASASI');
  it.todo('TEST-1B: toplam 338.710 $, kritik koruma bu kapasitelerle MÜMKÜN DEĞİL -> R-05; 103 siparişsiz');
  it.todo('TEST-1C: 103 satırı (43.700 $) OTONOM -> YÖNETİCİ, diğer her şey başlangıçla aynı');
  it.todo('Bütçe 500.000 $: koruma bütçesi (482.300 $) sığıyor -> kritik koruma zorunlu kısıt, R-05 kalkar, toplam 492.060 $');
});
