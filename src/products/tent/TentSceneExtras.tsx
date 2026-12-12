import { useThree, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { visiblePanels } from '../../core/configuration';
import { paintPanel } from '../../core/render/compositor';
import { imageCache } from '../../core/render/imageCache';
import { useConfigurator, useConfiguratorStore } from '../../core/react';
import type { ModelDefinition, PanelId } from '../../core/types';

/**
 * Tent-specific scene extension: side walls and half walls are not part of the GLB, so they
 * are generated planes with their own canvas textures – still rendered by the shared compositor.
 */
export function TentSceneExtras({ model }: { model: ModelDefinition }) {
  const product = useConfigurator((s) => s.product);
  const selections = useConfigurator((s) => s.config.selections);
  const walls = visiblePanels(product, selections).filter((p) => model.panels[p.id]?.surface === 'standalone');
  return (
    <>
      {walls.map((p) => <WallMesh key={p.id} panelId={p.id} model={model} />)}
    </>
  );
}

function WallMesh({ panelId, model }: { panelId: PanelId; model: ModelDefinition }) {
  const store = useConfiguratorStore();
  const { invalidate } = useThree();
  const mapping = model.panels[panelId];
  const { width, eaveHeight, halfWallHeight } = model.dimensions;
  const isHalf = panelId.startsWith('halfwall');
  const h = isHalf ? halfWallHeight : eaveHeight;
  const side = panelId.split('-')[1];

  const { texture, canvas } = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = Math.round(1024 / mapping.aspect);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return { texture, canvas };
  }, [mapping.aspect]);

  const selectedRef = useRef(false);
  useEffect(() => {
    let raf = 0;
    const draw = () => {
      raf = 0;
      const s = store.getState();
      const ctx = canvas.getContext('2d')!;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      paintPanel(ctx, s.config.panels[panelId], s.config.assets, canvas.width, canvas.height);
      if (s.selectedPanelId === panelId && selectedRef.current !== false) {
        ctx.setLineDash([16, 10]);
        ctx.lineWidth = 6;
        ctx.strokeStyle = 'rgba(255,255,255,.9)';
        ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);
        ctx.setLineDash([]);
      }
      texture.needsUpdate = true;
      invalidate();
    };
    selectedRef.current = true;
    draw();
    const schedule = () => { if (!raf) raf = requestAnimationFrame(draw); };
    const u1 = store.subscribe((s, p) => {
      if (s.config.panels[panelId] !== p.config.panels[panelId] || s.config.assets !== p.config.assets || s.selectedPanelId !== p.selectedPanelId) schedule();
    });
    const u2 = imageCache.subscribe(schedule);
    // snapshot mode toggles highlight off via a DOM event (keeps the viewer API product-agnostic)
    const onSnap = (e: Event) => { selectedRef.current = !(e as CustomEvent<boolean>).detail; draw(); };
    window.addEventListener('configurator:snapshot-mode', onSnap);
    return () => { u1(); u2(); cancelAnimationFrame(raf); window.removeEventListener('configurator:snapshot-mode', onSnap); };
  }, [store, panelId, canvas, texture, invalidate]);

  useEffect(() => () => texture.dispose(), [texture]);

  const inset = width / 2 - 0.012;
  const pos: [number, number, number] = side === 'back' ? [0, h / 2, -inset] : side === 'left' ? [-inset, h / 2, 0] : [inset, h / 2, 0];
  const rotY = side === 'back' ? Math.PI : side === 'left' ? -Math.PI / 2 : Math.PI / 2;

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 6) return;
    e.stopPropagation();
    store.getState().selectPanel(panelId);
  };

  return (
    <mesh position={pos} rotation={[0, rotY, 0]} onClick={onClick} castShadow receiveShadow>
      <planeGeometry args={[width - 0.03, h]} />
      <meshStandardMaterial map={texture} side={THREE.DoubleSide} roughness={0.8} />
    </mesh>
  );
}
