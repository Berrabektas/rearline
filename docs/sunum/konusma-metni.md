# Konuşma Metni

Slaytlar: [rearline-sunum.pptx](rearline-sunum.pptx) (10 slayt). Aynı metin PowerPoint'in konuşmacı notlarında da vardır.
Toplam süre yaklaşık 10 dakika; jüri süresi farklıysa önce 4. ve 6. slaytı kısaltın.

## 1. Rearline (30 sn)

Merhaba, biz Rearline ekibiyiz. Bir liman kapandığında şirketin aynı anda üç soruya cevap vermesi gerekir: Neyi almalıyım, kimden almalıyım ve buna kim karar vermeli? Rearline bu üç soruyu tek ekranda, gerekçesiyle cevaplıyor.

## 2. Problem (1 dk)

Senaryomuzda ana aktarma limanı 12 gün kapalı. Altı tedarikçimizden ikisi devre dışı. En kritik parçalardan CMP-105 3 günde, CMP-101 4 günde bitiyor. Hiç sipariş vermezsek 14 günde beklenen ceza 1 milyon 578 bin dolar.

## 3. Önerilen plan (1 dk 15 sn)

Sistemin önerisi bu tabloda. 349.930 dolarlık siparişle toplam yük 1 milyon 578 binden 831 bine iniyor. Ama sonucu süslemiyoruz: CMP-101 bu bütçeyle korunamıyor ve 10 gün stoksuz kalıyor. Sistem bunu saklamıyor; kararı Kriz Masası'na çıkarıyor ve iki seçenek sunuyor: 132.300 dolar ek bütçe bütün kritik parçaları korur, 185.760 dolar ise toplam yükü en düşüğe indirir.

## 4. Motor (1 dk)

Karar dört adımda oluşuyor. Önce stok simülasyonu, sonra adaylar, sonra riskin paraya çevrilmesi, en son bütçe içindeki en iyi birleşimin seçimi. Aynı hesabı Python'da ayrıca yazdık ve iki motorun sonuçlarını karşılaştırdık.

## 5. Yetki kuralları (1 dk)

Her sipariş aynı onaydan geçmemeli. 6 bin dolarlık düşük riskli sipariş otonom ilerliyor. Daha büyük veya riskli olan yöneticiye gidiyor. Kritik parça korunamıyorsa tutar ne olursa olsun Kriz Masası devreye giriyor. Siparişi parçalara bölerek limitin altına inilemiyor, sistem toplama da bakıyor. Eşikler kodda değil, kural dosyasında duruyor.

## 6. As-Is / To-Be (45 sn)

Sürecin farkı burada. Bugün yöneticiye ulaşılamazsa sipariş bekliyor ve kimin karar vereceği belli olmuyor. Rearline süre dayatmıyor: şirket, sisteme geçerken yanıt gelmezse ne olacağını kendi koşullarıyla belirliyor. Her kararın nedeni de sonradan denetlenebiliyor.

## 7. Canlı demo (2 dk 30 sn)

Şimdi canlı gösterelim. Önce bütçeyi 500 bin yapıyorum: plan 492.060 dolara çıkıyor ve üç kritik parça da korunuyor. Bu kez CMP-103 bütçeye sığmıyor; sistem bunu da açıkça yazıyor. Sonra başlangıca dönüp otonom limiti 30 bine indiriyorum: plan aynı, ama CMP-103 artık yöneticiye gidiyor. Jüri senaryosunu da açıyorum. Son olarak Onay merkezinde yanıt gelmediğini işliyorum: küçük ve düşük riskli sipariş uygulanıyor, büyük olan Kriz Masası'na çıkıyor.

**Ekranda yapılacaklar**

| Adım | Nerede | Ne yapılır | Beklenen sonuç |
|---|---|---|---|
| 1 | Simülasyon | Acil bütçe 500.000 $ | Plan 492.060 $, beklenen ceza 147.476 $, R-05 kalkar; CMP-103 "Bütçe yetmedi" olarak görünür ve yöneticiye bildirilir (R-08) |
| 2 | Simülasyon | Başlangıca dön, otonomi limiti 30.000 $ | Plan 349.930 $ kalır, CMP-103 Yönetici olur (R-02) |
| 3 | Kayıtlı senaryolar | "Canlı senaryo" satırında Yükle | Plan 350.000 $, CMP-105 SUP-02 x40 + SUP-06 x37, CMP-103 bütçe dışı kalır |
| 4 | Simülasyon | Başlangıca dön | Plan 349.930 $ |
| 5 | Onay merkezi | "Yanıt gelmezse", sonra "Yanıt gelmedi olarak işle" | CMP-102 sistemce uygulanır, CMP-105 Kriz Masası'na çıkar, CMP-101 ve ek bütçe vekile geçer |

Sunumdan önce "Başlangıca dön" ile veriyi sıfırlayın: değişiklikler sekme açık kaldıkça saklanır.

## 8. Bütçe ve ceza takası (1 dk)

