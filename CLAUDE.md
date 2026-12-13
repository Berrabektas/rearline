# AUTODEFENSE Senaryo 1 - Kriz Anı Tedarik Karar Destek Sistemi

Bu dosya Claude Code için proje bağlamıdır. Her oturumda önce bunu oku.

## Problem (kısa)
Ana aktarma limanı 12 gün kapalı (DIS-PORT-01). 5 kritik bileşenin stoğu birkaç gün içinde bitiyor.
6 tedarikçiden (2'si kesintide) hangi miktarda, hangi rotayla sipariş verileceğini öneren ve her siparişin
yetki seviyesini (Otonom / Yönetici / Kriz Masası) belirleyen canlı karar destek ekranı yapıyoruz.
Veri: `src/data/senaryo-1-tedarik-verisi.json` (yarışma paketinden, DEĞİŞTİRME).

## Jüri neye puan veriyor
HSD 35 (motor 15, canlı What-If 12, açıklanabilirlik 8), YBS 35, kural-kod bütünlüğü 12, takas yönetimi 8, sunum 10.
Zorunlu: parametre değişince anında yeniden hesap, kararın gerekçesi, tetiklenen yetki seviyesi ekranda.
Yasak: sabit kodlanmış sonuç. Uyarı: aşırı mühendislik (login, sunuculu veritabanı, ücretli harita API yok). Veritabanı sunucusuz SQLite olarak var, aşağıya bak.

## Ekip ve dosya sahipliği (paralel çalışma)
- Taraf A (İrem, bu repo): `src/engine/`, `src/ui/`, `src/store/`, `src/types/`
- Taraf B (YBS): `src/data/governance.rules.json`, `explain.templates.json`, `kpi.definitions.json`,
  `tue.weights.json`, `regimes.json`, `docs/`
- A, B'nin dosyalarındaki eşikleri ASLA koda yazmaz; her zaman JSON'dan okur.
- B'nin dosyası boşsa/eksikse motor varsayılanla çalışır (`engine/defaultRules.ts`), çökmez.
- `src/types/contract.ts` ortak sözleşmedir: var olan alan silinmez/yeniden adlandırılmaz, yalnızca eklenir.

## Motor akışı (src/engine)
1. `projection.ts` stok simülasyonu (0,25 gün adım, 14 gün ufuk), stok ömrü (DOS), durum (5/8 gün eşikleri)
2. `candidates.ts` ihtiyaç seviyeleri (köprünün %50/%75/%100'ü + TAM) x strateji (FAST/ECONOMIC/SAFE),
   kapasite dolunca bölünmüş sipariş (split_reason CAPACITY), "sipariş yok" adayı
3. `risk.ts` iki durumlu risk: olasılık r ile teslim süresi x2; E[SO] tüm durumlar üzerinden; ceza = E[SO] x günlük ceza
4. `portfolio.ts` her bileşenden bir plan, min(maliyet + beklenen ceza), maliyet <= acil bütçe, tam sayım; ek bütçe eğrisi
5. `governance.ts` R-01..R-10 kural dosyasından; satır -> bileşen -> portföy; tetiklenen kural ID'leri
6. `sensitivity.ts` Tornado (+-%10, +-%25), plan/yetki değişimi
7. `tue.ts` Tedarikçi Uygunluk Endeksi (EW/BAP, OECD bileşik endeks, Spearman)
8. `globalStress.ts` küresel stres rejimleri (regimes.json), `stability.ts` Monte Carlo kararlılık
9. `explain.ts` şablon açıklamalar, `kpi.ts` KPI'lar, `index.ts` runEngine orkestrasyonu

## Altın referans
`prototip/s1_karar_motoru_prototip.py` motorun Python referansıdır. TypeScript motoru aynı girdide aynı
planları, maliyetleri ve yetki seviyelerini vermeli. Beklenen değerler `src/engine/__tests__/golden.test.ts`.
Çalıştır: `npm run prototip` (Windows) veya `npm run prototip:unix`

Prototipten bilinen sonuçlar (başlangıç, bütçe 350.000 $):
- Toplam 349.930 $, beklenen ceza 480.976 $; CMP-101 siparişsiz (beklenen 10 gün tükenme) -> R-04
- Koruma bütçesi (kritikleri E[SO] < 1 ile koruyan en ucuz plan) 482.300 $ > 350.000 $ -> R-05 ek bütçe talebi
- CMP-103: SUP-04 x140 = 43.700 $ OTONOM; TEST-1C (otonomi 30.000 $) ile YÖNETİCİ olur
- CMP-105: SUP-02 x40 + SUP-04 x25 + SUP-06 x12 = 203.250 $, bölünmüş, YÖNETİCİ
- Bütçe 500.000 $: koruma sığar, kritik koruma zorunlu kısıt olur, toplam 492.060 $

## Kilitlenmiş teknik kararlar (13.45 sonrası)
1. Yuvarlama: tüm sipariş miktarları Math.ceil (Python prototipi de math.ceil kullanır). Banker's rounding taklidi yok.
2. Eşiklerin tek kaynağı: effectiveParams = { ...scenario.governance_rules, ...governance.rules.json params }.
   Senaryo alanları (bütçe, otonom/yönetici limit, risk 0,25, sapma %15, DOS eşikleri) yalnızca yarışma verisinden ve
   What-If'ten gelir; kural dosyasında yalnızca ek eşikler var (0,55 kriz riski, %5 yakınlık, kritik E[SO] 1). Çakışma yok.
   TEST-1C bu yüzden ekranda çalışır.
3. R-05 tanımı: koruma bütçesi = kritik bileşenlerin hepsini E[SO] < critical_max_expected_stockout_days ile koruyan
   EN UCUZ planın maliyeti. Koruma bütçesi > acil bütçe ise R-05. Koruma mümkün değilse (kapasite) de R-05.
4. Optimizasyon politikası: koruma bütçeye sığıyorsa kritik koruma ZORUNLU kısıttır; sığmıyorsa bütçe içinde
   min(maliyet + ceza) seçilir ve R-05 üretilir.
5. Ufuk: her bileşenin target_coverage_days alanı (extensions.planning_horizon_fallback_days yalnızca yedek).
6. Kurallar prototiple aynı: R-01 sapma %15 ve R-02 risk 0,55 prototipe de eklendi.
7. R-04 bileşen kuralı, o bileşenin tüm satırlarını (satır seviyesi otonom olsa bile) Kriz Masası'na çeker.
8. R-07 koşulu motorda hesaplanır (satır tutarı/riski herhangi bir eşiğe %5'ten yakın).
9. Strateji adları: prototip HIZLI/EKONOMIK/GUVENLI = sözleşme FAST/ECONOMIC/SAFE. split_reason prototipte yok, TS'de eklenir.
10. Windows'ta prototip: npm run prototip (py ile). Mac/Linux: npm run prototip:unix

## Yetki kuralları (değerler governance.rules.json'da)
R-01 satır <= otonom limit VE risk <= 0,25 VE fiyat sapması <= %15 -> Otonom
R-02 satır <= yönetici limit VE risk <= 0,55 -> Yönetici
R-03 aksi -> Kriz Masası
R-04 CRITICAL bileşende E[SO] >= 1 gün -> bileşenin tüm satırları Kriz Masası
R-05 koruma bütçesi > acil bütçe (veya koruma mümkün değil) -> ek bütçe talebi
R-06 bölünmüş sipariş yalnızca kapasite/süre gerekçesiyle, gerekçe loglanır
R-07 tutar veya risk eşiğe %5'ten yakın -> "eşik sınırında" uyarısı
R-08 önemi HIGH bileşende E[SO] >= 1 gün -> yöneticiye bildirim (seviye vermez, onay istemez)
R-09 bölünmüş siparişin toplamı > otonom limit -> düşük satırlar Yönetici
R-10 bölünmüş siparişin toplamı > yönetici limiti -> bütün satırlar Kriz Masası
Fiyat sapması referansı: aynı bileşen için ACTIVE tedarikçilerin en düşük birim fiyatı (sabit nakliye hariç).

## Kodlama kuralları
- Motor saf TypeScript, React import etmez, deterministik (Monte Carlo sabit tohumlu).
- Ekran hesap yapmaz; yalnızca `useDecisionStore` ve `runEngine` sonucunu gösterir.
- Arayüz dili Türkçe; metinlerde uzun tire (em dash) kullanma.
- Her modül bitince `npm test` yeşil olmalı; her adım ayrı commit.
- Uç durumlarda çökme yok: bütçe 0, tüm tedarikçiler kesintide -> "uygun plan yok, R-05".

## Rearline arayüzü (12.12.2026)
Ürün adı ekranda Rearline'dır; "AUTODEFENSE" kullanıcıya gösterilmez. 69 ekranlık tasarım paketi motora bağlandı.
- Giriş noktası `src/ui/RearlineApp.tsx` (`resolvePage` adres eşlemesi). Adresler hash tabanlı: `#/stok/CMP-101?durum=kritik`.
  Filtre, sekme ve pencereler adres sorgusunda tutulur (`setQuery`), böylece geri dönünce korunur. Ek router bağımlılığı yok.
- `src/ui/pages/` sayfalar, `components/` ortak bileşenler, `layout/` kabuk (menü, üst bar, arama, bildirim),
  `charts/` ölçüye duyarlı SVG grafikler, `styles/` tasarım değişkenleri. Yeni stiller `.rl` kök sınıfı altında yaşar.
- `src/store/views.ts`: ekranların gösterdiği bütün türetilmiş veri buradan gelir; sayfa içinde hesap yapılmaz.
- `src/store/useUiStore.ts`: demo oturumu, rol, tercihler, kayıtlı senaryolar, kriz taslakları, bütçe talepleri
  (localStorage `rearline.ui.v1`).
- What-If verisi ve karar geçmişi sekme açık kaldıkça saklanır (sessionStorage `rearline.session.v1`); sonuç yeniden hesaplanır.
- Sistem kayıtları (`systemRecords`): otonom satırlar ve R-06 gerekçesi motor sonucundan türetilir, geçmişte "Sistem" altında görünür.
- Küresel stres çarpanlı veri için `effectiveData` / `e.eff` kullanılır; `data` yalnızca What-If girdisidir.
- `useDecisionStore` ekleri: `setDisruptionDays` (yoldaki sevkiyatı da kaydırır), `setSupplierStatus`, `loadScenario`.
- TÜE puanı motordan 0-100 gelir; ekranda tekrar 100 ile çarpılmaz.
- Eski tek ekran `src/App.tsx` korunur, `#/konsol` adresinde açılır ve testleri çalışır.
- Durum ekranları (bağlantı, veri eski, yetki yok...) `#/durum/...` ile önizlenir, bağlantıları Yardım sayfasındadır.
- Demo sınırı: giriş sahtedir, şifre saklanmaz; onay ve talepler dış sisteme gitmez. PDF tarayıcı yazdırması, Excel CSV'dir.
- Tasarım kaynağı `referans/rearline-ui` (git dışında, yalnızca yerelde). Örnek sayıları kullanılmaz, motor sonucu esastır.
- Testler: `src/ui/__tests__/rearline.test.tsx` her adresi 7 motor durumunda çizer (çökme, NaN, uzun tire, ondalık nokta).
- Taraf B dosyaları ve belgeler 13.12.2026'da kullanıcının açık isteğiyle A tarafında tamamlandı; YBS ekibi gözden geçirecek:
  - `docs/`: as-is-to-be.md, yetki-matrisi.md, kpi-karti.md, kaynaklar.md, sunum/ (rearline-sunum.pptx 10 slayt + konusma-metni.md).
  - `src/engine/__tests__/docs.test.ts` belgelerdeki rakamları motora karşı denetler. Kural veya veri değişirse belge de
    güncellenir. Slaytlar bu testin dışındadır, PowerPoint'te elle güncellenir.
  - R-01 şablonu düzgün Türkçe; R-02..R-10 şablonları bilerek boş (motorun ürettiği cümle kullanılır).
  - `regimes.json` artık taslak değil, çarpanların dayanağı docs/kaynaklar.md içindedir.

## Yanıtsızlık koşulları ve araştırma güncellemesi (13.12.2026)
- Süre kıstası tamamen kaldırıldı (kullanıcı kararı): SLA dakikaları, KPI-03 karar süresi, 30 dk geri alma penceresi ve As-Is 36-48 saat.
  `sla_minutes`, `override_window_minutes`, `decision_minutes` sözleşmede isteğe bağlı olarak durur, kullanılmaz. KPI-03 numarası yeniden kullanılmaz.
- Yerine yanıtsızlık koşulları geldi: `src/data/no-response.policy.json` (öneri ve vekil listesi), `src/engine/noResponse.ts` (saf mantık),
  `src/ui/pages/noResponse.tsx`. Kurulum `#/giris/kurulum` (ilk girişte bir kez), değiştirme `#/ayarlar/yanit`, uygulama `#/onay?m=yanit`.
- Ayar `useUiStore.noResponse` içinde, localStorage'da saklanır. `decisionStore.applyNoResponse` yeni kayıt türleri yazar: ESCALATE, POLICY_CHANGE;
  sistemin uyguladığı karar `APPROVE` + `no_response: 'APPLY'` olarak yazılır, gerekçeyle geri alınabilir, KPI-06'ya girmez.
- Korumalar koddadır, ayarla kapatılamaz: seviye 2 ve ek bütçe sistemce onaylanmaz; bölünmüş siparişte toplam tutar; yetki geri düşmez.
- Demo sınırı: yanıt gelmediğini sistem algılamaz, düğmeyle işaretlenir.
- Araştırma sonucu (`docs/kaynaklar.md`): jeopolitik nakliye x1,55, pandemi tüketim x1,20, finansal nakliye x1,10, KPI-04 hedefi %15, KPI-06 hedefi %90.
  0,55, %5, KPI-05 hedefi ve BAP sırası korundu. Deniz rotası riski x1,30 ekip kararıdır, doğrudan ölçümü yoktur.
- 0,55 kural dosyasında olduğu için What-If'ten değiştirilemez.

## Grafikler (13.12.2026)
- Yeni ortak grafikler `src/ui/charts/`: `BarChart` (yığılmış çubuk + eşik çizgisi), `RangeChart` (iki değer arası gün), `AuthorityMap` (tutar x risk, kural bölgeleri).
  Ek kütüphane yok. Verileri `store/views.ts` içinden gelir: `loadRows`, `stockoutRows`, `authorityMap`.
- Renk anlamı sabittir: sipariş yeşil, beklenen ceza sarı (`LOAD`); kırmızı yalnızca kritik/Kriz Masası ve eşik çizgisi. Sipariş + ceza için `LoadChart` kullanılır.
- Yerleri: performans, finans, risk, stok, etki analizi, onay merkezi, stres testi, senaryo karşılaştırma, bütçe (`?olcut=yuk`), bütçe yetersizliği, tedarikçi karşılaştırma.
- Sarı, sipariş + ceza grafiklerinde cezadır; yetki ve stok durumunda Yönetici / İzle. Koruma eşiği ve asgari koruma mor, "gecikirse" açık yeşildir.

## Tutarlılık düzeltmeleri (13.12.2026)
- Terim: stok durumu etiketi "Acil" (eski "Kritik", motor kodu `KRITIK` ve adres `?durum=kritik` aynı). "Kritik" yalnızca bileşen önemidir (CRITICAL).
- Ek bütçe talebi iki tutar sunar (`budgetOptions`): asgari koruma +132.300 $ (toplam yük 648.776 $) ve en düşük toplam yük +185.760 $ (557.236 $).
  Varsayılan asgari tutardır; R-05 tanımı değişmedi. En uygun tutar, bütçe eğrisinde denenen adımlar içinden seçilir. Adres: `#/onay/ek-butce?tutar=enuygun`.
- Ana sayfa: bütçe halkası yerine "Plan ne kazandırıyor?" grafiği. Öncelikli üç bileşen (`focusIds`) stoğu en önce bitenlerdir.
- Bölünmüş siparişte toplam tutar denetimi sonradan eklendi (R-09, R-10).
- Bilinen sınırlar: telefon genişliğinde ekran yana taşar (masaüstü için tasarlandı). Vite/Vitest geliştirme bağımlılıklarında `npm audit` uyarıları var, teslim öncesi yükseltilmedi.

## Yönetici raporu şablonu (13.12.2026)
- `src/ui/pages/report.tsx` + `styles/report.css`. Rapor A4 sayfalardır (`.rpage`, 794 x 1122 px); ekrandaki önizleme PDF ile aynıdır, zemin ve kartlar uygulamanınkidir.
- Sayfalar: Özet, Plan ve yetki, Stok ve dayanıklılık, Karar gerekçeleri (isteğe bağlı), İşlem geçmişi (isteğe bağlı). Uzun listeler yeni sayfaya bölünür.
- Yeni bölüm `usePages` içine eklenir; sayfa yüksekliği sabittir, taşan içerik kesilir, bu yüzden ekledikten sonra yükseklik kontrol edilmeli.
- What-If veya stres rejimi açıksa kapakta mor "Simülasyon" işareti çıkar.
- PDF tarayıcının yazdırma penceresinden alınır; çıktı Chromium'da denetlendi. Safari'de "Arka planı yazdır" açık olmalı. Kenar boşluğu kuralı yalnızca rapor sayfasındayken eklenir.

## Veritabanı katmanı (13.12.2026)
Başlangıç paketi veritabanı istediği için kullanıcı kararıyla eklendi; "aşırı mühendislik" uyarısına uymak için sunucusuz SQLite (sql.js).
- `src/db/schema.sql` (19 tablo), `views.sql` (11 görünüm), `seed/maritime.json` (sentetik liman/gemi/sefer/risk),
  `seed/history.json` (365 gün tüketim + 206 teslim, `history.ts` üretir, `npm run db:history`; elle değiştirme), `build.ts`, `queries.ts`.
  Belge: `docs/veritabani.md`.
- Geçmiş yarışma verisiyle birebir tutarlı (testte): ortalama tüketim = daily_consumption, son bakiye = current_stock,
  zamanında teslim = round(reliability x n). Bileşen/tedarikçi eklemez. Yarışma verisi değişirse `npm run db:history` çalıştır.
- Motor planı (`plan_components`, `plan_lines`) ve karar kaydı (`decision_log`, USER/SYSTEM) sync sırasında yazılır;
  yalnızca karar değişince `writeDecisionData` sadece bu tabloları yeniler. `v_decision_kpis` KPI-06'yı motorla aynı tanımla hesaplar (testte).
  Karar kaydı kalıcı değildir, sekme açık kaldıkça (sessionStorage) saklanır.
- `v_cost_baseline` "plan / geçmiş" farkı KPI-04 değildir (KPI-04 en ucuz aktif tedarikçiye göre).
- SSR testinde sorgulu sekmeler için `setServerHash` (router) kullanılır; `dbStore` vanilla depo, `useDbStore` kancası.
- Motor hâlâ JSON sözleşmesini okur. Veritabanı yarışma verisinden kurulur; `exportScenario` yarışma dosyasını birebir geri üretir (testte denetlenir).
- Görünüm eşikleri `policy_params` tablosundan (senaryo + kural dosyası); SQL içinde sabit eşik yok. Risk ağırlıkları `risk_weights` (ekip varsayımı).
- Ekran `#/veri` (menüde Veritabanı), `useDbStore` veritabanını `e.eff` ile eşitler; What-If değişince yeniden kurulur.
- Aksiyon önerisi ön uyarıdır; miktar ve yetki motordan gelir. SQL metinlerinde ondalık virgül, tarih gg.aa.yyyy.
- Komutlar: `npm run db:build` (db/rearline.db yazar), `npm run db:report`, `npm run db:query -- "SELECT ..."`.

## Denetim düzeltmeleri (13.12.2026, ikinci tur)
- Siparişsiz bileşenin nedeni `noOrder` (views.ts) ile motorun `binding_constraints` alanından okunur: Gerek yok, Bütçe yetmedi, Kaynak yok, Sipariş pahalı.
  Siparişsiz ve onaya düşmeyen satırda "Otonom" yazılmaz (`undecided`, `RowLevel`). `levelGroups` yalnızca böyle bileşen varsa dördüncü "Sipariş yok" grubunu döndürür.
  Motor seviyesi (0) değişmedi. Örnek: bütçe 500.000 $ iken CMP-103.
- Veritabanı: kapanan limanda bekleyen gemilerin yeni varışı = planlanan varış + `expected_delay_days` (`db/build.ts`). Stok eşiği metni "acil eşik".
- Sunum 10 slayt: 8. slayt ek bütçe seçenekleri (yığılmış grafik), 9. slayt rapor ve veritabanı. Grafikler python-pptx ile üretildi;
  pptxgenjs grafikleri Keynote ve önizlemede boş çıkıyordu.

## R-08, R-09, R-10 (13.12.2026, kullanıcı kararı)
- Kural dosyası 1.2. Yeni ek eşik: `high_max_expected_stockout_days` (1 gün); yedeği `extensions.json` içinde. R-09/R-10 limitleri senaryodan gelir.
- Yeni kural alanları: `component.order_cost_usd`, `component.line_count`. Yeni bayraklar: `NOTIFY_MANAGER`, `SPLIT_TOTAL`.
- `SPLIT_TOTAL` kuralı yalnızca en az bir satırın seviyesini yükseltiyorsa kayıt üretir. Bileşen kuralları yüksek seviyeden düşüğe değerlendirilir.
- Plan, maliyet ve başlangıç yetkileri değişmedi. Python referansı aynı kuralları yazdırır. Testler K-17..K-19.
- R-08 bildirimi ekranda kalır (zil, stok sayfası, karar geçmişi, rapor gerekçeleri); dış mesaj gönderilmez.

## Komutlar
npm install · npm run dev · npm test · npm run build · npm run prototip · npm run db:report · npm run db:history

## Sıradaki işler (zaman planı)
Durum: A1-A6 tamamlandı, Rearline arayüzü entegre edildi. Aşağıdaki plan geçmiş kayıttır.
A1 (14.15-15.30) iskelet hazır, `defaultRules.ts` doldur
A2 (15.30-17.00) projection, candidates, risk -> golden testteki ilk blok
A3 (17.00-21.00) portfolio, governance, sensitivity, it.todo testlerini gerçek teste çevir
A4 (21.00-01.00) ana ekran: ComponentCards, PlanComparison, GovernanceTree, WhatIfPanel, TEST butonları
A5 (01.00-05.00) StockChart, ExplainCard, KpiStrip, AuditLog/override, BudgetCurve, ChangeSummary, TUE
A6 (05.00-08.00) bonus: stability, globalStress, SupplyNetwork2D, en son SupplyNetwork3D
09.00 kod dondurma, 11.00 CP3, 12.00 teslim

## Metodoloji sayfası (13.12.2026)
- `#/metodoloji` (menüde Veritabanı'nın altında, Σ simgesi): ilk bölüm As-Is → To-Be süreç dönüşümü (sunum demo üzerinden yapıldığı için şema burada); ardından motorun ve veritabanının bütün yöntemleri; her bölümde "nerede, ne için", formül, semboller, kullanılan değerler ve canlı örnek.
- Formül metinleri `src/ui/pages/methodology.tsx` içinde sabittir; sayılar `store/views.ts > methodValues` ile kural dosyası, extensions.json, tue.weights.json, regimes.json, kpi.definitions.json, `db/seed/maritime.json` risk ağırlıkları ve motor sonucundan gelir. Motor formülü değişirse bu sayfa da güncellenir.
- Menüde 13 simge olduğu için 960 px altı yükseklikte yalnızca menü ölçüsü küçülür (`tokens.css`).
