# Yetki Matrisi (R-01 ... R-10)

Kaynak: `src/data/governance.rules.json` (kurallar ve ek eşikler) ve yarışma verisi (bütçe ve limitler).
Eşikler koda yazılmaz; biri değişirse ekran ve bu belge birlikte güncellenmelidir.

## Seviyeler

| Seviye | Karar sahibi | Ekranda ne yapar |
|---|---|---|
| Otonom | Sistem | Onay beklemez; plan değişmediği sürece gerekçeyle geri alınabilir |
| Yönetici | Tedarik / Operasyon Yöneticisi | Onaylar veya gerekçeyle değişiklik ister |
| Kriz Masası | Kriz Masası / Üst Yönetim | Onaylar, değişiklik ister, ek bütçeyi karara bağlar |

Kriz Masası rolü Yönetici seviyesindeki kararları da onaylayabilir. Analist ve Gözlemci onay veremez.

## Yanıtsızlık koşulları

Onay için süre sınırı yoktur. Şirket yöneticisi sisteme geçerken, karar sahibine ulaşılamazsa ne olacağını bir kez belirler
ve sonra **Ayarlar > Yanıtsızlık koşulları** ekranından değiştirir. Başlangıç önerisi:

| Durum | Koşul | Sonuç |
|---|---|---|
| Yönetici yanıt vermedi | Stok ömrü, en geç teslimatı 2 günden fazla aşıyor | Karar bekletilir |
| Yönetici yanıt vermedi | Toplam tutar ≤ 100.000 $ **ve** rota riski ≤ %25 **ve** fiyat sapması ≤ %15 | Sistem uygular, yönetici sonra geri alabilir |
| Yönetici yanıt vermedi | Koşullardan biri sağlanmıyor | Kriz Masası'na çıkar (seçenek: Operasyon Müdürü vekil olur ya da bekletilir) |
| Kriz Masası yanıt vermedi | Her durumda | Genel Müdür Yardımcısı vekil olur (seçenek: bekletilir) |

Şirketin kapatamayacağı üç koruma:

1. Kriz Masası kararını ve ek bütçeyi sistem hiçbir zaman kendisi onaylamaz.
2. Bölünmüş siparişte satırların **toplam** tutarına bakılır.
3. Yetki aşağıya devredilmez.

Başlangıç planında sonuç: CMP-102 (96.900 $) sistemce uygulanır; CMP-105 (203.250 $) Kriz Masası'na çıkar; CMP-101 ve ek bütçe vekile geçer.
Demoda "yanıt gelmedi" durumu Onay merkezi'ndeki düğmeyle elle başlatılır; sistem kimsenin yanıt süresini ölçmez.

## Kurallar

| Kural | Kapsam | Koşul | Sonuç |
|---|---|---|---|
| R-01 | Satır | Tutar ≤ 50.000 $ **ve** rota riski ≤ 0,25 **ve** fiyat sapması ≤ %15 | Otonom |
| R-02 | Satır | R-01 sağlanmaz; tutar ≤ 250.000 $ **ve** rota riski ≤ 0,55 | Yönetici onayı |
| R-03 | Satır | Tutar > 250.000 $ **veya** rota riski > 0,55 | Kriz Masası |
| R-04 | Bileşen | Kritik bileşende beklenen stoksuz süre ≥ 1 gün | Bileşenin bütün satırları Kriz Masası |
| R-05 | Plan | Kritik bileşenleri koruyan en ucuz plan acil bütçeyi aşıyor veya kapasiteyle mümkün değil | Ek bütçe talebi (Kriz Masası) |
| R-06 | Satır | Sipariş birden çok tedarikçiye bölündü | Bölme gerekçesi denetim izine yazılır |
| R-07 | Satır | Tutar veya risk bir eşiğe %5'ten yakın | "Eşik sınırında" uyarısı |
| R-08 | Bileşen | Önemi Yüksek bileşende beklenen stoksuz süre ≥ 1 gün | Yöneticiye bildirim; onay istenmez |
| R-09 | Bileşen | Sipariş bölünmüş **ve** satırların toplamı > 50.000 $ | Daha düşük seviyedeki satırlar Yönetici onayına çıkar |
| R-10 | Bileşen | Sipariş bölünmüş **ve** satırların toplamı > 250.000 $ | Bütün satırlar Kriz Masası |