Ek bütçe yalnızca bir maliyet değil, bir takas. Bugünkü planda toplam yük 831 bin dolar. 132.300 dolar eklersek bütün kritik parçalar korunuyor ve yük 649 bine iniyor. 185.760 dolar eklersek yük 557 bine, yani en düşük değerine iniyor. Hangisini isteyeceğine yönetim karar veriyor.

## 9. Rapor ve veritabanı (30 sn)

Sonucu ekranda bırakmıyoruz. Yönetici raporu tek düğmeyle PDF oluyor. Aynı veriler veritabanında da duruyor: hangi gemi nerede bekliyor, hangi sipariş gecikiyor, hepsi sorgulanabiliyor. Kararı ise yine motor veriyor.

## 10. Bugün ve sonrası (45 sn)

Bugün gördüğünüz her şey çalışıyor ve testlerle doğrulanıyor. Gerçek kullanım için ERP bağlantısı, eşiklerin işletmece onayı, şirketin kendi yanıtsızlık koşulları ve kalıcı kayıt gerekiyor. Teşekkür ederiz, sorularınızı alalım.

## Olası jüri soruları

**Sonuçlar sabit mi yazıldı?**
Hayır. Her değişiklikte motor baştan çalışır. İstediğiniz parametreyi söyleyin, birlikte değiştirelim.

**CMP-101 kritik olduğu halde neden sipariş yok?**
Üç kritik parçayı birlikte korumak en az 482.300 $ ister, bütçe 350.000 $. Motor bu bütçede toplam yükü en aza indiren planı seçer, CMP-101'i R-04 ile Kriz Masası'na taşır ve R-05 ile en az 132.300 $ ek bütçe ister. 185.760 $ istenirse toplam yük en düşük olur (557.236 $).

**Yönetici yanıt vermezse ne oluyor? Neden süre sınırı yok?**
Her şirketin çalışma düzeni farklı; tek bir dakika sınırı doğru olmaz. Şirket, sisteme geçerken koşullarını belirler: hangi tutar ve riske kadar sistem uygular, hangisi vekile ya da Kriz Masası'na gider. Ayarlardan değiştirilebilir ve her değişiklik kayda geçer.

**Sistem büyük bir siparişi kendi başına onaylayabilir mi?**
Hayır. Kriz Masası kararını ve ek bütçeyi hiçbir ayarda onaylamaz. Bölünmüş siparişte de satırların toplamına bakar.

**Sistem yöneticinin yanıt vermediğini nasıl anlıyor?**
Demoda bunu elle işaretliyoruz. Gerçek kurulumda bildirim ya da takvim sistemine bağlanması gerekir.

**0,55 kriz riski sınırı ve KPI hedefleri nereden geliyor?**
Yarışma verisinde yoktur. 0,55, olasılık ölçeklerinde "olası" aralığının alt sınırıdır. Her hedefin kaynağı ve hangilerinin ekip kararı olduğu [kaynaklar](../kaynaklar.md) belgesinde yazılıdır.

**Küresel stres çarpanları gerçek veri mi?**
Çoğu yayımlanmış ölçüme dayanır: örneğin nakliye artışı (x1,55) UNCTAD'ın 2026 raporundaki ortalama navlun artışıdır. Deniz rotası riski (x1,30) ve finansal streste nakliye (x1,10) ekip kararıdır.

**Veritabanını neden eklediniz? Karar oradan mı geliyor?**
Hayır, kararı motor verir. Veritabanı yarışma verisini tablolara koyar ve sorgulanabilir yapar; liman, gemi ve sefer bilgileri bizim ürettiğimiz test verisidir. Sunucu gerektirmeyen SQLite kullandık. Veritabanından geri okunan veriyle motor aynı sonucu verir, bu testle denetlenir.

**Kritik olmayan bir parça stoksuz kalırsa ne olur?**
Önemi Yüksek bir parça 1 gün veya daha uzun stoksuz kalacaksa R-08 yöneticiye bildirim üretir, onay istemez. Örnek: bütçe 500.000 $ iken CMP-103, 7 gün. Kriz Masası'na yalnızca kritik parçalar gider (R-04). Demoda bildirim ekranda görünür, e-posta gönderilmez.

**Büyük bir sipariş küçük parçalara bölünüp onaydan kaçırılabilir mi?**
Hayır. Bölünmüş siparişte toplam tutar da denetlenir: otonom limiti aşarsa yönetici (R-09), yönetici limitini aşarsa Kriz Masası (R-10). Göstermek için otonom limiti 100.000 $ yapın: CMP-105'in 58.650 $'lık satırı yine Yönetici'de kalır.

**Yönetici bir siparişi reddederse plan yeniden kurulur mu?**
Hayır. Ret, gerekçesiyle kaydedilir ama plan kendiliğinden değişmez. Alternatif, What-If ekranından kurulur.

**Onaylanan sipariş tedarikçiye gidiyor mu?**
Hayır. Demo dış sisteme bağlanmaz; kayıtlar tarayıcıda tutulur.
