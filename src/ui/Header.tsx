import { Download, MoreHorizontal, Redo2, ShoppingCart, Undo2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { useConfigurator, useConfiguratorStore } from '../core/react';
import { useLiveQuote } from '../features/checkout/QuoteContext';
import { formatMoney } from '../features/checkout/PriceSummary';
import { toast } from './toast';

interface Props {
  onAddToCart: () => void;
  onDownloadPdf: () => Promise<void>;
  busy: boolean;
}

export function Header({ onAddToCart, onDownloadPdf, busy }: Props) {
  const product = useConfigurator((s) => s.product);
  const canUndo = useConfigurator((s) => s.past.length > 0);
  const canRedo = useConfigurator((s) => s.future.length > 0);
  const store = useConfiguratorStore();
  const { quote, loading } = useLiveQuote();
  const [pdfBusy, setPdfBusy] = useState(false);
  const importInput = useRef<HTMLInputElement>(null);

  const exportJson = () => {
    const { config } = store.getState();
    const blob = new Blob([JSON.stringify(config, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `configuration-${config.id}.json`;
    a.click();
  };
  const importJson = async (f: File) => {
    try {
      store.getState().loadConfiguration(JSON.parse(await f.text()));
      toast('Configuration loaded', 'success');
    } catch (e) {
      toast(`Invalid configuration: ${(e as Error).message}`, 'error');
    }
  };

  return (
    <header className="header">
      <div className="header-title">
        <svg className="logo" viewBox="0 0 32 32" aria-hidden>
          <path d="M16 4 3 15h26L16 4Z" fill="currentColor" />
          <path d="M5 15v12M27 15v12" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
          <rect x="4" y="15" width="24" height="3.5" fill="var(--accent)" />
        </svg>
        <div>
          <h1>{product.name}</h1>
          <p className="hide-sm">3D design studio</p>
        </div>
      </div>
      <div className="header-tools">
        <button type="button" className="icon-btn" onClick={() => store.getState().undo()} disabled={!canUndo} title="Undo (Ctrl+Z)" aria-label="Undo"><Undo2 size={17} /></button>
        <button type="button" className="icon-btn" onClick={() => store.getState().redo()} disabled={!canRedo} title="Redo (Ctrl+Shift+Z)" aria-label="Redo"><Redo2 size={17} /></button>
        <details className="menu">
          <summary className="icon-btn" title="More" aria-label="More actions"><MoreHorizontal size={17} /></summary>
          <div className="menu-list">
            <button type="button" onClick={exportJson}>Export design (.json)</button>
            <button type="button" onClick={() => importInput.current?.click()}>Import design</button>
            <button type="button" onClick={() => { store.getState().reset(); toast('Design reset'); }}>Start over</button>
          </div>
        </details>
        <input ref={importInput} type="file" accept="application/json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) importJson(f); e.target.value = ''; }} />
        <button type="button" className="btn btn-dark hide-sm" disabled={pdfBusy} onClick={async () => { setPdfBusy(true); try { await onDownloadPdf(); } finally { setPdfBusy(false); } }}>
          <Download size={15} />{pdfBusy ? 'Generating...' : 'PDF'}
        </button>
        <div className={`header-price ${loading ? 'stale' : ''}`} aria-live="polite">
          <span>Total</span>
          <strong>{quote ? formatMoney(quote.total, quote.currency) : '-'}</strong>
        </div>
        <button type="button" className="btn btn-primary" onClick={onAddToCart} disabled={busy || !quote}><ShoppingCart size={15} />Add to cart</button>
      </div>
    </header>
  );
}
