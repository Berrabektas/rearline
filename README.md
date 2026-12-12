# AUTODEFENSE Senaryo 1: Kriz Anı Tedarik Karar Destek Sistemi

Liman kesintisinde kritik bileşen stokları için alternatif tedarikçi ve rota planı öneren, her siparişin
onay seviyesini (Otonom / Yönetici / Kriz Masası) kurallara göre belirleyen canlı What-If ekranı.

## Çalıştırma
```
npm install
npm run dev     # http://localhost:5173
npm test        # altın testler
```

## Klasörler
- `src/data/` yarışma verisi + yönetişim kuralları (YBS)
- `src/engine/` karar motoru (saf TypeScript)
- `src/ui/` ekran
- `prototip/` Python referans motoru
- `docs/` süreç diyagramları, yetki matrisi, KPI kartı, sunum

Ayrıntılı bağlam: `CLAUDE.md`
