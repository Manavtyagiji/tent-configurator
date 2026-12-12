import { normalizeSelections } from '../../../core/configuration';
import { getProduct } from '../../../products';
import type { PriceLine, PriceQuote, PriceRequest } from '../types';
import { priceBook, shopifyVariantFor } from './priceBook';

/**
 * Simulates the server side of POST /api/pricing/quote.
 * It treats the request as untrusted: selections are re-validated against the product rules
 * and every number is computed here – the client only sends WHAT was chosen.
 */
export function handleQuoteRequest(body: string): string {
  const req = JSON.parse(body) as PriceRequest;
  const product = getProduct(req.productId);
  const book = priceBook[req.productId as keyof typeof priceBook];
  if (!product || !book) throw new Error(`Unknown product ${req.productId}`);

  const sel = normalizeSelections(product, req.selections);
  const label = (opt: string) => {
    const g = product.options.find((o) => o.id === opt)!;
    return g.values.find((v) => v.id === sel[opt])?.label ?? sel[opt];
  };
  const factor = book.sizeFactor[sel.size] ?? 1;
  const lines: PriceLine[] = [];
  const add = (l: Omit<PriceLine, 'amount' | 'shopifyVariantId'>) => {
    if (l.unitPrice <= 0 || l.units <= 0) return;
    lines.push({ ...l, unitPrice: round(l.unitPrice), amount: round(l.unitPrice * l.units), shopifyVariantId: shopifyVariantFor(l.code) });
  };

  add({ code: `base:${sel.size}:${sel.package}`, label: `${product.name} – ${label('size')}, ${label('package')}`, unitPrice: book.base[sel.size][sel.package], units: 1, kind: 'base' });
  // the base line is always present, even if something was free
  if (!lines.length) throw new Error('No base price');
  add({ code: `frame:${sel.frameColor}`, label: `Frame finish: ${label('frameColor')}`, unitPrice: book.frameColor[sel.frameColor] ?? 0, units: 1, kind: 'option' });
  add({ code: `walls:${sel.size}:${sel.sideWalls}`, label: label('sideWalls'), unitPrice: (book.sideWalls[sel.sideWalls] ?? 0) * factor, units: 1, kind: 'option' });
  add({ code: `halfwalls:${sel.size}:${sel.halfWalls}`, label: label('halfWalls'), unitPrice: (book.halfWalls[sel.halfWalls] ?? 0) * factor, units: 1, kind: 'option' });

  const printedValances = req.customization.panels.filter((p) => p.group === 'Valance' && p.layerCount > 0).length;
  add({ code: 'custom:valance-print', label: 'Valance artwork printing', unitPrice: book.customization.valancePrint, units: printedValances, kind: 'customization' });
  const extraImages = Math.max(0, req.customization.uniqueImages - book.customization.includedImages);
  add({ code: 'custom:extra-image', label: `Additional artwork files (first ${book.customization.includedImages} included)`, unitPrice: book.customization.extraImage, units: extraImages, kind: 'customization' });
  add({ code: `service:production:${sel.production}`, label: `${label('production')} production`, unitPrice: book.production[sel.production] ?? 0, units: 1, kind: 'service' });

  const unitTotal = round(lines.reduce((s, l) => s + l.amount, 0));
  const quantity = Math.max(1, Math.min(999, Math.round(req.quantity)));
  const subtotal = round(unitTotal * quantity);
  const tier = book.quantityTiers.find((t) => quantity >= t.min);
  const discount = tier ? { label: `Quantity discount (${tier.pct}% for ${tier.min}+)`, amount: round((subtotal * tier.pct) / 100) } : null;
  const total = round(subtotal - (discount?.amount ?? 0));

  const quote: PriceQuote = {
    quoteId: `q_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    currency: book.currency,
    lines,
    unitTotal,
    quantity,
    subtotal,
    discount,
    total,
    signature: '',
    expiresAt: new Date(Date.now() + 30 * 60_000).toISOString(),
  };
  quote.signature = fakeSign(JSON.stringify([quote.quoteId, quote.total, quote.lines.map((l) => [l.code, l.amount])]));
  return JSON.stringify(quote);
}

const round = (n: number) => Math.round(n * 100) / 100;

/** Stand-in for an HMAC computed with a server secret. */
function fakeSign(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return `mock-hmac-${(h >>> 0).toString(16)}`;
}
