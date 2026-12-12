import { createContext, useContext, type ReactNode } from 'react';
import { useStore } from 'zustand';
import type { ConfiguratorState, ConfiguratorStore } from './store';

const StoreContext = createContext<ConfiguratorStore | null>(null);

export function ConfiguratorProvider({ store, children }: { store: ConfiguratorStore; children: ReactNode }) {
  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>;
}

export function useConfiguratorStore(): ConfiguratorStore {
  const s = useContext(StoreContext);
  if (!s) throw new Error('useConfigurator must be used inside <ConfiguratorProvider>');
  return s;
}

export function useConfigurator<T>(selector: (s: ConfiguratorState) => T): T {
  return useStore(useConfiguratorStore(), selector);
}
