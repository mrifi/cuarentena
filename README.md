# Cuarentena

Juego de supervivencia zombi en 3D isométrico para móvil y PC (estilo Project Zomboid), hecho con three.js.

**Jugar:** https://cuarentena.pages.dev

## Desarrollo

```bash
npm install
npm run dev        # servidor local con recarga en caliente (http://localhost:5173, también accesible desde el móvil en la misma wifi)
npm run build      # genera dist/
npm run preview    # sirve dist/ en http://localhost:4173
npm run lint       # comprueba variables sin definir y errores básicos
npm test           # tests automáticos con Playwright (necesita `npx playwright install chromium` la primera vez)
BASE_URL=https://cuarentena.pages.dev npm test   # los mismos tests contra la versión publicada
```

Añade `?debug` a la URL para activar los ganchos de depuración en la consola (`__dbg()`, `__info()`, `__t.*`).

## Estructura

```
index.html            interfaz (HUD, menús, hojas) y estilos
src/main.js           punto de entrada + service worker
src/game.js           el juego (se irá dividiendo en módulos, ver CLAUDE.md)
src/core/util.js      constantes del mapa y utilidades puras
src/data/items.js     objetos, botín, recetas, habilidades y oficios
public/m/             modelos 3D (GLB optimizados con meshopt)
public/tex/           texturas y atlas
public/snd/           música y efectos
public/sw.js          caché sin conexión (PWA)
tools/                scripts para regenerar recursos
tests/                tests de Playwright
```

## Publicación

Cada push a `main` pasa lint + tests y se publica solo en Cloudflare Pages. Cada pull request recibe su propia URL de prueba en un comentario.
