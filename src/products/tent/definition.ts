import type { ModelDefinition, PanelDefinition, PanelMapping, ProductDefinition } from '../../core/types';
import generated from './panels.generated.json';

/**
 * Custom canopy tent – pure data. Everything tent-specific about geometry comes from
 * panels.generated.json (produced by scripts/extract-panels.mjs from the GLB files).
 */

const FT = 0.3048;
const IN_PER_M = 39.3701;

interface GeneratedModel {
  footprint: number;
  eaveHeight: number;
  topHeight: number;
  panels: { id: string; uvTransform: [number[], number[]]; outline: [number, number][]; aspect: number }[];
}
const gen = generated as unknown as Record<string, GeneratedModel>;

function buildModel(file: string, sizeFt: number, frameNodes: string[]): ModelDefinition {
  const g = gen[file];
  const scale = (sizeFt * FT) / g.footprint;
  const widthIn = sizeFt * 12;
  const panels: Record<string, PanelMapping> = {};
  for (const p of g.panels) {
    panels[p.id] = {
      surface: 'atlas',
      uvTransform: p.uvTransform,
      outline: p.outline,
      aspect: p.aspect,
      printSizeIn: { width: widthIn, height: +(widthIn / p.aspect).toFixed(1) },
    };
  }
  // Side walls are generated meshes (not in the GLB) hanging from the valance bottom to the ground.
  const wallH = g.eaveHeight * scale * IN_PER_M;
  const halfH = Math.min(wallH * 0.45, 40);
  const wall = (h: number): PanelMapping => ({
    surface: 'standalone',
    outline: [[0, 0], [1, 0], [1, 1], [0, 1]],
    aspect: widthIn / h,
    printSizeIn: { width: widthIn, height: +h.toFixed(1) },
  });
  for (const s of ['back', 'left', 'right']) panels[`wall-${s}`] = wall(wallH);
  for (const s of ['left', 'right']) panels[`halfwall-${s}`] = wall(halfH);

  return {
    url: `${import.meta.env.BASE_URL}models/${file}.glb`,
    scale,
    atlasMaterial: 'fabric_Mat',
    atlasSize: 2048,
    frameNodes,
    frameMaterial: 'Metal_mat',
    panels,
    dimensions: { width: sizeFt * FT, eaveHeight: g.eaveHeight * scale, topHeight: g.topHeight * scale, halfWallHeight: halfH / IN_PER_M },
  };
}

const sides = [
  ['front', 'Front'], ['right', 'Right'], ['back', 'Back'], ['left', 'Left'],
] as const;
const AZ: Record<string, number> = { front: 0, right: 90, back: 180, left: -90 };

const DEFAULT_FILL = '#14325c';

const panels: PanelDefinition[] = [
  ...sides.map(([s, l]): PanelDefinition => ({
    id: `roof-${s}`, label: `Roof · ${l}`, group: 'Roof', defaultFill: DEFAULT_FILL, camera: { azimuth: AZ[s], elevation: 32 },
    defaultLayers: s === 'front' || s === 'back'
      ? [{ id: '', type: 'text', text: 'YOUR BRAND', fontFamily: 'Bebas Neue', fontWeight: 400, fontSize: 0.16, color: '#ffffff', x: 0.5, y: 0.74, rotation: 0 }]
      : [],
  })),
  ...sides.map(([s, l]): PanelDefinition => ({
    id: `valance-${s}`, label: `Valance · ${l}`, group: 'Valance', defaultFill: '#f5b700', camera: { azimuth: AZ[s], elevation: 8 },
    defaultLayers: s === 'front'
      ? [{ id: '', type: 'text', text: 'www.yourbrand.com', fontFamily: 'Montserrat', fontWeight: 700, fontSize: 0.3, color: '#14325c', x: 0.5, y: 0.5, rotation: 0 }]
      : [],
  })),
  { id: 'wall-back', label: 'Side wall · Back', group: 'Side walls', defaultFill: '#ffffff', camera: { azimuth: 180, elevation: 10 }, visibleWhen: { sideWalls: ['1-single', '1-double', '3-single', '3-double'] } },
  { id: 'wall-left', label: 'Side wall · Left', group: 'Side walls', defaultFill: '#ffffff', camera: { azimuth: -90, elevation: 10 }, visibleWhen: { sideWalls: ['3-single', '3-double'] } },
  { id: 'wall-right', label: 'Side wall · Right', group: 'Side walls', defaultFill: '#ffffff', camera: { azimuth: 90, elevation: 10 }, visibleWhen: { sideWalls: ['3-single', '3-double'] } },
  { id: 'halfwall-left', label: 'Half wall · Left', group: 'Half walls', defaultFill: '#ffffff', camera: { azimuth: -90, elevation: 10 }, visibleWhen: { halfWalls: ['single', 'double'] } },
  { id: 'halfwall-right', label: 'Half wall · Right', group: 'Half walls', defaultFill: '#ffffff', camera: { azimuth: 90, elevation: 10 }, visibleWhen: { halfWalls: ['single', 'double'] } },
];

