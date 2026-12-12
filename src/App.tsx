import HeaderBar from './ui/panels/HeaderBar';
import ComponentCards from './ui/panels/ComponentCards';
import PlanComparison from './ui/panels/PlanComparison';
import GovernanceTree from './ui/panels/GovernanceTree';
import WhatIfPanel from './ui/panels/WhatIfPanel';
import ExplainCard from './ui/panels/ExplainCard';
import ChangeSummary from './ui/panels/ChangeSummary';
import KpiStrip from './ui/panels/KpiStrip';
import AuditLog from './ui/panels/AuditLog';
import SensitivityPanel from './ui/panels/SensitivityPanel';
import StockChart from './ui/charts/StockChart';
import BudgetCurve from './ui/charts/BudgetCurve';
import SupplyNetwork2D from './ui/network/SupplyNetwork2D';

/** Yerleşim: dokümandaki bölüm 6 */
export default function App() {
  return (
    <div className="min-h-screen">
      <HeaderBar />
      <main className="grid gap-3 p-3 lg:grid-cols-[280px_1fr_380px]">
        <aside className="space-y-3">
          <ComponentCards />
          <WhatIfPanel />
        </aside>
        <section className="space-y-3">
          <StockChart />
          <SupplyNetwork2D />
          <SensitivityPanel />
          <BudgetCurve />
        </section>
        <aside className="space-y-3">
          <PlanComparison />
          <ExplainCard />
          <GovernanceTree />
          <ChangeSummary />
        </aside>
      </main>
      <footer className="space-y-3 p-3">
        <KpiStrip />
        <AuditLog />
      </footer>
    </div>
  );
}
