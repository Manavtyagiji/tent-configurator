/**
 * Core, product-agnostic domain model of the configurator.
 *
 * A ProductDefinition describes WHAT can be configured (options, printable panels, 3D models).
 * A Configuration is the customer's structured answer (selections + per-panel artwork).
 * Nothing in /core knows about tents; products live in /products.
 */

// ---------------------------------------------------------------------------
// Product definition
// ---------------------------------------------------------------------------

export type OptionId = string;
export type OptionValueId = string;
export type PanelId = string;
export type Selections = Record<OptionId, OptionValueId>;

/** Declarative condition over option selections: every listed option must have one of the given values. */
export type Condition = Record<OptionId, OptionValueId[]>;

export interface OptionValue {
  id: OptionValueId;
  label: string;
  description?: string;
  /** CSS colour for swatch-style options */
  swatch?: string;
}

export interface OptionGroup {
  id: OptionId;
  label: string;
  display: 'cards' | 'swatches' | 'select';
  values: OptionValue[];
  defaultValue: OptionValueId;
  help?: string;
}

/** Disables some values of an option while a condition holds (e.g. half walls need <= 1 side wall). */
export interface OptionRule {
  when: Condition;
  disable: { option: OptionId; values: OptionValueId[] };
  reason: string;
}

/** A logical printable section of the product. Geometry mapping lives in the model definition. */
export interface PanelDefinition {
  id: PanelId;
  label: string;
  group: string;
  /** Only present (and priced/printed) when this condition holds */
  visibleWhen?: Condition;
  defaultFill: string;
  /** Camera angle used to present this panel in 3D (degrees; azimuth 0 = front, 90 = right) */
  camera?: { azimuth: number; elevation: number };
  /** Starter artwork so customers immediately see what is possible */
  defaultLayers?: Layer[];
}

/** How a panel's unit square (upright, as seen from outside) maps onto the model. */
export interface PanelMapping {
  /** 'atlas': drawn into the shared texture of a GLB material. 'standalone': own texture (e.g. generated wall mesh). */
  surface: 'atlas' | 'standalone';
  /** [[m00,m01,m02],[m10,m11,m12]] : u = a*m00 + b*m01 + m02, v = a*m10 + b*m11 + m12 (atlas only) */
  uvTransform?: [number[], number[]];
  /** Printable outline in unit panel coordinates (clockwise or not, closed implicitly) */
  outline: [number, number][];
  /** width / height of the panel as printed (keeps artwork undistorted) */
  aspect: number;
  /** Physical print size in inches (used by PDF & DPI checks) */
  printSizeIn: { width: number; height: number };
}

export interface ModelDefinition {
  url: string;
  /** Uniform scale applied to the GLB so it matches real-world size (metres) */
  scale: number;
  /** Name of the GLB material whose baseColor map is replaced by the generated atlas */
  atlasMaterial: string;
  atlasSize: number;
  /** GLB node names hidden when the frame option says "no frame" etc. */
  frameNodes: string[];
  frameMaterial: string;
  panels: Record<PanelId, PanelMapping>;
  /** Free-form dimensions product-specific scene extensions may use */
  dimensions: Record<string, number>;
}

export interface FontOption {
  family: string;
  weights: number[];
}

export interface ProductDefinition {
  id: string;
  name: string;
  description: string;
  currency: string;
  options: OptionGroup[];
  rules: OptionRule[];
  panels: PanelDefinition[];
  /** Which option selects the 3D model, and the model per value */
  modelOption: OptionId;
  models: Record<OptionValueId, ModelDefinition>;
  fonts: FontOption[];
  colorPresets: string[];
  /** Hook for product-specific 3D logic (frame tint, generated walls...) – see products/tent/TentSceneExtras */
  sceneExtensionId?: string;
}

// ---------------------------------------------------------------------------
// Configuration (the structured data we store, price, print and send to Shopify)
// ---------------------------------------------------------------------------

export interface LayerBase {
  id: string;
  /** Centre of the layer in unit panel coordinates (0..1) */
  x: number;
  y: number;
  /** degrees, clockwise */
  rotation: number;
  locked?: boolean;
}

export interface TextLayer extends LayerBase {
  type: 'text';
  text: string;
  fontFamily: string;
  fontWeight: number;
  italic?: boolean;
  /** Font size as a fraction of the panel height */
  fontSize: number;
  color: string;
  strokeColor?: string;
  /** Stroke width as a fraction of font size */
  strokeWidth?: number;
  letterSpacing?: number;
}

export interface ImageLayer extends LayerBase {
  type: 'image';
  assetId: string;
  /** Width as a fraction of the panel width; height follows the asset's aspect ratio */
  width: number;
  flipX?: boolean;
}

export type Layer = TextLayer | ImageLayer;

export interface PanelDesign {
  fill: string;
  layers: Layer[];
}

export interface Asset {
  id: string;
  name: string;
  mime: string;
  /** Resolvable URL (data: URL in the demo, CDN URL once uploaded to real storage) */
  src: string;
  width: number;
  height: number;
}

export interface Configuration {
  schemaVersion: 1;
  id: string;
  productId: string;
  selections: Selections;
  panels: Record<PanelId, PanelDesign>;
  assets: Record<string, Asset>;
  quantity: number;
  updatedAt: string;
}
