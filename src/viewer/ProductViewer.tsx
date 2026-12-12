import { ContactShadows, Environment, Lightformer, OrbitControls, useProgress } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Suspense, useEffect, useMemo, useRef, type ComponentType } from 'react';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { activeModel } from '../core/configuration';
import { useConfigurator } from '../core/react';
import type { ModelDefinition } from '../core/types';
import { sceneExtensions } from '../products/sceneExtensions';
import { ProductModel } from './ProductModel';
import { viewerApi, type CaptureView } from './viewerApi';

const DEG = Math.PI / 180;

export function ProductViewer() {
  const product = useConfigurator((s) => s.product);
  const selections = useConfigurator((s) => s.config.selections);
  const model = activeModel(product, selections);
  const Extras = product.sceneExtensionId ? (sceneExtensions[product.sceneExtensionId] as ComponentType<{ model: ModelDefinition }>) : null;

  return (
    <div className="viewer">
      <Canvas
        frameloop="demand"
        shadows
        dpr={[1, 2]}
        camera={{ fov: 32, near: 0.1, far: 100, position: [3, 2, 6] }}
        gl={{ preserveDrawingBuffer: true, antialias: true }}
        onCreated={({ gl }) => { gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1.05; }}
      >
        <color attach="background" args={['#eef1f5']} />
        <hemisphereLight args={['#ffffff', '#b9c2cf', 0.6]} />
        <directionalLight position={[4, 8, 5]} intensity={1.6} castShadow shadow-mapSize={[1024, 1024]} />
        <directionalLight position={[-5, 4, -3]} intensity={0.5} />
        <Environment resolution={128} frames={1} environmentIntensity={1.2}>
          <Lightformer form="rect" intensity={2} position={[0, 5, -5]} scale={[10, 5, 1]} />
          <Lightformer form="rect" intensity={1} position={[5, 2, 2]} scale={[6, 6, 1]} rotation-y={-Math.PI / 2} />
          <Lightformer form="rect" intensity={1} position={[-5, 2, 2]} scale={[6, 6, 1]} rotation-y={Math.PI / 2} />
        </Environment>
        <Suspense fallback={null}>
          <ProductModel key={model.url} model={model} />
          {Extras && <Extras model={model} />}
        </Suspense>
        <ContactShadows position={[0, 0.001, 0]} opacity={0.45} scale={model.dimensions.width * 3} blur={2.2} far={4} resolution={512} frames={1} key={model.url + selections.package + selections.sideWalls + selections.halfWalls} />
        <CameraRig model={model} />
      </Canvas>
      <Loader />
      <div className="viewer-hint">Drag to orbit · scroll to zoom · click a panel to edit it</div>
    </div>
  );
}

function Loader() {
  const { active, progress } = useProgress();
  if (!active) return null;
  return <div className="viewer-loading"><div className="spinner" />Loading 3D model… {progress.toFixed(0)}%</div>;
}

/** Orbit controls + "fly to selected panel" + offscreen snapshots for the PDF. */
function CameraRig({ model }: { model: ModelDefinition }) {
  const controls = useRef<OrbitControlsImpl>(null);
  const { camera, gl, scene, invalidate, size } = useThree();
  const product = useConfigurator((s) => s.product);
  const selectedPanelId = useConfigurator((s) => s.selectedPanelId);
  const target = useMemo(() => new THREE.Vector3(0, model.dimensions.topHeight * 0.45, 0), [model]);
  const radius = useMemo(() => {
    const extent = Math.max(model.dimensions.width * 1.25, model.dimensions.topHeight);
    const fov = (camera as THREE.PerspectiveCamera).fov * DEG;
    const aspect = Math.max(0.6, size.width / Math.max(1, size.height));
    return (extent * 0.74) / Math.tan(fov / 2) / Math.min(1, aspect);
  }, [model, camera, size.width, size.height]);

  const anim = useRef<{ az: number; el: number; r: number } | null>(null);
  const fly = (azDeg: number, elDeg: number, r = radius) => { anim.current = { az: azDeg * DEG, el: elDeg * DEG, r }; invalidate(); };

  // reframe on model change
  useEffect(() => {
    controls.current?.target.copy(target);
    fly(28, 16);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, radius]);

  // fly to the selected panel (not on first mount: start with a 3/4 hero view)
  const firstSelection = useRef(true);
  useEffect(() => {
    if (firstSelection.current) { firstSelection.current = false; return; }
    const cam = product.panels.find((p) => p.id === selectedPanelId)?.camera;
    if (cam) fly(cam.azimuth, cam.elevation);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedPanelId]);

  useFrame((_, dt) => {
    const a = anim.current;
    const c = controls.current;
    if (!a || !c) return;
    const offset = camera.position.clone().sub(c.target);
    const sph = new THREE.Spherical().setFromVector3(offset);
    const goalTheta = a.az; // azimuth around +Y measured from +Z
    let dTheta = goalTheta - sph.theta;
    dTheta = Math.atan2(Math.sin(dTheta), Math.cos(dTheta));
    const goalPhi = Math.PI / 2 - a.el;
    const k = 1 - Math.exp(-dt * 6);
    sph.theta += dTheta * k;
    sph.phi += (goalPhi - sph.phi) * k;
    sph.radius += (a.r - sph.radius) * k;
    camera.position.copy(c.target).add(new THREE.Vector3().setFromSpherical(sph));
    camera.lookAt(c.target);
    c.update();
    if (Math.abs(dTheta) < 0.002 && Math.abs(goalPhi - sph.phi) < 0.002 && Math.abs(a.r - sph.radius) < 0.002) anim.current = null;
    invalidate();
  });

  // imperative snapshot API (used by the PDF generator)
  useEffect(() => {
    viewerApi.current = {
      async capture(views: CaptureView[], width = 1200) {
        window.dispatchEvent(new CustomEvent('configurator:snapshot-mode', { detail: true }));
        const prevSize = gl.getSize(new THREE.Vector2());
        const prevPixelRatio = gl.getPixelRatio();
        const cam = (camera as THREE.PerspectiveCamera).clone();
        const height = Math.round(width * 0.62);
        gl.setPixelRatio(1);
        gl.setSize(width, height, false);
        cam.aspect = width / height;
        const out = [];
        for (const v of views) {
          const r = radius * (cam.aspect < 1.4 ? 1.1 : 0.92);
          const pos = new THREE.Vector3().setFromSpherical(new THREE.Spherical(r, Math.PI / 2 - v.elevation * DEG, v.azimuth * DEG)).add(target);
          cam.position.copy(pos);
          cam.lookAt(target);
          cam.updateProjectionMatrix();
          gl.render(scene, cam);
          out.push({ label: v.label, dataUrl: gl.domElement.toDataURL('image/jpeg', 0.9) });
        }
        gl.setPixelRatio(prevPixelRatio);
        gl.setSize(prevSize.x, prevSize.y, false);
        window.dispatchEvent(new CustomEvent('configurator:snapshot-mode', { detail: false }));
        invalidate();
        return out;
      },
    };
    return () => { viewerApi.current = null; };
  }, [gl, scene, camera, radius, target, invalidate]);

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enableDamping={false}
      enablePan={false}
      minDistance={radius * 0.45}
      maxDistance={radius * 1.8}
      maxPolarAngle={Math.PI / 2 - 0.03}
      target={target}
      onStart={() => { anim.current = null; }}
    />
  );
}
