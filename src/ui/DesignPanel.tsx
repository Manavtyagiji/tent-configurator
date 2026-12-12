import { ArrowDown, ArrowUp, Copy, ImagePlus, Image as ImageIcon, Trash2, Type } from 'lucide-react';
import { useRef } from 'react';
import { activeModel, visiblePanels } from '../core/configuration';
import { imageDpi } from '../core/render/compositor';
import { useConfigurator, useConfiguratorStore } from '../core/react';
import type { ImageLayer, Layer, PanelMapping, TextLayer } from '../core/types';
import { useImageUpload } from '../editor/useImageUpload';
import { ColorField } from './ColorField';
import { toast } from './toast';

export function DesignPanel() {
  const product = useConfigurator((s) => s.product);
  const selections = useConfigurator((s) => s.config.selections);
  const panelId = useConfigurator((s) => s.selectedPanelId);
  const design = useConfigurator((s) => s.config.panels[s.selectedPanelId]);
  const assets = useConfigurator((s) => s.config.assets);
  const selectedLayerId = useConfigurator((s) => s.selectedLayerId);
  const st = useConfiguratorStore().getState();
  const upload = useImageUpload();
  const fileInput = useRef<HTMLInputElement>(null);

  const panel = product.panels.find((p) => p.id === panelId)!;
  const mapping = activeModel(product, selections).panels[panelId];
  const selected = design.layers.find((l) => l.id === selectedLayerId);
  const sameGroup = visiblePanels(product, selections).filter((p) => p.group === panel.group && p.id !== panelId).map((p) => p.id);

  return (
    <>
      <section className="card">
        <h2 className="card-title">{panel.label}</h2>
        <ColorField label="Background colour" value={design.fill} presets={product.colorPresets} onChange={(c) => st.setPanelFill(panelId, c)} />
        <div className="btn-row">
          <button type="button" className="btn" onClick={() => st.addTextLayer(panelId)}><Type size={15} />Add text</button>
          <button type="button" className="btn" onClick={() => fileInput.current?.click()}><ImagePlus size={15} />Upload logo</button>
          <input ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(panelId, f); e.target.value = ''; }} />
        </div>
        {sameGroup.length > 0 && (
          <button type="button" className="btn btn-ghost btn-block" onClick={() => { st.copyPanelTo(panelId, sameGroup); toast(`Design copied to all ${panel.group.toLowerCase()} panels`, 'success'); }}>
            Copy to all {panel.group.toLowerCase()} panels
          </button>
        )}
      </section>

      <section className="card">
        <h2 className="card-title">Layers</h2>
        {design.layers.length === 0 && <p className="hint">Nothing on this panel yet.</p>}
        <ul className="layer-list">
          {[...design.layers].reverse().map((l) => (
            <li key={l.id} className={l.id === selectedLayerId ? 'active' : ''}>
              <button type="button" className="layer-name" onClick={() => st.selectLayer(l.id)}>
                <span className="layer-icon">{l.type === 'text' ? <Type size={13} /> : <ImageIcon size={13} />}</span>
                <span className="ellipsis">{l.type === 'text' ? l.text || '(empty)' : assets[l.assetId]?.name ?? 'Image'}</span>
              </button>
              <span className="layer-actions">
                <button type="button" title="Bring forward" aria-label="Bring forward" onClick={() => st.moveLayer(panelId, l.id, 1)}><ArrowUp size={14} /></button>
                <button type="button" title="Send backward" aria-label="Send backward" onClick={() => st.moveLayer(panelId, l.id, -1)}><ArrowDown size={14} /></button>
                <button type="button" title="Duplicate" aria-label="Duplicate" onClick={() => st.duplicateLayer(panelId, l.id)}><Copy size={14} /></button>
                <button type="button" title="Delete" aria-label="Delete" onClick={() => st.removeLayer(panelId, l.id)}><Trash2 size={14} /></button>
              </span>
            </li>
          ))}
        </ul>
      </section>

      {selected && (
        <section className="card">
          <h2 className="card-title">{selected.type === 'text' ? 'Text' : 'Image'}</h2>
          {selected.type === 'text'
            ? <TextProps layer={selected} onChange={(p) => st.updateLayer(panelId, selected.id, p)} />
            : <ImageProps layer={selected} mapping={mapping} onChange={(p) => st.updateLayer(panelId, selected.id, p)} />}
          <TransformProps layer={selected} onChange={(p) => st.updateLayer(panelId, selected.id, p)} />
        </section>
      )}
    </>
  );
}

