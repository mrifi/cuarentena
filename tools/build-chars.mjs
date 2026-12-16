// Monta los personajes del juego (superviviente y zombis) a partir de los GLB de Meshy:
// malla simplificada + textura webp + sus animaciones, reorientadas (retarget) al esqueleto de cada personaje.
//
// uso: node tools/build-chars.mjs <carpeta Meshy>
//   <carpeta>/superviviente.glb, zcivil.glb, zmujer.glb   personajes riggeados (esqueleto Mixamo)
//   <carpeta>/anim/<clip>.glb                               clips animados sobre el superviviente
//   <carpeta>/zanim/<clip>.glb                              clips animados sobre el zombi civil
// Necesita: npm i --no-save @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer sharp
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { simplify, weld, dedup, prune, textureCompress, meshopt, resample } from '@gltf-transform/functions';
import { MeshoptSimplifier, MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
import * as THREE from 'three';
import fs from 'fs';

const RAW = (process.argv[2] || 'assets-src/meshy').replace(/\/?$/, '/'), OUT = new URL('../public/m/', import.meta.url).pathname;
await MeshoptSimplifier.ready; await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const FPS = 30;

// clips: origen, recorte [desde, hasta] en segundos, y qué desplazamiento de la cadera se quita
//  inplace: quita X/Z (el juego mueve al personaje)   rise: además quita la subida lineal (escaleras)
const CLIPS = {
  idle: { src: 'anim/idle', cut: [0, 4] },
  walk: { src: 'anim/walk', cut: null, inplace: 1 },
  run: { src: 'anim/run', inplace: 1 },
  back: { src: 'anim/back', inplace: 1 },
  crouch: { src: 'anim/crouch', inplace: 1 },
  swing: { src: 'anim/swing', inplace: 1 },
  chop: { src: 'anim/chop', inplace: 1 },
  kick: { src: 'anim/kick', inplace: 1 },
  push: { src: 'anim/push', inplace: 1 },
  stomp: { src: 'anim/stomp', inplace: 1 },
  climb: { src: 'anim/climb', inplace: 1, flat: 1 },
  window: { src: 'anim/window', inplace: 1 },
  death: { src: 'anim/death', inplace: 1 },
  hit: { src: 'anim/hit', inplace: 1 },
  rise: { src: 'anim/rise', inplace: 1 },
  knock: { src: 'anim/knock', inplace: 1 },
  zwalk: { src: 'zanim/zwalk', inplace: 1 },
  zattack: { src: 'zanim/zattack', inplace: 1 },
};
// recortes (se ajustan a ojo mirando los fotogramas)
const CUT = JSON.parse(fs.existsSync(RAW + 'cuts.json') ? fs.readFileSync(RAW + 'cuts.json', 'utf8') : '{}');
const CHARS = {
  superviviente: { tris: 6000, clips: ['idle', 'walk', 'run', 'back', 'crouch', 'swing', 'chop', 'kick', 'push', 'stomp', 'climb', 'window', 'death', 'hit'] },
  zcivil: { tris: 6000, clips: ['idle', 'zwalk', 'zattack', 'death', 'rise', 'hit', 'climb'] },
  zmujer: { tris: 6000, clips: ['idle', 'zwalk', 'zattack', 'death', 'rise', 'hit', 'climb'] },
};
const only = process.argv[3] ? process.argv[3].split(',') : null;

const bn = n => n.replace(/^mixamorig:/, '');
// esqueleto: nombre -> {parent, t, r} en reposo
function skeleton(doc) {
  const S = new Map();
  const walk = (node, parent) => {
    const name = bn(node.getName());
    S.set(name, { name, parent, t: new THREE.Vector3(...node.getTranslation()), r: new THREE.Quaternion(...node.getRotation()), node });
    for (const c of node.listChildren()) walk(c, name);
  };
  for (const n of doc.getRoot().listScenes()[0].listChildren()) walk(n, null);
  return S;
}
function worldRest(S) {
  const W = new Map();
  const get = n => { if (W.has(n)) return W.get(n); const b = S.get(n); const q = b.parent ? get(b.parent).clone().multiply(b.r) : b.r.clone(); W.set(n, q); return q; };
  for (const n of S.keys()) get(n);
  return W;
}
// muestrea un canal en el instante t
function sample(ch, t) {
  const s = ch.getSampler(), inp = s.getInput().getArray(), out = s.getOutput().getArray(), n = s.getOutput().getElementSize();
  let i = 0; while (i < inp.length - 1 && inp[i + 1] < t) i++;
  const t0 = inp[i], t1 = inp[Math.min(i + 1, inp.length - 1)], u = t1 > t0 ? Math.min(1, Math.max(0, (t - t0) / (t1 - t0))) : 0;
  const a = Array.from(out.slice(i * n, i * n + n)), b = Array.from(out.slice(Math.min(i + 1, inp.length - 1) * n, Math.min(i + 1, inp.length - 1) * n + n));
  if (n === 4) return new THREE.Quaternion(...a).slerp(new THREE.Quaternion(...b), u);
  return new THREE.Vector3(...a).lerp(new THREE.Vector3(...b), u);
}

const srcCache = {};
async function loadSrc(name) {
  if (srcCache[name]) return srcCache[name];
  const doc = await io.read(RAW + name + '.glb');
  const S = skeleton(doc), an = doc.getRoot().listAnimations()[0];
  const rot = new Map(), pos = new Map();
  let dur = 0;
  for (const ch of an.listChannels()) {
    const n = bn(ch.getTargetNode().getName()), p = ch.getTargetPath(), inp = ch.getSampler().getInput().getArray();
    dur = Math.max(dur, inp[inp.length - 1]);
    if (p === 'rotation') rot.set(n, ch); else if (p === 'translation') pos.set(n, ch);
  }
  return (srcCache[name] = { S, W: worldRest(S), rot, pos, dur });
}

// reorienta un clip del esqueleto de origen al de destino copiando el giro en el mundo de cada hueso respecto a su reposo
function retarget(src, T, TW, spec, cut) {
  // cut: [desde, hasta] o varios tramos [[a,b],[c,d]] que se encadenan (para quitar pausas)
  const segs = !cut ? [[0, src.dur]] : Array.isArray(cut[0]) ? cut : [cut];
  const total = segs.reduce((a, [x, y]) => a + y - x, 0), c0 = segs[0][0], c1 = segs[segs.length - 1][1];
  const at = u => { let r = u; for (const [x, y] of segs) { if (r <= y - x + 1e-6) return x + r; r -= y - x } return c1 };
  const n = Math.max(2, Math.round(total * FPS) + 1), times = new Float32Array(n);
  const names = [...T.keys()].filter(k => T.get(k).parent !== null || k === 'Hips');
  const rq = new Map(names.map(k => [k, new Float32Array(n * 4)])), hp = new Float32Array(n * 3);
  const sh = src.S.get('Hips').t, th = T.get('Hips').t, k = th.y / sh.y;
  const hips0 = sample(src.pos.get('Hips'), c0), hips1 = sample(src.pos.get('Hips'), c1);
  for (let f = 0; f < n; f++) {
    const u = total * f / (n - 1), t = at(u); times[f] = u;
    // giros en el mundo del origen
    const SW = new Map();
    const sw = name => { if (SW.has(name)) return SW.get(name); const b = src.S.get(name); const ch = src.rot.get(name); const l = ch ? sample(ch, t) : b.r.clone(); const q = b.parent ? sw(b.parent).clone().multiply(l) : l; SW.set(name, q); return q; };
    const TWt = new Map();
    const tw = name => {
      if (TWt.has(name)) return TWt.get(name);
      const b = T.get(name); let q;
      if (src.S.has(name) && b.parent !== null) { const d = sw(name).clone().multiply(src.W.get(name).clone().invert()); q = d.multiply(TW.get(name)) }
      else q = b.parent ? tw(b.parent).clone().multiply(b.r) : b.r.clone();
      TWt.set(name, q); return q;
    };
    for (const name of names) {
      const b = T.get(name), w = tw(name), pw = b.parent ? tw(b.parent) : new THREE.Quaternion();
      const l = pw.clone().invert().multiply(w).normalize();
      rq.get(name).set([l.x, l.y, l.z, l.w], f * 4);
    }
    const p = sample(src.pos.get('Hips'), t);
    let x = th.x + (p.x - sh.x) * k, y = th.y + (p.y - sh.y) * k, z = th.z + (p.z - sh.z) * k;
    if (spec.inplace) { x = th.x; z = th.z }
    if (spec.flat) y -= (hips1.y - hips0.y) * k * (f / (n - 1)) + (hips0.y - sh.y) * k;
    hp.set([x, y, z], f * 3);
  }
  return { times, rq, hp };
}

for (const [name, C] of Object.entries(CHARS)) {
  if (only && !only.includes(name)) continue;
  const doc = await io.read(RAW + name + '.glb');
  const root = doc.getRoot();
  for (const nd of root.listNodes()) nd.setName(bn(nd.getName()));
  for (const a of root.listAnimations()) a.dispose();
  // malla: sin tangentes ni mapas que no usamos, simplificada
  for (const m of root.listMeshes()) for (const p of m.listPrimitives()) p.setAttribute('TANGENT', null);
  for (const mat of root.listMaterials()) { mat.setNormalTexture(null); mat.setMetallicRoughnessTexture(null); mat.setOcclusionTexture(null); mat.setMetallicFactor(0); mat.setRoughnessFactor(1); }
  let cur = 0; for (const m of root.listMeshes()) for (const p of m.listPrimitives()) cur += p.getIndices().getCount() / 3;
  await doc.transform(weld());
  if (cur > C.tris) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: C.tris / cur, error: 0.01, lockBorder: false }));
  // animaciones
  const T = skeleton(doc), TW = worldRest(T);
  const byName = new Map(root.listNodes().map(n => [n.getName(), n]));
  for (const clip of C.clips) {
    const spec = CLIPS[clip], src = await loadSrc(spec.src);
    const { times, rq, hp } = retarget(src, T, TW, spec, CUT[clip] || spec.cut);
    const A = doc.createAnimation(clip), buf = root.listBuffers()[0];
    const inp = doc.createAccessor().setType('SCALAR').setArray(times).setBuffer(buf);
    const add = (node, path, arr, type) => {
      const out = doc.createAccessor().setType(type).setArray(arr).setBuffer(buf);
      const s = doc.createAnimationSampler().setInput(inp).setOutput(out).setInterpolation('LINEAR');
      A.addSampler(s).addChannel(doc.createAnimationChannel().setTargetNode(node).setTargetPath(path).setSampler(s));
    };
    for (const [bname, arr] of rq) { const nd = byName.get(bname); if (nd) add(nd, 'rotation', arr, 'VEC4') }
    add(byName.get('Hips'), 'translation', hp, 'VEC3');
  }
  await doc.transform(
    resample({ tolerance: 2e-4 }), dedup(), prune(),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512], quality: 82 }),
    meshopt({ encoder: MeshoptEncoder, level: 'medium' })
  );
  let after = 0; for (const m of root.listMeshes()) for (const p of m.listPrimitives()) after += p.getIndices().getCount() / 3;
  await io.write(OUT + name + '.glb', doc);
  console.log(name.padEnd(14), 'tris', Math.round(cur), '->', Math.round(after), 'bytes', fs.statSync(OUT + name + '.glb').size, root.listAnimations().map(a => a.getName()).join(','));
}
