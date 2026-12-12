import HeaderBar from './ui/panels/HeaderBar';
import FallbackStrip from './ui/panels/FallbackStrip';
import ChangesStrip from './ui/panels/ChangesStrip';
import KpiStrip from './ui/panels/KpiStrip';
import ComponentCards from './ui/panels/ComponentCards';
import ChangeSummary from './ui/panels/ChangeSummary';
import PlanComparison from './ui/panels/PlanComparison';
import StockChart from './ui/panels/StockChart';
import ExplainCard from './ui/panels/ExplainCard';
import GovernanceTree from './ui/panels/GovernanceTree';
import BudgetCurve from './ui/panels/BudgetCurve';
import AuditLog from './ui/panels/AuditLog';
import SensitivityPanel from './ui/panels/SensitivityPanel';
import TuePanel from './ui/panels/TuePanel';
import WhatIfPanel from './ui/panels/WhatIfPanel';

/**
 * Ana ekran. Üst: başlık, aktif değişiklikler, KPI şeridi. Sol: bileşen kartları ve son değişiklik özeti;
 * orta: plan karşılaştırması, stok grafiği + neden bu plan, yetki ağacı, ek bütçe eğrisi, karar kuyruğu; sağ: What-If.
 */
export default function App() {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <HeaderBar />
      <ChangesStrip />
      <FallbackStrip />
      <div className="px-3 pt-3">
        <KpiStrip />
      </div>
      <main className="grid gap-3 p-3 lg:grid-cols-[290px_minmax(0,1fr)_330px]">
        <aside className="space-y-3">
          <div className="space-y-2">
            <div className="px-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Bileşenler</div>
            <ComponentCards />
          </div>
          <ChangeSummary />
        </aside>
        <section className="min-w-0 space-y-3">
          <PlanComparison />
          <div className="grid gap-3 2xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
            <StockChart />
            <ExplainCard />
          </div>
          <GovernanceTree />
          <TuePanel />
          <BudgetCurve />
          <SensitivityPanel />
          <AuditLog />
        </section>
        <aside className="lg:sticky lg:top-3 lg:max-h-[calc(100vh-1.5rem)] lg:overflow-y-auto">
          <WhatIfPanel />
        </aside>
      </main>
    </div>
  );
}
