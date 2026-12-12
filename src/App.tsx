import HeaderBar from './ui/panels/HeaderBar';
import FallbackStrip from './ui/panels/FallbackStrip';
import ChangesStrip from './ui/panels/ChangesStrip';
import ComponentCards from './ui/panels/ComponentCards';
import PlanComparison from './ui/panels/PlanComparison';
import GovernanceTree from './ui/panels/GovernanceTree';
import WhatIfPanel from './ui/panels/WhatIfPanel';

/**
 * Ana ekran (A4). Sol: bileşen kartları; orta: plan karşılaştırması ve yetki ağacı; sağ: What-If.
 * A5 panelleri (StockChart, ExplainCard, KpiStrip, AuditLog, BudgetCurve, ChangeSummary, TUE) sonraki adımda eklenir.
 */
export default function App() {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <HeaderBar />
      <ChangesStrip />
      <FallbackStrip />
      <main className="grid gap-3 p-3 lg:grid-cols-[290px_minmax(0,1fr)_330px]">
        <aside className="space-y-2">
          <div className="px-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Bileşenler</div>
          <ComponentCards />
        </aside>
        <section className="min-w-0 space-y-3">
          <PlanComparison />
          <GovernanceTree />
        </section>
        <aside className="lg:sticky lg:top-3 lg:max-h-[calc(100vh-1.5rem)] lg:overflow-y-auto">
          <WhatIfPanel />
        </aside>
      </main>
    </div>
  );
}
