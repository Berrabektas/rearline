# Rearline veritabanı katmanı

Deniz yolu lojistiği ERP + Karar Destek Sistemi için SQLite veri katmanı. Sunucu, kurulum veya ayar gerekmez:
aynı şema tarayıcıda (sql.js, WebAssembly), Node betiğinde ve testte çalışır.

## Dosyalar

| Dosya | İçerik |
|---|---|
| `src/db/schema.sql` | 19 tablo: senaryo, eşik parametreleri, liman/depo, bileşen, stok, tedarikçi, tedarik yeteneği, kesinti, gemi, sefer, sipariş, stok hareketi, risk ağırlığı, risk gözlemi, stres testi, motor planı (bileşen, satır), karar kaydı |
| `src/db/views.sql` | 11 görünüm: `v_params`, `v_stock_status`, `v_voyage_risk`, `v_order_status`, `v_action_recommendations`, `v_dashboard_kpis`, `v_stock_ledger`, `v_consumption_stats`, `v_supplier_performance`, `v_cost_baseline`, `v_decision_kpis` |
| `src/db/seed/maritime.json` | Deniz lojistiği test verisi: 5 liman/depo, 4 gemi, 4 sefer, 5 risk gözlemi |
| `src/db/seed/history.json` | Sentetik geçmiş: 365 günlük tüketim, 206 teslim edilmiş sipariş (`src/db/history.ts` üretir, elle değiştirilmez) |
| `src/db/history.ts` | Geçmiş üreticisi: sabit tohumlu, yarışma verisinden türetir |
| `src/db/build.ts` | Şemayı kurar, yarışma verisi + kural dosyası + test verisi + geçmiş + motor planı + karar kaydını yazar |
| `src/db/queries.ts` | Tipli sorgular, okuma sorgusu, veritabanından motor girdisini geri üretme |
| `src/store/useDbStore.ts` | Tarayıcıda veritabanını What-If verisi, motor planı ve karar kaydıyla eşitler |
| `src/ui/pages/database.tsx` | `#/veri` ekranı: aksiyonlar, stok, stok geçmişi, siparişler, tedarikçiler, seferler, karar kaydı, şema, sorgu |
| `scripts/db.ts`, `scripts/history.ts` | Komut satırı |

## Komutlar

```bash
npm install
npm run db:build     # db/rearline.db dosyasını yazar (sqlite3, DB Browser for SQLite ile açılır)
npm run db:report    # görünümleri terminalde tablo olarak gösterir
npm run db:query -- "SELECT * FROM v_action_recommendations ORDER BY priority"
npm run db:history   # geçmişi yeniden üretir (yarışma verisi değişmedikçe aynı dosya çıkar)
npm run dev          # ekranda: #/veri
npx vitest run src/db
```

## Veri nereden geliyor?

- **Yarışma verisinden** (`senaryo-1-tedarik-verisi.json`, değiştirilmez): bileşenler, stok, tedarikçiler, tedarik yetenekleri,
  kesinti olayı, yoldaki geciken sevkiyatlar (siparişler olarak), yetki eşikleri, hazır stres testleri.
- **Kural dosyasından** (`governance.rules.json`): kriz riski eşiği 0,55, eşik yakınlığı %5, kritik tükenme sınırı.
- **Test verisinden** (`src/db/seed/maritime.json`, sentetik): liman, gemi, sefer, risk gözlemleri, risk ağırlıkları.
- **Sentetik geçmişten** (`src/db/seed/history.json`): 05.12.2025 - 04.12.2026 arası gün gün tüketim ve teslim edilmiş siparişler.
  Yarışma verisinden türetilir ve onunla birebir tutarlıdır (aşağıya bakın). Bileşen, tedarikçi veya depo eklemez.
- **Motor eklentilerinden** (`extensions.json`): kararlılık testinin tüketim bandı ±%10 (`mc_consumption_pct`).
- **Karar motorundan**: seçilen plan, satır yetki seviyeleri ve tetiklenen kurallar (`plan_components`, `plan_lines`).
- **Kullanıcıdan**: onay, geri alma, devir ve parametre değişikliği kayıtları (`decision_log`, kaynak USER); motor sonucundan
  türeyen otonom işlem ve bölünme gerekçesi kayıtları (kaynak SYSTEM).

Ekranda veritabanı, motorun o an gördüğü veriden kurulur (What-If ve küresel stres dahil). Parametre değişince yeniden kurulur;
yalnızca karar değişince (onay, geri alma) sadece plan ve karar kaydı tabloları yeniden yazılır. Karar kaydı sekme açık kaldıkça
saklanır (sessionStorage); tarayıcı kapanınca demo verisi gibi sıfırlanır.
Kapanan limanda bekleyen gemilerin yeni varış tarihi = planlanan varış + kesinti süresi; What-If'te süre değişince gemi gecikmesi de değişir.

## Sentetik geçmiş nasıl üretildi?

Başlangıç paketi hazır veriyi "doğrudan kullanmaya veya genişletmeye" izin verir; önemli olan darboğazın görünür olmasıdır.
Geçmiş bu yüzden yarışma verisini genişletir, değiştirmez. Üretici (`src/db/history.ts`) sabit tohumludur:

