// Pasar partidas entre dispositivos y enlaces: la partida guardada como texto que se copia y se pega.
// Formato: «CQ1z.» + base64 del JSON comprimido con gzip; si el navegador no sabe comprimir, «CQ1.» + base64 del JSON.
// También se acepta el JSON tal cual.
const PZ = 'CQ1z.', P = 'CQ1.';

async function gz(data, pack) {
  const s = new Blob([data]).stream().pipeThrough(pack ? new CompressionStream('gzip') : new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}
function b64(u8) { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s) }
const unb64 = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
const utf8b64 = s => b64(new TextEncoder().encode(s));

export async function packSave(json) {
  if (typeof CompressionStream === 'function') return PZ + b64(await gz(json, true));
  return P + utf8b64(json);
}

export async function unpackSave(txt) {
  const raw = (txt || '').trim();
  if (raw.startsWith('{')) return JSON.parse(raw);
  const t = raw.replace(/\s+/g, '');
  if (t.startsWith(PZ)) {
    if (typeof DecompressionStream !== 'function') throw new Error('Este navegador no puede leer el código comprimido');
    return JSON.parse(new TextDecoder().decode(await gz(unb64(t.slice(PZ.length)), false)));
  }
  if (t.startsWith(P)) return JSON.parse(new TextDecoder().decode(unb64(t.slice(P.length))));
  throw new Error('Eso no parece un código de partida');
}
