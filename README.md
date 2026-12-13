# Rearline: Kriz Anı Tedarik Karar Destek Sistemi

Liman kesintisinde kritik bileşen stokları için alternatif tedarikçi ve rota planı öneren, her siparişin
onay seviyesini (Otonom / Yönetici / Kriz Masası) kurallara göre belirleyen canlı What-If ekranı.

## Çalıştırma
```
npm install
npm run dev     # http://localhost:5173
npm test        # altın testler
npm run db:report   # veritabanı görünümleri (sunucu gerekmez)
```

Canlı sürüm: https://rearline.vercel.app (demo girişi: "Demo olarak devam et")

## Teknik özet
- **Veri:** `src/data/senaryo-1-tedarik-verisi.json` (yarışma verisi, değiştirilmez) bellekte okunur.
- **Motor:** stok projeksiyonu (0,25 gün adım) → aday planlar (köprünün %50/%75/%100'ü ve tam ihtiyaç × Hızlı/Ekonomik/Güvenli, kapasite dolunca bölünmüş sipariş) → iki durumlu gecikme riski ile beklenen stoksuz gün → portföy optimizasyonu.
- **Amaç fonksiyonu:** min Σ (sipariş maliyeti + beklenen stoksuz gün × günlük durma maliyeti), kısıt Σ maliyet ≤ acil bütçe; kritik koruma bütçeye sığıyorsa zorunlu kısıttır, sığmıyorsa R-05 ek bütçe talebi.
- **Kural motoru:** R-01..R-10, eşikler `governance.rules.json` ve yarışma verisinden okunur (koda yazılmaz).
- **Analizler:** duyarlılık (Tornado), küresel stres rejimleri, Monte Carlo kararlılık (sabit tohum), Tedarikçi Uygunluk Endeksi (OECD bileşik endeks, EW/BAP, Spearman).
- Bütün formüller uygulamada **Metodoloji** sayfasında (`#/metodoloji`); Python referansı `prototip/` aynı sonucu verir (`npm run prototip`).

## Klasörler
- `src/data/` yarışma verisi + yönetişim kuralları (YBS)
- `src/engine/` karar motoru (saf TypeScript)
- `src/ui/` ekran
- `src/db/` sunucusuz SQLite veritabanı (şema, görünümler, deniz lojistiği test verisi)
- `prototip/` Python referans motoru
- `docs/` süreç diyagramları, yetki matrisi, KPI kartı, veritabanı, sunum (liste: `docs/README.md`)

Ayrıntılı bağlam: `CLAUDE.md`
