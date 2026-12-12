import type {
  Condition, Configuration, Layer, ModelDefinition, OptionId, OptionValueId, PanelDefinition, ProductDefinition, Selections,
} from './types';

export const uid = (prefix = 'id') => `${prefix}_${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36).slice(-3)}`;

export function matches(condition: Condition | undefined, selections: Selections): boolean {
  if (!condition) return true;
  return Object.entries(condition).every(([opt, values]) => values.includes(selections[opt]));
}

/** Values that are currently not selectable for an option, with the reason. */
export function disabledValues(product: ProductDefinition, selections: Selections, option: OptionId): Map<OptionValueId, string> {
  const out = new Map<OptionValueId, string>();
  for (const rule of product.rules) {
    if (rule.disable.option === option && matches(rule.when, selections)) {
      rule.disable.values.forEach((v) => out.set(v, rule.reason));
    }
  }
  return out;
}

/** Make selections valid: unknown/disabled values fall back to the first allowed value. Idempotent. */
export function normalizeSelections(product: ProductDefinition, input: Selections): Selections {
  const sel: Selections = {};
  for (const g of product.options) sel[g.id] = g.values.some((v) => v.id === input[g.id]) ? input[g.id] : g.defaultValue;
  // a couple of passes so chained rules settle
  for (let pass = 0; pass < 3; pass++) {
    for (const g of product.options) {
      const disabled = disabledValues(product, sel, g.id);
      if (disabled.has(sel[g.id])) {
        const fallback = [g.defaultValue, ...g.values.map((v) => v.id)].find((v) => !disabled.has(v));
        if (fallback) sel[g.id] = fallback;
      }
    }
  }
  return sel;
}

export function activeModel(product: ProductDefinition, selections: Selections): ModelDefinition {
  return product.models[selections[product.modelOption]] ?? Object.values(product.models)[0];
}

export function visiblePanels(product: ProductDefinition, selections: Selections): PanelDefinition[] {
  return product.panels.filter((p) => matches(p.visibleWhen, selections));
}

export function createDefaultConfiguration(product: ProductDefinition): Configuration {
  const selections = normalizeSelections(product, {});
  return {
    schemaVersion: 1,
    id: uid('cfg'),
    productId: product.id,
    selections,
    panels: Object.fromEntries(product.panels.map((p) => [p.id, { fill: p.defaultFill, layers: (p.defaultLayers ?? []).map((l) => ({ ...l, id: uid('layer') })) }])),
    assets: {},
    quantity: 1,
    updatedAt: new Date().toISOString(),
  };
}

/** Assets referenced by at least one layer on a visible panel (what actually gets printed). */
export function usedAssetIds(product: ProductDefinition, config: Configuration): Set<string> {
  const ids = new Set<string>();
  for (const p of visiblePanels(product, config.selections)) {
    for (const l of config.panels[p.id]?.layers ?? []) if (l.type === 'image') ids.add(l.assetId);
  }
  return ids;
}

/** Customisation summary sent to the pricing API – the API, not the UI, decides what it costs. */
export interface CustomizationSummary {
  panels: { id: string; group: string; layerCount: number; textLayers: number; imageLayers: number; customFill: boolean }[];
  uniqueImages: number;
}

export function summarizeCustomization(product: ProductDefinition, config: Configuration): CustomizationSummary {
  const panels = visiblePanels(product, config.selections).map((p) => {
    const d = config.panels[p.id];
    const layers: Layer[] = d?.layers ?? [];
    return {
      id: p.id,
      group: p.group,
      layerCount: layers.length,
      textLayers: layers.filter((l) => l.type === 'text').length,
      imageLayers: layers.filter((l) => l.type === 'image').length,
      customFill: !!d && d.fill.toLowerCase() !== p.defaultFill.toLowerCase(),
    };
  });
  return { panels, uniqueImages: usedAssetIds(product, config).size };
}

/** Validates and migrates externally supplied configuration JSON (e.g. from the embedding page or a saved design). */
export function parseConfiguration(product: ProductDefinition, raw: unknown): Configuration {
  if (!raw || typeof raw !== 'object') throw new Error('Configuration must be an object');
  const c = raw as Partial<Configuration>;
  if (c.productId && c.productId !== product.id) throw new Error(`Configuration is for product "${c.productId}"`);
  const base = createDefaultConfiguration(product);
  const panels = { ...base.panels };
  for (const p of product.panels) {
    const d = c.panels?.[p.id];
    if (d && typeof d.fill === 'string' && Array.isArray(d.layers)) {
      panels[p.id] = { fill: d.fill, layers: d.layers.filter((l) => l && (l.type === 'text' || l.type === 'image')) };
    }
  }
  return {
    ...base,
    id: typeof c.id === 'string' ? c.id : base.id,
    selections: normalizeSelections(product, c.selections ?? {}),
    panels,
    assets: c.assets ?? {},
    quantity: Math.max(1, Math.min(999, Number(c.quantity) || 1)),
  };
}