function TextProps({ layer, onChange }: { layer: TextLayer; onChange: (p: Partial<TextLayer>) => void }) {
  const product = useConfigurator((s) => s.product);
  const font = product.fonts.find((f) => f.family === layer.fontFamily) ?? product.fonts[0];
  return (
    <>
      <div className="field">
        <label className="field-label" htmlFor="txt">Text</label>
        <textarea id="txt" className="input" rows={2} value={layer.text} onChange={(e) => onChange({ text: e.target.value })} />
      </div>
      <div className="grid2">
        <div className="field">
          <label className="field-label" htmlFor="font">Font</label>
          <select id="font" className="select" value={layer.fontFamily} onChange={(e) => {
            const f = product.fonts.find((x) => x.family === e.target.value)!;
            onChange({ fontFamily: f.family, fontWeight: f.weights.includes(layer.fontWeight) ? layer.fontWeight : f.weights[f.weights.length - 1] });
          }}>
            {product.fonts.map((f) => <option key={f.family} value={f.family} style={{ fontFamily: f.family }}>{f.family}</option>)}
          </select>
        </div>
        <div className="field">
          <label className="field-label" htmlFor="weight">Weight</label>
          <select id="weight" className="select" value={layer.fontWeight} onChange={(e) => onChange({ fontWeight: Number(e.target.value) })}>
            {font.weights.map((w) => <option key={w} value={w}>{w === 400 ? 'Regular' : w === 700 ? 'Bold' : w === 900 ? 'Black' : w}</option>)}
          </select>
        </div>
      </div>
      <Slider label="Size" value={layer.fontSize} min={0.03} max={1} step={0.005} onChange={(v) => onChange({ fontSize: v })} format={(v) => `${Math.round(v * 100)}%`} />
      <Slider label="Letter spacing" value={layer.letterSpacing ?? 0} min={-0.05} max={0.5} step={0.01} onChange={(v) => onChange({ letterSpacing: v })} format={(v) => v.toFixed(2)} />
      <ColorField label="Text colour" value={layer.color} presets={product.colorPresets} onChange={(c) => onChange({ color: c })} />
      <ColorField label="Outline" value={layer.strokeColor ?? '#000000'} presets={product.colorPresets.slice(0, 6)} onChange={(c) => onChange({ strokeColor: c, strokeWidth: layer.strokeWidth || 0.04 })} />
      <Slider label="Outline width" value={layer.strokeWidth ?? 0} min={0} max={0.15} step={0.005} onChange={(v) => onChange({ strokeWidth: v, strokeColor: layer.strokeColor ?? '#000000' })} format={(v) => (v ? v.toFixed(3) : 'off')} />
    </>
  );
}

function ImageProps({ layer, mapping, onChange }: { layer: ImageLayer; mapping: PanelMapping; onChange: (p: Partial<ImageLayer>) => void }) {
  const asset = useConfigurator((s) => s.config.assets[layer.assetId]);
  const dpi = imageDpi(layer, asset, mapping);
  return (
    <>
      <p className="hint">{asset?.name} ({asset?.width}x{asset?.height})</p>
      {dpi !== null && (
        <p className={`dpi ${dpi < 72 ? 'bad' : dpi < 150 ? 'ok' : 'good'}`}>
          {dpi} DPI at print size{dpi < 72 ? ', too low - please use a bigger file' : dpi < 150 ? ', ok' : ''}
        </p>
      )}
      <Slider label="Width" value={layer.width} min={0.03} max={1.2} step={0.005} onChange={(v) => onChange({ width: v })} format={(v) => `${Math.round(v * 100)}%`} />
      <label className="check"><input type="checkbox" checked={!!layer.flipX} onChange={(e) => onChange({ flipX: e.target.checked })} /> Mirror horizontally</label>
    </>
  );
}

function TransformProps({ layer, onChange }: { layer: Layer; onChange: (p: Partial<Layer>) => void }) {
  return (
    <>
      <Slider label="Rotation" value={layer.rotation} min={-180} max={180} step={1} onChange={(v) => onChange({ rotation: v })} format={(v) => `${Math.round(v)}°`} />
      <div className="grid2">
        <Slider label="Horizontal" value={layer.x} min={0} max={1} step={0.005} onChange={(v) => onChange({ x: v })} format={(v) => `${Math.round(v * 100)}%`} />
        <Slider label="Vertical" value={layer.y} min={0} max={1} step={0.005} onChange={(v) => onChange({ y: v })} format={(v) => `${Math.round(v * 100)}%`} />
      </div>
      <div className="btn-row">
        <button type="button" className="btn btn-sm" onClick={() => onChange({ x: 0.5 })}>Center X</button>
        <button type="button" className="btn btn-sm" onClick={() => onChange({ y: 0.5 })}>Center Y</button>
      </div>
    </>
  );
}

function Slider({ label, value, min, max, step, onChange, format }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; format: (v: number) => string }) {
  return (
    <div className="field">
      <div className="field-label slider-label"><span>{label}</span><span className="muted">{format(value)}</span></div>
      <input className="range" type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} aria-label={label} />
    </div>
  );
}
