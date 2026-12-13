# As-Is / To-Be: Kriz Anında Tedarik Kararı

**Durum:** Taslak. Rakamlar karar motorundan alınmıştır; As-Is adımları ekip varsayımıdır ve gerçek işletme ölçümü değildir.

## Özet

| | As-Is (bugün) | To-Be (Rearline) |
|---|---|---|
| Karar sahibi yanıt vermezse | Sipariş bekler, kimin karar vereceği belli değildir | Şirketin kurulumda belirlediği koşullar uygulanır |
| Plan seçimi | Elle, birkaç teklif üzerinden | Bütçe içindeki en düşük maliyet + beklenen ceza, tam arama |
| Onay | Sipariş büyüklüğüne bakılmadan aynı zincir | Otonom / Yönetici / Kriz Masası, 10 açık kural (R-01..R-10) |
| Gerekçe | E-posta ve toplantı notları | Her satırda kural numarası, değer ve eşik |
| "Ya şöyle olursa?" | Tablo yeniden hazırlanır | Parametre değişince anında yeniden hesap |

## As-Is süreç

```mermaid
flowchart LR
  A[Liman kapanır] --> B[Haber e-posta ve telefonla gelir]
  B --> C[Stoklar elle toplanır]
  C --> D[Tedarikçiler tek tek aranır]
  D --> E[Teklifler tabloda karşılaştırılır]
  E --> F[Toplantı beklenir]
  F --> G[Bütün siparişler aynı onay zincirinden geçer]
  G --> H[Sipariş verilir]
```

| Sorun | Sonucu |
|---|---|
| Stok ömrü ile teslim süresi aynı yerde görünmüyor | Hangi bileşenin önce biteceği geç anlaşılır |
| Gecikme riski paraya çevrilmiyor | Ucuz ama riskli teklif seçilebilir |
| Küçük ve büyük sipariş aynı onaydan geçiyor | 6.080 $'lık sipariş de toplantı bekler |
| Bütçenin yetip yetmediği en sonda çıkıyor | Ek bütçe talebi geç kalır |
| Gerekçe dağınık | Karar sonradan denetlenemez |

## To-Be süreç

```mermaid
flowchart TD
  A[Kesinti kaydı: DIS-PORT-01, 12 gün] --> B[Stok simülasyonu: 5 bileşen, 14 gün]
  B --> C[Aday planlar: tedarikçi, miktar, hız]
  C --> D[Risk: gecikirse teslim süresi 2 katı]
  D --> E[Portföy: bütçe içindeki en düşük toplam yük]
  E --> F{Yetki kuralları}
  F -->|R-01| G[Otonom: onay beklemez, sonradan geri alınabilir]
  F -->|R-02 / R-09| H[Yönetici onayı]
  F -->|R-03 / R-04 / R-10| I[Kriz Masası]
  E --> J{Kritik koruma bütçeye sığıyor mu?}
  J -->|Hayır, R-05| K[Ek bütçe talebi: Kriz Masası]
  H --> M{Yanıt geldi mi?}
  I --> M
  M -->|Evet| L[Denetim izi]
  M -->|Hayır| N[Yanıtsızlık koşulları: sistem uygular, vekile geçer, yükselir ya da bekler]
  N --> L
  G --> L
  K --> L
```

| Adım | Kim | Girdi | Çıktı | Ekran |
|---|---|---|---|---|
| 1. Kesintiyi gör | Sistem | Olay kaydı | Etkilenen tedarikçiler: SUP-01, SUP-05 | Kriz merkezi |
| 2. Stok ömrünü hesapla | Sistem | Stok, günlük tüketim | CMP-105 3 gün, CMP-101 4 gün | Stok yönetimi |
| 3. Planı kur | Sistem | Kapasite, fiyat, süre, risk, bütçe | 6 sipariş satırı, 349.930 $ | Karar merkezi |
| 4. Yetkiyi belirle | Sistem | R-01..R-10 | 2 otonom, 2 yönetici, 1 Kriz Masası (bileşen) | Onay merkezi |
| 5. Karar ver | Yönetici / Kriz Masası | Gerekçe, alternatifler | Onay veya gerekçeli müdahale | Onay merkezi |
| 5a. Yanıt yoksa | Sistem | Şirketin yanıtsızlık koşulları | Uygulama, devir veya bekletme kaydı | Onay merkezi |
| 6. Dene | Analist | Parametreler | Önceki ve yeni plan yan yana | Simülasyon |
| 7. İzle | Herkes | Denetim izi, KPI | Karar kaydı, rapor | Karar geçmişi, Analizler |

## Bu krizde fark (motor sonucu)

| | Hiç sipariş verilmezse | Önerilen plan |
|---|---|---|
| Sipariş maliyeti | 0 $ | 349.930 $ |
| Beklenen stoksuz kalma cezası | 1.578.000 $ | 480.976 $ |
| Toplam yük | 1.578.000 $ | 830.906 $ |

Önerilen plan 747.094 $ daha düşük yük üretir. Buna rağmen CMP-101 350.000 $'lık bütçede korunamaz:
14 günlük dönemin 10 günü stoksuz geçer. Üç kritik bileşenin hepsini korumak en az 482.300 $ ister, yani 132.300 $ ek bütçe gerekir.

## Geçiş için gerekenler

1. Stok ve tedarikçi verisinin ERP'den otomatik gelmesi (demoda yarışma paketi kullanılıyor).
2. Eşiklerin işletme tarafından onaylanması ([yetki matrisi](yetki-matrisi.md)).
3. Şirketin kendi yanıtsızlık koşullarını kurulumda belirlemesi.
4. Gerçek kullanıcı girişi ve kalıcı kayıt (demoda kayıtlar tarayıcı sekmesinde tutulur).
