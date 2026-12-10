// Punto de entrada: carga el juego y registra el service worker (PWA) en producción.
import './game.js';

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
