import numpy as np, cv2
from PIL import Image
# uso: python3 tools/sprites.py <carpeta lote 3> <carpeta lote 4>
import sys, os, tempfile
L3=sys.argv[1].rstrip('/')+'/'; L4=sys.argv[2].rstrip('/')+'/'; OUT=os.path.join(os.path.dirname(__file__),'..','public','tex')+'/'; DBG=tempfile.gettempdir()+'/'
def load(p): return np.asarray(Image.open(p).convert('RGB')).astype(np.float32)
def keyg(a):
    h,w,_=a.shape; c=np.concatenate([a[:24,:24].reshape(-1,3),a[:24,-24:].reshape(-1,3),a[-24:,:24].reshape(-1,3),a[-24:,-24:].reshape(-1,3)])
    bg=np.median(c,0); gbg=bg[1]-max(bg[0],bg[2])
    gn=a[...,1]-np.maximum(a[...,0],a[...,2])
    al=1-np.clip((gn-.10*gbg)/(.72*gbg-.10*gbg),0,1)
    al[al<.04]=0
    fg=(a-(1-al[...,None])*bg)/np.maximum(al[...,None],1e-3)
    fg=np.clip(fg,0,255)
    fg[...,1]=np.minimum(fg[...,1],np.maximum(fg[...,0],fg[...,2])*1.02)
    return np.dstack([fg,al*255]).astype(np.uint8)
def keyw(a,thr=232,glob=False):
    # fondo blanco conectado al borde
    mn=a.min(2); rng=a.max(2)-mn
    near=((mn>thr)&(rng<22)).astype(np.uint8)
    n,lab=cv2.connectedComponents(near,connectivity=4)
    border=set(np.unique(np.concatenate([lab[0],lab[-1],lab[:,0],lab[:,-1]])))-{0}
    bgm=np.isin(lab,list(border))|(glob&(mn>222)&(rng<26))
    al=(~bgm).astype(np.float32)
    al=cv2.GaussianBlur(al,(3,3),0)
    al=np.where(bgm,np.minimum(al,np.clip((255-mn)/40,0,1)),al)
    fg=(a-(1-al[...,None])*255)/np.maximum(al[...,None],1e-3)
    return np.dstack([np.clip(fg,0,255),al*255]).astype(np.uint8)
def bbox(rgba,t=10):
    ys,xs=np.where(rgba[...,3]>t); return xs.min(),ys.min(),xs.max()+1,ys.max()+1
def fit(rgba,W,H,pad=6,anchor='c'):
    x0,y0,x1,y1=bbox(rgba); c=Image.fromarray(rgba[y0:y1,x0:x1],'RGBA')
    s=min((W-2*pad)/c.width,(H-2*pad)/c.height); c=c.resize((max(1,round(c.width*s)),max(1,round(c.height*s))),Image.LANCZOS)
    out=Image.new('RGBA',(W,H),(0,0,0,0))
    ox=(W-c.width)//2; oy=(H-c.height)//2 if anchor=='c' else H-pad-c.height
    out.paste(c,(ox,oy)); return out
def cells(rgba,cols,rows):
    h,w=rgba.shape[:2]; cw,ch=w//cols,h//rows
    return [[rgba[r*ch:(r+1)*ch,c*cw:(c+1)*cw] for c in range(cols)] for r in range(rows)]

# ---------- calcas (4x4 de 256) ----------
D=Image.new('RGBA',(1024,1024),(0,0,0,0))
def put(img,c,r): D.paste(img,(c*256,r*256))
s4=keyg(load(L4+'L4-11-sangre4.jpg'));q=cells(s4,2,2)
for i,(r,c) in enumerate([(0,0),(0,1),(1,0),(1,1)]): put(fit(q[r][c],256,256),i,0)
put(fit(keyg(load(L4+'L4-12-charco.jpg')),256,256),0,1)
put(fit(keyg(load(L4+'L4-13-reguero.jpg')),256,256),1,1)
# huellas de sangre: reutilizo dos salpicaduras giradas para tener 4 en la fila
put(fit(q[0][0],256,256).rotate(90),2,1); put(fit(q[1][1],256,256).rotate(200),3,1)
ba=keyg(load(L4+'L4-15-basura.jpg'));q=cells(ba,2,2)
for i,(r,c) in enumerate([(0,0),(0,1),(1,0),(1,1)]): put(fit(q[r][c],256,256),i,2)
ho=keyg(load(L4+'L4-16-hojas.jpg'));q=cells(ho,2,2)
for i,(r,c) in enumerate([(0,0),(0,1),(1,0),(1,1)]): put(fit(q[r][c],256,256),i,3)
D.save(OUT+'decals.webp',quality=88,method=6)

