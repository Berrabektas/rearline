# Konuşma Metni

Slaytlar: [rearline-sunum.pptx](rearline-sunum.pptx) (9 slayt). Aynı metin PowerPoint'in konuşmacı notlarında da vardır.
Toplam süre yaklaşık 10 dakika; jüri süresi farklıysa önce 4. ve 6. slaytı kısaltın.

## 1. Rearline (30 sn)

Merhaba, biz Rearline ekibiyiz. Bir liman kapandığında şirketin aynı anda üç soruya cevap vermesi gerekir: Neyi almalıyım, kimden almalıyım ve buna kim karar vermeli? Rearline bu üç soruyu tek ekranda, gerekçesiyle cevaplıyor.

## 2. Problem (1 dk)

Senaryomuzda ana aktarma limanı 12 gün kapalı. Altı tedarikçimizden ikisi devre dışı. En kritik parçalardan CMP-105 3 günde, CMP-101 4 günde bitiyor. Hiç sipariş vermezsek 14 günde beklenen ceza 1 milyon 578 bin dolar.

## 3. Önerilen plan (1 dk 15 sn)

Sistemin önerisi bu tabloda. 349.930 dolarlık siparişle toplam yük 1 milyon 578 binden 831 bine iniyor. Ama sonucu süslemiyoruz: CMP-101 bu bütçeyle korunamıyor ve 10 gün stoksuz kalıyor. Sistem bunu saklamıyor; kararı Kriz Masası'na çıkarıyor ve 132.300 dolar ek bütçe istiyor.

## 4. Motor (1 dk)

Karar dört adımda oluşuyor. Önce stok simülasyonu, sonra adaylar, sonra riskin paraya çevrilmesi, en son bütçe içindeki en iyi birleşimin seçimi. Aynı hesabı Python'da ayrıca yazdık ve iki motorun sonuçlarını karşılaştırdık.

## 5. Yetki kuralları (1 dk)

Her sipariş aynı onaydan geçmemeli. 6 bin dolarlık düşük riskli sipariş otonom ilerliyor. Daha büyük veya riskli olan yöneticiye gidiyor. Kritik parça korunamıyorsa tutar ne olursa olsun Kriz Masası devreye giriyor. Eşikler kodda değil, kural dosyasında duruyor.

## 6. As-Is / To-Be (45 sn)

Sürecin farkı burada. Bugünkü 36-48 saat bir proje varsayımı, bunu açıkça belirtiyoruz. Rearline'da en uzun onay süresi 30 dakika. Daha önemlisi, her kararın neden verildiği sonradan denetlenebiliyor.

## 7. Canlı demo (2 dk 30 sn)

Şimdi canlı gösterelim. Önce bütçeyi 500 bin yapıyorum: plan 492.060 dolara çıkıyor ve kritik parçalar korunuyor. Sonra başlangıca dönüp otonom limiti 30 bine indiriyorum: plan aynı, ama CMP-103 artık yöneticiye gidiyor. Son olarak Jüri senaryosunu açıyorum.

**Ekranda yapılacaklar**

| Adım | Nerede | Ne yapılır | Beklenen sonuç |
|---|---|---|---|
| 1 | Simülasyon | Acil bütçe 500.000 $ | Plan 492.060 $, beklenen ceza 147.476 $, R-05 kalkar |
| 2 | Simülasyon | Başlangıca dön, otonomi limiti 30.000 $ | Plan 349.930 $ kalır, CMP-103 Yönetici olur (R-02) |
| 3 | Kayıtlı senaryolar | "Canlı senaryo" satırında Yükle | Plan 350.000 $, CMP-105 SUP-02 x40 + SUP-06 x37, CMP-103 bütçe dışı kalır |
| 4 | Onay merkezi | Bir satırı aç | Tutar, risk ve eşikler yan yana; tetiklenen kural görünür |

Sunumdan önce "Başlangıca dön" ile veriyi sıfırlayın: değişiklikler sekme açık kaldıkça saklanır.

## 8. Bütçe ve ceza takası (1 dk)

Ek bütçe yalnızca bir maliyet değil, bir takas. 350 binden 500 bine çıkınca beklenen ceza 481 binden 147 bine düşüyor. Kritik parçaların hepsini koruyan en düşük bütçe 482.300 dolar.

## 9. Bugün ve sonrası (45 sn)

Bugün gördüğünüz her şey çalışıyor ve testlerle doğrulanıyor. Gerçek kullanım için ERP bağlantısı, eşiklerin işletmece onayı, As-Is süresinin ölçümü ve kalıcı kayıt gerekiyor. Teşekkür ederiz, sorularınızı alalım.

## Olası jüri soruları

**Sonuçlar sabit mi yazıldı?**
Hayır. Her değişiklikte motor baştan çalışır. İstediğiniz parametreyi söyleyin, birlikte değiştirelim.

**CMP-101 kritik olduğu halde neden sipariş yok?**
Üç kritik parçayı birlikte korumak en az 482.300 $ ister, bütçe 350.000 $. Motor bu bütçede toplam yükü en aza indiren planı seçer, CMP-101'i R-04 ile Kriz Masası'na taşır ve R-05 ile 132.300 $ ek bütçe ister.

**36-48 saat nereden geliyor?**
Proje varsayımıdır, ölçüm değildir. Gerçek geçmiş krizlerden doğrulanmalıdır.

**0,55 kriz riski sınırı ve KPI hedefleri nereden geliyor?**
Yarışma verisinde yoktur, ekip önerisidir. Kural ve KPI dosyalarında durur; işletme kesinleştirmelidir.

**Karar süresi hedefi 15 dakika ama yönetici süresi 30 dakika. Çelişki değil mi?**
İkisi farklı şeydir: 30 dakika en geç sınır, 15 dakika iyileştirme hedefidir. Süreyi tam kullanan bir onay hedefi tutturamaz ve ekran bunu "Hedef dışı" gösterir.

**Küresel stres çarpanları gerçek veri mi?**
Hayır, senaryo varsayımıdır. Kaynaklar yalnızca hangi risk türlerini seçtiğimizi destekler (bkz. [kaynaklar](../kaynaklar.md)).

**Kritik olmayan bir parça stoksuz kalırsa ne olur?**
R-04 yalnızca CRITICAL bileşenler içindir. Örneğin kapasite senaryosunda CMP-103 korunamaz ama tek başına Kriz Masası'nı tetiklemez. Stok uyarısı ekranda yine görünür.

**Yönetici bir siparişi reddederse plan yeniden kurulur mu?**
Hayır. Ret, gerekçesiyle kaydedilir ama plan kendiliğinden değişmez. Alternatif, What-If ekranından kurulur.

**Onaylanan sipariş tedarikçiye gidiyor mu?**
Hayır. Demo dış sisteme bağlanmaz; kayıtlar tarayıcıda tutulur.
