#!/usr/bin/env node
/**
 * Offline model analysis: derives printable panel definitions from a tent GLB.
 *
 * For every UV island of the printable fabric material we compute
 *  - which physical side it belongs to (front/back/left/right) and its type (roof/valance)
 *  - an affine transform  panel-space (unit square, upright as seen from outside) -> UV space
 *  - the panel outline (triangle for roof panels, rectangle for valances)
 *  - the aspect ratio of the panel in texture space (so 2D artwork is not distorted in 3D)
 *
 * Output is plain JSON consumed by the product definition. Re-run whenever a model changes:
 *   node scripts/extract-panels.mjs public/models/tent_5_5.glb [...more] > src/products/tent/panels.generated.json
 */
import { readDoc, readPrimitive } from './gltf-utils.mjs';

const SIDES = { front: [0, 0, 1], back: [0, 0, -1], left: [-1, 0, 0], right: [1, 0, 0] };

function islands(pos, uv, idx) {
  const parent = pos.map((_, i) => i);
  const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const seen = new Map();
  uv.forEach((u, i) => {
    const k = `${Math.round(u[0] * 4000)},${Math.round(u[1] * 4000)}`;
    if (seen.has(k)) parent[find(i)] = find(seen.get(k)); else seen.set(k, i);
  });
  for (let t = 0; t < idx.length; t += 3) {
    parent[find(idx[t + 1])] = find(idx[t]);
    parent[find(idx[t + 2])] = find(idx[t]);
  }
  const groups = new Map();
  pos.forEach((_, i) => { const r = find(i); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(i); });
  return [...groups.values()];
}

/** Solve least squares y = [a b 1]·w for w (3 unknowns) via normal equations. */
function fit(rows, ys) {
  const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], B = [0, 0, 0];
  rows.forEach((r, k) => { for (let i = 0; i < 3; i++) { B[i] += r[i] * ys[k]; for (let j = 0; j < 3; j++) A[i][j] += r[i] * r[j]; } });
  // Gaussian elimination
  for (let i = 0; i < 3; i++) {
    let p = i; for (let r = i + 1; r < 3; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r;
    [A[i], A[p]] = [A[p], A[i]]; [B[i], B[p]] = [B[p], B[i]];
    for (let r = 0; r < 3; r++) if (r !== i) { const f = A[r][i] / A[i][i]; for (let c = i; c < 3; c++) A[r][c] -= f * A[i][c]; B[r] -= f * B[i]; }
  }
  return B.map((b, i) => b / A[i][i]);
}

const r4 = (x) => Math.round(x * 1e4) / 1e4;

async function analyse(file) {
  const doc = await readDoc(file);
  const { pos, uv, idx } = readPrimitive(doc, 'fabric', 'fabric_Mat');
  const yTop = Math.max(...pos.map((p) => p[1]));
  const footprint = Math.max(...pos.map((p) => Math.abs(p[0]))) * 2;
  const panels = [];
  for (const vs of islands(pos, uv, idx)) {
    const c = [0, 1, 2].map((k) => vs.reduce((s, v) => s + pos[v][k], 0) / vs.length);
    const side = Math.abs(c[0]) > Math.abs(c[2]) ? (c[0] > 0 ? 'right' : 'left') : c[2] > 0 ? 'front' : 'back';
    const n = SIDES[side];
    const right = [n[2], 0, -n[0]]; // up x n : "right" as seen by a viewer outside looking at the panel
    const maxY = Math.max(...vs.map((v) => pos[v][1]));
    const type = yTop - maxY < 0.02 ? 'roof' : 'valance';
    const s = vs.map((v) => pos[v][0] * right[0] + pos[v][2] * right[2]);
    const t = vs.map((v) => (type === 'roof' ? pos[v][0] * n[0] + pos[v][2] * n[2] : -pos[v][1]));
    const [s0, s1, t0, t1] = [Math.min(...s), Math.max(...s), Math.min(...t), Math.max(...t)];
    const ab = vs.map((_, k) => [(s[k] - s0) / (s1 - s0), (t[k] - t0) / (t1 - t0), 1]);
    const mu = fit(ab, vs.map((v) => uv[v][0]));
    const mv = fit(ab, vs.map((v) => uv[v][1]));
    let err = 0;
    ab.forEach((r, k) => { err = Math.max(err, Math.hypot(r[0] * mu[0] + r[1] * mu[1] + mu[2] - uv[vs[k]][0], r[0] * mv[0] + r[1] * mv[1] + mv[2] - uv[vs[k]][1])); });
    // texture-space size of the unit panel axes -> aspect ratio that keeps artwork undistorted
    const wUV = Math.hypot(mu[0], mv[0]), hUV = Math.hypot(mu[1], mv[1]);
    // apex position for roof triangles (the vertex nearest to the centre)
    let outline = [[0, 0], [1, 0], [1, 1], [0, 1]];
    if (type === 'roof') {
      const apexK = t.indexOf(t0);
      outline = [[r4(ab[apexK][0]), 0], [1, 1], [0, 1]];
    }
    panels.push({
      id: `${type}-${side}`, side, type,
      uvTransform: [mu.map(r4), mv.map(r4)], // u = a*m00 + b*m01 + m02 ; v = a*m10 + b*m11 + m12
      outline,
      aspect: r4(wUV / hUV),
      fitError: r4(err),
    });
  }
  const order = ['roof-front', 'roof-right', 'roof-back', 'roof-left', 'valance-front', 'valance-right', 'valance-back', 'valance-left'];
  panels.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  const eaveY = Math.min(...pos.map((p) => p[1]));
  return { footprint: r4(footprint), eaveHeight: r4(eaveY), topHeight: r4(yTop), panels };
}

const out = {};
for (const f of process.argv.slice(2)) out[f.split('/').pop().replace('.glb', '')] = await analyse(f);
process.stdout.write(JSON.stringify(out, null, 1) + '\n');
