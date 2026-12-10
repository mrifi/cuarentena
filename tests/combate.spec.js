import { test, expect } from '@playwright/test';
import { openGame, newGame } from './helpers.js';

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
