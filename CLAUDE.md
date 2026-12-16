# Cuarentena — guía para trabajar en el repo

Juego three.js (r160) de supervivencia zombi, móvil en horizontal y PC. El dueño es Rifi: habla en español, casual y directo.

## Comandos
- `npm run dev` · `npm run build` · `npm run lint` · `npm test`
- Tests en local sin GPU: `CHROME_PATH=/usr/bin/google-chrome npm test` (usa SwiftShader).
- Depuración en el navegador: abrir con `?debug` → `__dbg()` estado, `__info()` draw calls/triángulos/fps, `__t.*` atajos (`spawn`, `zhere`, `zat`, `killnear`, `give`, `gather`, `night`, `noon`, `rain`, `tp`, `at`, `tpT`, `save`, `zoom`, `build`/`place`/`endb`, `encl`, `car`/`carIn`/`carOut`/`carSt`, `keys`, `joy`, `shove`, `q`/`qset`...).
- En los tests, las acciones con barra (construir, talar…) van en tiempo de juego y sin GPU el juego va lento: espera con `waitAct(page)` en vez de un `waitForTimeout` fijo.

## Arquitectura actual
- `src/game.js` es todavía casi monolítico (~1700 líneas) y comparte estado mutable global (`S` mundo, `P` jugador, `Z` zombis, `W3` escena, `running/paused/dead`, `zoom`, `sheet`...). Secciones marcadas con `/* ===== nombre ===== */`: estado, generación del mapa, objetos, audio, three.js, efectos, personajes, LOS/visión, entidades, jugador, interacción, actualización, render, interfaz, controles, guardado, menús, arranque, depuración.
- Ya separados (puros, sin estado): `src/core/util.js` (mapa 192×128: ciudad en x<128 y campo al este; tipos de casilla, `K(x,y)`, rnd...), `src/data/items.js` (ITEMS, LOOT, RECIPES, SKILLS, PROFS), `src/data/builds.js` (lo que se construye), `src/data/quests.js` (misiones guiadas y retos; `goal(c)` devuelve `[hecho,total]`).
- Sistemas nuevos en game.js: coches (sección «coches»: rectángulo 4,3×1,85, `CARF` dice hacia dónde mira el morro de cada modelo; aparcados ocupan casillas de `S.furn` con `{t:'coche',car:i}`), construir (`BM` modo colocar, `S.fence` vallas/portones/empalizadas con vida y casilla base), lluvia (`S.wx`), misiones (`S.q`, contadores en `P.st`), refugio (`S.ref`: parcela, cabaña, cobertizo, pozo).
- Personajes y animación: superviviente y zombis hechos con Meshy (esqueleto Mixamo, nombres sin el prefijo `mixamorig:`). Cada GLB trae sus propios clips, ya reorientados a su esqueleto por `tools/build-chars.mjs` (copia el giro en el mundo de cada hueso respecto a su reposo, así un clip hecho sobre un personaje vale para otro). Jugador: idle, walk, run, back, crouch (parado = crouch congelado), swing, chop (talar y martillear), kick, push, stomp, climb, window, death, hit. Zombis: idle, zwalk, zattack, death, rise, hit, climb; caer de espaldas = `rise` al revés (`fall`), así acaba justo donde empieza a levantarse. `plAnim()` elige el clip del jugador; `ACTA` dice qué clip y qué herramienta en la mano (hacha, martillo) lleva cada acción con barra según su primera palabra.
- Ventanas: andar contra una ventana rota la salta (`tryVault` → `P.vlt`, control bloqueado con `updTrans`).
- Planta de arriba (solo la cabaña del refugio): `UP` define la planta, `STAIR` las casillas de la escalera (bloquean), `lv` 0/1 en jugador y zombis, `P.h` la altura que se ve. Muebles y montones de arriba usan claves `KU(x,y)=K+MW*MH` en `S.furn`/`S.piles`; la colisión de arriba es `collideUp`. Se sube empujando contra la escalera desde `(UP.sx,UP.sb)` o con «Subir»; los zombis van al pie de la escalera (el campo de flujo sale de ahí si estás arriba) y suben. `addUpstairs()` monta la planta en partidas nuevas y en las guardadas de antes. Las paredes de arriba se recortan con `cutL` (uniforme `uPL`).
- Árboles: modelos 3D (roble, arce, abedul, pino) instanciados por trozos de 16 casillas con un tono distinto cada uno; `treeSp()` elige especie (pinares y bosque mixto en el campo). Arbustos de adorno (setos junto a casas, sotobosque) que no estorban. Si faltan los modelos se vuelve a las láminas de `trees.webp`.
- Contornos (`hullMat`): cara trasera desplazada en pantalla; el de los zombis usa el stencil para pintar solo la silueta exterior.
- Mapa grande (`drawBigMap`): se dibuja girado 45º como la cámara a partir de `mapBase` (4 px por casilla), con nombres de sitios (`mapLabels`) y colores por tipo de edificio (`HT`).
- Render: `InstancedMesh` troceado por chunks con frustum culling; `patch(mat,o)` inyecta en los shaders el recorte de paredes, la niebla de guerra y el desvanecido (`fade:1` techos/árboles por fragmento, `fade:2` muebles/coches por objeto).
- Modelos en `public/m/*.glb` (meshopt). Se cargan con `murl(n)`.
- Guardado: `localStorage` con formato v3 (`SAVEV`, `mw`, `mh`); `serial()` arma el objeto. Si cambias el formato o el tamaño del mapa, sube la versión y escribe una migración.
- Exportar/Importar partida (menú): código de texto `CQ1z.`+base64 del JSON con gzip (`src/core/saveio.js`). Importar acepta v3 y las partidas v2 de la versión antigua (artefacto de Claude, mapa 128×128): `fromV2()` genera un mundo nuevo y le pone encima la ciudad guardada.

## Cómo seguir dividiendo game.js (hacerlo poco a poco, con tests verdes en cada paso)
1. Mover el estado compartido a `src/core/state.js` como un objeto (`export const G={S:null,P:null,Z:[],...}`) y sustituir los `let` sueltos por `G.S`, `G.P`... Así los módulos pueden leer y escribir sin importaciones cíclicas de `let`.
2. Sacar por orden de menor a mayor acoplamiento: `audio` → `world/mapgen` → `render/patch` (shaders) → `render/instances` → `entities/zombies` → `entities/player` → `ui/hud`, `ui/sheet` → `input` → `save`.
3. Después de cada extracción: `npm run lint` (detecta nombres sin definir) y `npm test`.

## Recursos
- Imágenes: Google Flow / Nano Banana; modelos 3D: Meshy (conectado por MCP) → `tools/build-chars.mjs` (personajes y clips), `tools/build-trees.mjs` (árboles), `tools/optimize-models.mjs` (muebles, armas, coches). Ver `tools/README.md` para límites de triángulos y tamaños.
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
