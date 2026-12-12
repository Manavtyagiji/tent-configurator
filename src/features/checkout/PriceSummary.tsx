import { useLiveQuote } from './QuoteContext';

export const formatMoney = (n: number, currency = 'USD') => new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(n);

export function PriceSummary() {
  const { quote, loading, error } = useLiveQuote();
  return (
    <section className="card price-card">
      <h2 className="card-title">Estimated price {loading && <span className="muted live on">updating...</span>}</h2>
      {error && <p className="dpi bad">{error}</p>}
      {quote && (
        <div className={loading ? 'stale' : ''}>
          <ul className="price-lines">
            {quote.lines.map((l) => (
              <li key={l.code}>
                <span>{l.label}{l.units > 1 && <span className="muted"> × {l.units}</span>}</span>
                <span>{formatMoney(l.amount, quote.currency)}</span>
              </li>
            ))}
          </ul>
          {quote.quantity > 1 && (
            <div className="price-sub">
              <span>{formatMoney(quote.unitTotal, quote.currency)} × {quote.quantity}</span>
              <span>{formatMoney(quote.subtotal, quote.currency)}</span>
            </div>
          )}
          {quote.discount && (
            <div className="price-sub discount">
              <span>{quote.discount.label}</span>
              <span>−{formatMoney(quote.discount.amount, quote.currency)}</span>
            </div>
          )}
          <div className="price-total">
            <span>Total</span>
            <span>{formatMoney(quote.total, quote.currency)}</span>
          </div>
        </div>
      )}
    </section>
  );
}
