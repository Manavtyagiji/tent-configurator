// what can be configured (product data)

export type OptionId = string;
export type OptionValueId = string;
export type PanelId = string;
export type Selections = Record<OptionId, OptionValueId>;

export type Condition = Record<OptionId, OptionValueId[]>;

export interface OptionValue {
  id: OptionValueId;
  label: string;
  description?: string;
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

export interface OptionRule {
  when: Condition;
  disable: { option: OptionId; values: OptionValueId[] };
  reason: string;
}

export interface PanelDefinition {
  id: PanelId;
  label: string;
  group: string;
  visibleWhen?: Condition;
  defaultFill: string;
  camera?: { azimuth: number; elevation: number };
  defaultLayers?: Layer[];
}

export interface PanelMapping {
  surface: 'atlas' | 'standalone';
  // u = a*m00 + b*m01 + m02, v = a*m10 + b*m11 + m12  (a,b = position on the panel, 0..1)
  uvTransform?: [number[], number[]];
  outline: [number, number][];
  aspect: number;
  printSizeIn: { width: number; height: number };
}

export interface ModelDefinition {
  url: string;
  scale: number;
  atlasMaterial: string;
  atlasSize: number;
  frameNodes: string[];
  frameMaterial: string;
  panels: Record<PanelId, PanelMapping>;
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
  modelOption: OptionId;
  models: Record<OptionValueId, ModelDefinition>;
  fonts: FontOption[];
  colorPresets: string[];
  sceneExtensionId?: string;
}

// what the customer chose (saved, priced, printed, sent to shopify)

export interface LayerBase {
  id: string;
  x: number;
  y: number;
  rotation: number;
  locked?: boolean;
}

export interface TextLayer extends LayerBase {
  type: 'text';
  text: string;
  fontFamily: string;
  fontWeight: number;
  italic?: boolean;
  fontSize: number;
  color: string;
  strokeColor?: string;
  strokeWidth?: number;
  letterSpacing?: number;
}

export interface ImageLayer extends LayerBase {
  type: 'image';
  assetId: string;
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