1. **Tüketim:** her bileşen için 365 gün, gürültü %8 (standart sapma). Toplam, ortalama tam olarak `daily_consumption` olacak şekilde düzeltilir.
2. **Teslimler:** bugünkü stoktan (`current_stock`) geriye doğru kurulur. Geriye giderken bakiye her gün tüketim kadar artar;
   teslim öncesi bakiye emniyet stoğunun %50-110'una inecekse o gün teslim yazılır. Böylece geçmiş tam olarak bugünkü stokta biter
   ve bakiye hiç eksiye düşmez. Sipariş büyüklüğü yoldaki sevkiyatın miktarı (yoksa 12 günlük tüketim), tedarikçi kapasitesiyle sınırlı.
3. **Tedarikçi:** teslimlerin %60'ı bileşenin en ucuz tedarikçisinden (kriz öncesi olağan kaynak), kalanı diğerlerinden sırayla.
4. **Zamanında teslim:** her tedarikçide round(güvenilirlik x sipariş sayısı) sipariş zamanında, kalanı 1 gün ve üstü gecikmeli
   (güvenilirlik düştükçe gecikme uzar). Sipariş tarihi = söz verilen gün - `lead_time_days`.
5. **Fiyat:** güncel teklif ±%3.

## Geçmişten çıkan bulgular (başlangıç verisiyle)

| Bulgu | Değer | Nereden |
|---|---|---|
| Geçmiş ortalama tüketim = motorun varsayımı | 5 bileşenin hepsinde fark %0 | `v_consumption_stats` |
| 14 günlük ortalamanın en büyük sapması | %5,4 - %7,9 | Monte Carlo ±%10 bandı bunu kapsıyor |
| Ölçülen zamanında teslim / güvenilirlik puanı | SUP-01 %61,2 / %62 ... SUP-02 %95 / %95 | `v_supplier_performance` |
| Geçmiş alımların kesintideki tedarikçilerden gelen payı | CMP-101 %58, CMP-102 %69, CMP-103 %58, CMP-105 %62, CMP-104 %0 | `v_cost_baseline` (darboğaz) |
| Plan birim fiyatı / geçmiş ortalama | CMP-102 +%13,1, CMP-103 +%20, CMP-105 +%24,8, CMP-104 -%2,8 | `v_cost_baseline` |
| Defter bakiyesi / bugünkü stok | 5 bileşenin hepsinde fark 0 | `v_consumption_stats` |

"Plan / geçmiş" farkı kriz öncesi olağan alıma göredir. KPI-04 (acil tedarik maliyet sapması) ise aynı bileşenin en ucuz
**aktif** tedarikçisine göre ölçülür; ikisi farklı sorulara cevap verir.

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
  components ||--o{ stock_movements : "hareket"
  orders ||--o| stock_movements : "teslim"
  components ||--|| plan_components : "motor planı"
  plan_components ||--o{ plan_lines : "satır"
  suppliers ||--o{ plan_lines : "önerilen"
  plan_lines ||--o{ decision_log : "onay, geri alma"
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

- **Tüketim istatistiği:** geçmiş ortalama, planlama ufku (`target_coverage_days`, 14 gün) uzunluğundaki kayan ortalamanın en büyük
  sapması (birikimli toplamla), emniyet stoğu altında geçen gün, defter bakiyesi ve bugünkü stokla farkı.
  `assumption_in_band`: motorun güncel tüketim varsayımı geçmiş ortalamanın ±`mc_consumption_pct` bandında mı (What-If ve
  küresel stres bandın dışına çıkarabilir; örneğin pandemi x1,20).
- **Tedarikçi performansı:** zamanında = teslim günü <= söz verilen gün. Oran, yarışma verisindeki güvenilirlik puanıyla yan yana.
- **Maliyet tabanı:** geçmiş adet ağırlıklı birim fiyat, kesintideki tedarikçilerden gelen pay, plan satırlarının ortalama birim fiyatı.
- **KPI-06 otonom karar isabeti** (`v_decision_kpis`), motordaki `applyAuditKpis` ile aynı tanım:
  insan kararı = kullanıcının Onayla'sı (yanıtsızlıkla sistemin uyguladığı hariç) veya Geri al / Reddet;
  otonom kararlar = şu anki otonom plan satırları + geri alınmış otonom satırlar (satır|plan anahtarı);
  isabet = 100 x (otonom kararlar - geri alınanlar) / otonom kararlar; insan kararı yoksa NULL ("veri yok").
  Override oranı = geri alma / insan kararı.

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
- Saklanan geçmiş dosyası üreticinin çıktısıyla aynıdır (deterministik).
- Geçmiş ortalama tüketim yarışma verisine, defter bakiyesi bugünkü stoğa eşittir; bakiye hiç eksiye düşmez.
- Monte Carlo tüketim bandı geçmiş dalgalanmayı kapsar; What-If tüketimi değişince bant dışı görünür, geçmiş değişmez.
- Her tedarikçinin ölçülen zamanında teslim oranı güvenilirlik puanına yuvarlama payı içinde eşittir (en az 10 sipariş).
- Plan tabloları motorun planı ve yetki seviyeleriyle aynıdır; KPI-06 SQL değeri motorun değeriyle aynıdır.
- Ekran testi (`src/ui/__tests__/database.page.test.tsx`) veritabanı hazırken her sekmeyi çizer.
