import { test, expect } from '@playwright/test';
import { openGame, newGame } from './helpers.js';

const SK = 'cuar3d_save_v1';
const continuar = async (page) => {
  await page.click('#mCont');
  await page.waitForFunction(() => window.__dbg && window.__dbg() && window.__dbg().running, null, { timeout: 60_000 });
};

test('exportar la partida y volver a importarla', async ({ page }) => {
  const errors = await openGame(page);
  page.on('dialog', (d) => d.accept());
  await newGame(page);
  await page.evaluate(() => { __t.at(60, 60); __t.save(); __t.stop(); });
  await page.reload();
  await page.waitForFunction(() => { const l = document.getElementById('load'); return l && l.classList.contains('off'); }, null, { timeout: 120_000 });
  await page.click('#mExp');
  await page.waitForFunction(() => document.getElementById('xTxt').value.startsWith('CQ1'), null, { timeout: 20_000 });
  const code = await page.inputValue('#xTxt');
  // otro navegador: sin partida guardada
  await page.evaluate((k) => localStorage.removeItem(k), SK);
  await page.click('#xBack');
  await expect(page.locator('#mCont')).toBeHidden();
  await page.click('#mImp');
  await page.fill('#xTxt', code);
  await page.click('#xLoad');
  await expect(page.locator('#mCont')).toBeVisible();
  await continuar(page);
  const d = await page.evaluate(() => __dbg());
  expect(Math.floor(d.x)).toBe(60);
  expect(errors).toEqual([]);
});

test('una partida de la versión antigua (mapa 128×128) se convierte al importarla', async ({ page }) => {
  const errors = await openGame(page);
  page.on('dialog', (d) => d.accept());
  await newGame(page);
  await page.evaluate(() => { __t.at(60, 60); __t.give('hacha'); __t.save(); __t.stop(); });
  // se fabrica una partida con el formato viejo: solo la ciudad, v2, coches sin conducir
  const old = await page.evaluate((k) => {
    const s = JSON.parse(localStorage.getItem(k)), MW = 192, OW = 128, H = 128, NK = MW * H;
    const crop = (str) => { let o = ''; for (let y = 0; y < H; y++) o += str.slice(y * MW, y * MW + OW); return o };
    const rk = (key) => (key / MW | 0) * OW + key % MW, inCity = (key) => key < NK && key % MW < OW;
    const cars = s.cars.map(({ x, y, v, c, r, mdl }) => ({ x, y, v, c, r, mdl }));
    const furn = s.furn.filter(([key, f]) => inCity(key) && f.t !== 'coche').map(([key, f]) => [rk(key), f.link !== undefined ? { ...f, link: rk(f.link) } : f]);
    for (const c of cars) { const w = c.v ? 2 : 4, h = c.v ? 4 : 2, k0 = c.y * OW + c.x; for (let yy = c.y; yy < c.y + h; yy++) for (let xx = c.x; xx < c.x + w; xx++) { const kk = yy * OW + xx; furn.push([kk, kk === k0 ? { t: 'coche', it: null, s: 0 } : { t: 'coche', link: k0 }]) } }
    const o = {
      v: 2, mw: OW, ms: crop(s.ms), wm: crop(s.wm), ex: crop(s.ex), furn,
      doors: s.doors.filter(([key]) => inCity(key)).map(([key, d]) => { const { hz, ...rest } = d; return [rk(key), rest] }),
      piles: s.piles.filter(([key]) => inCity(key)).map(([key, a]) => [rk(key), a]), houses: s.houses.filter((h) => h.x0 < OW), cars,
      corpses: [], decals: s.decals, fires: [], gmin: s.gmin + 1440 * 3, lastDay: 4, powerOff: s.powerOff, waterOff: s.waterOff, den: s.den, lm: s.lm, ev: {},
      z: s.z.filter((z) => z[0] < OW).map((z) => z.slice(0, 5)), p: (({ st, ...p }) => p)(s.p),
    };
    localStorage.removeItem(k);
    return JSON.stringify(o);
  }, SK);
  await page.reload();
  await page.waitForFunction(() => { const l = document.getElementById('load'); return l && l.classList.contains('off'); }, null, { timeout: 120_000 });
  await page.click('#mImp');
  await page.fill('#xTxt', old);
  await page.click('#xLoad');
  await expect(page.locator('#mCont')).toContainText('Día 4');
  await continuar(page);
  const d = await page.evaluate(() => __dbg());
  expect(Math.floor(d.x)).toBe(60);
  expect(d.inv.join(',')).toContain('hacha');
  // el campo y el refugio nuevos están ahí, con su planta de arriba
  expect(await page.evaluate(() => __t.up())).toMatchObject({ up: true, stair: true, bed: true });
  // y los coches de antes se pueden conducir
  const c = await page.evaluate(() => __t.car());
  expect(c.i).toBeGreaterThanOrEqual(0);
  expect(errors).toEqual([]);
});
