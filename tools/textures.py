import numpy as np
from PIL import Image
# uso: python3 tools/textures.py <carpeta del lote 4 de imágenes>
import sys, os
L4=sys.argv[1].rstrip('/')+'/'; OUT=os.path.join(os.path.dirname(__file__),'..','public','tex')+'/'
def seam(a,bx,by):
    a=a.astype(float).copy()
    for b,ax in ((bx,1),(by,0)):
        if not b: continue
        n=a.shape[ax]
        for i in range(b):
            w=0.5*(1-i/b)
            if ax==1:
                l=a[:,i].copy(); r=a[:,n-1-i].copy()
                a[:,i]=(1-w)*l+w*r; a[:,n-1-i]=(1-w)*r+w*l
            else:
                l=a[i].copy(); r=a[n-1-i].copy()
                a[i]=(1-w)*l+w*r; a[n-1-i]=(1-w)*r+w*l
    return np.clip(a,0,255).astype(np.uint8)
jobs=[('L4-01-baldosa','tile',10,10),('L4-03-moqueta','carpet',40,40),('L4-04-tierra','dirt',40,40),('L4-05-grava','gravel',40,40),
      ('L4-06-maleza','weeds',48,64),('L4-19-papel_rayas','wp1',16,64),('L4-20-papel_flores','wp2',40,40)]
for src,dst,bx,by in jobs:
    a=np.asarray(Image.open(L4+src+'.jpg').convert('RGB'))
    a=seam(a,bx,by)
    Image.fromarray(a).resize((512,512),Image.LANCZOS).save(OUT+dst+'.jpg',quality=86)
    print(dst)
