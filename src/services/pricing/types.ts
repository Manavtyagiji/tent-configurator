import type { CustomizationSummary } from '../../core/configuration';
import type { Selections } from '../../core/types';

/** Contract between the configurator and the pricing/CRM backend. */
export interface PriceRequest {
  productId: string;
  selections: Selections;
  customization: CustomizationSummary;
  quantity: number;
}

export interface PriceLine {
  code: string;
  label: string;
  unitPrice: number;
  /** units per configured product (e.g. 3 valances printed) */
  units: number;
  amount: number;
  /** Shopify variant that represents this line in the cart (base product or add-on product) */
  shopifyVariantId?: string;
  kind: 'base' | 'option' | 'customization' | 'service';
}

export interface PriceQuote {
  quoteId: string;
  currency: string;
  lines: PriceLine[];
  unitTotal: number;
  quantity: number;
  subtotal: number;
  discount: { label: string; amount: number } | null;
  total: number;
  /** Signed by the backend; a Shopify Cart Transform / checkout function can verify it. */
  signature: string;
  expiresAt: string;
}

export interface PricingService {
  quote(req: PriceRequest, signal?: AbortSignal): Promise<PriceQuote>;
}
