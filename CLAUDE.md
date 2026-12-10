# Cuarentena — guía para trabajar en el repo

Juego three.js (r160) de supervivencia zombi, móvil en horizontal y PC. El dueño es Rifi: habla en español, casual y directo.

## Comandos
- `npm run dev` · `npm run build` · `npm run lint` · `npm test`
- Tests en local sin GPU: `CHROME_PATH=/usr/bin/google-chrome npm test` (usa SwiftShader).
- Depuración en el navegador: abrir con `?debug` → `__dbg()` estado, `__info()` draw calls/triángulos/fps, `__t.*` atajos (`spawn`, `zhere`, `zat`, `killnear`, `give`, `gather`, `night`, `noon`, `rain`, `tp`, `at`, `tpT`, `save`, `zoom`, `build`/`place`/`endb`, `encl`, `car`/`carIn`/`carOut`/`carSt`, `keys`, `joy`, `shove`, `q`/`qset`...).
- En los tests, las acciones con barra (construir, talar…) van en tiempo de juego y sin GPU el juego va lento: espera con `waitAct(page)` en vez de un `waitForTimeout` fijo.

## Arquitectura actual
- `src/game.js` es todavía casi monolítico (~1000 líneas) y comparte estado mutable global (`S` mundo, `P` jugador, `Z` zombis, `W3` escena, `running/paused/dead`, `zoom`, `sheet`...). Secciones marcadas con `/* ===== nombre ===== */`: estado, generación del mapa, objetos, audio, three.js, efectos, personajes, LOS/visión, entidades, jugador, interacción, actualización, render, interfaz, controles, guardado, menús, arranque, depuración.
- Ya separados (puros, sin estado): `src/core/util.js` (mapa 192×128: ciudad en x<128 y campo al este; tipos de casilla, `K(x,y)`, rnd...), `src/data/items.js` (ITEMS, LOOT, RECIPES, SKILLS, PROFS), `src/data/builds.js` (lo que se construye), `src/data/quests.js` (misiones guiadas y retos; `goal(c)` devuelve `[hecho,total]`).
- Sistemas nuevos en game.js: coches (sección «coches»: rectángulo 4,3×1,85, `CARF` dice hacia dónde mira el morro de cada modelo; aparcados ocupan casillas de `S.furn` con `{t:'coche',car:i}`), construir (`BM` modo colocar, `S.fence` vallas/portones/empalizadas con vida y casilla base), lluvia (`S.wx`), misiones (`S.q`, contadores en `P.st`), refugio (`S.ref`: parcela, cabaña, cobertizo, pozo).
- Animación: solo hay 6 clips (swing, idle, death, walk, zwalk, zattack). Agacharse, empujar y pisotón son poses añadidas encima (`poseBegin`/`poseRot`/`aimBone`): se guardan y restauran antes de cada `mixer.update` porque la mezcladora no reescribe un hueso si su valor animado no cambia. Los brazos se orientan con `aimBone` (dirección en el mundo) porque los ejes del brazo izquierdo y el derecho no coinciden. Levantarse = clip `death` al revés.
- Contornos (`hullMat`): cara trasera desplazada en pantalla; el de los zombis usa el stencil para pintar solo la silueta exterior.
- Mapa grande (`drawBigMap`): se dibuja girado 45º como la cámara a partir de `mapBase` (4 px por casilla), con nombres de sitios (`mapLabels`) y colores por tipo de edificio (`HT`).
- Render: `InstancedMesh` troceado por chunks con frustum culling; `patch(mat,o)` inyecta en los shaders el recorte de paredes, la niebla de guerra y el desvanecido (`fade:1` techos/árboles por fragmento, `fade:2` muebles/coches por objeto).
- Modelos en `public/m/*.glb` (meshopt). Se cargan con `murl(n)`.
- Guardado: `localStorage` con formato v3 (`SAVEV`, `mw`, `mh`). Si cambias el formato o el tamaño del mapa, sube la versión y acepta que las partidas viejas se descarten o escribe una migración.

## Cómo seguir dividiendo game.js (hacerlo poco a poco, con tests verdes en cada paso)
1. Mover el estado compartido a `src/core/state.js` como un objeto (`export const G={S:null,P:null,Z:[],...}`) y sustituir los `let` sueltos por `G.S`, `G.P`... Así los módulos pueden leer y escribir sin importaciones cíclicas de `let`.
2. Sacar por orden de menor a mayor acoplamiento: `audio` → `world/mapgen` → `render/patch` (shaders) → `render/instances` → `entities/zombies` → `entities/player` → `ui/hud`, `ui/sheet` → `input` → `save`.
3. Después de cada extracción: `npm run lint` (detecta nombres sin definir) y `npm test`.

## Recursos
- Imágenes: Google Flow / Nano Banana; modelos 3D: Higgsfield/Meshy → `tools/optimize-models.mjs`. Ver `tools/README.md` para límites de triángulos y tamaños.
- Rifi prefiere no gastar créditos en pruebas: una sola generación por recurso, confirmar antes de gastar.

## Reglas
- Todo el texto del juego en español.
- Móvil primero: probar a 844×390 con táctil; en PC ratón (izq. atacar, der. apuntar, rueda zoom, M mapa).
- Objetivo de rendimiento: < 300k triángulos en juego, < 150 draw calls.
- Publicación automática en Cloudflare Pages al hacer push a `main` (workflow `.github/workflows/ci.yml`, secreto `CLOUDFLARE_API_TOKEN`).

## Hoja de ruta
- [ ] Dividir game.js en módulos (ver arriba)
- [ ] Guardado en la nube (Firebase/Supabase) para jugar en móvil y PC con la misma partida
- [ ] Más tipos de zombi y armas de fuego con ruido
- [x] Vehículos conducibles
- [x] Refugio con construcción y misiones guiadas
- [ ] Iconos propios para bidón y cuerda (ahora emoji), huerto, más sitios para refugio
- [ ] Multijugador cooperativo (servidor en el VPS de Contabo)
