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

test('en el móvil: pedal de gas y joystick para girar', async ({ page }) => {
  const errors = await openGame(page);
  await newGame(page);
  await page.evaluate(() => { __t.noon(); __t.clear(); });
  const c = await page.evaluate(() => __t.car(true));
  await page.evaluate((c) => __t.at(Math.floor(c.cx), Math.floor(c.cy + 2.4)), c);
  await page.evaluate((i) => __t.carIn(i), c.i);
  await expect(page.locator('#pGas')).toBeVisible();
  await expect(page.locator('#bAtk')).toBeHidden();
  const s0 = await page.evaluate(() => __t.carSt());
  // gas: arranca recto; luego joystick a la derecha: gira a la derecha del conductor (el ángulo del modelo baja)
  await page.evaluate(() => { __t.ped(1, 0); __t.joy(.45, 0); });
  // espera a que haya girado y avanzado (con pocos fotogramas por segundo cada paso de física es grande)
  await page.waitForFunction((s0) => { const s = __t.carSt(); return Math.abs(s.ry - s0.ry) > .12 && Math.hypot(s.cx - s0.cx, s.cy - s0.cy) > .3; }, s0, { timeout: 60_000 }).catch(async (e) => { console.log('coche', JSON.stringify(await page.evaluate(() => { const s = __t.carSt(); return { spd: s.spd, ry: s.ry, cx: s.cx, cy: s.cy, fuel: s.fuel }; }))); throw e; });
  await page.evaluate(() => { __t.ped(0, 0); __t.joy(0, 0); });
  const s1 = await page.evaluate(() => __t.carSt());
  expect(s1.ry).toBeLessThan(s0.ry);
  expect(Math.hypot(s1.cx - s0.cx, s1.cy - s0.cy)).toBeGreaterThan(.3);
  // freno/atrás
  await page.evaluate(() => __t.ped(0, 1));
  await page.waitForFunction(() => __t.carSt().spd < -.3, null, { timeout: 60_000 });
  await page.evaluate(() => __t.ped(0, 0));
  expect(errors).toEqual([]);
});
