import type { Asset, ModelDefinition, PanelDesign, PanelId, PanelMapping } from '../types';
import { paintPanel } from './compositor';

/**
 * Composes every 'atlas' panel of a model into the single texture the GLB material samples.
 * Each panel is rendered upright into its own cached canvas (only re-rendered when its design
 * object changes – the store is immutable so identity checks are enough), then blitted into
 * the atlas with the panel -> UV affine transform extracted from the model.
 */
export class AtlasCompositor {
  readonly canvas: HTMLCanvasElement;
  private panelCache = new Map<PanelId, { design: PanelDesign; version: number; canvas: HTMLCanvasElement }>();
  private readonly ctx: CanvasRenderingContext2D;

  constructor(readonly model: ModelDefinition, size = model.atlasSize) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.canvas.height = size;
    this.ctx = this.canvas.getContext('2d')!;
  }

  /** Pixel resolution used for a panel's intermediate canvas. */
  private panelPixels(m: PanelMapping) {
    const [mu, mv] = m.uvTransform!;
    const n = this.canvas.width;
    // size of the panel's axes in atlas pixels -> no resampling loss
    return { w: Math.ceil(Math.hypot(mu[0], mv[0]) * n), h: Math.ceil(Math.hypot(mu[1], mv[1]) * n) };
  }

  private renderPanel(id: PanelId, m: PanelMapping, design: PanelDesign, assets: Record<string, Asset>, version: number) {
    const hit = this.panelCache.get(id);
    if (hit && hit.design === design && hit.version === version) return hit.canvas;
    const { w, h } = this.panelPixels(m);
    const bleed = Math.ceil(Math.max(w, h) * 0.03);
    const c = hit?.canvas ?? document.createElement('canvas');
    if (c.width !== w + bleed * 2 || c.height !== h + bleed * 2) {
      c.width = w + bleed * 2;
      c.height = h + bleed * 2;
    }
    const ctx = c.getContext('2d')!;
    ctx.setTransform(1, 0, 0, 1, bleed, bleed);
    paintPanel(ctx, design, assets, w, h, bleed);
    this.panelCache.set(id, { design, version, canvas: c });
    return c;
  }

  /**
   * @param version bump when something outside the design changed (image/font finished loading)
   * @param highlight optional panel to outline (live editing feedback only, never printed)
   */
  update(designs: Record<PanelId, PanelDesign>, assets: Record<string, Asset>, version: number, highlight?: PanelId | null) {
    const { ctx } = this;
    const n = this.canvas.width;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#888';
    ctx.fillRect(0, 0, n, n);

    for (const [id, m] of Object.entries(this.model.panels)) {
      if (m.surface !== 'atlas' || !m.uvTransform || !designs[id]) continue;
      const src = this.renderPanel(id, m, designs[id], assets, version);
      const [mu, mv] = m.uvTransform;
      ctx.save();
      // unit panel space -> atlas pixels
      ctx.setTransform(mu[0] * n, mv[0] * n, mu[1] * n, mv[1] * n, mu[2] * n, mv[2] * n);
      // generous clip (outline grown ~3%) so UV-fit error and filtering never reveal the background
      const cx = m.outline.reduce((s, p) => s + p[0], 0) / m.outline.length;
      const cy = m.outline.reduce((s, p) => s + p[1], 0) / m.outline.length;
      ctx.beginPath();
      m.outline.forEach(([x, y], i) => {
        const px = cx + (x - cx) * 1.06, py = cy + (y - cy) * 1.06;
        if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
      });
      ctx.closePath();
      ctx.clip();
      const bw = (src.width - this.panelPixels(m).w) / 2 / this.panelPixels(m).w;
      const bh = (src.height - this.panelPixels(m).h) / 2 / this.panelPixels(m).h;
      ctx.drawImage(src, -bw, -bh, 1 + bw * 2, 1 + bh * 2);
      ctx.restore();
    }

    if (highlight) {
      const m = this.model.panels[highlight];
      if (m?.surface === 'atlas' && m.uvTransform) {
        const [mu, mv] = m.uvTransform;
        const inset = 0.012;
        const cx = m.outline.reduce((s, p) => s + p[0], 0) / m.outline.length;
        const cy = m.outline.reduce((s, p) => s + p[1], 0) / m.outline.length;
        ctx.beginPath();
        m.outline.forEach(([x, y], i) => {
          const a = x + (cx - x) * inset * 2, b = y + (cy - y) * inset * 2;
          const px = (a * mu[0] + b * mu[1] + mu[2]) * n, py = (a * mv[0] + b * mv[1] + mv[2]) * n;
          if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
        });
        ctx.closePath();
        ctx.setLineDash([n * 0.008, n * 0.006]);
        ctx.lineWidth = n * 0.003;
        ctx.strokeStyle = 'rgba(255,255,255,0.95)';
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
  }
}

/** Inverse lookup used for 3D picking: which panel (and where on it) does a UV coordinate belong to? */
export function panelAtUV(model: ModelDefinition, u: number, v: number): { id: PanelId; x: number; y: number } | null {
  for (const [id, m] of Object.entries(model.panels)) {
    if (m.surface !== 'atlas' || !m.uvTransform) continue;
    const [mu, mv] = m.uvTransform;
    const det = mu[0] * mv[1] - mu[1] * mv[0];
    if (!det) continue;
    const du = u - mu[2], dv = v - mv[2];
    const x = (du * mv[1] - dv * mu[1]) / det;
    const y = (dv * mu[0] - du * mv[0]) / det;
    if (pointInPolygon(x, y, m.outline, 0.04)) return { id, x, y };
  }
  return null;
}

function pointInPolygon(x: number, y: number, poly: [number, number][], tolerance = 0) {
  if (x < -tolerance || y < -tolerance || x > 1 + tolerance || y > 1 + tolerance) return false;
  if (poly.length === 4) return true; // rectangles = the unit square
  let inside = false;
  const cx = poly.reduce((s, p) => s + p[0], 0) / poly.length, cy = poly.reduce((s, p) => s + p[1], 0) / poly.length;
  const grown = poly.map(([px, py]) => [cx + (px - cx) * (1 + tolerance * 2), cy + (py - cy) * (1 + tolerance * 2)]);
  for (let i = 0, j = grown.length - 1; i < grown.length; j = i++) {
    const [xi, yi] = grown[i], [xj, yj] = grown[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
