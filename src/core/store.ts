import { createStore } from 'zustand/vanilla';
import type { Asset, Configuration, Layer, OptionId, OptionValueId, PanelId, ProductDefinition } from './types';
import { createDefaultConfiguration, normalizeSelections, parseConfiguration, uid, visiblePanels } from './configuration';

/**
 * Product-agnostic configurator state. One store per configurator instance.
 * The Configuration object is immutable: every edit produces a new object, which lets
 * renderers diff by reference and gives us undo/redo for free.
 */
export interface ConfiguratorState {
  product: ProductDefinition;
  config: Configuration;
  selectedPanelId: PanelId;
  selectedLayerId: string | null;
  past: Configuration[];
  future: Configuration[];

  setOption(option: OptionId, value: OptionValueId): void;
  setQuantity(q: number): void;
  selectPanel(id: PanelId): void;
  selectLayer(id: string | null): void;
  setPanelFill(id: PanelId, fill: string): void;
  addTextLayer(panelId: PanelId, text?: string): void;
  addImageLayer(panelId: PanelId, asset: Asset): void;
  /** transient=true while dragging: no history entry (call beginGesture first) */
  updateLayer(panelId: PanelId, layerId: string, patch: Partial<Layer>, transient?: boolean): void;
  beginGesture(): void;
  removeLayer(panelId: PanelId, layerId: string): void;
  duplicateLayer(panelId: PanelId, layerId: string): void;
  moveLayer(panelId: PanelId, layerId: string, direction: 1 | -1): void;
  copyPanelTo(sourceId: PanelId, targetIds: PanelId[]): void;
  loadConfiguration(raw: unknown): void;
  reset(): void;
  undo(): void;
  redo(): void;
}

const HISTORY_LIMIT = 60;
/** Rapid repeated edits of the same property (slider drags, typing) collapse into one undo step. */
const COALESCE_MS = 600;

