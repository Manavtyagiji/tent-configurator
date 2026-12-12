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
        <span className="logo" aria-hidden>⛺</span>
        <div>
          <h1>{product.name}</h1>
          <p className="muted hide-sm">{product.description}</p>
        </div>
      </div>
      <div className="header-tools">
        <button type="button" className="icon-btn" onClick={() => store.getState().undo()} disabled={!canUndo} title="Undo (Ctrl+Z)" aria-label="Undo">↶</button>
        <button type="button" className="icon-btn" onClick={() => store.getState().redo()} disabled={!canRedo} title="Redo (Ctrl+Shift+Z)" aria-label="Redo">↷</button>
        <details className="menu">
          <summary className="icon-btn" title="More" aria-label="More actions">⋯</summary>
          <div className="menu-list">
            <button type="button" onClick={exportJson}>Export configuration (JSON)</button>
            <button type="button" onClick={() => importInput.current?.click()}>Import configuration…</button>
            <button type="button" onClick={() => { store.getState().reset(); toast('Design reset'); }}>Reset design</button>
          </div>
        </details>
        <input ref={importInput} type="file" accept="application/json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) importJson(f); e.target.value = ''; }} />
        <button type="button" className="btn hide-sm" disabled={pdfBusy} onClick={async () => { setPdfBusy(true); try { await onDownloadPdf(); } finally { setPdfBusy(false); } }}>
          {pdfBusy ? 'Generating…' : 'Download PDF'}
        </button>
        <div className={`header-price ${loading ? 'stale' : ''}`} aria-live="polite">
          <span className="muted">Total</span>
          <strong>{quote ? formatMoney(quote.total, quote.currency) : '—'}</strong>
        </div>
        <button type="button" className="btn btn-primary" onClick={onAddToCart} disabled={busy || !quote}>Add to cart</button>
      </div>
    </header>
  );
}
