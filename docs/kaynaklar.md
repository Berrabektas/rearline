# Kaynaklar ve Varsayımlar

## Dış kaynaklar

| Konu | Kaynak | Projede nerede | Kaynak ne söylüyor |
|---|---|---|---|
| Jeopolitik stres | [WEF, Global Risks Report 2026](https://www.weforum.org/press/2026/01/global-risks-report-2026-geopolitical-and-economic-risks-rise-in-new-age-of-competition/) | `regimes.json` jeopolitik, finansal | İki yıllık görünümde jeoekonomik çatışma birinci; ekonomik daralma ve enflasyon sekizer sıra yükseldi |
| Jeopolitik risk endeksi | [Caldara ve Iacoviello (2022), American Economic Review 112(4)](https://www.aeaweb.org/doi/10.1257/aer.20191823) | `regimes.json` jeopolitik | Risk artışı yatırım ve istihdamda düşüşün habercisidir; aşağı yönlü riskler büyür |
| Pandemi | [New York Fed, GSCPI](https://libertystreeteconomics.newyorkfed.org/2022/01/a-new-barometer-of-global-supply-chain-pressures) | `regimes.json` pandemi | Tedarik zinciri baskısı Aralık 2021'de o güne kadarki zirvesine çıktı (kesin değer veri revizyonuna göre değişir) |
| Finansal stres | [Akinci, Kalemli-Özcan ve Queralto, Fed IFDP 1445](https://www.federalreserve.gov/econres/ifdp/files/ifdp1445.pdf) | `regimes.json` finansal | VIX yükseldiğinde dolar gelişen ülke paralarına karşı güçlenir |

Kaynaklar stresin **yönünü** destekler. Çarpanların büyüklüğü (x1,3, x1,15 gibi) ekibin senaryo varsayımıdır.

## Model varsayımları

| Varsayım | Değer | Yer |
|---|---|---|
| Gecikme modeli | Rota riski olasılığıyla teslim süresi 2 katına çıkar | `extensions.json` risk_model |
| Ceza | Beklenen stoksuz gün x günlük ceza (doğrusal) | `engine/risk.ts` |
| Planlama ufku | 14 gün | Yarışma verisi (target_coverage_days) |
| Miktar | Her zaman yukarı yuvarlanır | Kilitli karar |
| Tedarikçi Uygunluk Endeksi | Eşit ağırlık; kontrol için ekip sıralamasından Borda ağırlıkları (zaman 0,40, risk 0,30, kapasite 0,20, maliyet 0,10). Uzman paneli yapılmadı | `tue.weights.json` |
| As-Is karar süresi | 36-48 saat, proje varsayımı | `extensions.json` kpi_baselines |
