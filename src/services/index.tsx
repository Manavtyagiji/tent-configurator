import { createContext, useContext, type ReactNode } from 'react';
import { EmbeddedThemeCartAdapter, MockCartAdapter, StorefrontCartAdapter, type CartAdapter } from './commerce/CartAdapter';
import { EmbedBridge } from './embed/bridge';
import { BrowserAssetUploader, LocalConfigurationRepository, ObjectUrlFileStorage, type AssetUploader, type ConfigurationRepository, type FileStorage } from './persistence';
import { HttpPricingService, MockPricingService } from './pricing/PricingService';
import type { PricingService } from './pricing/types';

/**
 * Composition root. Every external dependency sits behind an interface and is chosen here
 * from environment variables – connecting the real APIs is configuration, not a rewrite.
 */
export interface Services {
  pricing: PricingService;
  cart: CartAdapter;
  configurations: ConfigurationRepository;
  files: FileStorage;
  assets: AssetUploader;
  bridge: EmbedBridge;
}

export function createServices(env: ImportMetaEnv = import.meta.env): Services {
  const allowed = (env.VITE_EMBED_ALLOWED_ORIGINS ?? '*').split(',').map((s: string) => s.trim()).filter(Boolean);
  const bridge = new EmbedBridge(allowed);
  const pricing = env.VITE_PRICING_API_URL ? new HttpPricingService(env.VITE_PRICING_API_URL) : new MockPricingService();
  const cart: CartAdapter = bridge.embedded && new URLSearchParams(location.search).get('cart') !== 'mock'
    ? new EmbeddedThemeCartAdapter(bridge)
    : env.VITE_SHOPIFY_STORE_DOMAIN && env.VITE_SHOPIFY_STOREFRONT_TOKEN
      ? new StorefrontCartAdapter(env.VITE_SHOPIFY_STORE_DOMAIN, env.VITE_SHOPIFY_STOREFRONT_TOKEN)
      : new MockCartAdapter();
  return {
    pricing,
    cart,
    configurations: new LocalConfigurationRepository(),
    files: new ObjectUrlFileStorage(),
    assets: new BrowserAssetUploader(),
    bridge,
  };
}

const Ctx = createContext<Services | null>(null);
export const ServicesProvider = ({ services, children }: { services: Services; children: ReactNode }) => <Ctx.Provider value={services}>{children}</Ctx.Provider>;
export function useServices() {
  const s = useContext(Ctx);
  if (!s) throw new Error('ServicesProvider missing');
  return s;
}
