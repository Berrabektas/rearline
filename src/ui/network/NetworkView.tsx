import { Component, lazy, Suspense, type ReactNode } from 'react';
import { useDecisionStore } from '../../store/useDecisionStore';
import SupplyNetwork2D from './SupplyNetwork2D';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';

const SupplyNetwork3D = lazy(() => import('./SupplyNetwork3D'));

/** 3B hata verirse 2B'ye düşer */
class Fallback2D extends Component<{ children: ReactNode; onError: (m: string) => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(e: unknown) { this.props.onError(e instanceof Error ? e.message : String(e)); }
  render() { return this.state.failed ? <SupplyNetwork2D /> : this.props.children; }
}

function webglOk(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch { return false; }
}

/** Tedarik ağı sekmesi: 2B (her zaman çalışır) ve 3B anahtarı */
export default function NetworkView() {
  const mode = useDecisionStore((s) => s.networkMode);
  const setMode = useDecisionStore((s) => s.setNetworkMode);
  const note = useDecisionStore((s) => s.network3dError);
  const setNote = useDecisionStore((s) => s.setNetwork3dError);
  const use3d = mode === '3d' && typeof document !== 'undefined' && !note;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-end gap-2">
        {note && <span className="text-xs text-muted-foreground">3B görünüm açılamadı, 2B gösteriliyor.</span>}
        <ToggleGroup type="single" size="sm" variant="outline" value={mode} onValueChange={(v) => {
          if (v !== '2d' && v !== '3d') return;
          if (v === '3d' && !webglOk()) { setNote('WebGL yok'); return; }
          setNote(null);
          setMode(v);
        }}>
          <ToggleGroupItem value="2d" className="px-3 text-xs">2B</ToggleGroupItem>
          <ToggleGroupItem value="3d" className="px-3 text-xs">3B</ToggleGroupItem>
        </ToggleGroup>
      </div>
      {use3d ? (
        <Fallback2D onError={(m) => setNote(m)}>
          <Suspense fallback={<div className="grid h-[400px] place-items-center rounded-lg border text-xs text-muted-foreground">3B görünüm yükleniyor...</div>}>
            <Header3D />
            <SupplyNetwork3D />
          </Suspense>
        </Fallback2D>
      ) : (
        <SupplyNetwork2D />
      )}
    </div>
  );
}

function Header3D() {
  const cid = useDecisionStore((s) => s.selectedComponentId);
  return <div className="text-sm font-medium">Tedarik ağı 3B · {cid}</div>;
}
