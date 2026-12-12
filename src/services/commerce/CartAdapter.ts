import type { EmbedBridge } from '../embed/bridge';
import { toAjaxCartItems, type CartRequest } from './shopifyCart';

export interface CartResult {
  ok: boolean;
  mode: 'embedded-theme' | 'storefront-api' | 'mock';
  checkoutUrl?: string;
  message: string;
  request: CartRequest;
}

export interface CartAdapter {
  readonly mode: CartResult['mode'];
  addToCart(req: CartRequest): Promise<CartResult>;
}

/**
 * Embedded in a Shopify theme: the iframe cannot call the store's /cart/add.js (different origin),
 * so it asks the host page, which runs public/shopify/configurator-embed.js.
 */
export class EmbeddedThemeCartAdapter implements CartAdapter {
  readonly mode = 'embedded-theme' as const;
  constructor(private bridge: EmbedBridge) {}

  async addToCart(req: CartRequest): Promise<CartResult> {
    const res = await this.bridge.request<{ ok: boolean; message?: string; checkoutUrl?: string }>('add-to-cart', { ...toAjaxCartItems(req), meta: req });
    return { ok: true, mode: this.mode, checkoutUrl: res.checkoutUrl, message: res.message ?? 'Added to cart', request: req };
  }
}

/** Headless / standalone: Shopify Storefront API cartCreate, then redirect to checkout. */
export class StorefrontCartAdapter implements CartAdapter {
  readonly mode = 'storefront-api' as const;
  constructor(private shopDomain: string, private storefrontToken: string, private apiVersion = '2025-10') {}

  async addToCart(req: CartRequest): Promise<CartResult> {
    const query = `mutation cartCreate($input: CartInput!) {
      cartCreate(input: $input) { cart { id checkoutUrl cost { totalAmount { amount currencyCode } } } userErrors { field message } }
    }`;
    const res = await fetch(`https://${this.shopDomain}/api/${this.apiVersion}/graphql.json`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Shopify-Storefront-Access-Token': this.storefrontToken },
      body: JSON.stringify({ query, variables: { input: { lines: req.lines, attributes: [{ key: 'configuration_id', value: req.configurationId }] } } }),
    });
    const json = await res.json();
    const errors = json?.data?.cartCreate?.userErrors;
    if (!res.ok || errors?.length) throw new Error(errors?.[0]?.message ?? `Storefront API ${res.status}`);
    const cart = json.data.cartCreate.cart;
    return { ok: true, mode: this.mode, checkoutUrl: cart.checkoutUrl, message: 'Cart created', request: req };
  }
}

/** Demo adapter: shows the exact payload that would be sent to Shopify. */
export class MockCartAdapter implements CartAdapter {
  readonly mode = 'mock' as const;
  async addToCart(req: CartRequest): Promise<CartResult> {
    await new Promise((r) => setTimeout(r, 400));
    return { ok: true, mode: this.mode, message: 'Mock cart – this payload would be sent to Shopify', request: req };
  }
}
