import type Konva from 'konva';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Image as KImage, Layer as KLayer, Line, Rect, Shape, Stage, Transformer } from 'react-konva';
import { activeModel } from '../core/configuration';
import { measureLayer, paintPanel } from '../core/render/compositor';
import { imageCache } from '../core/render/imageCache';
import { useConfigurator, useConfiguratorStore } from '../core/react';
import type { Layer } from '../core/types';
import { useImageUpload } from './useImageUpload';

const SNAP = 0.012;

/**
 * Flat, upright editor for the selected panel. What you see is painted by the shared compositor
 * (exactly what the 3D texture and PDF use); Konva only supplies invisible hit boxes + handles.
 */
export function PanelEditor2D() {
  const product = useConfigurator((s) => s.product);
  const selections = useConfigurator((s) => s.config.selections);
  const panelId = useConfigurator((s) => s.selectedPanelId);
  const design = useConfigurator((s) => s.config.panels[s.selectedPanelId]);
  const assets = useConfigurator((s) => s.config.assets);
  const selectedLayerId = useConfigurator((s) => s.selectedLayerId);
  const { selectLayer, updateLayer, beginGesture } = useConfiguratorStore().getState(); // actions are stable
  const imgVersion = useSyncExternalStore(imageCache.subscribe, imageCache.getVersion);
  const upload = useImageUpload();

  const model = activeModel(product, selections);
  const mapping = model.panels[panelId];
  const panelDef = product.panels.find((p) => p.id === panelId)!;

  // ----- fit stage to container -----
  const wrap = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 600, h: 300 });
  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setBox({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const pad = 20;
  const W = Math.max(50, Math.min(box.w - pad * 2, (box.h - pad * 2) * mapping.aspect));
  const H = W / mapping.aspect;

  // ----- artwork canvas painted by the compositor -----
  const art = useMemo(() => document.createElement('canvas'), []);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const artLayer = useRef<Konva.Layer>(null);
  useEffect(() => {
    art.width = Math.round(W * dpr);
    art.height = Math.round(H * dpr);
    const ctx = art.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    paintPanel(ctx, design, assets, W, H);
    artLayer.current?.batchDraw();
  }, [art, design, assets, W, H, dpr, imgVersion]);

  // ----- selection / transformer -----
  const tr = useRef<Konva.Transformer>(null);
  const nodes = useRef(new Map<string, Konva.Rect>());
  const selected = design.layers.find((l) => l.id === selectedLayerId) ?? null;
  useEffect(() => {
    const node = selected && !selected.locked ? nodes.current.get(selected.id) : undefined;
    tr.current?.nodes(node ? [node] : []);
    tr.current?.getLayer()?.batchDraw();
  }, [selected, W, H]);

  const [guides, setGuides] = useState<{ v: boolean; h: boolean }>({ v: false, h: false });
  const gestureStart = useRef<{ layer: Layer; w: number } | null>(null);

  const onDragMove = useCallback((l: Layer, node: Konva.Rect) => {
    let x = node.x() / W, y = node.y() / H;
    const v = Math.abs(x - 0.5) < SNAP, h = Math.abs(y - 0.5) < SNAP;
    if (v) x = 0.5;
    if (h) y = 0.5;
    node.position({ x: x * W, y: y * H });
    setGuides({ v, h });
    updateLayer(panelId, l.id, { x: clamp(x, -0.2, 1.2), y: clamp(y, -0.2, 1.2) }, true);
  }, [W, H, panelId, updateLayer]);

  const onTransform = useCallback((l: Layer, node: Konva.Rect) => {
    const start = gestureStart.current;
    if (!start) return;
    const newW = Math.max(6, node.width() * node.scaleX());
    node.scale({ x: 1, y: 1 });
    const ratio = newW / start.w;
    const rotation = Math.round(node.rotation() * 10) / 10;
    const pos = { x: node.x() / W, y: node.y() / H, rotation };
    if (start.layer.type === 'text') updateLayer(panelId, l.id, { ...pos, fontSize: clamp(start.layer.fontSize * ratio, 0.02, 3) }, true);
    else updateLayer(panelId, l.id, { ...pos, width: clamp(start.layer.width * ratio, 0.02, 3) }, true);
  }, [W, H, panelId, updateLayer]);

  // outline mask: dim everything outside the printable shape
  const outline = mapping.outline.flatMap(([x, y]) => [x * W, y * H]);

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const f = e.dataTransfer.files?.[0];
    if (f) upload(panelId, f);
  };

  return (
    <div className="editor2d" onDragOver={(e) => e.preventDefault()} onDrop={onDrop}>
      <div className="editor2d-bar">
        <strong>{panelDef.label}</strong>
        <span className="muted">2D artwork · {mapping.printSizeIn.width}" × {mapping.printSizeIn.height}" print area</span>
        <span className="muted hide-sm">Drop an image here to add it</span>
      </div>
      <div className="editor2d-stage" ref={wrap}>
        <Stage
          width={W + pad * 2}
          height={H + pad * 2}
          onMouseDown={(e) => { if (e.target === e.target.getStage() || e.target.name() === 'bg') selectLayer(null); }}
          onTouchStart={(e) => { if (e.target === e.target.getStage() || e.target.name() === 'bg') selectLayer(null); }}
        >
          <KLayer ref={artLayer} x={pad} y={pad}>
            <KImage image={art} width={W} height={H} name="bg" />
            <Shape
              listening={false}
              sceneFunc={(ctx) => {
                ctx.beginPath();
                ctx.rect(-pad, -pad, W + pad * 2, H + pad * 2);
                outline.forEach((v, i) => (i % 2 === 0 ? (i === 0 ? ctx.moveTo(v, outline[i + 1]) : ctx.lineTo(v, outline[i + 1])) : null));
                ctx.closePath();
                ctx.fillStyle = 'rgba(238,241,245,0.92)';
                ctx.fill('evenodd');
              }}
            />
            <Line points={outline} closed stroke="#94a3b8" strokeWidth={1} dash={[4, 4]} listening={false} />
          </KLayer>
          <KLayer x={pad} y={pad}>
            {design.layers.map((l) => {
              const m = measureLayer(l, assets, W, H);
              return (
                <Rect
                  key={l.id}
                  ref={(n) => { if (n) nodes.current.set(l.id, n); else nodes.current.delete(l.id); }}
                  x={l.x * W}
                  y={l.y * H}
                  width={m.width}
                  height={m.height}
                  offsetX={m.width / 2}
                  offsetY={m.height / 2}
                  rotation={l.rotation}
                  fill="rgba(0,0,0,0.001)"
                  stroke={l.id === selectedLayerId ? undefined : 'rgba(59,130,246,0.0)'}
                  draggable={!l.locked}
                  onMouseEnter={(e) => { e.target.getStage()!.container().style.cursor = l.locked ? 'default' : 'move'; (e.target as Konva.Rect).stroke('rgba(59,130,246,.6)'); }}
                  onMouseLeave={(e) => { e.target.getStage()!.container().style.cursor = ''; (e.target as Konva.Rect).stroke(''); }}
                  onMouseDown={() => selectLayer(l.id)}
                  onTap={() => selectLayer(l.id)}
                  onDragStart={() => { beginGesture(); selectLayer(l.id); }}
                  onDragMove={(e) => onDragMove(l, e.target as Konva.Rect)}
                  onDragEnd={() => setGuides({ v: false, h: false })}
                  onTransformStart={(e) => { beginGesture(); gestureStart.current = { layer: l, w: (e.target as Konva.Rect).width() }; }}
                  onTransform={(e) => onTransform(l, e.target as Konva.Rect)}
                  onTransformEnd={() => { gestureStart.current = null; }}
                />
              );
            })}
            {guides.v && <Line points={[W / 2, -pad, W / 2, H + pad]} stroke="#ec4899" strokeWidth={1} listening={false} />}
            {guides.h && <Line points={[-pad, H / 2, W + pad, H / 2]} stroke="#ec4899" strokeWidth={1} listening={false} />}
            <Transformer
              ref={tr}
              keepRatio
              enabledAnchors={['top-left', 'top-right', 'bottom-left', 'bottom-right']}
              rotationSnaps={[0, 45, 90, 135, 180, 225, 270, 315]}
              rotationSnapTolerance={4}
              anchorSize={9}
              anchorCornerRadius={5}
              borderStroke="#3b82f6"
              anchorStroke="#3b82f6"
              flipEnabled={false}
              boundBoxFunc={(oldB, newB) => (newB.width < 8 || newB.height < 6 ? oldB : newB)}
            />
          </KLayer>
        </Stage>
      </div>
    </div>
  );
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