# ---------- FX (8x4 de 256) ----------
F=Image.new('RGBA',(2048,1024),(0,0,0,0))
def seq(rgba,cols,rows,n,row,cell=256):
    cs=cells(rgba,cols,rows); fr=[cs[i//cols][i%cols] for i in range(n)]
    # caja común en coordenadas de celda -> sin temblores
    bx=[bbox(f) for f in fr if (f[...,3]>10).any()]
    x0=min(b[0] for b in bx);y0=min(b[1] for b in bx);x1=max(b[2] for b in bx);y1=max(b[3] for b in bx)
    side=max(x1-x0,y1-y0); cx=(x0+x1)//2; cy=(y0+y1)//2
    for i,f in enumerate(fr):
        P=np.zeros((side,side,4),np.uint8)
        sx0,sy0=cx-side//2,cy-side//2
        ax0,ay0=max(0,sx0),max(0,sy0);ax1,ay1=min(f.shape[1],sx0+side),min(f.shape[0],sy0+side)
        P[ay0-sy0:ay1-sy0,ax0-sx0:ax1-sx0]=f[ay0:ay1,ax0:ax1]
        F.paste(Image.fromarray(P,'RGBA').resize((cell,cell),Image.LANCZOS),(i*cell,row*cell))
sp=keyg(load(L4+'L4-18-chispas.jpg'));lu=sp[...,:3].astype(np.float32)@np.array([.299,.587,.114]);sp[...,0]=np.clip(lu*1.1,0,255);sp[...,1]=np.clip(lu*.93,0,255);sp[...,2]=np.clip(lu*.62,0,255);seq(sp,3,3,6,0)
seq(keyg(load(L4+'L4-17-salpicadura.jpg')),2,4,8,1)
hu=keyg(load(L4+'L4-02-humo.jpg'));lu=hu[...,:3].astype(np.float32)@np.array([.299,.587,.114]);hu[...,0]=np.clip(lu*1.0,0,255);hu[...,1]=np.clip(lu*.98,0,255);hu[...,2]=np.clip(lu*.95,0,255);seq(hu,3,3,6,2)
seq(keyg(load(L4+'L4-14-hoguera_fx.jpg')),3,2,6,3)
F.save(OUT+'fx.webp',quality=88,method=6)

# ---------- árboles (3 celdas 512x768, base abajo) ----------
T=Image.new('RGBA',(1536,768),(0,0,0,0))
for i,f in enumerate(['L3-19-arbol','L3-20-pino','L3-18-arbusto']):
    T.paste(fit(keyw(load(L3+f+'.jpg'),glob=True),512,768,pad=4,anchor='b'),(i*512,0))
T.save(OUT+'trees.webp',quality=86,method=6)

# ---------- puertas, ventana, tabla ----------
def crop(p,box): return Image.open(p).convert('RGB').crop(box)
crop(L4+'L4-07-puerta_ext.jpg',(298,92,727,957)).resize((256,512),Image.LANCZOS).save(OUT+'door1.jpg',quality=86)
crop(L4+'L4-08-puerta_int.jpg',(296,132,752,977)).resize((256,512),Image.LANCZOS).save(OUT+'door2.jpg',quality=86)
w=keyw(load(L4+'L4-09-ventana.jpg'))
x0,y0,x1,y1=bbox(w,128); w=w[y0:y1,x0:x1].copy()
lum=w[...,:3].astype(np.float32)@np.array([.299,.587,.114]);pane=(lum<95)&(w[...,3]>200)
w[...,3]=np.where(pane,165,w[...,3]).astype(np.uint8)
Image.fromarray(w,'RGBA').resize((512,512),Image.LANCZOS).save(OUT+'window.webp',quality=88,method=6)
crop(L4+'L4-10-ventana_tapiada.jpg',(150,522,860,575)).resize((512,64),Image.LANCZOS).save(OUT+'plank.jpg',quality=86)

# hoja de control
def onbg(im,col=(70,90,80)):
    b=Image.new('RGBA',im.size,col+(255,)); b.alpha_composite(im.convert('RGBA')); return b.convert('RGB')
sheet=Image.new('RGB',(2048,1024+768+512),(30,30,30))
sheet.paste(onbg(D),(0,0)); sheet.paste(onbg(F).resize((1024,512)),(1024,0)); sheet.paste(onbg(T).resize((1024,512)),(1024,512))
sheet.paste(onbg(Image.open(OUT+'window.webp')).resize((256,256)),(0,1024));sheet.paste(Image.open(OUT+'door1.jpg').resize((128,256)),(300,1024));sheet.paste(Image.open(OUT+'door2.jpg').resize((128,256)),(450,1024))
sheet.paste(Image.open(OUT+'plank.jpg'),(600,1024))
sheet.resize((1024,1152)).save(DBG+'check.jpg',quality=80)
print('ok')
