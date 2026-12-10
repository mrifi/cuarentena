# Recorta filas de productos de las imágenes de estanterías y monta el atlas public/tex/goods.webp (8 franjas 512x128).
# uso: python3 tools/goods-atlas.py <estanteria_comida.jpg> <estanteria_bebidas.jpg>
import sys, os
from PIL import Image, ImageEnhance
a = Image.open(sys.argv[1]).convert('RGB'); b = Image.open(sys.argv[2]).convert('RGB')
C = [(a, (215, 62, 880, 200)), (a, (235, 432, 875, 520)), (a, (235, 565, 875, 655)), (a, (225, 705, 880, 845)),
     (b, (250, 72, 930, 210)), (b, (250, 262, 930, 385)), (b, (250, 432, 930, 550)), (b, (250, 604, 930, 735))]
W, H = 512, 128
at = Image.new('RGB', (W, H * len(C)))
for i, (im, bx) in enumerate(C):
    at.paste(ImageEnhance.Brightness(im.crop(bx).resize((W, H), Image.LANCZOS)).enhance(.92), (0, i * H))
at.save(os.path.join(os.path.dirname(__file__), '..', 'public', 'tex', 'goods.webp'), quality=82)
