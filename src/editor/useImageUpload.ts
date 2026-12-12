import { useCallback } from 'react';
import { useConfiguratorStore } from '../core/react';
import { useServices } from '../services';
import { toast } from '../ui/toast';

export function useImageUpload() {
  const { assets } = useServices();
  const store = useConfiguratorStore();
  return useCallback(async (panelId: string, file: File) => {
    try {
      const asset = await assets.upload(file);
      store.getState().addImageLayer(panelId, asset);
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  }, [assets, store]);
}
