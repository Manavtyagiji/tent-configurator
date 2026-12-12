import type { PriceQuote, PriceRequest, PricingService } from './types';
import { handleQuoteRequest } from './mock/mockPricingApi';

export class HttpPricingService implements PricingService {
  constructor(private baseUrl: string, private headers: Record<string, string> = {}) {}

  async quote(req: PriceRequest, signal?: AbortSignal): Promise<PriceQuote> {
    const res = await fetch(`${this.baseUrl.replace(/\/$/, '')}/pricing/quote`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...this.headers },
      body: JSON.stringify(req),
      signal,
    });
    if (!res.ok) throw new Error(`Pricing API ${res.status}`);
    return res.json();
  }
}

export class MockPricingService implements PricingService {
  constructor(private latencyMs = 220) {}

  quote(req: PriceRequest, signal?: AbortSignal): Promise<PriceQuote> {
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => {
        try {
          resolve(JSON.parse(handleQuoteRequest(JSON.stringify(req))));
        } catch (e) {
          reject(e);
        }
      }, this.latencyMs * (0.6 + Math.random() * 0.8));
      signal?.addEventListener('abort', () => {
        clearTimeout(t);
        reject(new DOMException('Aborted', 'AbortError'));
      });
    });
  }
}
