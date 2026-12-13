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

## Klasörler
- `src/data/` yarışma verisi + yönetişim kuralları (YBS)
- `src/engine/` karar motoru (saf TypeScript)
- `src/ui/` ekran
- `src/db/` sunucusuz SQLite veritabanı (şema, görünümler, deniz lojistiği test verisi)
- `prototip/` Python referans motoru
- `docs/` süreç diyagramları, yetki matrisi, KPI kartı, veritabanı, sunum (liste: `docs/README.md`)

Ayrıntılı bağlam: `CLAUDE.md`
