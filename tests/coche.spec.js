import { test, expect } from '@playwright/test';
import { openGame, newGame } from './helpers.js';

test('subir a un coche, conducir y bajar', async ({ page }) => {
  const errors = await openGame(page);
  await newGame(page);
  await page.evaluate(() => { __t.noon(); __t.clear(); });
  const c = await page.evaluate(() => __t.car());
  await page.evaluate((c) => __t.at(Math.floor(c.cx), Math.floor(c.cy + 2.4)), c);
  expect(await page.evaluate((i) => __t.carIn(i), c.i)).toBe(c.i);
  const s0 = await page.evaluate(() => __t.carSt());
  await page.evaluate(() => __t.keys('w', true));
  await page.waitForFunction(() => Math.abs(__t.carSt().spd) > 2, null, { timeout: 20000 });
  await page.evaluate(() => __t.keys('w', false));
  const s1 = await page.evaluate(() => __t.carSt());
  expect(Math.hypot(s1.cx - s0.cx, s1.cy - s0.cy)).toBeGreaterThan(.3);
  expect(s1.fuel).toBeLessThan(s0.fuel);
  // frena y baja
  await page.waitForFunction(() => Math.abs(__t.carSt().spd) < 1, null, { timeout: 20000 });
  expect(await page.evaluate(() => __t.carOut())).toBe(null);
  const d = await page.evaluate(() => __dbg());
  expect(d.car).toBe(null);
  expect(errors).toEqual([]);
});

test('con el joystick el coche gira hacia donde apuntas', async ({ page }) => {
  const errors = await openGame(page);
  await newGame(page);
  await page.evaluate(() => { __t.noon(); __t.clear(); });
  const c = await page.evaluate(() => __t.car());
  await page.evaluate((c) => __t.at(Math.floor(c.cx), Math.floor(c.cy + 2.4)), c);
  await page.evaluate((i) => __t.carIn(i), c.i);
  // dirección del joystick en el mapa: (jx+jy, jy-jx)/√2
  const fwd = (s) => { const sg = [-1, 1, 1][s.mdl]; return [Math.cos(s.ry) * sg, -Math.sin(s.ry) * sg]; };
  const s0 = await page.evaluate(() => __t.carSt());
  const f0 = fwd(s0);
  // apunta a 60º a un lado del morro, en pantalla
  const want = [f0[0] * .5 - f0[1] * .866, f0[1] * .5 + f0[0] * .866];
  const jx = (want[0] - want[1]) * .7071, jy = (want[0] + want[1]) * .7071;
  await page.evaluate(([x, y]) => __t.joy(x, y), [jx, jy]);
  await page.waitForTimeout(4000);
  await page.evaluate(() => __t.joy(0, 0));
  const f1 = fwd(await page.evaluate(() => __t.carSt()));
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
  expect(dot(f1, want)).toBeGreaterThan(dot(f0, want));
  expect(errors).toEqual([]);
});
