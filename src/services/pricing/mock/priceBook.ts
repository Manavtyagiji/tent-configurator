/**
 * MOCK BACKEND DATA. In production this lives in the pricing/CRM service (or is synced
 * from Shopify variant prices) – the UI never imports it directly, only the mock API does.
 * Base prices follow the reference product's structure (frame / canopy only / light-up).
 */
export const priceBook = {
  'custom-canopy-tent': {
    currency: 'USD',
    base: {
      '5x5': { frame: 499, canopy: 299, lightup: 799 },
      '6.5x6.5': { frame: 649, canopy: 399, lightup: 999 },
      '8x8': { frame: 749, canopy: 469, lightup: 1149 },
    } as Record<string, Record<string, number>>,
    /** Wall prices scale with size */
    sizeFactor: { '5x5': 0.6, '6.5x6.5': 0.75, '8x8': 0.9 } as Record<string, number>,
    frameColor: { silver: 0, black: 29, white: 29 } as Record<string, number>,
    sideWalls: { none: 0, '1-single': 196, '3-single': 586, '1-double': 316, '3-double': 946 } as Record<string, number>,
    halfWalls: { none: 0, single: 340, double: 436 } as Record<string, number>,
    production: { standard: 0, rush: 99 } as Record<string, number>,
    customization: {
      /** printing artwork on a valance (roof artwork is included in the base price) */
      valancePrint: 19,
      /** walls: artwork included, but a custom background colour per wall */
      wallCustomColor: 0,
      /** unique uploaded images included per order, then a prepress fee each */
      includedImages: 2,
      extraImage: 12,
    },
    quantityTiers: [
      { min: 10, pct: 15 },
      { min: 5, pct: 10 },
      { min: 2, pct: 5 },
    ],
  },
};

/** Mock mapping of price lines to Shopify variants (base product variants + add-on products). */
export function shopifyVariantFor(code: string): string {
  // Deterministic fake numeric id so the payload looks like the real thing.
  let h = 0;
  for (const ch of code) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return `gid://shopify/ProductVariant/${44000000000000 + (h % 999999999)}`;
}