**Sıra:** Önce satır kuralları (R-01, R-02, R-03), sonra bileşen (R-04, R-08, R-09, R-10), en son plan (R-05). Üst kural seviyeyi yükseltebilir, düşüremez.

**Bölünmüş sipariş:** R-09 ve R-10 limitleri R-01 ve R-02 ile aynıdır, yalnızca toplam tutara uygulanır. Kural, en az bir satırın seviyesini yükseltiyorsa tetiklenir.
Başlangıç planında CMP-105'in toplamı 203.250 $'dır; üç satırı da zaten Yönetici seviyesinde olduğu için R-09 bir şey değiştirmez.

**Bildirim:** R-08 ekranda bildirim, uyarı ve karar geçmişi kaydı üretir. Demoda e-posta veya mesaj gönderilmez.

**Fiyat sapması:** Aynı bileşeni üretebilen aktif tedarikçilerin en düşük birim fiyatına göre hesaplanır; sabit nakliye dahil değildir.

## Eşikler neden bu değerde?

| Eşik | Değer | Kaynağı |
|---|---|---|
| Acil bütçe, otonom limit, yönetici limiti | 350.000 / 50.000 / 250.000 $ | Yarışma verisi |
| Otonom risk ve sapma sınırı | 0,25 ve %15 | Yarışma verisi |
| Kriz riski | 0,55 | Olasılık ölçeğinde "olası" aralığının alt sınırı; ayrıca aktif tedarikçilerin en yüksek riski (0,31) ile kesintidekilerin en düşüğü (0,78) arasında kalır ([kaynaklar](kaynaklar.md)) |
| Kritik stoksuz süre | 1 gün | Ekip kararı: kritik bileşende bir tam günlük duruş kabul edilmez |
| Yüksek önemde stoksuz süre | 1 gün | Ekip kararı (13.12.2026): kritik bileşenle aynı sınır, ama onay yerine bildirim |
| Eşik yakınlığı | %5 | Denetimdeki yaygın ilk önemlilik sınırı; küçük fiyat değişimiyle seviye değiştirecek satırları görünür kılar |

## Başlangıç planında uygulanışı

| Bileşen | Sipariş | Tutar | Kural | Seviye |
|---|---|---|---|---|
| CMP-101 | Sipariş yok (beklenen 10 gün stoksuz) | 0 $ | R-04 | Kriz Masası |
| CMP-102 | SUP-03 x85 | 96.900 $ | R-02 | Yönetici |
| CMP-103 | SUP-04 x140 | 43.700 $ | R-01 | Otonom |
| CMP-104 | SUP-04 x8 | 6.080 $ | R-01 | Otonom |
| CMP-105 | SUP-02 x40 | 113.200 $ | R-02, R-06 | Yönetici |
| CMP-105 | SUP-04 x25 | 58.650 $ | R-02, R-06 | Yönetici |
| CMP-105 | SUP-06 x12 | 31.400 $ | R-02, R-06 (risk 0,31) | Yönetici |
| Plan | Koruma bütçesi 482.300 $ | +132.300 $ | R-05 | Kriz Masası |

**Örnek (TEST-1C):** Otonom limit 30.000 $'a inince plan aynı kalır; yalnızca CMP-103 (43.700 $) Otonom'dan Yönetici'ye geçer.

## Bilinen sınırlar

- R-04 yalnızca KRİTİK bileşenlere bakar. Kapasite şokunda (TEST-1B) veya bütçe 500.000 $ iken CMP-103 siparişsiz kalır ve 7 gün stoksuz geçer; önemi YÜKSEK olduğu için onay istenmez, R-08 ile yöneticiye bildirilir. Önemi ORTA olan bileşen (CMP-104) için bildirim kuralı yoktur.
- R-09 ve R-10 yalnızca tutarın toplamına bakar; risk ve fiyat sapması satır bazında değerlendirilir.
- Kriz riski (0,55) What-If ekranından değiştirilemez, kural dosyasından gelir.

Her kuralın otomatik testi: [test matrisi](test-matrisi.md).
