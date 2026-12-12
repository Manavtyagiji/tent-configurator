import { useCallback, useState } from 'react';
import { summarizeCustomization } from '../../core/configuration';
import { useConfiguratorStore } from '../../core/react';
import { useServices } from '../../services';
import type { CartResult } from '../../services/commerce/CartAdapter';
import { buildShopifyCart } from '../../services/commerce/shopifyCart';
import { DEFAULT_CAPTURE_VIEWS, viewerApi } from '../../viewer/viewerApi';

// jsPDF is large – load it only when a PDF is actually produced
const loadPdf = () => import('../../services/pdf/productionPdf').then((m) => m.generateProductionPdf);

export type CheckoutStep = 'idle' | 'pricing' | 'saving' | 'pdf' | 'cart' | 'done' | 'error';

/**
 * Add-to-cart orchestration:
 *  1. re-quote (never trust a price shown earlier)  2. persist the configuration
 *  3. render previews + production PDF, upload it   4. map to Shopify lines and hand to the cart adapter
 */
export function useCheckout() {
  const services = useServices();
  const store = useConfiguratorStore();
  const [step, setStep] = useState<CheckoutStep>('idle');
  const [result, setResult] = useState<CartResult | null>(null);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const buildPdf = useCallback(async () => {
    const { product, config } = store.getState();
    const quote = await services.pricing.quote({ productId: product.id, selections: config.selections, customization: summarizeCustomization(product, config), quantity: config.quantity }).catch(() => null);
    const previews = (await viewerApi.current?.capture(DEFAULT_CAPTURE_VIEWS)) ?? [];
    const generateProductionPdf = await loadPdf();
    return { blob: await generateProductionPdf(product, config, quote, previews), quote };
  }, [services, store]);

  const downloadPdf = useCallback(async () => {
    const { config } = store.getState();
    const { blob } = await buildPdf();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `production-summary-${config.id}.pdf`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }, [buildPdf, store]);

  const addToCart = useCallback(async () => {
    const { product, config } = store.getState();
    setError(null);
    setResult(null);
    try {
      setStep('pricing');
      const quote = await services.pricing.quote({ productId: product.id, selections: config.selections, customization: summarizeCustomization(product, config), quantity: config.quantity });
      setStep('saving');
      const saved = await services.configurations.save(config);
      setStep('pdf');
      const previews = (await viewerApi.current?.capture(DEFAULT_CAPTURE_VIEWS)) ?? [];
      const generateProductionPdf = await loadPdf();
      const pdf = await generateProductionPdf(product, config, quote, previews);
      const url = await services.files.upload(pdf, `production-summary-${config.id}.pdf`);
      setPdfUrl(url);
      services.bridge.post('pdf-ready', { configurationId: config.id, url });
      setStep('cart');
      const cart = buildShopifyCart(product, config, quote, { pdfUrl: url, configurationUrl: saved.url });
      const res = await services.cart.addToCart(cart);
      setResult(res);
      setStep('done');
      if (res.checkoutUrl && res.mode === 'storefront-api') window.location.href = res.checkoutUrl;
    } catch (e) {
      setError((e as Error).message);
      setStep('error');
    }
  }, [services, store]);

  return { step, result, pdfUrl, error, addToCart, downloadPdf, reset: () => setStep('idle') };
}
