import { test, expect } from '@playwright/test';
import { openGame, newGame, waitAct } from './helpers.js';

test('mapa descubierto y se dibuja con zoom', async ({ page }) => {
  const errors = await openGame(page);
  await newGame(page);
  expect(await page.evaluate(() => __t.expl())).toBe(192 * 128);
  await page.evaluate(() => __t.clear());
  await page.click('#mmw');
  await expect(page.locator('#bigmap')).toBeVisible();
  const w = await page.evaluate(() => document.getElementById('bigmap').width);
  expect(w).toBeGreaterThan(100);
  await page.click('[data-mz="1"]');
  await page.click('[data-mz="0"]');
  await page.click('#shX');
  expect(errors).toEqual([]);
});

test('sin mapa descubierto solo se ve lo explorado', async ({ page }) => {
  const errors = await openGame(page);
  await page.click('#mNew');
  await page.click('[data-p="pol"]');
  await page.uncheck('#oMap');
  await page.click('#pGo');
  await page.waitForFunction(() => window.__dbg && window.__dbg() && window.__dbg().running, null, { timeout: 60_000 });
  expect(await page.evaluate(() => __t.expl())).toBeLessThan(5000);
  expect(errors).toEqual([]);
});

test('gasolinera: llenar un bidón vacío en el surtidor', async ({ page }) => {
  const errors = await openGame(page);
  await newGame(page);
  await page.evaluate(() => { __t.noon(); __t.clear(); __t.tpT('surtidor'); __t.give('bidonv'); __t.act(); });
  await waitAct(page);
  expect(await page.evaluate(() => __dbg().inv.includes('gasolina'))).toBe(true);
  expect(errors).toEqual([]);
});
