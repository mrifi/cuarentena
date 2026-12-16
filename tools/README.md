# Herramientas de recursos

Scripts para regenerar los recursos de `public/` a partir de los originales (imágenes de Google Flow / Nano Banana y modelos de Higgsfield/Meshy). Los originales no se suben al repo: guárdalos en `assets-src/` (está en `.gitignore`) o en tu Drive.

| Script | Qué hace | Necesita |
|---|---|---|
| `build-chars.mjs` | Personajes de Meshy (superviviente, zombis): malla ≤ 6000 triángulos, textura 512 y sus clips reorientados a cada esqueleto. Recortes de clips en `cuts.json` de la carpeta de origen | igual que abajo |
| `build-trees.mjs` | Árboles y arbusto de Meshy: ~300-400 triángulos, base en y=0 y altura 1 | igual que abajo |
| `optimize-models.mjs` | Simplifica los GLB de muebles, armas y coches, texturas webp pequeñas, compresión meshopt | `npm i -D @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer sharp` |
| `textures.py` | Texturas de suelo, paredes, puertas y tablones (lote 4) | numpy, Pillow |
| `sprites.py` | Atlas de árboles, calcomanías, efectos y ventana (lotes 3 y 4) | numpy, OpenCV, Pillow |
| `goods-atlas.py` | Atlas de productos de las estanterías | Pillow |
| `sounds.py` | Recorta y normaliza los efectos de sonido | ffmpeg, numpy |

Reglas: personajes ≤ 6000 triángulos, árboles ≤ 450, armas ≤ 700, coches ≤ 3500, muebles ≤ 2500. Texturas ≤ 512 px (armas 256).

Meshy: personajes con `meshy-t2.5` + textura `meshy-n1` en pose T, `rig_model` con esqueleto Mixamo y `animate_model` (biblioteca o `text_to_motion`). Animaciones hechas sobre el superviviente; las de zombi sobre el zombi civil.
