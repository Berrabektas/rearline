# Rearline veritabanı katmanı

Deniz yolu lojistiği ERP + Karar Destek Sistemi için SQLite veri katmanı. Sunucu, kurulum veya ayar gerekmez:
aynı şema tarayıcıda (sql.js, WebAssembly), Node betiğinde ve testte çalışır.

## Dosyalar

| Dosya | İçerik |
|---|---|
| `src/db/schema.sql` | 15 tablo: senaryo, eşik parametreleri, liman/depo, bileşen, stok, tedarikçi, tedarik yeteneği, kesinti, gemi, sefer, sipariş, risk ağırlığı, risk gözlemi, stres testi |
| `src/db/views.sql` | 6 görünüm: `v_params`, `v_stock_status`, `v_voyage_risk`, `v_order_status`, `v_action_recommendations`, `v_dashboard_kpis` |
| `src/db/seed/maritime.json` | Deniz lojistiği test verisi: 5 liman/depo, 4 gemi, 4 sefer, 5 risk gözlemi, 2 geçmiş sipariş |
| `src/db/build.ts` | Şemayı kurar, yarışma verisi + kural dosyası + test verisini yazar |
| `src/db/queries.ts` | Tipli sorgular, okuma sorgusu, veritabanından motor girdisini geri üretme |
| `src/store/useDbStore.ts` | Tarayıcıda veritabanını What-If verisiyle eşitler |
| `src/ui/pages/database.tsx` | `#/veri` ekranı: aksiyonlar, stok, siparişler, seferler, şema, sorgu |
| `scripts/db.ts` | Komut satırı |

## Komutlar

```bash
npm install
npm run db:build     # db/rearline.db dosyasını yazar (sqlite3, DB Browser for SQLite ile açılır)
npm run db:report    # görünümleri terminalde tablo olarak gösterir
npm run db:query -- "SELECT * FROM v_action_recommendations ORDER BY priority"
npm run dev          # ekranda: #/veri
npx vitest run src/db
```

## Veri nereden geliyor?

- **Yarışma verisinden** (`senaryo-1-tedarik-verisi.json`, değiştirilmez): bileşenler, stok, tedarikçiler, tedarik yetenekleri,
  kesinti olayı, yoldaki geciken sevkiyatlar (siparişler olarak), yetki eşikleri, hazır stres testleri.
- **Kural dosyasından** (`governance.rules.json`): kriz riski eşiği 0,55, eşik yakınlığı %5, kritik tükenme sınırı.
- **Test verisinden** (`src/db/seed/maritime.json`, sentetik): liman, gemi, sefer, risk gözlemleri, risk ağırlıkları, geçmiş siparişler.

Ekranda veritabanı, motorun o an gördüğü veriden kurulur (What-If ve küresel stres dahil). Parametre değişince yeniden kurulur.
Kapanan limanda bekleyen gemilerin yeni varış tarihi = planlanan varış + kesinti süresi; What-If'te süre değişince gemi gecikmesi de değişir.

## İlişkiler

```mermaid
erDiagram
  components ||--o{ stock_levels : "depoda"
  ports ||--o{ stock_levels : "konum"
  suppliers ||--o{ supplier_capabilities : "verebilir"
  components ||--o{ supplier_capabilities : "verilir"
  ports ||--o{ suppliers : "çıkış limanı"
  disruptions ||--o{ disruption_suppliers : "etkiler"
  suppliers ||--o{ disruption_suppliers : "etkilenir"
  ports ||--o{ disruptions : "kapanan liman"
  vessels ||--o{ voyages : "sefer yapar"
  suppliers ||--o{ voyages : "taşır"
  ports ||--o{ voyages : "çıkış, aktarma, varış"
  voyages ||--o{ orders : "taşınır"
  components ||--o{ orders : "sipariş"
  suppliers ||--o{ orders : "tedarik eder"
  voyages ||--o{ risk_assessments : "gözlem"
```

## Hesaplar (görünümlerde)

- **Stok ömrü** = stok / günlük tüketim. Durum: stok ömrü <= acil eşik (5 gün) Acil, <= izleme eşiği (8 gün) İzle. Motorla aynı.
- **Yeniden sipariş noktası** = emniyet stoğu + günlük tüketim x en kısa aktif tedarik süresi.
- **Tükenme tarihi** = senaryo tarihi + stok ömrü. Yoldaki sevkiyat bu tarihten sonra geliyorsa "tükenmeden önce karşılanmıyor".
- **Ağırlıklı risk** = (w_hava x hava + w_sıkışıklık x sıkışıklık + w_gecikme x gecikme) / (toplam ağırlık x 100), en son gözlem.
  Ağırlıklar 0,25 / 0,40 / 0,35 (ekip varsayımı, `risk_weights` tablosunda).
  Seviye: <= otonom risk sınırı (0,25) Düşük, <= kriz eşiği (0,55) Yükselmiş, üstü Kritik. Yetki kurallarıyla aynı eşikler.
- **Aksiyon önerisi** (öncelik 1 hemen, 2 bugün, 3 izle):
  1. Acil stok ve tükenmeden önce gelecek sevkiyat yok: en hızlı aktif tedarikçiye acil sipariş (ACIL_TEDARIK).
  2. Yeniden sipariş noktasının altında: sipariş ver (SIPARIS).
  3. Kritik riskli sefer ve üzerinde açık sipariş: Kriz Masası'na bildir, alternatif rota (ROTA_RISKI).
  4. Kesintideki tedarikçide açık sipariş: aktif tedarikçilerle yeniden planla (TEDARIKCI_KESINTI).
  5. Yükselmiş riskli sefer: izle (IZLE).

Eşiklerin hiçbiri SQL içinde sabit değildir; hepsi `policy_params` tablosundan okunur.
Aksiyon önerisi bir ön uyarıdır. Sipariş miktarı, tedarikçi bölüşümü ve onay seviyesi karar motorundan gelir.

## Test senaryosu (kritik risk + acil stok)

- Ana Aktarma Limanı kapalı (DIS-PORT-01). MV Akdeniz Yıldızı (VOY-2611) ve MV Pasifik Öncü (VOY-2612) limanda bekliyor,
  gecikme kesinti süresi kadar (12 gün), ağırlıklı risk %78 ve %82: **Kritik**. Bu değerler tedarikçilerin yarışma verisindeki rota riskine (0,78 ve 0,82) eşittir.
- CMP-105 stok ömrü 3 gün, CMP-101 4 gün: **Acil stok**. Geciken sevkiyatları 19.12 ve 20.12'de, stok 08.12 ve 09.12'de bitiyor.
- MV Ege Rüzgârı (VOY-2613) aktarmasız alternatif sefer, kış fırtınası uyarısı, risk %40,5: **Yükselmiş**.

## Tutarlılık testleri (`src/db/__tests__/database.test.ts`)

- Veritabanından geri üretilen motor girdisi yarışma dosyasıyla birebir aynıdır.
- Motor bu girdiyle altın değerleri verir: 349.930 $ / 480.976 $ / 482.300 $, portföy Kriz Masası.
- Görünümdeki stok durumu ve stok ömrü motorunkiyle aynıdır.
- Eşik parametresi değişince görünüm sonucu değişir (sabit eşik yok).
- Bütün tedarikçiler kesintideyken çökme yok.
- Okuma sorgusu yazma komutlarını reddeder.
