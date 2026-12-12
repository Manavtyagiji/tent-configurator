import { useEffect, useRef } from 'react';
import type { CheckoutStep } from './useCheckout';
import type { CartResult } from '../../services/commerce/CartAdapter';
import { toAjaxCartItems } from '../../services/commerce/shopifyCart';
import { formatMoney } from './PriceSummary';

const STEPS: [CheckoutStep, string][] = [
  ['pricing', 'Confirming price with pricing API'],
  ['saving', 'Saving configuration'],
  ['pdf', 'Rendering previews & production PDF'],
  ['cart', 'Sending to Shopify cart'],
];

export function CheckoutDialog({ step, result, pdfUrl, error, onClose }: { step: CheckoutStep; result: CartResult | null; pdfUrl: string | null; error: string | null; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const open = step !== 'idle';
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  const idx = STEPS.findIndex(([s]) => s === step);

  return (
    <dialog ref={ref} className="dialog" onClose={onClose} onCancel={(e) => { if (step !== 'done' && step !== 'error') e.preventDefault(); }}>
      <h2>{step === 'done' ? 'Added to cart' : step === 'error' ? 'Something went wrong' : 'Adding to cart…'}</h2>
      <ol className="steps">
        {STEPS.map(([s, label], i) => (
          <li key={s} className={step === 'done' || i < idx ? 'done' : i === idx ? 'current' : ''}>{label}</li>
        ))}
      </ol>
      {error && <p className="dpi bad">{error}</p>}
      {result && (
        <>
          <p className="hint">
            {result.message}. Expected cart total: <strong>{formatMoney(result.request.expectedTotal, result.request.currency)}</strong>
            {result.mode === 'mock' && ' – set VITE_SHOPIFY_STORE_DOMAIN / token or embed in a Shopify theme to send it for real.'}
          </p>
          <details open={result.mode === 'mock'}>
            <summary>Shopify payload ({result.request.lines.length} line items)</summary>
            <pre className="code">{JSON.stringify(toAjaxCartItems(result.request), null, 2)}</pre>
          </details>
        </>
      )}
      <div className="btn-row end">
        {pdfUrl && <a className="btn" href={pdfUrl} target="_blank" rel="noreferrer">Open production PDF</a>}
        {result?.checkoutUrl && <a className="btn btn-primary" href={result.checkoutUrl} target="_top">Go to checkout</a>}
        <button type="button" className="btn btn-primary" disabled={step !== 'done' && step !== 'error'} onClick={onClose}>Close</button>
      </div>
    </dialog>
  );
}
