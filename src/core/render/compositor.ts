import type { Asset, ImageLayer, Layer, PanelDesign, PanelMapping, TextLayer } from '../types';
import { imageCache } from './imageCache';

/**
 * Single source of truth for how artwork looks. The 2D editor, the 3D texture atlas and the
 * production PDF all render panels through these functions, so they can never disagree.
 *
 * Panel space: unit square (0..1, 0..1), x to the right, y down, upright as seen from outside.
 * Pixel space: W x H canvas pixels for that unit square.
 */

const DEG = Math.PI / 180;

export function fontString(l: TextLayer, h: number) {
  return `${l.italic ? 'italic ' : ''}${l.fontWeight} ${Math.max(1, l.fontSize * h)}px "${l.fontFamily}", sans-serif`;
}

let measureCtx: CanvasRenderingContext2D | null = null;
function mctx() {
  if (!measureCtx) measureCtx = document.createElement('canvas').getContext('2d')!;
  return measureCtx;
}

/** Size of a layer's unrotated box in pixels (for hit boxes, transformer and layout). */
export function measureLayer(layer: Layer, assets: Record<string, Asset>, w: number, h: number): { width: number; height: number } {
  if (layer.type === 'image') {
    const a = assets[layer.assetId];
    const width = layer.width * w;
    return { width, height: a ? (width * a.height) / a.width : width };
  }
  const ctx = mctx();
  ctx.font = fontString(layer, h);
  setLetterSpacing(ctx, layer, h);
  const lines = layer.text.split('\n');
  const size = layer.fontSize * h;
  const width = Math.max(size * 0.3, ...lines.map((t) => ctx.measureText(t).width));
  return { width, height: size * LINE_HEIGHT * lines.length };
}

const LINE_HEIGHT = 1.12;

function setLetterSpacing(ctx: CanvasRenderingContext2D, l: TextLayer, h: number) {
  const c = ctx as CanvasRenderingContext2D & { letterSpacing?: string };
  if ('letterSpacing' in c) c.letterSpacing = `${(l.letterSpacing ?? 0) * l.fontSize * h}px`;
}

function drawText(ctx: CanvasRenderingContext2D, l: TextLayer, h: number) {
  ctx.font = fontString(l, h);
  setLetterSpacing(ctx, l, h);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const size = l.fontSize * h;
  const lines = l.text.split('\n');
  const top = (-(lines.length - 1) * size * LINE_HEIGHT) / 2;
  lines.forEach((line, i) => {
    const y = top + i * size * LINE_HEIGHT;
    if (l.strokeColor && l.strokeWidth) {
      ctx.lineJoin = 'round';
      ctx.lineWidth = l.strokeWidth * size * 2; // stroke is centred on the outline; draw before fill
      ctx.strokeStyle = l.strokeColor;
      ctx.strokeText(line, 0, y);
    }
    ctx.fillStyle = l.color;
    ctx.fillText(line, 0, y);
  });
}

function drawImage(ctx: CanvasRenderingContext2D, l: ImageLayer, assets: Record<string, Asset>, w: number) {
  const a = assets[l.assetId];
  if (!a) return;
  const img = imageCache.get(a.src);
  const width = l.width * w;
  const height = (width * a.height) / a.width;
  if (!img) return; // still loading – imageCache will trigger a re-render
  if (l.flipX) ctx.scale(-1, 1);
  ctx.drawImage(img, -width / 2, -height / 2, width, height);
}

/**
 * Paints a panel design into ctx. The current transform must map panel pixels (0..w, 0..h).
 * `bleed` (px) extends the background beyond the panel so texture seams never show.
 */
export function paintPanel(ctx: CanvasRenderingContext2D, design: PanelDesign, assets: Record<string, Asset>, w: number, h: number, bleed = 0) {
  ctx.fillStyle = design.fill;
  ctx.fillRect(-bleed, -bleed, w + bleed * 2, h + bleed * 2);
  for (const layer of design.layers) {
    ctx.save();
    ctx.translate(layer.x * w, layer.y * h);
    ctx.rotate(layer.rotation * DEG);
    if (layer.type === 'text') drawText(ctx, layer, h);
    else drawImage(ctx, layer, assets, w);
    ctx.restore();
  }
}

/** Renders a panel to a fresh canvas – used for PDF and thumbnails. */
export function renderPanelToCanvas(design: PanelDesign, mapping: PanelMapping, assets: Record<string, Asset>, width: number, opts: { clip?: boolean } = {}) {
  const w = Math.round(width);
  const h = Math.round(width / mapping.aspect);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  if (opts.clip) {
    ctx.beginPath();
    mapping.outline.forEach(([x, y], i) => (i ? ctx.lineTo(x * w, y * h) : ctx.moveTo(x * w, y * h)));
    ctx.closePath();
    ctx.clip();
  }
  paintPanel(ctx, design, assets, w, h);
  return c;
}

/** Effective print resolution of an image layer (dots per inch on the finished product). */
export function imageDpi(layer: ImageLayer, asset: Asset | undefined, mapping: PanelMapping): number | null {
  if (!asset) return null;
  const printedWidthIn = layer.width * mapping.printSizeIn.width;
  return printedWidthIn > 0 ? Math.round(asset.width / printedWidthIn) : null;
}
