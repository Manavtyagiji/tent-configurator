// Shared helpers for offline model analysis scripts (Node only).
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';

export async function readDoc(path) {
  await MeshoptDecoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  return io.read(path);
}

/** Returns world-space positions, uvs and triangle indices for the primitive using `materialName` on node `nodeName`. */
export function readPrimitive(doc, nodeName, materialName) {
  const node = doc.getRoot().listNodes().find((n) => n.getName() === nodeName);
  if (!node) throw new Error(`node ${nodeName} not found`);
  const m = node.getWorldMatrix();
  const prim = node.getMesh().listPrimitives().find((p) => p.getMaterial()?.getName() === materialName);
  if (!prim) throw new Error(`primitive with ${materialName} not found`);
  const P = prim.getAttribute('POSITION'), T = prim.getAttribute('TEXCOORD_0'), I = prim.getIndices();
  const pos = [], uv = [], idx = [];
  const e = [0, 0, 0], t = [0, 0];
  for (let i = 0; i < P.getCount(); i++) {
    P.getElement(i, e);
    pos.push([
      m[0] * e[0] + m[4] * e[1] + m[8] * e[2] + m[12],
      m[1] * e[0] + m[5] * e[1] + m[9] * e[2] + m[13],
      m[2] * e[0] + m[6] * e[1] + m[10] * e[2] + m[14],
    ]);
    T.getElement(i, t); uv.push([t[0], t[1]]);
  }
  for (let i = 0; i < I.getCount(); i++) idx.push(I.getScalar(i));
  return { pos, uv, idx };
}
