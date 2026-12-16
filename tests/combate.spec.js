import { test, expect } from '@playwright/test';
import { openGame, newGame, waitAct } from './helpers.js';

test('empujar aparta y aturde al zombi de delante', async ({ page }) => {
  const errors = await openGame(page);
  await newGame(page);
  await page.evaluate(() => { __t.noon(); __t.clear(); __t.tp(); __t.face(1, 0); });
  await page.evaluate(() => { const d = __dbg(); __t.zat(d.x + .9, d.y); __t.shove(); });
  const z = (await page.evaluate(() => __t.zstat()))[0];
  expect(z.d).toBeGreaterThan(1.3);
  expect(z.stun + z.down).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test.describe('PC', () => {
  test.use({ hasTouch: false });
  test('con el clic derecho pulsado, el izquierdo golpea', async ({ page }) => {
    const errors = await openGame(page);
    await newGame(page);
    await page.evaluate(() => { __t.noon(); __t.clear(); __t.tp(); });
    await page.evaluate(() => { const d = __dbg(); __t.zat(d.x + 1, d.y); });
    const hp0 = (await page.evaluate(() => __t.zstat()))[0].hp;
    await page.mouse.move(600, 200);
    await page.mouse.down({ button: 'right' });
    for (let i = 0; i < 3; i++) { await page.mouse.down({ button: 'left' }); await page.waitForTimeout(60); await page.mouse.up({ button: 'left' }); await page.waitForTimeout(900); }
    await page.mouse.up({ button: 'right' });
    const z = await page.evaluate(() => __t.zstat());
    expect(!z.length || z[0].hp < hp0).toBe(true);
    expect(errors).toEqual([]);
  });
});

test('un golpe alcanza a dos zombis a la vez', async ({ page }) => {
  const errors = await openGame(page);
  await newGame(page);
  await page.evaluate(() => { __t.noon(); __t.clear(); __t.tp(); __t.face(1, 0); const d = __dbg(); __t.zat(d.x + .95, d.y - .3); __t.zat(d.x + .95, d.y + .3); });
  const hp0 = (await page.evaluate(() => __t.zstat())).map((z) => z.hp);
  await page.evaluate(() => __t.atk());
  const z = await page.evaluate(() => __t.zstat());
  expect(z.length === 2 ? z.every((q, i) => q.hp < hp0[i]) : true).toBe(true);
  expect(errors).toEqual([]);
});

test('empujar a un zombi caído lo pisotea, y si no muere se levanta', async ({ page }) => {
  const errors = await openGame(page);
  await newGame(page);
  await page.evaluate(() => { __t.noon(); __t.clear(); __t.tp(); __t.face(1, 0); const d = __dbg(); __t.zat(d.x + .8, d.y); __t.knock(3); });
  const hp0 = (await page.evaluate(() => __t.zstat()))[0].hp;
  await page.evaluate(() => __t.shove());
  await page.waitForFunction((h) => { const z = __t.zstat(); return !z.length || z[0].hp < h; }, hp0, { timeout: 30_000 });
  // otro zombi: tras caer, pasa por la fase de levantarse
  await page.evaluate(() => { __t.clear(); const d = __dbg(); __t.zat(d.x + 3, d.y); __t.knock(.4); });
  await page.waitForFunction(() => { const z = __t.zstat()[0]; return z && z.rise > 0; }, null, { timeout: 30_000 });
  expect(errors).toEqual([]);
});

test('andar agachado no tuerce la cabeza', async ({ page }) => {
  const errors = await openGame(page);
  await newGame(page);
  await page.evaluate(() => { __t.noon(); __t.clear(); __t.tp(); __t.sneak(true); __t.joy(1, 0); });
  for (let i = 0; i < 8; i++) {
    await page.waitForTimeout(700);
    const h = await page.evaluate(() => __t.head());
    expect(h.up).toBeGreaterThan(.25);
    expect(h.y).toBeGreaterThan(.6);
  }
  await page.evaluate(() => __t.joy(0, 0));
  expect(errors).toEqual([]);
});

test('contorno amarillo en el zombi al que vas a golpear', async ({ page }) => {
  const errors = await openGame(page);
  await newGame(page);
  await page.evaluate(() => { __t.noon(); __t.clear(); __t.tp(); __t.face(1, 0); const d = __dbg(); __t.zat(d.x + 1.5, d.y); });
  await page.waitForFunction(() => __t.hl().z, null, { timeout: 30_000 });
  await page.evaluate(() => __t.tpT('nevera'));
  await page.waitForFunction(() => (__t.hl().key || '')[0] === 'f', null, { timeout: 30_000 });
  expect(errors).toEqual([]);
});

test('romper una ventana y colarse por ella', async ({ page }) => {
  const errors = await openGame(page);
  await newGame(page);
  await page.evaluate(() => { __t.noon(); __t.clear(); __t.at(173, 53); __t.face(-1, 0); __t.act(); });
  await waitAct(page);
  expect(await page.evaluate(() => __t.tile(172, 53))).toBe(8);
  await page.evaluate(() => __t.joy(-.707, -.707));
  await page.waitForFunction(() => __dbg().vlt, null, { timeout: 60_000 });
  await page.evaluate(() => __t.joy(0, 0));
  await page.waitForFunction(() => !__dbg().vlt, null, { timeout: 60_000 });
  expect((await page.evaluate(() => __dbg())).x).toBeLessThan(172);
  expect(errors).toEqual([]);
});

test('al talar se ve el hacha en la mano', async ({ page }) => {
  const errors = await openGame(page);
  await newGame(page);
  await page.evaluate(() => { __t.noon(); __t.clear(); __t.give('hacha'); __t.at(163, 51); __t.face(0, -1); });
  await page.waitForFunction(() => __t.ctx(9).includes('Talar'), null, { timeout: 30_000, polling: 300 });
  const c = await page.evaluate(() => __t.ctx(9));
  await page.evaluate((i) => __t.ctx(i), c.indexOf('Talar'));
  await page.waitForFunction(() => __dbg().tool === 'hacha', null, { timeout: 30_000 });
  expect((await page.evaluate(() => __dbg())).act).toBe('Talando');
  expect(errors).toEqual([]);
});
