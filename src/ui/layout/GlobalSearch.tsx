import { useMemo, useRef, useState } from 'react';
import { ArrowUpRight, Box, Factory, FileText, LayoutDashboard, Search, ShieldCheck, type LucideIcon } from 'lucide-react';
import { EmptyState, Ico, Item, Modal, Tag } from '../components';
import { navigate } from '../router';
import { useDecisionStore } from '../../store/useDecisionStore';
import { recordView, stockRows, STATUS } from '../../store/views';
import { days } from '../format';

interface Hit { id: string; group: string; title: string; detail: string; to: string; icon: LucideIcon; text: string }
const PAGES: [string, string][] = [['Genel bakış', '/'], ['Aktif kriz', '/kriz/aktif'], ['Kriz merkezi', '/kriz'], ['Yeni kriz tanımla', '/kriz/yeni'], ['Stok genel görünümü', '/stok'], ['Stok projeksiyonu', '/stok/projeksiyon'], ['Tedarik ağı', '/ag'], ['Tedarikçiler', '/ag/tedarikciler'], ['Tedarikçi Uygunluk Endeksi (TÜE)', '/ag/tue'], ['Alternatif rotalar', '/ag/rotalar'], ['Karar merkezi', '/karar'], ['Önerilen sipariş planı', '/karar/siparisler'], ['Bütçe yetersizliği', '/karar/butce'], ['Metodoloji ve formüller', '/metodoloji'], ['Simülasyon (What-If)', '/simulasyon'], ['Parametreler', '/simulasyon/parametreler'], ['Senaryo karşılaştırması', '/simulasyon/karsilastirma'], ['Bütçe optimizasyonu', '/simulasyon/butce'], ['Duyarlılık analizi (Tornado)', '/simulasyon/duyarlilik'], ['Küresel stres testi', '/simulasyon/stres'], ['Karar kararlılığı (Monte Carlo)', '/simulasyon/kararlilik'], ['Onay merkezi', '/onay'], ['Ek bütçe talebi', '/onay/ek-butce'], ['Yetki karar ağacı', '/onay/agac'], ['Performans göstergeleri (KPI)', '/analiz'], ['Finansal analiz', '/analiz/finans'], ['Risk analizi', '/analiz/risk'], ['Yönetici raporu', '/analiz/rapor'], ['Karar geçmişi', '/gecmis'], ['Ayarlar', '/ayarlar'], ['Yanıtsızlık koşulları', '/ayarlar/yanit'], ['Yardım merkezi', '/yardim']];
const norm = (s: string) => s.toLocaleLowerCase('tr-TR');

/** Genel arama: bileşen, tedarikçi, kural, karar kaydı ve sayfalar. Ok tuşları ve Enter ile kullanılır. */
export function GlobalSearch({ onClose }: { onClose: () => void }) {
  const result = useDecisionStore((s) => s.result);
  const data = useDecisionStore((s) => s.data);
  const rules = useDecisionStore((s) => s.rules);
  const audit = useDecisionStore((s) => s.audit);
  const [q, setQ] = useState('');
  const [i, setI] = useState(0);
  const list = useRef<HTMLDivElement>(null);
  const index = useMemo<Hit[]>(() => [
    ...stockRows(result, data).map((c): Hit => ({ id: c.id, group: 'Bileşenler', title: c.id, detail: `${c.name} · ${days(c.dos, 1)} stok ömrü · ${STATUS[c.status].label}`, to: `/stok/${c.id}`, icon: Box, text: `${c.id} ${c.name}` })),
    ...data.suppliers.map((s): Hit => ({ id: s.id, group: 'Tedarikçiler', title: s.id, detail: `${s.name} · ${s.status === 'ACTIVE' ? 'Aktif' : 'Kesintide'}`, to: `/ag/tedarikciler/${s.id}`, icon: Factory, text: `${s.id} ${s.name} ${s.region}` })),
    ...rules.rules.map((r): Hit => ({ id: r.id, group: 'Kurallar', title: `${r.id} · ${r.result.label}`, detail: r.result.owner, to: '/ayarlar/kurallar', icon: ShieldCheck, text: `${r.id} ${r.result.label}` })),
    ...[...audit].reverse().slice(0, 30).map(recordView).map((v): Hit => ({ id: v.rec.id, group: 'Karar kayıtları', title: `${v.rec.id} · ${v.label}`, detail: v.scope, to: `/gecmis/${v.rec.id}`, icon: FileText, text: `${v.rec.id} ${v.label} ${v.scope} ${v.summary}` })),
    ...PAGES.map(([t, to]): Hit => ({ id: to, group: 'Sayfalar', title: t, detail: '', to, icon: LayoutDashboard, text: t })),
  ], [result, data, rules, audit]);
  const hits = useMemo(() => {
    const t = norm(q.trim());
    return t ? index.filter((h) => norm(h.text).includes(t)).slice(0, 12) : index.slice(0, 5);
  }, [q, index]);
  const go = (h?: Hit) => { if (h) { onClose(); navigate(h.to); } };
  const move = (d: number) => {
    const n = (i + d + hits.length) % Math.max(1, hits.length);
    setI(n);
    list.current?.querySelectorAll('button.line')[n]?.scrollIntoView({ block: 'nearest' });
  };
  let group = '';
  return (
    <Modal onClose={onClose} label="Genel arama">
      <div className="between">
        <div className="row grow"><Ico i={Search} s={19} />
          <input autoFocus value={q} placeholder="Bileşen, tedarikçi, kural veya sayfa ara" aria-label="Ara" onChange={(e) => { setQ(e.target.value); setI(0); }}
            onKeyDown={(e) => { if (e.key === 'ArrowDown') { e.preventDefault(); move(1); } else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); } else if (e.key === 'Enter') go(hits[i]); }}
            style={{ border: 0, outline: 0, font: 'inherit', fontSize: 20, fontWeight: 600, width: '100%', background: 'none', letterSpacing: '-.037em' }} />
        </div>
        <button type="button" onClick={onClose}><Tag>Esc</Tag></button>
      </div>
      <div className="rule" />
      <div ref={list} style={{ maxHeight: 430, overflowY: 'auto', margin: '0 -10px', padding: '0 10px' }}>
        {hits.length === 0 && <EmptyState title="Sonuç bulunamadı" icon={Search}>Örneğin CMP-101, SUP-04 ya da R-05 yazabilirsiniz.</EmptyState>}
        {hits.map((h, k) => {
          const head = h.group !== group ? (group = h.group) : null;
          return <div key={`${h.group}-${h.id}`}>{head && <small>{head} · {hits.filter((x) => x.group === head).length} sonuç</small>}<div style={k === i ? { background: '#f3f7f4', borderRadius: 12, margin: '0 -8px', padding: '0 8px' } : undefined}><Item icon={h.icon} tone={k === i ? 'g' : 'n'} title={h.title} detail={h.detail || undefined} right={<Ico i={ArrowUpRight} s={17} />} onClick={() => go(h)} /></div></div>;
        })}
      </div>
      <small>Enter ile aç · Esc ile kapat · Kısayol Ctrl K</small>
    </Modal>
  );
}
