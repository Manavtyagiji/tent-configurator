import { useEffect, useMemo, useState } from 'react';
import { summarizeCustomization } from '../../core/configuration';
import { useConfigurator } from '../../core/react';
import { useServices } from '../../services';
import type { PriceQuote, PriceRequest } from '../../services/pricing/types';

/**
 * Live price: builds a PriceRequest from the configuration and asks the pricing service.
 * The request only changes when something price-relevant changes (not on every drag),
 * is debounced, and stale responses are aborted.
 */
export function useQuote() {
  const { pricing } = useServices();
  const product = useConfigurator((s) => s.product);
  const config = useConfigurator((s) => s.config);
  const [quote, setQuote] = useState<PriceQuote | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const request: PriceRequest = useMemo(
    () => ({ productId: product.id, selections: config.selections, customization: summarizeCustomization(product, config), quantity: config.quantity }),
    [product, config],
  );
  // stable key: layer positions don't affect price, so dragging doesn't re-price
  const key = JSON.stringify(request);

  useEffect(() => {
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      setLoading(true);
      pricing
        .quote(JSON.parse(key) as PriceRequest, ctrl.signal)
        .then((q) => { setQuote(q); setError(null); })
        .catch((e) => { if (e.name !== 'AbortError') setError('Could not fetch price'); })
        .finally(() => { if (!ctrl.signal.aborted) setLoading(false); });
    }, 150);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [key, pricing]);

  return { quote, loading, error, request };
}
