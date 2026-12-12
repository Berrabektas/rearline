import { useDecisionStore, type CenterTab } from '../../store/useDecisionStore';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import GovernanceTree from './GovernanceTree';
import TuePanel from './TuePanel';
import SensitivityPanel from './SensitivityPanel';
import SupplyNetwork2D from '../network/SupplyNetwork2D';
import StabilityPanel from './StabilityPanel';
import { Separator } from '@/components/ui/separator';

const TABS: { id: CenterTab; label: string }[] = [
  { id: 'rules', label: 'Yetki kuralları' },
  { id: 'tue', label: 'Tedarikçi endeksi' },
  { id: 'sens', label: 'Duyarlılık' },
  { id: 'net', label: 'Tedarik ağı' },
];

/** Orta sütun altı: Yetki kuralları | Tedarikçi endeksi | Duyarlılık | Tedarik ağı. Pasif sekmeler gizli ama DOM'da (testler tüm metni görür). */
export default function CenterTabs() {
  const tab = useDecisionStore((s) => s.centerTab);
  const setTab = useDecisionStore((s) => s.setCenterTab);
  const cid = useDecisionStore((s) => s.selectedComponentId);
  return (
    <Card className="gap-3 py-4 shadow-[var(--shadow-card)] ring-border">
      <Tabs value={tab} onValueChange={(v) => setTab(v as CenterTab)} className="gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4">
          <TabsList className="rounded-full p-1 group-data-horizontal/tabs:h-9">
            {TABS.map((t) => (
              <TabsTrigger key={t.id} value={t.id} className="rounded-full px-3 text-[13px] data-active:bg-primary data-active:text-primary-foreground">
                {t.label}
              </TabsTrigger>
            ))}
          </TabsList>
          <span className="text-xs text-muted-foreground">{cid}</span>
        </div>
        <CardContent className="px-4">
          <TabsContent value="rules" forceMount className="data-[state=inactive]:hidden"><GovernanceTree /></TabsContent>
          <TabsContent value="tue" forceMount className="data-[state=inactive]:hidden"><TuePanel /></TabsContent>
          <TabsContent value="sens" forceMount className="data-[state=inactive]:hidden"><div className="space-y-4"><SensitivityPanel /><Separator /><StabilityPanel /></div></TabsContent>
          <TabsContent value="net" forceMount className="data-[state=inactive]:hidden"><SupplyNetwork2D /></TabsContent>
        </CardContent>
      </Tabs>
    </Card>
  );
}
