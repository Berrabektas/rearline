/**
 * METODOLOJİ
 * Motorun ve veritabanının kullandığı bütün yöntemler: nerede ve ne için kullanıldığı, formülü, sembolleri ve
 * bu çalışmada kullanılan değerler. Formül metinleri sabittir; sayılar store/views.ts > methodValues'tan gelir
 * (kural dosyası, extensions.json, tue.weights.json, regimes.json, kpi.definitions.json ve motor sonucu).
 */
import { useMemo, type ReactNode } from 'react';
import { Card, Hint, Tag, TextLink } from '../components';
import { Page } from '../layout/AppShell';
import { useEngine } from './shared';
import { useDecisionStore } from '../../store/useDecisionStore';
import { methodValues, riskPct, type MethodValues } from '../../store/views';
import { days, int, numAuto, pct, usd } from '../format';

const STRATEGY: Record<string, string> = { FAST: 'Hızlı', ECONOMIC: 'Ekonomik', SAFE: 'Güvenli' };
const level = (l: number | string) => (l === 'FULL' ? 'TAM' : pct(Number(l) * 100, 0));

/** Formül satırı */
const F = ({ children }: { children: ReactNode }) => <div className="fx">{children}</div>;
/** Sembol açıklamaları */
const Sym = ({ items }: { items: [ReactNode, ReactNode][] }) => (
  <dl className="sym">{items.map(([k, v], i) => <div key={i}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
);
/** Bu çalışmada kullanılan değerler */
const Vals = ({ items }: { items: [string, ReactNode][] }) => (
  <div className="vals"><span className="cap">Kullanılan değerler</span>{items.map(([k, v]) => <span key={k} className="val"><small>{k}</small><b>{v}</b></span>)}</div>
);
const Ex = ({ children }: { children: ReactNode }) => <p className="ex"><b>Örnek (canlı)</b> {children}</p>;

interface Section { id: string; group: string; title: string; where: string; to?: string; body: (m: MethodValues) => ReactNode }

/** As-Is adımları (ekip varsayımı, docs/as-is-to-be.md) */
const AS_IS: [string, string][] = [
  ['Liman kapanır, haber e-posta ve telefonla gelir', 'Kesintinin hangi tedarikçiyi etkilediği dağınık bilgiden çıkarılır.'],
  ['Stoklar elle toplanır', 'Stok ömrü ile teslim süresi aynı yerde görünmez; hangi parçanın önce biteceği geç anlaşılır.'],
  ['Tedarikçiler tek tek aranır, teklifler tabloya yazılır', 'Gecikme riski paraya çevrilmez; ucuz ama riskli teklif seçilebilir.'],
  ['Her parça ayrı ve çoğu zaman en ucuz teklifle çözülür', 'Bütçe bütün olarak düşünülmez; yetip yetmediği en sonda çıkar.'],
  ['Toplantı beklenir', 'Yönetici ulaşılamazsa sipariş bekler, kimin karar vereceği belli olmaz.'],
  ['Bütün siparişler aynı onay zincirinden geçer', 'Küçük ve düşük riskli sipariş de büyük siparişle aynı onayı bekler.'],
  ['Sipariş verilir, gerekçe e-postalarda kalır', 'Karar sonradan denetlenemez.'],
];

const SECTIONS: Section[] = [
  {
    id: 'surec', group: 'Süreç', title: 'Süreç dönüşümü (As-Is → To-Be)', to: '/kriz',
    where: 'Rearline\'ın neyi değiştirdiği. Solda bugünkü elle yürüyen süreç ve darboğazları, sağda aynı kararın Rearline\'daki akışı. Sağdaki her adım bir ekrandır ve rakamlar o anki motor sonucundan gelir.',
    body: (m) => {
      const [a, y, k] = m.flow.byLevel;
      const toBe: [string, ReactNode, string][] = [
        ['Kesintiyi gör', <>Etkilenen tedarikçiler otomatik işaretlenir{m.flow.disrupted.length ? `: ${m.flow.disrupted.join(', ')}` : ''}.</>, '/kriz'],
        ['Stok ömrünü hesapla', <>Her bileşenin stok ömrü ve stoksuz kalacağı gün{m.ex.dos ? `; en acil ${m.ex.dos.id}, ${days(m.ex.dos.dos)}` : ''}.</>, '/stok'],
        ['Riski fiyatla, planı kur', <>Gecikme olasılığı paraya çevrilir; bütçe içinde toplam yükü en düşük plan: {m.flow.lines} satır, {usd(m.ex.portfolio.cost)}.</>, '/karar'],
        ['Yetkiyi belirle', <>{m.rules.length} açık kural her satırı yönlendirir; bileşen bazında {a} otonom, {y} yönetici, {k} Kriz Masası{m.flow.noOrder ? `, ${m.flow.noOrder} siparişsiz` : ''}.</>, '/onay/agac'],
        ['Karar ver, yanıt yoksa koşul uygula', <>Onay ya da gerekçeli müdahale; yanıt gelmezse şirketin önceden belirlediği koşul. Kriz Masası kararı ve ek bütçe sistemce onaylanmaz.</>, '/onay'],
        ['Dene', <>"Ya şöyle olursa?" sorusu parametre değiştirilerek anında cevaplanır.</>, '/simulasyon'],
        ['İzle ve denetle', <>Her karar gerekçesiyle kayda geçer; KPI'lar ve sorgulanabilir veritabanı.</>, '/gecmis'],
      ];
      return <>
        <div className="flows">
          <div className="flowcol asis">
            <b>As-Is: bugün</b>
            <ol>{AS_IS.map(([t, d]) => <li key={t}><span>{t}</span><small>{d}</small></li>)}</ol>
          </div>
          <div className="flowcol tobe">
            <b>To-Be: Rearline</b>
            <ol>{toBe.map(([t, d, to]) => <li key={t}><span>{t}</span><small>{d}</small><TextLink to={to}>Ekran</TextLink></li>)}</ol>
          </div>
        </div>
        <table className="mtab left">
          <thead><tr><th></th><th>As-Is</th><th>To-Be</th></tr></thead>
          <tbody>
            <tr><td className="nowrap">Plan seçimi</td><td>Elle, birkaç teklif üzerinden</td><td>Bütçe içinde en düşük sipariş maliyeti + beklenen ceza, bütün kombinasyonlar denenir</td></tr>
            <tr><td className="nowrap">Onay</td><td>Sipariş büyüklüğüne bakılmadan aynı zincir</td><td>Otonom / Yönetici / Kriz Masası, {m.rules.length} açık kural</td></tr>
            <tr><td className="nowrap">Bütçe yetmezse</td><td>En sonda fark edilir</td><td>Koruma açığı rakamıyla ek bütçe talebi olur (R-05)</td></tr>
            <tr><td className="nowrap">Gerekçe</td><td>E-posta ve toplantı notları</td><td>Her satırda kural numarası, değer ve eşik</td></tr>
            <tr><td className="nowrap">Yanıt gelmezse</td><td>Sipariş bekler</td><td>Şirketin kurulumda belirlediği koşullar uygulanır</td></tr>
          </tbody>
        </table>
        <p className="note">As-Is adımları ekip varsayımıdır, gerçek işletme ölçümü değildir. Ayrıntılı şema: docs/as-is-to-be.md.</p>
      </>;
    },
  },
  {
    id: 'stok-omru', group: 'Stok ve ihtiyaç', title: 'Stok ömrü ve stok durumu', to: '/stok',
    where: 'Genel bakış, Stok ve Karar ekranlarındaki "stok ömrü" ve Acil / İzle / Yeterli etiketleri. Hangi bileşenin önce biteceğini ve öncelik sırasını belirler.',
    body: (m) => <>
      <F>DOS<sub>i</sub> = S<sub>i</sub> ÷ d<sub>i</sub></F>
      <F>Durum<sub>i</sub> = Acil, eğer DOS<sub>i</sub> ≤ θ<sub>acil</sub> &nbsp;·&nbsp; İzle, eğer DOS<sub>i</sub> ≤ θ<sub>izle</sub> &nbsp;·&nbsp; aksi halde Yeterli</F>
      <Sym items={[['S', 'mevcut stok (adet)'], ['d', 'günlük tüketim (adet / gün)'], ['θ', 'durum eşikleri (yarışma verisi)']]} />
      <Vals items={[['θ acil', days(m.params.critical_days_of_supply_threshold)], ['θ izle', days(m.params.warning_days_of_supply_threshold)]]} />
      {m.ex.dos && <Ex>{m.ex.dos.id}: {int(m.ex.dos.stock)} ÷ {numAuto(m.ex.dos.use)} = {days(m.ex.dos.dos)}.</Ex>}
    </>,
  },
  {
    id: 'projeksiyon', group: 'Stok ve ihtiyaç', title: 'Stok projeksiyonu (zaman adımlı simülasyon)', to: '/stok',
    where: 'Her aday planın stoğu gün gün nasıl etkilediğini hesaplar. Stok grafikleri ve "stoksuz gün" (SO) değeri buradan gelir; risk modelinin girdisidir.',
    body: (m) => <>
      <F>t = 0, Δ, 2Δ, …, H &nbsp;&nbsp; s<sub>t</sub> ← s<sub>t</sub> + Σ<sub>k</sub> q<sub>k</sub> · 1[t ≤ t<sub>k</sub> &lt; t + Δ]</F>
      <F>s<sub>t</sub> ≥ dΔ ise s<sub>t+Δ</sub> = s<sub>t</sub> − dΔ &nbsp;&nbsp; değilse SO ← SO + (dΔ − s<sub>t</sub>) ÷ d, &nbsp; s<sub>t+Δ</sub> = 0</F>
      <F>t<sub>k</sub> = m<sub>k</sub> · L<sub>k</sub> &nbsp;&nbsp; (yoldaki gecikmeli sevkiyat: yeni varış günü)</F>
      <Sym items={[['Δ', 'zaman adımı (gün)'], ['H', 'planlama ufku: bileşenin hedef kapsama günü'], ['q, t', 'sipariş miktarı ve varış günü'], ['L', 'teslim süresi'], ['m', '1 zamanında, gecikmede gecikme çarpanı'], ['SO', 'ufuk içinde stoksuz geçen gün']]} />
      <Vals items={[['Δ', days(m.ext.sim_step_days)], ['Yedek ufuk', days(m.ext.planning_horizon_fallback_days)]]} />
    </>,
  },
  {
    id: 'ihtiyac', group: 'Stok ve ihtiyaç', title: 'İhtiyaç seviyeleri (köprü ve tam ihtiyaç)', to: '/karar',
    where: 'Ne kadar sipariş verileceğinin aday miktarlarını üretir. Köprü, gecikmeli sevkiyat gelene kadar stoğu taşıyan miktardır; tam ihtiyaç emniyet stoğunu da ekler.',
    body: (m) => <>
      <F>T = min(ETA<sub>yol</sub>, H)</F>
      <F>Köprü = max(0, ⌈d · T − S⌉) &nbsp;&nbsp;&nbsp; Tam = max(0, ⌈d · T + SS − S⌉)</F>
      <F>Q<sub>k</sub> = ⌈k · Köprü⌉, &nbsp; k ∈ K &nbsp;&nbsp; (TAM seviyesinde Q = Tam)</F>
      <Sym items={[['ETA', 'yoldaki gecikmeli sevkiyatın yeni varış günü (yoksa H)'], ['SS', 'emniyet stoğu'], ['⌈ ⌉', 'yukarı yuvarlama: miktarlar her zaman tam sayıya yukarı']]} />
      <Vals items={[['K', m.ext.coverage_levels.map(level).join(' · ')]]} />
      {m.ex.need && <Ex>{m.ex.need.id}: ufuk {days(m.ex.need.horizon)}{m.ex.need.eta !== null ? `, yoldaki sevkiyat ${days(m.ex.need.eta)}` : ''}; köprü {int(m.ex.need.bridge)} adet, tam ihtiyaç {int(m.ex.need.full)} adet.</Ex>}
    </>,
  },
  {
    id: 'adaylar', group: 'Aday planlar ve risk', title: 'Aday planlar ve stratejiler', to: '/karar/CMP-105/alternatifler',
    where: 'Her bileşen için seçilebilecek planları üretir: her ihtiyaç seviyesi × her strateji, ayrıca "sipariş yok". Kapasite dolunca sıradaki tedarikçiye geçilir; bölünmüş sipariş buradan doğar (R-06 gerekçesi: kapasite).',
    body: (m) => <>
      <F>Hızlı: (L, p) &nbsp;·&nbsp; Ekonomik: (p, L) &nbsp;·&nbsp; Güvenli: (r, L) &nbsp;&nbsp; sırasıyla küçükten büyüğe</F>
      <F>q<sub>j</sub> = min(kalan, Kap<sub>j</sub>), &nbsp; kalan ← kalan − q<sub>j</sub> &nbsp;&nbsp; (kalan = 0 olana kadar)</F>
      <F>C = Σ<sub>j</sub> (q<sub>j</sub> · p<sub>j</sub> + F<sub>j</sub>)</F>
      <Sym items={[['p', 'birim fiyat'], ['r', 'rota kesinti riski'], ['Kap', 'tedarikçinin bileşen kapasitesi'], ['F', 'sabit nakliye'], ['C', 'plan maliyeti']]} />
      <Vals items={[['Stratejiler', m.ext.strategies.map((s) => STRATEGY[s] ?? s).join(' · ')], ['Seviye', String(m.ext.coverage_levels.length)]]} />
      <p className="note">Yalnızca kesintide olmayan (aktif) ve bileşeni üretebilen tedarikçiler kullanılır. Aynı satırları veren adaylar tekilleştirilir.</p>
    </>,
  },
  {
    id: 'sapma', group: 'Aday planlar ve risk', title: 'Birim fiyat sapması', to: '/karar/CMP-105',
    where: 'Kriz anındaki fırsatçı fiyatlamaya karşı kontrol. Otonom onay koşullarından biridir (R-01) ve KPI-04 maliyet sapmasının temelidir.',
    body: (m) => <>
      <F>δ<sub>j</sub> = 100 · (p<sub>j</sub> ÷ min<sub>aktif</sub> p − 1)</F>
      <Sym items={[['min aktif p', 'aynı bileşen için aktif tedarikçilerin en düşük birim fiyatı (sabit nakliye hariç)']]} />
      <Vals items={[['Otonom sapma sınırı', pct(m.params.max_budget_overrun_percent_for_auto, 0)]]} />
      {m.ex.dev && <Ex>{m.ex.dev.id} / {m.ex.dev.supplier}: sapma {pct(m.ex.dev.dev, 1)}.</Ex>}
    </>,
  },
  {
    id: 'risk', group: 'Aday planlar ve risk', title: 'İki durumlu gecikme riski ve beklenen stoksuz gün', to: '/risk',
    where: 'Teslim süresini kesin kabul etmez. Her sipariş satırı ya zamanında gelir ya da rota riski olasılığıyla gecikir; bütün kombinasyonlar ayrı ayrı simüle edilir ve olasılıkla ağırlıklandırılır.',
    body: (m) => <>
      <F>P(x) = Π<sub>j</sub> r<sub>j</sub><sup>x<sub>j</sub></sup> (1 − r<sub>j</sub>)<sup>1 − x<sub>j</sub></sup>, &nbsp; x<sub>j</sub> ∈ {'{'}0, 1{'}'}</F>
      <F>L<sub>j</sub>(x) = L<sub>j</sub> · (1 + (m − 1) · x<sub>j</sub>)</F>
      <F>E[SO] = Σ<sub>x</sub> P(x) · SO(x) &nbsp;&nbsp; (n satırda 2<sup>n</sup> durum)</F>
      <Sym items={[['x', 'gecikme durumu vektörü (1 = bu satır gecikti)'], ['m', 'gecikme çarpanı'], ['SO(x)', 'o durumdaki projeksiyonun stoksuz günü']]} />
      <Vals items={[['Model', m.ext.risk_model.type === 'two_state' ? 'İki durumlu' : m.ext.risk_model.type], ['m', `x${numAuto(m.ext.risk_model.delay_multiplier)}`]]} />
    </>,
  },
  {
    id: 'ceza', group: 'Aday planlar ve risk', title: 'Beklenen ceza (üretim durma maliyeti) ve toplam yük', to: '/analiz/finans',
    where: 'Riski paraya çevirir. Ceza gerçek bir para cezası değil, stok bittiğinde her gün oluşan üretim durma zararıdır (yarışma verisindeki günlük tükenme bedeli). Optimizasyonun amacı toplam yüktür.',
    body: (m) => <>
      <F>Ceza<sub>i</sub> = E[SO<sub>i</sub>] · c<sub>i</sub></F>
      <F>J = Σ<sub>i</sub> (C<sub>i</sub> + Ceza<sub>i</sub>)</F>
      <Sym items={[['c', 'bileşenin stoksuz gün başına zararı'], ['J', 'toplam beklenen yük (sipariş + ceza)']]} />
      {m.ex.risk && <Ex>{m.ex.risk.id}: {days(m.ex.risk.eso)} × {usd(m.ex.risk.daily)} = {usd(m.ex.risk.penalty)}. Plan toplamı: {usd(m.ex.portfolio.cost)} + {usd(m.ex.portfolio.penalty)} = {usd(m.ex.portfolio.objective)}.</Ex>}
    </>,
  },
  {
    id: 'portfoy', group: 'Karar', title: 'Portföy optimizasyonu', to: '/karar',
    where: 'Her bileşenden tek plan seçer ve bütçeyi bileşenler arasında en çok zararı önleyecek şekilde paylaştırır. Bütün kombinasyonlar denenir; dal-sınır budaması aynı sonucu daha hızlı bulur.',
    body: (m) => <>
      <F>min<sub>a<sub>i</sub> ∈ A<sub>i</sub></sub> &nbsp;Σ<sub>i</sub> [C<sub>i</sub>(a<sub>i</sub>) + Ceza<sub>i</sub>(a<sub>i</sub>)] &nbsp;&nbsp; s.t. &nbsp; Σ<sub>i</sub> C<sub>i</sub>(a<sub>i</sub>) ≤ B</F>
      <F>Koruma sığıyorsa ek kısıt: &nbsp; E[SO<sub>i</sub>] &lt; θ<sub>k</sub> &nbsp; ∀ i ∈ kritik</F>
      <F>Budama: &nbsp; kısmi maliyet + Σ<sub>kalan</sub> min C &gt; B &nbsp; veya &nbsp; kısmi J + Σ<sub>kalan</sub> min (C + Ceza) ≥ J<sup>*</sup></F>
      <Sym items={[['A', 'bileşenin aday planları'], ['B', 'acil bütçe'], ['θk', 'kritik bileşen için en fazla beklenen stoksuz gün'], ['J*', 'o ana kadar bulunan en iyi toplam yük']]} />
      <Vals items={[['B', usd(m.params.total_emergency_budget_usd)], ['θk', days(m.params.critical_max_expected_stockout_days)], ['Denenen / toplam', `${int(m.ex.portfolio.evaluated)} / ${m.ex.portfolio.total === null ? '-' : int(m.ex.portfolio.total)}`]]} />
    </>,
  },
  {
    id: 'koruma', group: 'Karar', title: 'Koruma bütçesi, ek bütçe ve bütçe eğrisi', to: '/simulasyon/butce',
    where: 'Bütçenin kritik bileşenleri korumaya yetip yetmediğini söyler. Yetmiyorsa açık kadar ek bütçe talebi açılır (R-05). Bütçe eğrisi her bütçe noktasında motoru yeniden çözer.',
    body: (m) => <>
      <F>PB = min Σ<sub>i</sub> C<sub>i</sub> &nbsp; s.t. &nbsp; E[SO<sub>i</sub>] &lt; θ<sub>k</sub> &nbsp; ∀ i ∈ kritik</F>
      <F>Açık = max(0, PB − B) &nbsp;&nbsp; PB ≤ B ise koruma zorunlu kısıt, değilse R-05</F>
      <F>Eğri: &nbsp; B<sub>s</sub> = B + s, &nbsp; s ∈ adımlar &nbsp; ve &nbsp; B<sub>s</sub> = PB</F>
      <Vals items={[['PB', m.ex.portfolio.protection === null ? 'Mümkün değil' : usd(m.ex.portfolio.protection)], ['Açık', m.ex.portfolio.gap === null ? 'Mümkün değil' : usd(m.ex.portfolio.gap)], ['Adımlar', (m.ext.budget_curve_steps_usd ?? []).map((s) => usd(s)).join(' · ')]]} />
    </>,
  },
  {
    id: 'yetki', group: 'Karar', title: 'Yetki karar ağacı (R-01 … R-10)', to: '/onay/agac',
    where: 'Her sipariş satırının kimin onayına gideceğini belirler. Koşullar ve eşikler kural dosyasından okunur; aşağıdaki tablo kural dosyasının kendisidir.',
    body: (m) => <>
      <F>Satır: &nbsp; ilk sağlanan kural R-01 → R-02 → R-03 &nbsp;&nbsp; Bileşen: &nbsp; seviye = max(satır seviyesi, bileşen kuralı)</F>
      <F>R-07: &nbsp; |v − e| ≤ (π ÷ 100) · |e| &nbsp;&nbsp; R-09 / R-10: &nbsp; Σ<sub>j</sub> C<sub>j</sub> &gt; limit</F>
      <Sym items={[['v', 'satır tutarı ya da riski'], ['e', 'ilgili onay eşiği'], ['π', 'yakınlık yüzdesi']]} />
      <table className="mtab">
        <thead><tr><th>Kod</th><th>Düzey</th><th>Koşul</th><th>Sonuç</th></tr></thead>
        <tbody>{m.rules.map((r) => <tr key={r.id}><td className="nowrap">{r.id}</td><td>{r.scope}</td><td>{r.text}</td><td className="nowrap">{r.result}</td></tr>)}</tbody>
      </table>
    </>,
  },
  {
    id: 'duyarlilik', group: 'Analizler', title: 'Duyarlılık analizi (Tornado)', to: '/simulasyon/duyarlilik',
    where: 'Hangi varsayıma en çok güvendiğimizi ölçer. Her parametre tek tek şoklanır, motor baştan çalışır; toplam yükteki değişim ve planın ya da yetkinin değişip değişmediği kaydedilir. Kırılma noktası, kararın değiştiği en küçük şoku ikiye bölme yöntemiyle arar.',
    body: (m) => <>
      <F>x′ = x · (1 + s ÷ 100), &nbsp; s ∈ S</F>
      <F>Etki = max<sub>s ∈ S</sub> |J(s) − J<sub>0</sub>| &nbsp;&nbsp; (çubuklar bu değere göre sıralanır)</F>
      <Sym items={[['S', 'şok kümesi'], ['J0', 'şoksuz toplam yük']]} />
      <Vals items={[['S', (m.ext.sensitivity?.shocks_pct ?? []).map((s) => `${s > 0 ? '+' : ''}${pct(s, 0)}`).join(' · ')], ['Parametreler', (m.ext.sensitivity?.params ?? []).map((p) => p.label).join(', ')]]} />
    </>,
  },
  {
    id: 'stres', group: 'Analizler', title: 'Küresel stres rejimleri', to: '/simulasyon/stres',
    where: 'Dünya koşulları değişirse planın ne olacağını gösterir. Rejimler motorun formülünü değil girdisini değiştirir: rota riski, tüketim, kapasite, fiyat ve nakliye kaynaklı çarpanlarla ölçeklenir.',
    body: (m) => <>
      <F>x′ = min(üst sınır, f · x) &nbsp;&nbsp; (kapasite tam sayıya aşağı yuvarlanır)</F>
      <Sym items={[['f', 'rejim çarpanı (regimes.json, kaynakları docs/kaynaklar.md)']]} />
      <table className="mtab"><thead><tr><th>Rejim</th><th>Çarpanlar</th></tr></thead>
        <tbody>{m.regimes.map((g) => <tr key={g.id}><td className="nowrap">{g.label}</td><td>{g.mods.join(' · ')}</td></tr>)}</tbody></table>
    </>,
  },
  {
    id: 'kararlilik', group: 'Analizler', title: 'Karar kararlılığı (Monte Carlo)', to: '/simulasyon/kararlilik',
    where: 'Tek bir senaryoya güvenmemek için girdiler rastgele oynatılır ve motor yüzlerce kez yeniden çalışır. Önerilen plan ve yetki seviyesinin kaç tekrarda aynı kaldığı ölçülür. Rastgele sayı üreteci sabit tohumludur; aynı analiz her zaman aynı sonucu verir.',
    body: (m) => {
      const st = m.ext.stability;
      return <>
        <F>x′ = x · (1 + (2u − 1) · a), &nbsp; u ~ U(0, 1)</F>
        <F>Kararlılık<sub>i</sub> = (1 ÷ N) · Σ<sub>n</sub> 1[plan<sub>i,n</sub> = plan<sub>i,0</sub>] &nbsp;&nbsp; (aynı plan = aynı tedarikçi kümesi)</F>
        <Sym items={[['a', 'oynatma genişliği'], ['N', 'tekrar sayısı'], ['u', 'mulberry32 üreteciyle düzgün dağılımlı sayı']]} />
        {st && <Vals items={[['N', int(st.runs)], ['Tohum', String(st.seed)], ['a tüketim', `±${pct(st.consumption_pct, 0)}`], ['a teslim', `±${pct(st.lead_time_pct, 0)}`], ['a risk', `±${pct(st.risk_pct, 0)}`], ['Duyarlı sınırı', pct(st.sensitive_below_pct, 0)]]} />}
      </>;
    },
  },
  {
    id: 'tue', group: 'Endeksler ve ağırlıklandırma', title: 'Tedarikçi Uygunluk Endeksi (TÜE)', to: '/ag/tue',
    where: 'Tedarikçiyi yalnızca fiyatla değil, dört boyutta karşılaştırır. OECD (2008) bileşik endeks yöntemi: 8 alt gösterge, aynı bileşenin aktif tedarikçileri arasında min-max normalizasyon, boyut ortalaması ve ağırlıklı toplam. Kararın ana ölçütü değildir; açıklama ve eşitlik bozucu olarak kullanılır.',
    body: (m) => <>
      <F>z = (x − min) ÷ (max − min) &nbsp; (yüksek iyi) &nbsp;&nbsp;&nbsp; z = (max − x) ÷ (max − min) &nbsp; (düşük iyi)</F>
      <F>D<sub>k</sub> = (z<sub>k,a</sub> + z<sub>k,b</sub>) ÷ 2 &nbsp;&nbsp;&nbsp; TÜE = 100 · Σ<sub>k</sub> w<sub>k</sub> D<sub>k</sub> ÷ Σ<sub>k</sub> w<sub>k</sub></F>
      <F>Plan TÜE = Σ<sub>j</sub> q<sub>j</sub> · TÜE<sub>j</sub> ÷ Σ<sub>j</sub> q<sub>j</sub></F>
      <table className="mtab">
        <thead><tr><th>Boyut</th><th>Alt göstergeler</th><th className="mnum">EW</th><th className="mnum">BAP</th></tr></thead>
        <tbody>
          {([['cost', 'Maliyet', 'birim fiyat (düşük iyi) · sabit nakliyenin sipariş tutarındaki payı (düşük iyi)'], ['time', 'Zaman', 'teslim süresi (düşük iyi) · stok ömrü − teslim süresi (yüksek iyi)'], ['risk', 'Risk', 'rota kesinti riski (düşük iyi) · güvenilirlik (yüksek iyi)'], ['capacity', 'Kapasite', 'kapasite ÷ köprü ihtiyacı, en çok 1 (yüksek iyi) · karşılanan bileşen sayısı (yüksek iyi)']] as const).map(([k, l, d]) => (
            <tr key={k}><td className="nowrap">{l}</td><td>{d}</td><td className="mnum">{pct((m.tue.EW[k] ?? 0) * 100, 0)}</td><td className="mnum">{pct((m.tue.BAP[k] ?? 0) * 100, 0)}</td></tr>
          ))}
        </tbody>
      </table>
      <p className="note"><b>Ağırlıklandırma.</b> EW (eşit ağırlık) ana modeldir. BAP (bütçe paylaştırma) ekibin ölçüt sıralamasından Borda puanıyla üretilir: w<sub>k</sub> = puan<sub>k</sub> ÷ Σ puan; duyarlılık kontrolüdür. Kesintideki tedarikçiler puanlanmaz.</p>
      {m.ex.tue && <Ex>{m.ex.tue.id}: birinci {m.ex.tue.supplier}, EW {numAuto(m.ex.tue.ew, 1)}{m.ex.tue.bap !== null ? `, BAP ${numAuto(m.ex.tue.bap, 1)}` : ''}{m.ex.tue.rho !== null ? `; Spearman ${numAuto(m.ex.tue.rho)}` : ''}.</Ex>}
    </>,
  },
  {
    id: 'spearman', group: 'Endeksler ve ağırlıklandırma', title: 'Spearman sıra korelasyonu', to: '/ag/tue',
    where: 'İki ağırlıklandırma yöntemi (EW ve BAP) tedarikçileri aynı sıraya koyuyor mu? 1 ise sonuç ağırlık seçimine bağlı değildir. Ayrıca birinci sıradaki tedarikçinin değişip değişmediğine bakılır.',
    body: () => <>
      <F>ρ = Σ<sub>i</sub> (R<sub>i</sub> − R̄)(Q<sub>i</sub> − Q̄) ÷ √[Σ<sub>i</sub> (R<sub>i</sub> − R̄)² · Σ<sub>i</sub> (Q<sub>i</sub> − Q̄)²]</F>
      <F>Eşit puan yoksa: &nbsp; ρ = 1 − 6 Σ<sub>i</sub> d<sub>i</sub>² ÷ [n (n² − 1)]</F>
      <Sym items={[['R, Q', 'EW ve BAP sıra numaraları (eşitlikte ortalama sıra)'], ['d', 'iki sıra arasındaki fark'], ['n', 'aktif tedarikçi sayısı']]} />
    </>,
  },
  {
    id: 'esitlik', group: 'Endeksler ve ağırlıklandırma', title: 'TÜE eşitlik bozucu', to: '/karar',
    where: 'Toplam yükleri neredeyse aynı olan planlar arasında rastgele seçim yapılmaz; uygunluk endeksi yüksek olan seçilir. Amaçtan taviz verilmez, yalnızca eşitlik bozulur.',
    body: (m) => <>
      <F>Eşit sayılan küme: &nbsp; {'{'} a : J(a) ≤ J<sup>*</sup> · (1 + τ ÷ 100) {'}'}</F>
      <F>Seçim: &nbsp; argmax Portföy TÜE &nbsp;&nbsp; Portföy TÜE = sipariş verilen bileşenlerin plan TÜE ortalaması</F>
      <Vals items={[['τ', m.ext.tue_tiebreak_pct === undefined ? 'Kapalı' : pct(m.ext.tue_tiebreak_pct, 0)]]} />
    </>,
  },
  {
    id: 'kpi', group: 'Ölçüm', title: 'Performans göstergeleri (KPI)', to: '/analiz',
    where: 'Planın hedeflere göre karnesi. Ad, hedef ve yön kpi.definitions.json dosyasından gelir. Hedefe yakın ama dışında olan değer "İzle", uzak olan "Hedef dışı" sayılır.',
    body: (m) => {
      const fx: Record<string, ReactNode> = {
        expected_stockout_total: <>Σ<sub>i</sub> E[SO<sub>i</sub>]</>,
        critical_stockout_rate: <>100 · |{'{'}i ∈ kritik : E[SO<sub>i</sub>] ≥ θ<sub>k</sub>{'}'}| ÷ |kritik|</>,
        cost_deviation_pct: <>100 · (Σ q·p ÷ Σ q·p<sub>min aktif</sub> − 1)</>,
        penalty_avoided_per_usd: <>(Ceza<sub>siparişsiz</sub> − Ceza<sub>plan</sub>) ÷ C<sub>plan</sub></>,
        auto_accuracy_pct: <>100 · (otonom − geri alınan otonom) ÷ otonom</>,
      };
      return <>
        <table className="mtab">
          <thead><tr><th>Kod</th><th>Gösterge</th><th>Formül</th><th className="mnum">Hedef</th><th className="mnum">Değer</th></tr></thead>
          <tbody>{m.kpis.map((k) => <tr key={k.id}><td className="nowrap">{k.id}</td><td>{k.name}</td><td className="fxi">{fx[k.key] ?? k.key}</td><td className="mnum">{k.target}</td><td className="mnum">{k.value}</td></tr>)}</tbody>
        </table>
        <F>Durum: &nbsp; hedefte → Hedefte &nbsp;·&nbsp; hedefin ±%b içinde → İzle &nbsp;·&nbsp; aksi → Hedef dışı</F>
        <Vals items={[['b', pct(m.ext.kpi_warn_band_pct ?? NaN, 0)], ['Siparişsiz ceza', usd(m.ex.portfolio.noOrder)]]} />
      </>;
    },
  },
  {
    id: 'veritabani', group: 'Ölçüm', title: 'Veritabanı türetmeleri', to: '/veri?s=sorgu',
    where: 'Veritabanı görünümleri karar vermez; geçmişi ölçer ve motorun varsayımlarını denetler. Eşikler policy_params tablosundan, ağırlıklar risk_weights tablosundan okunur.',
    body: (m) => <>
      <F>Sefer riski = Σ<sub>k</sub> w<sub>k</sub> · skor<sub>k</sub> ÷ (100 · Σ<sub>k</sub> w<sub>k</sub>) &nbsp;&nbsp; kriz: risk &gt; θ<sub>kriz</sub></F>
      <F>Ölçülen zamanında teslim = gecikmesiz teslim ÷ teslim &nbsp;&nbsp; fark = ölçülen − güvenilirlik puanı</F>
      <F>Kayan pencere sapması = max<sub>t</sub> | (1 ÷ w) Σ<sub>pencere</sub> tüketim ÷ d̄ − 1 | &nbsp;&nbsp; w = hedef kapsama günü</F>
      <F>Kapalı rota payı = Σ q<sub>kesintideki tedarikçi</sub> ÷ Σ q &nbsp;&nbsp;&nbsp; Plan / geçmiş = p<sub>plan</sub> ÷ p̄<sub>geçmiş</sub> − 1</F>
      <Vals items={[...m.riskWeights.map((w) => [w.label, pct(w.weight * 100, 0)] as [string, string]), ['θ kriz', riskPct(m.params.crisis_risk_threshold)], ['Monte Carlo bandı', `±${pct(m.ext.stability?.consumption_pct ?? NaN, 0)}`]]} />
    </>,
  },
];

export function MethodologyPage() {
  const e = useEngine();
  const rules = useDecisionStore((s) => s.rules);
  const m = useMemo(() => methodValues(e.result, e.eff, rules), [e.result, e.eff, rules]);
  const groups = [...new Set(SECTIONS.map((s) => s.group))];
  const go = (id: string) => document.getElementById(`m-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  return (
    <Page title="Metodoloji" sub="Süreç dönüşümü, motorun formülleri ve ağırlıklandırma">
      <div className="method">
        <aside className="mtoc card">
          <b>İçindekiler</b>
          {groups.map((g) => (
            <div key={g}><small>{g}</small>
              {SECTIONS.filter((s) => s.group === g).map((s) => <button key={s.id} type="button" onClick={() => go(s.id)}>{s.title}</button>)}
            </div>
          ))}
        </aside>
        <div className="mbody">
          <Hint title="Bu sayfadaki sayılar canlıdır">Formüller motorun kendisidir. "Kullanılan değerler" ve örnekler kural dosyasından, ayar dosyalarından ve o anki motor sonucundan okunur; What-If ya da stres rejimi açıksa onları yansıtır.</Hint>
          {SECTIONS.map((s, i) => (
            <Card key={s.id} className="msec">
              <div id={`m-${s.id}`} className="between"><div className="row"><Tag>{String(i + 1).padStart(2, '0')}</Tag><h2>{s.title}</h2></div>{s.to && <TextLink to={s.to}>Ekranda gör</TextLink>}</div>
              <p className="where"><b>Nerede, ne için:</b> {s.where}</p>
              {s.body(m)}
            </Card>
          ))}
        </div>
      </div>
    </Page>
  );
}
