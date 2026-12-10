import { test, expect } from '@playwright/test';
import { openGame, newGame, waitAct } from './helpers.js';

test('construir vallas y un portón en la parcela', async ({ page }) => {
  const errors = await openGame(page);
  await newGame(page);
  await page.evaluate(() => { __t.noon(); __t.clear(); __t.gather(); });
  for (let y = 49; y <= 51; y++) {
    await page.evaluate((y) => { __t.at(163, y); __t.face(-1, 0); __t.build('valla'); }, y);
    const r = await page.evaluate(() => __t.place());
    expect(r.ok).toBe(true);
    await waitAct(page);
  }
  await page.evaluate(() => { __t.at(163, 55); __t.face(-1, 0); __t.build('porton'); });
  expect((await page.evaluate(() => __t.place())).ok).toBe(true);
  await waitAct(page);
  await page.evaluate(() => __t.endb());
  const f = await page.evaluate(() => __t.fence());
  expect(f.length).toBe(4);
  // abrir y cerrar el portón con la acción
  await page.evaluate(() => { __t.at(163, 55); __t.face(-1, 0); __t.act(); });
  expect((await page.evaluate(() => __t.fence())).find((e) => e[1] === 55)[2]).toBe(18);
  await page.evaluate(() => __t.act());
  expect((await page.evaluate(() => __t.fence())).find((e) => e[1] === 55)[2]).toBe(17);
  expect(errors).toEqual([]);
});

test('cerrar el perímetro cumple la misión y un hueco la deja abierta', async ({ page }) => {
  const errors = await openGame(page);
  await newGame(page);
  await page.evaluate(() => { __t.noon(); __t.clear(); __t.at(168, 56); __t.qset(17); });
  expect(await page.evaluate(() => __t.q().id)).toBe('cerca');
  expect(await page.evaluate(() => __t.encl())).toBe(true);
  await page.waitForFunction(() => { __t.qtick(); return __t.q().id !== 'cerca'; }, null, { timeout: 30_000, polling: 500 });
  // abrir un tramo deja hueco
  expect(await page.evaluate(() => __t.open(162, 55))).toBe(false);
  expect(errors).toEqual([]);
});

test('los zombis rompen la valla', async ({ page }) => {
  const errors = await openGame(page);
  await newGame(page);
  await page.evaluate(() => { __t.noon(); __t.clear(); __t.encl(); __t.at(165, 55); __t.zat(158.5, 55.5); __t.zat(158.5, 54.5); __t.zat(158.5, 56.5); });
  // los zombis van a por ti y golpean la valla hasta abrir hueco
  await page.waitForFunction(() => __t.fence().some((f) => f[3] < 90), null, { timeout: 150_000 });
  expect(errors).toEqual([]);
});

test('las vallas se guardan al salir y continuar', async ({ page }) => {
  const errors = await openGame(page);
  await newGame(page);
  await page.evaluate(() => { __t.noon(); __t.clear(); __t.at(168, 56); __t.encl(); __t.save(); });
  const n = (await page.evaluate(() => __t.fence())).length;
  expect(n).toBeGreaterThan(30);
  await page.reload();
  await page.waitForFunction(() => { const l = document.getElementById('load'); return !l || l.classList.contains('off'); }, null, { timeout: 120_000 });
  await page.click('#mCont');
  await page.waitForFunction(() => window.__dbg && window.__dbg() && window.__dbg().running, null, { timeout: 60_000 });
  expect((await page.evaluate(() => __t.fence())).length).toBe(n);
  expect(await page.evaluate(() => __t.open(999 % 192, 0))).toBe(true);
  expect(errors).toEqual([]);
});

test('pozo, barril, hoguera y caja de almacén', async ({ page }) => {
  const errors = await openGame(page);
  await newGame(page);
  await page.evaluate(() => { __t.noon(); __t.clear(); __t.gather(); });
  // reparar el pozo y sacar agua
  await page.evaluate(() => { __t.at(166, 58); __t.face(-1, 0); __t.act(); });
  await waitAct(page);
  expect((await page.evaluate(() => __t.ref())).well).toBe(1);
  await page.evaluate(() => __t.act());
  await waitAct(page);
  expect(await page.evaluate(() => __dbg().inv.includes('aguasucia'))).toBe(true);
  // barril de lluvia y hoguera
  await page.evaluate(() => { __t.at(167, 57); __t.face(0, 1); __t.build('barril'); });
  expect((await page.evaluate(() => __t.place())).ok).toBe(true);
  await waitAct(page);
  await page.evaluate(() => { __t.endb(); __t.at(170, 57); __t.face(0, 1); __t.build('hoguera'); });
  expect((await page.evaluate(() => __t.place())).ok).toBe(true);
  await waitAct(page);
  await page.evaluate(() => __t.endb());
  const t = await page.evaluate(() => __t.types());
  expect(t.barril).toBe(1);
  expect(t.hoguera).toBe(1);
  expect((await page.evaluate(() => __t.q())).st.fireRef).toBe(1);
  // caja dentro de la cabaña: guardar cosas
  await page.evaluate(() => { __t.at(168, 52); __t.face(-1, 0); __t.build('cajon'); });
  expect((await page.evaluate(() => __t.place())).ok).toBe(true);
  await waitAct(page);
  await page.evaluate(() => { __t.endb(); __t.act(); });
  await waitAct(page);
  await page.waitForSelector('#sheet:not(.off) [data-put]', { timeout: 20_000 });
  for (let i = 0; i < 5; i++) await page.click('#sheet [data-put]');
  await page.click('#shX');
  await page.waitForFunction(() => __t.q().st && true, null, { timeout: 2000 });
  expect(await page.evaluate(() => { __t.qset(15); return __t.q().id; })).toBe('almacen');
  await page.waitForFunction(() => { __t.qtick(); return __t.q().id !== 'almacen'; }, null, { timeout: 30_000, polling: 500 });
  expect(errors).toEqual([]);
});
