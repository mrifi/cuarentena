// Optimiza los GLB del juego: simplifica, quita tangentes, texturas webp pequeñas y comprime con meshopt.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { simplify, weld, dedup, prune, textureCompress, meshopt, resample } from '@gltf-transform/functions';
import { MeshoptSimplifier, MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'fs';

// uso: node tools/optimize-models.mjs <carpeta GLB originales> [nombre1,nombre2]
const RAW = (process.argv[2] || 'assets-src/glb').replace(/\/?$/, '/'), OUT = new URL('../public/m/', import.meta.url).pathname;
fs.mkdirSync(OUT, { recursive: true });
await MeshoptSimplifier.ready; await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

// nombre -> [triángulos objetivo, tamaño de textura]
const plan = {};
for (const f of fs.readdirSync(RAW)) {
  const n = f.replace('.glb', '');
  if (n.startsWith('anim_')) continue;
  if (['superviviente', 'zcivil', 'zmujer'].includes(n)) plan[n] = [6000, 512];
  else if (n.startsWith('w_')) plan[n] = [700, 256];
  else if (n.startsWith('p_sedan') || n.startsWith('p_pickup') || n.startsWith('p_furgoneta')) plan[n] = [3500, 512];
  else plan[n] = [2500, 512];
}
const only = process.argv[3] ? process.argv[3].split(',') : null;
for (const [n, [tris, tex]] of Object.entries(plan)) {
  if (only && !only.includes(n)) continue;
  const doc = await io.read(RAW + n + '.glb');
  // quitar tangentes (no usamos mapas normales)
  for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) { const t = p.getAttribute('TANGENT'); if (t) { p.setAttribute('TANGENT', null); } }
  for (const mat of doc.getRoot().listMaterials()) { mat.setNormalTexture(null); mat.setMetallicRoughnessTexture(null); mat.setOcclusionTexture(null); mat.setMetallicFactor(0); mat.setRoughnessFactor(1); }
  let cur = 0; for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) cur += p.getIndices() ? p.getIndices().getCount() / 3 : 0;
  await doc.transform(weld());
  if (cur > tris) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: tris / cur, error: 0.02, lockBorder: false }));
  await doc.transform(
    resample(), dedup(), prune(),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [tex, tex], quality: 80 }),
    meshopt({ encoder: MeshoptEncoder, level: 'medium' })
  );
  let after = 0; for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) after += p.getIndices() ? p.getIndices().getCount() / 3 : 0;
  await io.write(OUT + n + '.glb', doc);
  console.log(n.padEnd(16), 'tris', Math.round(cur), '->', Math.round(after), 'bytes', fs.statSync(OUT + n + '.glb').size);
}

// clips de animación sueltos (sin malla): ataque, reposo, muerte + los de cada personaje
const clipSrc = { swing: 'anim_swing', idle: 'anim_idle', death: 'anim_death', walk: 'superviviente', zwalk: 'zcivil', zattack: 'zmujer' };
if (!only || only.includes('anims')) {
  const base = await io.read(RAW + 'anim_idle.glb');
  // documento base: solo nodos y animaciones
  const root = base.getRoot();
  for (const a of root.listAnimations()) a.dispose();
  for (const [key, src] of Object.entries(clipSrc)) {
    const d = await io.read(RAW + src + '.glb');
    const an = d.getRoot().listAnimations()[0];
    const byName = new Map(root.listNodes().map(n => [n.getName(), n]));
    const A = base.createAnimation(key);
    for (const ch of an.listChannels()) {
      const tn = ch.getTargetNode(), path = ch.getTargetPath();
      if (path === 'scale') continue;                         // la escala no hace falta
      if (path === 'translation' && tn.getName() !== 'Hips') continue; // solo la cadera se desplaza
      const dst = byName.get(tn.getName()); if (!dst) continue;
      const s = ch.getSampler();
      const inp = base.createAccessor().setType('SCALAR').setArray(s.getInput().getArray().slice());
      const out = base.createAccessor().setType(s.getOutput().getType()).setArray(s.getOutput().getArray().slice());
      const S = base.createAnimationSampler().setInput(inp).setOutput(out).setInterpolation(s.getInterpolation());
      A.addSampler(S).addChannel(base.createAnimationChannel().setTargetNode(dst).setTargetPath(path).setSampler(S));
    }
  }
  for (const m of root.listMeshes()) m.dispose();
  for (const s of root.listSkins()) s.dispose();
  for (const m of root.listMaterials()) m.dispose();
  for (const t of root.listTextures()) t.dispose();
  for (const n of root.listNodes()) n.setMesh(null).setSkin(null);
  await base.transform(resample(), prune({ keepLeaves: true }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await io.write(OUT + 'anims.glb', base);
  console.log('anims', fs.statSync(OUT + 'anims.glb').size, root.listAnimations().map(a => a.getName() + ':' + a.listChannels().length));
}
