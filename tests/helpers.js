// Utilidades comunes: abrir el juego en modo depuración y empezar partida nueva.
export async function openGame(page) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  // sin red externa en los tests: la fuente de Google se sustituye por nada
  await page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  await page.route('https://fonts.gstatic.com/**', (r) => r.fulfill({ body: '' }));
  await page.goto('/?debug&lowgfx');
  await page.waitForFunction(() => { const l = document.getElementById('load'); return !l || l.classList.contains('off'); }, null, { timeout: 120_000 });
  return errors;
}

export async function newGame(page, prof = 'pol') {
  await page.click('#mNew');
  await page.click(`[data-p="${prof}"]`);
  await page.click('#pGo');
  await page.waitForFunction(() => window.__dbg && window.__dbg() && window.__dbg().running, null, { timeout: 60_000 });
}

// espera a que termine la acción con barra de progreso (talar, construir…)
// (sin GPU el juego va muy lento, así que se termina la acción al momento: lo que se prueba es su efecto)
export async function waitAct(page, timeout = 30_000) {
  await page.evaluate(() => window.__t.finish());
  await page.waitForFunction(() => !window.__dbg().act, null, { timeout });
}
