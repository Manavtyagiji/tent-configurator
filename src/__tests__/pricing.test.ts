import { describe, expect, it } from 'vitest';
import { createDefaultConfiguration, summarizeCustomization } from '../core/configuration';
import { createConfiguratorStore } from '../core/store';
import { buildShopifyCart } from '../services/commerce/shopifyCart';
import { handleQuoteRequest } from '../services/pricing/mock/mockPricingApi';
import type { PriceQuote } from '../services/pricing/types';
import { tentProduct as product } from '../products/tent/definition';

const quote = (selections: Record<string, string>, quantity = 1, mutate?: (s: ReturnType<typeof createConfiguratorStore>) => void): PriceQuote => {
  const store = createConfiguratorStore(product);
  Object.entries(selections).forEach(([k, v]) => store.getState().setOption(k, v));
  mutate?.(store);
  const c = store.getState().config;
  return JSON.parse(handleQuoteRequest(JSON.stringify({ productId: product.id, selections: c.selections, customization: summarizeCustomization(product, c), quantity })));
};

describe('mock pricing API', () => {
  it('prices the default configuration (base + 1 printed valance)', () => {
    const q = quote({});
    expect(q.lines.map((l) => l.code)).toEqual(['base:8x8:frame', 'custom:valance-print']);
    expect(q.total).toBe(749 + 19);
  });
  it('variants have different prices', () => {
    expect(quote({ size: '5x5' }).total).toBeLessThan(quote({ size: '8x8' }).total);
    expect(quote({ package: 'lightup' }).total).toBeGreaterThan(quote({ package: 'frame' }).total);
  });
  it('adds option and customisation costs dynamically', () => {
    const q = quote({ size: '6.5x6.5', frameColor: 'black', sideWalls: '3-single', production: 'rush' }, 1, (s) => {
      s.getState().addTextLayer('valance-back');
      s.getState().addTextLayer('valance-left');
    });
    expect(q.total).toBe(649 + 29 + 586 * 0.75 + 3 * 19 + 99);
  });
  it('re-validates selections server side', () => {
    const c = createDefaultConfiguration(product);
    const q: PriceQuote = JSON.parse(handleQuoteRequest(JSON.stringify({
      productId: product.id, selections: { ...c.selections, sideWalls: '3-single', halfWalls: 'double' }, customization: summarizeCustomization(product, c), quantity: 1,
    })));
    expect(q.lines.some((l) => l.code.startsWith('halfwalls'))).toBe(false);
  });
  it('applies quantity tiers', () => {
    const q = quote({}, 5);
    expect(q.subtotal).toBe(768 * 5);
    expect(q.discount?.amount).toBe(384);
    expect(q.total).toBe(3456);
  });
});

describe('Shopify cart mapping', () => {
  it('maps every price line to a variant with quantity = units × product quantity', () => {
    const store = createConfiguratorStore(product);
    store.getState().setQuantity(3);
    const c = store.getState().config;
    const q = quote({}, 3);
    const cart = buildShopifyCart(product, c, q, { pdfUrl: 'https://cdn/x.pdf', configurationUrl: 'https://app/?config=1' });
    expect(cart.lines).toHaveLength(q.lines.length);
    expect(cart.lines[0].quantity).toBe(3);
    expect(cart.lines[0].attributes.find((a) => a.key === '_production_pdf')?.value).toBe('https://cdn/x.pdf');
    expect(cart.lines.every((l) => l.merchandiseId.startsWith('gid://shopify/ProductVariant/'))).toBe(true);
  });
});
