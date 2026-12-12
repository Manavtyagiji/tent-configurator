import { useGLTF } from '@react-three/drei';
import { useThree, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { panelAtUV, AtlasCompositor } from '../core/render/atlas';
import { imageCache } from '../core/render/imageCache';
import { useConfiguratorStore } from '../core/react';
import type { ModelDefinition } from '../core/types';

interface Props {
  model: ModelDefinition;
}

/**
 * Loads a product GLB and drives the printable material with a live canvas texture.
 * Updates bypass React: we subscribe to the store directly and redraw at most once per frame.
 */
export function ProductModel({ model }: Props) {
  const store = useConfiguratorStore();
  const gltf = useGLTF(model.url);
  const { gl, invalidate } = useThree();

  const { scene, texture, compositor } = useMemo(() => {
    const scene = gltf.scene.clone(true);
    const maxTex = gl.capabilities.maxTextureSize;
    const size = Math.min(model.atlasSize, maxTex, window.innerWidth < 700 ? 1024 : model.atlasSize);
    const compositor = new AtlasCompositor(model, size);
    const texture = new THREE.CanvasTexture(compositor.canvas);
    texture.flipY = false; // glTF UV convention
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
    scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = true;
      const mats = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).map((m) => {
        const c = (m as THREE.MeshStandardMaterial).clone();
        if (c.name === model.atlasMaterial) {
          c.map = texture;
          c.color.set('#ffffff');
          c.vertexColors = false;
          c.roughness = 0.75;
          c.metalness = 0;
          c.envMapIntensity = 0.6;
        }
        return c;
      });
      mesh.material = Array.isArray(mesh.material) ? mats : mats[0];
    });
    return { scene, texture, compositor };
  }, [gltf, model, gl]);

  // ----- live atlas -----
  const highlightRef = useRef(true);
  useEffect(() => {
    let raf = 0;
    const draw = () => {
      raf = 0;
      const s = store.getState();
      compositor.update(s.config.panels, s.config.assets, imageCache.getVersion(), highlightRef.current ? s.selectedPanelId : null);
      texture.needsUpdate = true;
      invalidate();
    };
    const schedule = () => { if (!raf) raf = requestAnimationFrame(draw); };
    draw();
    // snapshots (PDF previews) must not contain the selection outline
    const onSnap = (e: Event) => { highlightRef.current = !(e as CustomEvent<boolean>).detail; draw(); };
    window.addEventListener('configurator:snapshot-mode', onSnap);
    const unsubs = [
      store.subscribe((s, prev) => {
        if (s.config.panels !== prev.config.panels || s.config.assets !== prev.config.assets || s.selectedPanelId !== prev.selectedPanelId) schedule();
      }),
      imageCache.subscribe(schedule),
    ];
    return () => { unsubs.forEach((u) => u()); cancelAnimationFrame(raf); window.removeEventListener('configurator:snapshot-mode', onSnap); };
  }, [compositor, texture, store, invalidate]);

  useEffect(() => () => texture.dispose(), [texture]);

  // ----- frame options (package / finish) -----
  useEffect(() => {
    const apply = () => {
      const sel = store.getState().config.selections;
      scene.traverse((o) => {
        if (model.frameNodes.includes(o.name)) o.visible = sel.package !== 'canopy';
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        const m = mesh.material as THREE.MeshStandardMaterial;
        if (m.name !== model.frameMaterial) return;
        m.userData.originalMap ??= m.map;
        const finish = sel.frameColor;
        m.map = finish === 'silver' ? m.userData.originalMap : null;
        m.color.set(finish === 'black' ? '#202024' : finish === 'white' ? '#f2f2f2' : '#e9edf2');
        // brushed aluminium vs powder coat
        m.metalness = finish === 'silver' ? 0.55 : 0.15;
        m.roughness = finish === 'silver' ? 0.32 : 0.5;
        m.emissive.set(sel.package === 'lightup' ? '#bfe3ff' : '#000000');
        m.emissiveIntensity = sel.package === 'lightup' ? 0.9 : 0;
        m.needsUpdate = true;
      });
      invalidate();
    };
    apply();
    return store.subscribe((s, p) => { if (s.config.selections !== p.config.selections) apply(); });
  }, [scene, model, store, invalidate]);

  // ----- picking: click a panel in 3D to edit it in 2D -----
  const down = useRef<{ x: number; y: number } | null>(null);
  const onPointerDown = (e: ThreeEvent<PointerEvent>) => { down.current = { x: e.clientX, y: e.clientY }; };
  const onPointerUp = (e: ThreeEvent<PointerEvent>) => {
    const d = down.current;
    down.current = null;
    if (!d || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6) return; // it was an orbit drag
    const mat = (e.object as THREE.Mesh).material as THREE.Material;
    if (!e.uv || mat?.name !== model.atlasMaterial) return;
    e.stopPropagation();
    const hit = panelAtUV(model, e.uv.x, e.uv.y);
    if (hit) store.getState().selectPanel(hit.id);
  };

  return <primitive object={scene} scale={model.scale} onPointerDown={onPointerDown} onPointerUp={onPointerUp} />;
}
