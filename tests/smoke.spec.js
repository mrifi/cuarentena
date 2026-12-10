import { test, expect } from '@playwright/test';
import { openGame, newGame } from './helpers.js';

test('carga, empieza partida y dibuja sin errores', async ({ page }) => {
  const errors = await openGame(page);
  await newGame(page);
  await page.waitForTimeout(1500);
  const st = await page.evaluate(() => window.__dbg());
  expect(st.hp).toBeGreaterThan(0);
  expect(st.models).toBeGreaterThan(10);
  const info = await page.evaluate(() => window.__info());
  expect(info.calls).toBeGreaterThan(0);
  expect(info.tris).toBeGreaterThan(1000);
  expect(errors).toEqual([]);
});

test('combate: matar zombis cerca suma bajas', async ({ page }) => {
  const errors = await openGame(page);
  await newGame(page);
  await page.evaluate(() => { window.__t.noon(); window.__t.clear(); window.__t.zhere(3, 1.2); });
  await page.evaluate(() => window.__t.killnear());
  await page.waitForTimeout(800);
  const st = await page.evaluate(() => window.__dbg());
  expect(st.kills).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('guardar y continuar', async ({ page }) => {
  const errors = await openGame(page);
  await newGame(page);
  await page.evaluate(() => { window.__t.give('agua', 1); window.__t.save(); });
  const before = await page.evaluate(() => window.__dbg());
  await page.reload();
  await page.waitForFunction(() => { const l = document.getElementById('load'); return !l || l.classList.contains('off'); }, null, { timeout: 120_000 });
  await page.click('#mCont');
  await page.waitForFunction(() => window.__dbg && window.__dbg() && window.__dbg().running, null, { timeout: 60_000 });
  const after = await page.evaluate(() => window.__dbg());
  expect(Math.abs(after.x - before.x)).toBeLessThan(0.5);
  expect(after.inv).toEqual(before.inv);
  expect(errors).toEqual([]);
});
