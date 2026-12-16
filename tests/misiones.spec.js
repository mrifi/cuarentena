import { test, expect } from '@playwright/test';
import { openGame, newGame } from './helpers.js';

test('la guía avanza con lo que haces y da recompensas', async ({ page }) => {
  const errors = await openGame(page);
  await newGame(page);
  await expect(page.locator('#qp')).toBeVisible();
  expect(await page.evaluate(() => __t.q().id)).toBe('mover');
  await page.evaluate(() => { __t.noon(); __t.clear(); __t.tp(); __t.joy(1, 0); });
  // si se atasca contra algo, cambia de dirección
  for (const [jx, jy] of [[0, 1], [-1, 0], [0, -1], [1, 0], [0, 1]]) {
    if (await page.waitForFunction(() => __t.q().id !== 'mover', null, { timeout: 25_000 }).then(() => true, () => false)) break;
    await page.evaluate(([x, y]) => __t.joy(x, y), [jx, jy]);
  }
  await page.waitForFunction(() => __t.q().id !== 'mover', null, { timeout: 30_000 });
  await page.evaluate(() => __t.joy(0, 0));
  expect(await page.evaluate(() => __t.q().id)).toBe('buscar');
  // primer zombi: al abatirlo te dan vendas
  await page.evaluate(() => { __t.qset(4); __t.zhere(1, 1); __t.killnear(); });
  await page.waitForFunction(() => { __t.qtick(); return __t.q().id === 'provisiones'; }, null, { timeout: 30_000, polling: 500 });
  expect((await page.evaluate(() => __dbg().inv)).filter((i) => i === 'venda').length).toBeGreaterThanOrEqual(2);
  // la marca del refugio aparece en la misión de ir al refugio
  await page.evaluate(() => __t.qset(6));
  await page.waitForFunction(() => __t.q().tgt, null, { timeout: 20_000 });
  expect(await page.evaluate(() => __t.q().tgt)).toEqual([169, 56]);
  expect(errors).toEqual([]);
});

test('sin guía no aparece el panel de misión', async ({ page }) => {
  const errors = await openGame(page);
  await page.click('#mNew');
  await page.click('[data-p="pol"]');
  await page.uncheck('#oGuide');
  await page.click('#pGo');
  await page.waitForFunction(() => window.__dbg && window.__dbg() && window.__dbg().running, null, { timeout: 60_000 });
  await page.waitForTimeout(600);
  await expect(page.locator('#qp')).toBeHidden();
  expect(errors).toEqual([]);
});
