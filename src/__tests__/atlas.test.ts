import { describe, expect, it } from 'vitest';
import { panelAtUV } from '../core/render/atlas';
import { tentProduct as product } from '../products/tent/definition';

describe('UV <-> panel mapping (3D picking)', () => {
  for (const [size, model] of Object.entries(product.models)) {
    it(`maps a point inside each panel back to that panel (${size})`, () => {
      for (const [id, m] of Object.entries(model.panels)) {
        if (m.surface !== 'atlas') continue;
        const [mu, mv] = m.uvTransform!;
        const a = 0.5, b = id.startsWith('roof') ? 0.75 : 0.5; // inside the triangle / rectangle
        const hit = panelAtUV(model, a * mu[0] + b * mu[1] + mu[2], a * mv[0] + b * mv[1] + mv[2]);
        expect(hit?.id).toBe(id);
        expect(hit!.x).toBeCloseTo(a, 5);
        expect(hit!.y).toBeCloseTo(b, 5);
      }
    });
  }
  it('returns null outside all panels', () => {
    expect(panelAtUV(Object.values(product.models)[0], 0.5, 0.5)).toBeNull();
  });
});
