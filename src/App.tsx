import { lazy, Suspense, useEffect, useRef } from 'react';
import { useConfigurator, useConfiguratorStore } from './core/react';
import { CheckoutDialog } from './features/checkout/CheckoutDialog';
import { PriceSummary } from './features/checkout/PriceSummary';
import { useLiveQuote } from './features/checkout/QuoteContext';
import { useCheckout } from './features/checkout/useCheckout';
import { useServices } from './services';
import { DesignPanel } from './ui/DesignPanel';
import { Header } from './ui/Header';
import { OptionsPanel } from './ui/OptionsPanel';
import { PanelNavigator } from './ui/PanelNavigator';
import { toast, Toaster } from './ui/toast';

// Heavy 3D / canvas code is split out so the shell paints immediately.
const ProductViewer = lazy(() => import('./viewer/ProductViewer').then((m) => ({ default: m.ProductViewer })));
const PanelEditor2D = lazy(() => import('./editor/PanelEditor2D').then((m) => ({ default: m.PanelEditor2D })));

export default function App({ embedded }: { embedded: boolean }) {
  const checkout = useCheckout();
  const root = useRef<HTMLDivElement>(null);
  useKeyboardShortcuts();
  useEmbedSync(root);

  return (
    <div ref={root} className={`app ${embedded ? 'embedded' : ''}`}>
      <Header onAddToCart={checkout.addToCart} onDownloadPdf={async () => { try { await checkout.downloadPdf(); } catch (e) { toast(`PDF failed: ${(e as Error).message}`, 'error'); } }} busy={checkout.step !== 'idle' && checkout.step !== 'done' && checkout.step !== 'error'} />
      <main className="layout">
        <aside className="sidebar sidebar-left">
          <PanelNavigator />
          <OptionsPanel />
        </aside>
        <section className="workspace">
          <div className="workspace-3d">
            <Suspense fallback={<div className="viewer-loading"><div className="spinner" />Loading 3D…</div>}>
              <ProductViewer />
            </Suspense>
          </div>
          <div className="workspace-2d">
            <Suspense fallback={<div className="viewer-loading">Loading editor…</div>}>
              <PanelEditor2D />
            </Suspense>
          </div>
        </section>
        <aside className="sidebar sidebar-right">
          <DesignPanel />
          <PriceSummary />
        </aside>
      </main>
      <CheckoutDialog step={checkout.step} result={checkout.result} pdfUrl={checkout.pdfUrl} error={checkout.error} onClose={checkout.reset} />
      <Toaster />
    </div>
  );
}

function useKeyboardShortcuts() {
  const store = useConfiguratorStore();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest('input, textarea, select, [contenteditable]')) return;
      const s = store.getState();
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) s.redo(); else s.undo(); return; }
      if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); s.redo(); return; }
      if (!s.selectedLayerId) return;
      const layer = s.config.panels[s.selectedPanelId].layers.find((l) => l.id === s.selectedLayerId);
      if (!layer) return;
      if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); s.removeLayer(s.selectedPanelId, layer.id); }
      if (mod && e.key.toLowerCase() === 'd') { e.preventDefault(); s.duplicateLayer(s.selectedPanelId, layer.id); }
      const step = e.shiftKey ? 0.05 : 0.005;
      const nudge: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
      if (nudge[e.key]) { e.preventDefault(); s.updateLayer(s.selectedPanelId, layer.id, { x: layer.x + nudge[e.key][0], y: layer.y + nudge[e.key][1] }); }
      if (e.key === 'Escape') s.selectLayer(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [store]);
}

/** iframe integration: announce readiness, publish changes, accept commands from the host page. */
function useEmbedSync(root: React.RefObject<HTMLDivElement | null>) {
  const { bridge } = useServices();
  const store = useConfiguratorStore();
  const selections = useConfigurator((s) => s.config.selections);
  const configId = useConfigurator((s) => s.config.id);
  const { quote } = useLiveQuote();

  useEffect(() => {
    if (!bridge.embedded) return;
    const offs = [
      bridge.on('load-configuration', (p) => { try { store.getState().loadConfiguration(p); } catch (e) { toast((e as Error).message, 'error'); } }),
      bridge.on('set-options', (p) => { Object.entries((p ?? {}) as Record<string, string>).forEach(([k, v]) => store.getState().setOption(k, v)); }),
    ];
    bridge.post('ready', { productId: store.getState().product.id, configurationId: store.getState().config.id });
    const stopResize = root.current ? bridge.observeHeight(root.current) : () => {};
    return () => { offs.forEach((o) => o()); stopResize(); };
  }, [bridge, store, root]);

  useEffect(() => {
    if (quote) bridge.post('change', { configurationId: configId, selections, total: quote.total, currency: quote.currency });
  }, [bridge, configId, selections, quote]);
}
