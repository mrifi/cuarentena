// Árboles y arbustos 3D (Meshy): simplifica, deja la base en y=0 con altura 1 y textura webp pequeña.
// uso: node tools/build-trees.mjs <carpeta con t_pino.glb, t_roble.glb, ...>
// Necesita: npm i --no-save @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer sharp
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { simplify, weld, dedup, prune, textureCompress, meshopt, flatten } from '@gltf-transform/functions';
import { MeshoptSimplifier, MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'fs';

const RAW = (process.argv[2] || 'assets-src/trees').replace(/\/?$/, '/'), OUT = new URL('../public/m/', import.meta.url).pathname;
await MeshoptSimplifier.ready; await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
// triángulos objetivo: en un bosque denso se ven cientos a la vez
const PLAN = { t_pino: 380, t_roble: 340, t_abedul: 300, t_arce: 340, t_arbusto: 140 };

for (const [n, tris] of Object.entries(PLAN)) {
  if (!fs.existsSync(RAW + n + '.glb')) { console.log('falta', n); continue }
  const doc = await io.read(RAW + n + '.glb'), root = doc.getRoot();
  for (const mat of root.listMaterials()) { mat.setNormalTexture(null); mat.setMetallicRoughnessTexture(null); mat.setOcclusionTexture(null); mat.setMetallicFactor(0); mat.setRoughnessFactor(1) }
  await doc.transform(flatten(), weld());
  let cur = 0; for (const m of root.listMeshes()) for (const p of m.listPrimitives()) cur += p.getIndices().getCount() / 3;
  if (cur > tris) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: tris / cur, error: 0.03, lockBorder: false }));
  // base en y=0 y altura 1, centrado en x/z (el juego escala por especie)
  let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
  for (const m of root.listMeshes()) for (const p of m.listPrimitives()) { const a = p.getAttribute('POSITION'), v = []; for (let i = 0; i < a.getCount(); i++) { a.getElement(i, v); for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], v[k]); mx[k] = Math.max(mx[k], v[k]) } } }
  const h = mx[1] - mn[1], cx = (mn[0] + mx[0]) / 2, cz = (mn[2] + mx[2]) / 2;
  for (const node of root.listNodes()) { node.setTranslation([0, 0, 0]).setRotation([0, 0, 0, 1]).setScale([1, 1, 1]) }
  for (const m of root.listMeshes()) for (const p of m.listPrimitives()) { const a = p.getAttribute('POSITION'), v = []; for (let i = 0; i < a.getCount(); i++) { a.getElement(i, v); a.setElement(i, [(v[0] - cx) / h, (v[1] - mn[1]) / h, (v[2] - cz) / h]) } }
  await doc.transform(dedup(), prune(),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512], quality: 80 }),
    meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  let after = 0; for (const m of root.listMeshes()) for (const p of m.listPrimitives()) after += p.getIndices().getCount() / 3;
  await io.write(OUT + n + '.glb', doc);
  console.log(n.padEnd(10), 'tris', Math.round(cur), '->', Math.round(after), 'ancho/alto', ((mx[0] - mn[0]) / h).toFixed(2), ((mx[2] - mn[2]) / h).toFixed(2), 'bytes', fs.statSync(OUT + n + '.glb').size);
}
