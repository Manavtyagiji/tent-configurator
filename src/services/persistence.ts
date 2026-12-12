import type { Asset, Configuration } from '../core/types';

/**
 * Storage boundaries. The demo keeps everything in the browser; production swaps in
 * implementations backed by an API + object storage (S3/R2/Shopify Files) without UI changes.
 */
export interface ConfigurationRepository {
  save(config: Configuration): Promise<{ id: string; url: string }>;
  load(id: string): Promise<Configuration | null>;
}

export interface FileStorage {
  /** Uploads a generated file (e.g. production PDF) and returns a URL that can be stored on the order. */
  upload(blob: Blob, filename: string): Promise<string>;
}

export interface AssetUploader {
  upload(file: File): Promise<Asset>;
}

const KEY = 'configurator:saved:';

export class LocalConfigurationRepository implements ConfigurationRepository {
  async save(config: Configuration) {
    try {
      localStorage.setItem(KEY + config.id, JSON.stringify(config));
    } catch {
      // quota exceeded (large embedded images) – a real backend stores assets separately
      localStorage.setItem(KEY + config.id, JSON.stringify({ ...config, assets: {} }));
    }
    const url = new URL(location.href);
    url.search = '';
    url.searchParams.set('config', config.id);
    return { id: config.id, url: url.toString() };
  }
  async load(id: string) {
    const raw = localStorage.getItem(KEY + id);
    return raw ? (JSON.parse(raw) as Configuration) : null;
  }
}

export class ObjectUrlFileStorage implements FileStorage {
  async upload(blob: Blob) {
    return URL.createObjectURL(blob);
  }
}

const MAX_BYTES = 15 * 1024 * 1024;
const MAX_EDGE = 3000;
const ACCEPTED = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'];

/** Validates uploads and keeps them reasonably small (long edge <= 3000 px) for smooth live rendering. */
export class BrowserAssetUploader implements AssetUploader {
  async upload(file: File): Promise<Asset> {
    if (!ACCEPTED.includes(file.type)) throw new Error('Please upload a PNG, JPG, WebP or SVG image');
    if (file.size > MAX_BYTES) throw new Error('Image must be smaller than 15 MB');
    const dataUrl = await readAsDataUrl(file);
    const img = await loadImage(dataUrl);
    let { naturalWidth: w, naturalHeight: h } = img;
    if (!w || !h) { w = 1000; h = 1000; } // SVG without intrinsic size
    let src = dataUrl;
    const scale = Math.min(1, MAX_EDGE / Math.max(w, h));
    if (file.type === 'image/svg+xml' || scale < 1) {
      // rasterise SVGs (and shrink huge photos) so every renderer – including jsPDF – can use them
      const tw = Math.round(file.type === 'image/svg+xml' ? (2000 * w) / Math.max(w, h) : w * scale);
      const th = Math.round(file.type === 'image/svg+xml' ? (2000 * h) / Math.max(w, h) : h * scale);
      const c = document.createElement('canvas');
      c.width = tw;
      c.height = th;
      c.getContext('2d')!.drawImage(img, 0, 0, tw, th);
      src = c.toDataURL('image/png');
      w = tw;
      h = th;
    }
    return { id: `asset_${Math.random().toString(36).slice(2, 10)}`, name: file.name, mime: src === dataUrl ? file.type : 'image/png', src, width: w, height: h };
  }
}

function readAsDataUrl(file: Blob) {
  return new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result as string);
    r.onerror = () => rej(r.error);
    r.readAsDataURL(file);
  });
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = () => rej(new Error('Could not read image'));
    i.src = src;
  });
}
