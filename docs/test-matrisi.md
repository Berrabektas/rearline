# Kural-Kod Test Matrisi (K-01 ... K-19)

Sahibi: Taraf B (YBS). Taraf A bu tabloyu `src/engine/__tests__` altında otomatik teste çevirir.
B bir satırı değiştirirse A'ya tek satırlık not düşer; test de güncellenir.
Kaynak: plan dokümanı bölüm 12.3 (K-01..K-12) + A tarafının motor testlerinden eklenen K-13, K-14 + yanıtsızlık koşulları K-15, K-16 + bildirim ve toplam tutar kuralları K-17..K-19.

| Test | Kural | Ekranda yapılacak değişiklik | Beklenen sonuç |
|---|---|---|---|
| K-01 | R-01 | Başlangıç | 103 satırı (SUP-04 x140, 43.700 $) OTONOM |
| K-02 | R-01 → R-02 | Otonom limit 30.000 $ (TEST-1C) | 103 satırı YÖNETİCİ, geri kalan her şey aynı |
| K-03 | R-02 | Başlangıç | 105 satırları (SUP-02 x40, SUP-04 x25, SUP-06 x12) YÖNETİCİ |
| K-04 | R-03 | Yönetici limiti 100.000 $ | 105'in SUP-02 satırı (113.200 $) KRİZ MASASI |
| K-05 | R-04 | Tüketim +%40 (TEST-1A) | 105 KRİZ MASASI (E[SO] 3,83 gün); SUP-04 satırının kendi seviyesi OTONOM olarak saklanır |
| K-06 | R-05 | Başlangıç | Ek bütçe talebi; koruma bütçesi 482.300 $; bütçe eğrisi görünür |
| K-07 | R-05 kalkar | Acil bütçe 500.000 $ | Koruma bütçesi sığar, kritik koruma zorunlu kısıt, R-05 yok, toplam 492.060 $ |
| K-08 | R-06 | Başlangıç | 105 üçlü bölme, her satırda split_reason CAPACITY ve R-06 kaydı |
| K-09 | R-07 | Otonom limit 45.000 $ | 103 satırı (43.700 $) "eşik sınırında" uyarısı |
| K-10 | Override | 103 otonom kararını gerekçesiz geri alma denemesi | Gerekçe zorunlu uyarısı; gerekçeyle denetim izine düşer, İsabet Oranı KPI'ı değişir (ekran testi, A5) |
| K-11 | Uç durum | Acil bütçe 0 | Çökme yok, "uygun plan yok", R-05 |
| K-12 | Jüri sorusu | Otonom limit 40.000 $ + SUP-04 teslim süresi +3 gün | Plan değişir (105: SUP-02 + SUP-06; 101 kısmi sipariş; 103 bütçe dışı), yeni seviyeler ve gerekçe görünür |
| K-13 | R-03 (risk) | SUP-06 rota riski 0,60 | SUP-06 satırları KRİZ MASASI |
| K-14 | R-01 (sapma) | Bir satırın fiyat sapması %15'i aşarsa (ör. %17,9) | Satır OTONOM olamaz |
| K-15 | Yanıtsızlık | Onay merkezi > Yanıt gelmezse > işle | 102 sistemce uygulanır, 105 Kriz Masası'na çıkar, 101 ve ek bütçe vekile geçer; plan değişmez |
| K-16 | Yanıtsızlık | Ayarlardan tutar sınırını 50.000 $ yap | 102 artık sistemce uygulanmaz; değişiklik karar geçmişine yazılır |
| K-17 | R-08 | Acil bütçe 500.000 $ | CMP-103 7 gün stoksuz: yöneticiye bildirim, onay istenmez; başlangıçta bildirim yok |
| K-18 | R-09 | Otonom limit 100.000 $ | 105'in SUP-04 satırı (58.650 $) tek başına OTONOM, toplam 203.250 $ olduğu için YÖNETİCİ |
| K-19 | R-10 | Yönetici limiti 200.000 $ | 105 satırları tek tek YÖNETİCİ, toplam 203.250 $ olduğu için KRİZ MASASI |

Not: Rakamlar Python prototipinin varsayımlarıyla hesaplandı (iki durumlu risk, doğrusal ceza, miktarlar yukarı yuvarlanır).
