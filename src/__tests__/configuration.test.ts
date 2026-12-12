import { describe, expect, it } from 'vitest';
import { createDefaultConfiguration, normalizeSelections, parseConfiguration, summarizeCustomization, visiblePanels } from '../core/configuration';
import { createConfiguratorStore } from '../core/store';
import { tentProduct as product } from '../products/tent/definition';

describe('option rules', () => {
  it('drops half walls when 3 side walls are chosen', () => {
    const sel = normalizeSelections(product, { sideWalls: '3-single', halfWalls: 'double' });
    expect(sel.halfWalls).toBe('none');
  });
  it('forces silver finish for canopy-only', () => {
    expect(normalizeSelections(product, { package: 'canopy', frameColor: 'black' }).frameColor).toBe('silver');
  });
  it('replaces unknown values with defaults', () => {
    expect(normalizeSelections(product, { size: '99x99' }).size).toBe('8x8');
  });
});

describe('panels', () => {
  it('shows walls only when selected', () => {
    const base = normalizeSelections(product, {});
    expect(visiblePanels(product, base).map((p) => p.id)).not.toContain('wall-back');
    const walls = normalizeSelections(product, { sideWalls: '1-single', halfWalls: 'single' });
    const ids = visiblePanels(product, walls).map((p) => p.id);
    expect(ids).toContain('wall-back');
    expect(ids).not.toContain('wall-left');
    expect(ids).toContain('halfwall-left');
  });
  it('every panel has a mapping in every model', () => {
    for (const m of Object.values(product.models)) for (const p of product.panels) expect(m.panels[p.id], `${p.id}`).toBeDefined();
  });
});

describe('store', () => {
  it('edits immutably and supports undo/redo', () => {
    const store = createConfiguratorStore(product);
    const before = store.getState().config;
    store.getState().addTextLayer('valance-back', 'HELLO');
    const after = store.getState().config;
    expect(after).not.toBe(before);
    expect(after.panels['roof-front']).toBe(before.panels['roof-front']); // untouched panels keep identity
    expect(after.panels['valance-back'].layers.at(-1)).toMatchObject({ type: 'text', text: 'HELLO' });
    store.getState().undo();
    expect(store.getState().config).toBe(before);
    store.getState().redo();
    expect(store.getState().config).toBe(after);
  });
  it('summarises customisation for pricing', () => {
    const store = createConfiguratorStore(product);
    store.getState().addTextLayer('valance-left');
    const s = summarizeCustomization(product, store.getState().config);
    expect(s.panels.filter((p) => p.group === 'Valance' && p.layerCount > 0)).toHaveLength(2);
  });
});

describe('parseConfiguration', () => {
  it('round-trips and sanitises', () => {
    const c = createDefaultConfiguration(product);
    const parsed = parseConfiguration(product, JSON.parse(JSON.stringify({ ...c, quantity: 5000, selections: { ...c.selections, halfWalls: 'double', sideWalls: '3-double' } })));
    expect(parsed.quantity).toBe(999);
    expect(parsed.selections.halfWalls).toBe('none');
    expect(parsed.panels['roof-front'].layers).toHaveLength(1);
  });
  it('rejects other products', () => {
    expect(() => parseConfiguration(product, { productId: 'mug' })).toThrow();
  });
});
