# KPI Kartı

Tanımlar `src/data/kpi.definitions.json`, hesaplar `src/engine/kpi.ts` içindedir. Ekran: Analizler > Hedefler.
Durum: hedefte ise **Hedefte**, hedeften en çok %20 sapmışsa **Sınırda**, daha fazlaysa **Hedef dışı**.

| KPI | Formül | Hedef | Başlangıç | Durum |
|---|---|---|---|---|
| KPI-01 Beklenen stok tükenme | Bütün bileşenlerin beklenen stoksuz günleri toplamı | ≤ 1 gün | 11,56 gün | Hedef dışı |
| KPI-02 Kritik stok tükenme oranı | 100 x beklenen stoksuz süresi ≥ 1 gün olan kritik bileşen / kritik bileşen sayısı | %0 | %33,3 (1/3) | Hedef dışı |
| KPI-03 Kriz karar süresi | Ölçülen: son onay zamanı - son plan değişikliği. Onay yoksa tahmin: tetiklenen en uzun SLA | ≤ 15 dk | 30 dk (tahmini) | Hedef dışı |
| KPI-04 Acil maliyet sapması | 100 x (ödenen birim fiyat tutarı / en düşük aktif fiyatla tutar - 1), nakliye hariç | ≤ %18 | %9,9 | Hedefte |
| KPI-05 Ceza önleme verimi | (siparişsiz ceza - planın cezası) / sipariş maliyeti | ≥ 2 x | 3,13 x | Hedefte |
| KPI-06 Otonom karar isabet oranı | 100 x geri alınmayan otonom karar / bütün otonom kararlar | ≥ %85 | Veri yok (ilk insan kararına kadar) | Veri yok |

## Senaryolara göre

| KPI | Başlangıç | TEST-1A talep | TEST-1B kapasite | TEST-1C limit | Bütçe 500.000 $ |
|---|---|---|---|---|---|
| KPI-01 (gün) | 11,56 | 15,61 | 16,52 | 11,56 | 7,56 |
| KPI-02 (%) | 33,3 | 66,7 | 66,7 | 33,3 | 0 |
| KPI-03 (dk, tahmini) | 30 | 30 | 30 | 30 | 30 |
| KPI-04 (%) | 9,9 | 1,9 | 10,8 | 9,9 | 15,5 |
| KPI-05 (x) | 3,13 | 2,68 | 3,11 | 3,13 | 2,91 |

## Nasıl okunmalı

- **KPI-01 ve KPI-02** bütçe yetersizliğini gösterir. 500.000 $ ile kritik bileşenlerin hepsi korunur (KPI-02 %0). KPI-01 yine hedefin üstünde kalır, çünkü kritik olmayan CMP-103 için bütçe kalmaz.
- **KPI-03** hedefi 15 dk, yönetici SLA'sı 30 dk. Yani SLA'yı tam kullanan bir onay hedefi tutturamaz. Hedefe ulaşmak için ya onay daha erken verilmeli ya da iki değer ekipçe uyumlu hale getirilmelidir.
- **KPI-05** 1 $ siparişin kaç dolarlık cezayı önlediğini gösterir.

## Hedeflerin dayanağı

Hedef değerler ekibin önerisidir; sektör ölçümüne dayanmaz ve işletmeyle birlikte kesinleştirilmelidir.
KPI-03'ün As-Is karşılaştırması (36-48 saat) proje varsayımıdır.