export const tentProduct: ProductDefinition = {
  id: 'custom-canopy-tent',
  name: 'Custom Logo Canopy Tent',
  description: 'Dye-sublimation printed canopy with lifetime frame warranty. No minimums, no setup fees.',
  currency: 'USD',
  modelOption: 'size',
  models: {
    '5x5': buildModel('tent_5_5', 5, ['leg5', 'mechanism3']),
    '6.5x6.5': buildModel('tent_6-5_6-5', 6.5, ['leg', 'mechanism']),
    '8x8': buildModel('tent_8_8', 8, ['leg', 'mechanism']),
  },
  options: [
    {
      id: 'size', label: 'Size', display: 'cards', defaultValue: '8x8',
      values: [
        { id: '5x5', label: "5' × 5'", description: 'Compact, kiosks & sampling' },
        { id: '6.5x6.5', label: "6.5' × 6.5'", description: 'Markets & small booths' },
        { id: '8x8', label: "8' × 8'", description: 'Trade shows & events' },
      ],
    },
    {
      id: 'package', label: 'Package', display: 'cards', defaultValue: 'frame',
      values: [
        { id: 'frame', label: 'Canopy + Frame', description: 'Aluminium hex frame' },
        { id: 'canopy', label: 'Canopy only', description: 'Replacement top, no frame' },
        { id: 'lightup', label: 'Light-up Frame', description: 'Integrated LED frame' },
      ],
    },
    {
      id: 'frameColor', label: 'Frame finish', display: 'swatches', defaultValue: 'silver',
      values: [
        { id: 'silver', label: 'Silver', swatch: '#c9ced6' },
        { id: 'black', label: 'Black', swatch: '#1e1e22' },
        { id: 'white', label: 'White', swatch: '#f4f4f4' },
      ],
    },
    {
      id: 'sideWalls', label: 'Side walls', display: 'select', defaultValue: 'none',
      values: [
        { id: 'none', label: 'None' },
        { id: '1-single', label: '(1) Side wall · single-sided print' },
        { id: '3-single', label: '(3) Side walls · single-sided print' },
        { id: '1-double', label: '(1) Side wall · double-sided print' },
        { id: '3-double', label: '(3) Side walls · double-sided print' },
      ],
    },
    {
      id: 'halfWalls', label: 'Half walls (set of 2)', display: 'select', defaultValue: 'none',
      values: [
        { id: 'none', label: 'None' },
        { id: 'single', label: 'Half walls · single-sided print' },
        { id: 'double', label: 'Half walls · double-sided print' },
      ],
    },
    {
      id: 'production', label: 'Production', display: 'cards', defaultValue: 'standard',
      values: [
        { id: 'standard', label: 'Standard', description: 'Ships in 5 business days' },
        { id: 'rush', label: 'Rush', description: 'Ships in 2 business days' },
      ],
    },
  ],
  rules: [
    { when: { package: ['canopy'] }, disable: { option: 'frameColor', values: ['black', 'white'] }, reason: 'No frame included' },
    { when: { sideWalls: ['3-single', '3-double'] }, disable: { option: 'halfWalls', values: ['single', 'double'] }, reason: 'Not available with 3 side walls' },
  ],
  panels,
  fonts: [
    { family: 'Bebas Neue', weights: [400] },
    { family: 'Montserrat', weights: [400, 700, 900] },
    { family: 'Oswald', weights: [400, 700] },
    { family: 'Inter', weights: [400, 700] },
    { family: 'Playfair Display', weights: [400, 700] },
    { family: 'Roboto Slab', weights: [400, 700] },
    { family: 'Pacifico', weights: [400] },
  ],
  colorPresets: ['#ffffff', '#111111', '#14325c', '#1d4ed8', '#0ea5e9', '#059669', '#65a30d', '#f5b700', '#f97316', '#dc2626', '#be185d', '#7c3aed', '#6b7280', '#d6c6a5'],
  sceneExtensionId: 'tent',
};
