/**
 * Decoded image cache shared by the 2D editor, 3D texture compositor and PDF generator.
 * Rendering is synchronous; images that are still loading are skipped and a `version`
 * bump tells subscribers to re-render once they arrive.
 */
type Listener = () => void;

const cache = new Map<string, HTMLImageElement>();
const listeners = new Set<Listener>();
let version = 0;

function notify() {
  version++;
  listeners.forEach((l) => l());
}

export const imageCache = {
  get(src: string): HTMLImageElement | undefined {
    let img = cache.get(src);
    if (!img) {
      img = new Image();
      img.crossOrigin = 'anonymous';
      img.decoding = 'async';
      img.onload = notify;
      img.src = src;
      cache.set(src, img);
    }
    return img.complete && img.naturalWidth > 0 ? img : undefined;
  },
  subscribe(l: Listener) {
    listeners.add(l);
    return () => void listeners.delete(l);
  },
  getVersion: () => version,
};

// Web fonts load lazily; re-render when any finishes so canvases pick up the real glyphs.
if (typeof document !== 'undefined' && document.fonts) {
  document.fonts.addEventListener?.('loadingdone', notify);
}

export async function ensureFonts(families: { family: string; weights: number[] }[]) {
  if (typeof document === 'undefined' || !document.fonts) return;
  await Promise.allSettled(families.flatMap((f) => f.weights.map((w) => document.fonts.load(`${w} 32px "${f.family}"`))));
  notify();
}