export function createConfiguratorStore(product: ProductDefinition, initial?: Configuration) {
  const config = initial ?? createDefaultConfiguration(product);
  return createStore<ConfiguratorState>()((set, get) => {
    let lastEdit = { key: '', t: 0 };
    const coalesce = (key: string) => {
      const now = Date.now();
      const same = lastEdit.key === key && now - lastEdit.t < COALESCE_MS;
      lastEdit = { key, t: now };
      return same;
    };
    /** Apply a change, recording history unless transient. */
    const commit = (next: Omit<Configuration, 'updatedAt'>, transient = false) => {
      const { config: prev, past } = get();
      set({
        config: { ...next, updatedAt: new Date().toISOString() },
        ...(transient ? {} : { past: [...past, prev].slice(-HISTORY_LIMIT), future: [] }),
      });
    };
    const editPanel = (panelId: PanelId, fn: (layers: Layer[]) => Layer[], transient = false) => {
      const { config } = get();
      const panel = config.panels[panelId];
      commit({ ...config, panels: { ...config.panels, [panelId]: { ...panel, layers: fn(panel.layers) } } }, transient);
    };

    return {
      product,
      config,
      selectedPanelId: visiblePanels(product, config.selections)[0].id,
      selectedLayerId: null,
      past: [],
      future: [],

      setOption(option, value) {
        const { config, selectedPanelId } = get();
        const selections = normalizeSelections(product, { ...config.selections, [option]: value });
        commit({ ...config, selections });
        // keep the selection valid when e.g. side walls are removed
        const visible = visiblePanels(product, selections);
        if (!visible.some((p) => p.id === selectedPanelId)) set({ selectedPanelId: visible[0].id, selectedLayerId: null });
      },
      setQuantity(q) {
        commit({ ...get().config, quantity: Math.max(1, Math.min(999, Math.round(q) || 1)) });
      },
      selectPanel(id) {
        if (id !== get().selectedPanelId) set({ selectedPanelId: id, selectedLayerId: null });
      },
      selectLayer(id) {
        set({ selectedLayerId: id });
      },
      setPanelFill(id, fill) {
        const { config } = get();
        commit({ ...config, panels: { ...config.panels, [id]: { ...config.panels[id], fill } } }, coalesce(`fill:${id}`));
      },
      addTextLayer(panelId, text = 'Your text') {
        const id = uid('layer');
        const layer: Layer = {
          id, type: 'text', text, fontFamily: product.fonts[0].family, fontWeight: product.fonts[0].weights[0],
          fontSize: 0.2, color: '#ffffff', x: 0.5, y: panelId.startsWith('roof') ? 0.72 : 0.5, rotation: 0,
        };
        editPanel(panelId, (ls) => [...ls, layer]);
        set({ selectedLayerId: id });
      },
      addImageLayer(panelId, asset) {
        const { config } = get();
        const id = uid('layer');
        const isRoof = panelId.startsWith('roof');
        const mapping = Object.values(product.models)[0].panels[panelId];
        // fit inside the panel: 50% of width, but never taller than ~70% of the height
        const aspect = asset.width / asset.height;
        const maxWByHeight = (0.7 * aspect) / (mapping?.aspect ?? 1);
        const layer: Layer = { id, type: 'image', assetId: asset.id, width: Math.min(isRoof ? 0.4 : 0.5, maxWByHeight), x: 0.5, y: isRoof ? 0.68 : 0.5, rotation: 0 };
        const panel = config.panels[panelId];
        commit({
          ...config,
          assets: { ...config.assets, [asset.id]: asset },
          panels: { ...config.panels, [panelId]: { ...panel, layers: [...panel.layers, layer] } },
        });
        set({ selectedLayerId: id });
      },
      beginGesture() {
        lastEdit = { key: '', t: 0 };
        const { config, past } = get();
        set({ past: [...past, config].slice(-HISTORY_LIMIT), future: [] });
      },
      updateLayer(panelId, layerId, patch, transient = false) {
        const key = `layer:${layerId}:${Object.keys(patch).sort().join(',')}`;
        editPanel(panelId, (ls) => ls.map((l) => (l.id === layerId ? ({ ...l, ...patch } as Layer) : l)), transient || coalesce(key));
      },
      removeLayer(panelId, layerId) {
        editPanel(panelId, (ls) => ls.filter((l) => l.id !== layerId));
        if (get().selectedLayerId === layerId) set({ selectedLayerId: null });
      },
      duplicateLayer(panelId, layerId) {
        const id = uid('layer');
        editPanel(panelId, (ls) => {
          const src = ls.find((l) => l.id === layerId);
          return src ? [...ls, { ...src, id, x: Math.min(0.95, src.x + 0.04), y: Math.min(0.95, src.y + 0.04) }] : ls;
        });
        set({ selectedLayerId: id });
      },
      moveLayer(panelId, layerId, direction) {
        editPanel(panelId, (ls) => {
          const i = ls.findIndex((l) => l.id === layerId);
          const j = i + direction;
          if (i < 0 || j < 0 || j >= ls.length) return ls;
          const copy = [...ls];
          [copy[i], copy[j]] = [copy[j], copy[i]];
          return copy;
        });
      },
      copyPanelTo(sourceId, targetIds) {
        const { config } = get();
        const src = config.panels[sourceId];
        const panels = { ...config.panels };
        for (const t of targetIds) if (t !== sourceId) panels[t] = { fill: src.fill, layers: src.layers.map((l) => ({ ...l, id: uid('layer') })) };
        commit({ ...config, panels });
      },
      loadConfiguration(raw) {
        const next = parseConfiguration(product, raw);
        commit(next);
        set({ selectedPanelId: visiblePanels(product, next.selections)[0].id, selectedLayerId: null });
      },
      reset() {
        commit({ ...createDefaultConfiguration(product), id: get().config.id });
        set({ selectedLayerId: null });
      },
      undo() {
        const { past, future, config } = get();
        if (!past.length) return;
        set({ config: past[past.length - 1], past: past.slice(0, -1), future: [config, ...future], selectedLayerId: null });
      },
      redo() {
        const { past, future, config } = get();
        if (!future.length) return;
        set({ config: future[0], future: future.slice(1), past: [...past, config], selectedLayerId: null });
      },
    };
  });
}

export type ConfiguratorStore = ReturnType<typeof createConfiguratorStore>;
