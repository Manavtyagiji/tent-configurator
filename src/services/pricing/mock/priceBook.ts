export const priceBook = {
  'custom-canopy-tent': {
    currency: 'USD',
    base: {
      '5x5': { frame: 499, canopy: 299, lightup: 799 },
      '6.5x6.5': { frame: 649, canopy: 399, lightup: 999 },
      '8x8': { frame: 749, canopy: 469, lightup: 1149 },
    } as Record<string, Record<string, number>>,
    sizeFactor: { '5x5': 0.6, '6.5x6.5': 0.75, '8x8': 0.9 } as Record<string, number>,
    frameColor: { silver: 0, black: 29, white: 29 } as Record<string, number>,
    sideWalls: { none: 0, '1-single': 196, '3-single': 586, '1-double': 316, '3-double': 946 } as Record<string, number>,
    halfWalls: { none: 0, single: 340, double: 436 } as Record<string, number>,
    production: { standard: 0, rush: 99 } as Record<string, number>,
    customization: {
      valancePrint: 19,
      wallCustomColor: 0,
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

export function shopifyVariantFor(code: string): string {
  // fake but stable variant ids for the mock
  let h = 0;
  for (const ch of code) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return `gid://shopify/ProductVariant/${44000000000000 + (h % 999999999)}`;
}
