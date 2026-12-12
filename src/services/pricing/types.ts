import type { CustomizationSummary } from '../../core/configuration';
import type { Selections } from '../../core/types';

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
  units: number;
  amount: number;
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
  signature: string;
  expiresAt: string;
}

export interface PricingService {
  quote(req: PriceRequest, signal?: AbortSignal): Promise<PriceQuote>;
}
