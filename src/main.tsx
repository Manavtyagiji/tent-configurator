import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { ensureFonts } from './core/render/imageCache';
import { ConfiguratorProvider } from './core/react';
import { createConfiguratorStore } from './core/store';
import type { Configuration } from './core/types';
import { parseConfiguration } from './core/configuration';
import { QuoteProvider } from './features/checkout/QuoteContext';
import { defaultProductId, getProduct } from './products';
import { createServices, ServicesProvider } from './services';
import './fonts';
import './index.css';

async function bootstrap() {
  const params = new URLSearchParams(location.search);
  const product = getProduct(params.get('product') ?? defaultProductId) ?? getProduct(defaultProductId)!;
  const services = createServices();

  // ?config=<id> restores a saved design (e.g. the link stored on the Shopify order)
  let initial: Configuration | undefined;
  const savedId = params.get('config');
  if (savedId) {
    const saved = await services.configurations.load(savedId);
    if (saved) initial = parseConfiguration(product, saved);
  }
  const store = createConfiguratorStore(product, initial);
  ensureFonts(product.fonts);

  const embedded = params.get('embed') === '1' || window.parent !== window;
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <ServicesProvider services={services}>
        <ConfiguratorProvider store={store}>
          <QuoteProvider>
            <App embedded={embedded} />
          </QuoteProvider>
        </ConfiguratorProvider>
      </ServicesProvider>
    </StrictMode>,
  );
}

bootstrap();
