# Herramientas de recursos

Scripts para regenerar los recursos de `public/` a partir de los originales (imágenes de Google Flow / Nano Banana y modelos de Higgsfield/Meshy). Los originales no se suben al repo: guárdalos en `assets-src/` (está en `.gitignore`) o en tu Drive.

| Script | Qué hace | Necesita |
|---|---|---|
| `optimize-models.mjs` | Simplifica los GLB, texturas webp pequeñas, compresión meshopt, y monta `anims.glb` | `npm i -D @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer sharp` |
| `textures.py` | Texturas de suelo, paredes, puertas y tablones (lote 4) | numpy, Pillow |
| `sprites.py` | Atlas de árboles, calcomanías, efectos y ventana (lotes 3 y 4) | numpy, OpenCV, Pillow |
| `goods-atlas.py` | Atlas de productos de las estanterías | Pillow |
| `sounds.py` | Recorta y normaliza los efectos de sonido | ffmpeg, numpy |

Reglas: personajes ≤ 6000 triángulos, armas ≤ 700, coches ≤ 3500, muebles ≤ 2500. Texturas ≤ 512 px (armas 256).
