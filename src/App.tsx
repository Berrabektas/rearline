import { TooltipProvider } from '@/components/ui/tooltip';
import { Toaster } from '@/components/ui/sonner';
import HeaderBar from './ui/panels/HeaderBar';
import ScenarioBar from './ui/panels/ScenarioBar';
import RegimeToggle from './ui/panels/RegimeToggle';
import FallbackStrip from './ui/panels/FallbackStrip';
import ChangesStrip from './ui/panels/ChangesStrip';
import KpiStrip from './ui/panels/KpiStrip';
import ComponentCards from './ui/panels/ComponentCards';
import ChangeSummary from './ui/panels/ChangeSummary';
import PlanComparison from './ui/panels/PlanComparison';
import StockChart from './ui/panels/StockChart';
import ExplainCard from './ui/panels/ExplainCard';
import BudgetCurve from './ui/panels/BudgetCurve';
import AuditLog from './ui/panels/AuditLog';
import CenterTabs from './ui/panels/CenterTabs';
import WhatIfPanel from './ui/panels/WhatIfPanel';

/**
 * Ana ekran. Üst: durum özeti, senaryo seçici, aktif değişiklikler, KPI şeridi.
 * Ana alan: solda bileşenler; ortada plan karşılaştırması, stok grafiği, neden bu plan ve sekmeler; sağda What-If.
 * Alt: ek bütçe eğrisi, son değişiklik, karar kuyruğu ve denetim izi.
 */
export default function App() {
  return (
    <TooltipProvider delayDuration={200}>
      <div className="mx-auto min-h-screen max-w-[1920px] space-y-4 p-4">
        <HeaderBar />
        <ScenarioBar right={<RegimeToggle />} />
        <FallbackStrip />
        <ChangesStrip />
        <KpiStrip />
        <main className="grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)_300px] 2xl:grid-cols-[300px_minmax(0,1fr)_340px]">
          <aside className="space-y-2.5">
            <div className="px-1 text-xs font-medium text-muted-foreground">Bileşenler</div>
            <ComponentCards />
          </aside>
          <section className="min-w-0 space-y-4">
            <PlanComparison />
            <div className="grid gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
              <StockChart />
              <ExplainCard />
            </div>
            <CenterTabs />
          </section>
          <aside className="lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:self-start lg:overflow-y-auto">
            <WhatIfPanel />
          </aside>
        </main>
        <div className="grid gap-4 xl:grid-cols-2">
          <BudgetCurve />
          <ChangeSummary />
        </div>
        <AuditLog />
      </div>
      <Toaster position="bottom-right" />
    </TooltipProvider>
  );
}
