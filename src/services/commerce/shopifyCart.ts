import { visiblePanels } from '../../core/configuration';
import type { Configuration, ProductDefinition } from '../../core/types';
import type { PriceQuote } from '../pricing/types';

/**
 * Maps a priced configuration onto Shopify cart lines.
 *
 * Strategy (works on any Shopify plan):
 *  - the base price line -> the product variant (size × package)
 *  - every other priced line -> an add-on product variant, quantity = units × product quantity
 *  - configuration id, quote id/signature and the production PDF URL travel as line item properties
 *    (keys starting with "_" are hidden from the customer in Shopify themes, visible on the order).
 * On Shopify Plus the same payload can instead be collapsed into one line by a Cart Transform
 * function that verifies `_quote_signature` – see README.
 */
export interface CartLine {
  merchandiseId: string; // gid://shopify/ProductVariant/...
  quantity: number;
  attributes: { key: string; value: string }[];
}

export interface CartRequest {
  configurationId: string;
  lines: CartLine[];
  expectedTotal: number;
  currency: string;
}

export interface CartRefs {
  pdfUrl: string;
  configurationUrl: string;
}

export function buildShopifyCart(product: ProductDefinition, config: Configuration, quote: PriceQuote, refs: CartRefs): CartRequest {
  const optionLabel = (id: string) => {
    const g = product.options.find((o) => o.id === id)!;
    return g.values.find((v) => v.id === config.selections[id])?.label ?? config.selections[id];
  };
  const visible = visiblePanels(product, config.selections);
  const printed = visible.filter((p) => config.panels[p.id].layers.length > 0).map((p) => p.label);

  const groupKey = config.id;
  const lines: CartLine[] = quote.lines.map((l) => {
    const isBase = l.kind === 'base';
    const attributes = isBase
      ? [
          ...product.options.map((o) => ({ key: o.label, value: optionLabel(o.id) })),
          { key: 'Printed panels', value: printed.join(', ') || 'Solid colours only' },
          { key: '_configuration_id', value: config.id },
          { key: '_configuration_url', value: refs.configurationUrl },
          { key: '_production_pdf', value: refs.pdfUrl },
          { key: '_quote_id', value: quote.quoteId },
          { key: '_quote_signature', value: quote.signature },
          { key: '_bundle', value: groupKey },
        ]
      : [
          { key: 'For', value: `${product.name} (${config.id})` },
          { key: '_bundle', value: groupKey },
        ];
    return { merchandiseId: l.shopifyVariantId!, quantity: l.units * config.quantity, attributes };
  });

  return { configurationId: config.id, lines, expectedTotal: quote.total, currency: quote.currency };
}

/** Same cart in the Online Store AJAX API format (POST /cart/add.js) used by the theme snippet. */
export function toAjaxCartItems(req: CartRequest) {
  return {
    items: req.lines.map((l) => ({
      id: Number(l.merchandiseId.split('/').pop()),
      quantity: l.quantity,
      properties: Object.fromEntries(l.attributes.map((a) => [a.key, a.value])),
    })),
  };
}
