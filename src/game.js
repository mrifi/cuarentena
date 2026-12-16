import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {clone as skClone} from 'three/addons/utils/SkeletonUtils.js';
import {$,MW,MH,WH,FH,CITYW,DIRT,FENCE,GATE,GATEO,PALI,STAIR,G,ROAD,SIDE,WOOD,WALL,DOOR,DOPEN,WIN,WINB,TREE,TILE,DBROK,SFLOOR,WATER,CARPET,K,oob,rnd,ri,pick,clamp,hs,roadM,D4,D8,esc} from './core/util.js';
import {ITEMS,FIST,LOOT,FN,NOLOOT,NODIS,FOODG,RECIPES,SKILLS,SKN,PROFS} from './data/items.js';
import {BUILDS} from './data/builds.js';
import {QUESTS,CHALLENGES} from './data/quests.js';
import {packSave,unpackSave} from './core/saveio.js';

/* ================= estado ================= */
let S=null,P=null,Z=[];
let running=false,paused=false,dead=false,light=1,shake=0,saveT=30,uiT=0,visT=0,fdT=0,knockT=0,stingT=0,tension=0,tensHold=0,lastT=performance.now();
let selProf='des',atkHeld=false,sheet=null,zoom=9,zoomV=9,qTgt=null;
const keys={};
const SET={mus:.6,sfx:.9,q:1};
try{Object.assign(SET,JSON.parse(localStorage.getItem('cuar3d_set')||'{}'))}catch(e){}
// ?lowgfx: sin sombras y a resolución 1 (lo usan los tests, que dibujan sin tarjeta gráfica)
if(new URLSearchParams(location.search).has('lowgfx'))SET.q=0;
try{const z=+localStorage.getItem('cuar3d_zoom');if(z)zoom=z}catch(e){}
const SK='cuar3d_save_v1',BK='cuar3d_best',SAVEV=3;

function blocked(x,y){if(oob(x,y))return true;const k=K(x,y),t=S.map[k];if(t===WALL||t===DOOR||t===WIN||t===TREE||t===WATER||t===FENCE||t===GATE||t===PALI||t===STAIR||S.furn.has(k))return true;if(t===WINB){const d=S.doors.get(k);return!!(d&&d.bar>0)}return false}
function opaque(x,y){if(oob(x,y))return true;const k=K(x,y),t=S.map[k];if(t===WALL||t===DOOR||t===PALI)return true;if(t===WIN||t===WINB){const d=S.doors.get(k);return!!(d&&d.bar>=2)}return false}
function bashable(x,y){if(oob(x,y))return false;const k=K(x,y),t=S.map[k];if(t===DOOR||t===WIN)return true;if(t===FENCE||t===GATE||t===PALI)return S.fence.has(k);if(t===WINB){const d=S.doors.get(k);return!!(d&&d.bar>0)}return false}
const fenceT=t=>t===FENCE||t===GATE||t===GATEO||t===PALI;
// ¿está la casilla dentro de la parcela del refugio?
const inPlot=(x,y,m=0)=>!!S.ref&&x>=S.ref.x0-m&&x<=S.ref.x1+m+.99&&y>=S.ref.y0-m&&y<=S.ref.y1+m+.99;
const wallish=(x,y)=>{if(oob(x,y))return false;const t=S.map[K(x,y)];return t===WALL||t===WIN||t===WINB||t===DOOR||t===DOPEN||t===DBROK};
const indoorT=t=>t===WOOD||t===TILE||t===SFLOOR||t===CARPET;

/* ---- planta de arriba de la cabaña del refugio ----
 Es la única casa con piso. Sus casillas usan claves desplazadas (KU = K + MW*MH) en S.furn y S.piles,
 así camas, armarios y montones funcionan igual que abajo. lv: 0 abajo, 1 arriba (jugador y zombis). */
const NK=MW*MH,KU=(x,y)=>K(x,y)+NK;
// la escalera sube hacia el norte por la columna sx: se entra desde (sx,sb) y se llega al rellano (sx,st)
const UP={x0:166,y0:49,x1:172,y1:54,sx:171,sb:53,st:50,win:[[168,49],[166,51],[172,51]]};
const upHole=(x,y)=>x===UP.sx&&y>UP.st&&y<UP.sb;
const upIn=(x,y)=>x>UP.x0&&x<UP.x1&&y>UP.y0&&y<UP.y1;
const hasUp=()=>!!(S&&S.ref&&S.ref.up);
const inCab=(x,y)=>hasUp()&&x>=UP.x0&&x<UP.x1+1&&y>=UP.y0&&y<UP.y1+1;
// altura sobre la escalera según por dónde vas (el tramo va de y=sb a y=st+.9)
const stairH=y=>clamp((UP.sb-y)/(UP.sb-UP.st-.9),0,1)*FH;
function blockedUp(x,y){return!upIn(x,y)||upHole(x,y)||S.furn.has(KU(x,y))}
function collideUp(x,y,r){for(let ty=Math.floor(y-r);ty<=Math.floor(y+r);ty++)for(let tx=Math.floor(x-r);tx<=Math.floor(x+r);tx++){if(!blockedUp(tx,ty))continue;const cx=Math.max(tx,Math.min(x,tx+1)),cy=Math.max(ty,Math.min(y,ty+1));if((x-cx)**2+(y-cy)**2<r*r)return true}return false}
const KL=(e,x,y)=>(e&&e.lv?KU:K)(x|0,y|0);
// coloca la planta de arriba: escalera, muebles que se mudan arriba y dormitorio. Sirve para partidas nuevas y viejas
function addUpstairs(){const R=S.ref;if(!R||R.up)return;
 const take=(x,y)=>{const k=K(x,y),f=S.furn.get(k);if(f)S.furn.delete(k);return f};
 const spill=(f,x,y)=>{if(f&&f.it&&f.it.length){const k=K(x,y);S.piles.set(k,(S.piles.get(k)||[]).concat(f.it))}};
 const bed=take(167,50),stove=take(UP.sx,UP.st),shelf=take(UP.sx,UP.sb);
 for(let y=UP.st;y<UP.sb;y++){const k=K(UP.sx,y);spill(take(UP.sx,y),169,52);const pl=S.piles.get(k);if(pl){S.piles.delete(k);S.piles.set(K(169,52),(S.piles.get(K(169,52))||[]).concat(pl))}S.map[k]=STAIR}
 const put=(k,f,x,y)=>{if(!f)return;if(S.furn.has(k))spill(f,x,y);else S.furn.set(k,f)};
 put(K(167,50),stove,169,52);put(K(167,51),shelf,169,52);
 S.furn.set(KU(167,50),bed&&bed.t==='cama'?bed:{t:'cama',it:null,s:0});
 S.furn.set(KU(168,50),{t:'mesita',it:null,s:0});
 S.furn.set(KU(170,53),{t:'armario',it:[mk('camiseta'),mk('trapos'),mk('venda')],s:1});
 // la ventana este daba a la escalera: se tapia y se abre otra al pie de la escalera
 const wo=K(172,51),wn=K(172,53);if(S.map[wo]===WIN||S.map[wo]===WINB){S.map[wo]=WALL;S.doors.delete(wo)}
 if(S.map[wn]===WALL){S.map[wn]=WIN;S.doors.set(wn,{hp:15,max:15,bar:0,win:1,hz:false})}
 R.stair=[UP.sx,UP.sb];R.up=1}
// subir o bajar: se lanza al empujar el joystick contra la escalera o con el botón
function tryStairs(dx,dy){if(!hasUp()||driving()||dead)return false;const tx=P.x|0,ty=P.y|0;
 if(!P.lv&&tx===UP.sx&&ty===UP.sb&&dy<-.6){startClimb(1);return true}
 if(P.lv===1&&tx===UP.sx&&ty===UP.st&&dy>.6){startClimb(0);return true}
 return false}
function startClimb(up){if(P.act)cancelAct();const x=UP.sx+.5;
 P.clm=up?{up:1,sx:P.x,sy:P.y,ex:x,ey:UP.st+.45,t:0,dur:2.3,lv1:1}:{up:0,sx:P.x,sy:P.y,ex:x,ey:UP.sb+.5,t:0,dur:1.9,lv1:0};
 P.fx=0;P.fy=up?-1:1;noise(P.x,P.y,3);if(up)P.st.upstairs=(P.st.upstairs||0)+1}
// cambia de planta: montones, visión y caminos de los zombis
function onLevel(){rebuildPiles();visT=0;fdT=0;updHUD()}

/* ================= generación del mapa ================= */
function genWorld(den,lm=1){
 S={map:new Uint8Array(MW*MH),wmat:new Uint8Array(MW*MH),furn:new Map(),doors:new Map(),piles:new Map(),fence:new Map(),houses:[],cars:[],corpses:[],decals:[],fires:[],explored:new Uint8Array(MW*MH),gmin:9*60,lastDay:1,powerOff:ri(3,5),waterOff:ri(5,7),den,lm,ev:{},ref:null,gas:[],wx:{rain:0,on:0,t:ri(420,900)},guide:1,q:{i:0,ch:[],nd:0}};
 const m=S.map;
 for(let y=0;y<MH;y++)for(let x=0;x<MW;x++){const mx=roadM(x),my=roadM(y);let t=G;if(x>=CITYW)t=G;else if(mx<5||my<5)t=ROAD;else if(mx===5||mx===23||my===5||my===23)t=SIDE;m[K(x,y)]=t}
 const parks=[];
 // dos manzanas serán gasolineras (nunca la del centro, donde empiezas)
 const gasB=new Set();while(gasB.size<2){const i=ri(0,4),j=ri(0,4);if(Math.abs(i-2)+Math.abs(j-2)>1)gasB.add(i+','+j)}
 for(let by=10;by<MH;by+=24)for(let bx=10;bx<CITYW;bx+=24){
  const bw=Math.min(17,CITYW-1-bx),bh=Math.min(17,MH-1-by);if(bw<10||bh<10)continue;const r=Math.random();
  if(gasB.has((bx-10)/24+','+(by-10)/24)&&bw>=17&&bh>=17)gasStation(bx,by,bw,bh);else if(r<.6)houseBlock(bx,by,bw,bh);else if(r<.72)store(bx,by,bw,bh,'tienda');else if(r<.81)store(bx,by,bw,bh,'almacen');else parks.push([bx,by,bw,bh]);
 }
 for(const[bx,by,bw,bh]of parks){const cx=bx+bw/2,cy=by+bh/2,rx=rnd(2.8,4),ry=rnd(2.2,3.2);
  for(let y=by;y<by+bh;y++)for(let x=bx;x<bx+bw;x++)if(((x+.5-cx)/rx)**2+((y+.5-cy)/ry)**2<1)m[K(x,y)]=WATER}
 for(const d of S.doors.keys()){const x=d%MW,y=(d/MW)|0;S.doors.get(d).hz=wallish(x-1,y)||wallish(x+1,y)}
 const nearDoor=(x,y)=>{for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){if(oob(x+dx,y+dy))continue;const t=m[K(x+dx,y+dy)];if(t===DOOR||t===WIN||t===WATER&&Math.abs(dx)+Math.abs(dy)<2||t===WALL&&Math.abs(dx)+Math.abs(dy)<2)return true}return false};
 const inPark=(x,y)=>parks.some(p=>x>=p[0]&&y>=p[1]&&x<p[0]+p[2]&&y<p[1]+p[3]);
 for(let y=1;y<MH-1;y++)for(let x=1;x<CITYW;x++){if(m[K(x,y)]!==G)continue;const pr=inPark(x,y)?.22:.05;if(Math.random()<pr&&!nearDoor(x,y))m[K(x,y)]=TREE}
 // coches abandonados
 const COLS=[0x6b2a2a,0x2f4a5c,0x8a8a80,0x3c5a3a,0xb59b5c,0x4a4a4a,0x7a3d1d,0xd0cbbd];
 let tries=0;
 // coches a tamaño real: 4 casillas de largo x 2 de ancho, en su carril
 while(S.cars.length<16&&tries++<700){
  const v=Math.random()<.5,road=4+24*ri(0,4),lo=Math.random()<.5?0:3,along=ri(2,CITYW-7);
  const x=v?road+lo:along,y=v?along:road+lo,w=v?2:4,h=v?4:2;
  let ok=true;for(let yy=y;yy<y+h&&ok;yy++)for(let xx=x;xx<x+w;xx++)if(oob(xx,yy)||m[K(xx,yy)]!==ROAD||S.furn.has(K(xx,yy)))ok=false;if(!ok)continue;
  const ma=v?roadM(y):roadM(x),mb=v?roadM(y+3):roadM(x+3);if(ma<6||mb>22||mb<ma)continue;
  if(S.cars.some(c=>Math.hypot(c.x-x,c.y-y)<7))continue;
  const c={x,y,v,c:pick(COLS),r:(lo?0:Math.PI)+rnd(-.05,.05),mdl:ri(0,2)};
  // posición continua (centro y giro) para poder conducirlos
  c.cx=v?x+1:x+2;c.cy=v?y+2:y+1;c.ry=(v?Math.PI/2:0)+c.r;c.fuel=Math.random()<.6?rnd(.12,.6):0;c.ok=Math.random()<.72?1:0;c.hp=100;c.spd=0;c.it=null;
  S.cars.push(c);
 }
 // que haya al menos 5 coches que arranquen y tengan algo de gasolina
 let good=S.cars.filter(c=>c.ok&&c.fuel>0).length;for(const c of S.cars){if(good>=5)break;if(!(c.ok&&c.fuel>0)){c.ok=1;c.fuel=rnd(.2,.5);good++}}
 S.cars.forEach((c,i)=>carFurn(i,true));
 // mobiliario urbano
 const doorNear=(x,y)=>{for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){if(!oob(x+dx,y+dy)&&m[K(x+dx,y+dy)]===DOOR)return true}return false};
 const free=(x,y,ok,wallOk)=>!oob(x,y)&&ok.includes(m[K(x,y)])&&!S.furn.has(K(x,y))&&(wallOk?!doorNear(x,y):!nearDoor(x,y));
 const put=(x,y,t)=>S.furn.set(K(x,y),{t,it:null,s:0});
 for(let y=1;y<MH-1;y++)for(let x=1;x<MW-1;x++){if(m[K(x,y)]!==SIDE)continue;const mx=roadM(x),my=roadM(y);
  if((mx===5||mx===23)&&my>6&&my<22&&y%8===2&&free(x,y,[SIDE]))put(x,y,'farola');
  else if((my===5||my===23)&&mx>6&&mx<22&&x%8===6&&free(x,y,[SIDE]))put(x,y,'farola')}
 for(const[bx,by,bw,bh]of parks){let n=0,t=0;while(n<3&&t++<60){const x=ri(bx+1,bx+bw-2),y=ri(by+1,by+bh-2);if(free(x,y,[G])&&!free(x+1,y,[WATER])){put(x,y,'banco');n++}}}
 for(const h of S.houses){if(!h.store)continue;let n=0;
  for(let t=0;t<80&&n<3;t++){const s=ri(0,3),x=s<2?ri(h.x0+1,h.x1-1):s===2?h.x0-1:h.x1+1,y=s>=2?ri(h.y0+1,h.y1-1):s===0?h.y0-1:h.y1+1;
   if(free(x,y,[G],1))put(x,y,n===0?'basura':n===1?'cubo':'bidon'),n++}}
 for(const[k,f]of[...S.furn]){const t=m[k];if(['buzon','farola','banco','basura','cubo','bidon'].includes(f.t)&&t!==G&&t!==SIDE)S.furn.delete(k)}
 genRural();
}
// ruido suave para repartir el bosque en manchas
function vnoise(x,y,c,seed){const fx=x/c,fy=y/c,ix=Math.floor(fx),iy=Math.floor(fy),tx=fx-ix,ty=fy-iy,sx=tx*tx*(3-2*tx),sy=ty*ty*(3-2*ty),v=(a,b)=>hs(a*31+seed,b*17+seed*7);
 return(v(ix,iy)*(1-sx)+v(ix+1,iy)*sx)*(1-sy)+(v(ix,iy+1)*(1-sx)+v(ix+1,iy+1)*sx)*sy}
// el campo: carretera que sale de la ciudad, camino de tierra, bosque, estanque y la parcela del refugio
function genRural(){
 const m=S.map,R={x0:162,y0:48,x1:176,y1:60};
 for(let x=CITYW;x<CITYW+5;x++)for(let y=52;y<=56;y++)m[K(x,y)]=ROAD;
 const x0=CITYW+5,pathY=x=>{const t=(x-x0)/(R.x0-x0);return Math.round(54+t+Math.sin(t*Math.PI*2.2)*2.4*Math.sin(t*Math.PI))};
 for(let x=x0;x<=R.x0;x++){const cy=pathY(x);for(let dy=-1;dy<=1;dy++)m[K(x,cy+dy)]=DIRT}
 for(let x=R.x0;x<=169;x++)m[K(x,55)]=DIRT;for(let x=R.x0;x<=R.x0+2;x++){m[K(x,54)]=DIRT;m[K(x,56)]=DIRT}
 // cabaña de madera
 const box=(x0,y0,x1,y1,fl)=>{for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)m[K(x,y)]=x===x0||x===x1||y===y0||y===y1?WALL:fl};
 box(166,49,172,54,WOOD);
 const door=(x,y,hp)=>{m[K(x,y)]=DOOR;S.doors.set(K(x,y),{hp,max:hp,bar:0})},win=(x,y)=>{m[K(x,y)]=WIN;S.doors.set(K(x,y),{hp:15,max:15,bar:0,win:1})};
 door(169,54,60);win(166,51);win(172,51);win(168,49);
 const put=(x,y,t,it)=>S.furn.set(K(x,y),{t,it:it||null,s:0});
 put(167,50,'cama');put(171,50,'estufa');put(170,50,'mesa');
 put(171,53,'estanteria',[mk('olla'),mk('lata'),mk('agua')]);put(167,53,'armario',[mk('camiseta'),mk('camiseta'),mk('trapos'),mk('linterna')]);
 S.houses.push({x0:166,y0:49,x1:172,y1:54,rooms:[{x0:167,y0:50,x1:171,y1:53,role:'b'}],cabin:1});
 // cobertizo con herramientas
 box(172,56,175,59,WOOD);door(172,57,45);
 put(174,57,'estanteria',[mk('hacha'),mk('sierra'),mk('martillo'),mk('clavos',30)]);put(174,58,'almacen',[mk('mechero'),mk('trapos'),mk('gasolina'),mk('lata'),mk('tablon'),mk('tablon')]);
 S.houses.push({x0:172,y0:56,x1:175,y1:59,rooms:[],shed:1});
 // pozo (roto) y algunos árboles dentro de la parcela
 put(165,58,'pozo');
 for(const[x,y]of[[163,50],[174,51],[164,60],[169,59],[176,49]])m[K(x,y)]=TREE;
 // estanque
 for(let y=66;y<=80;y++)for(let x=176;x<=190;x++)if(((x+.5-183)/4.4)**2+((y+.5-73)/3.3)**2<1)m[K(x,y)]=WATER;
 // bosque en manchas, con claros junto a los caminos
 const nearPath=(x,y)=>{for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){if(oob(x+dx,y+dy))continue;const t=m[K(x+dx,y+dy)];if(t===DIRT||t===ROAD||t===WATER)return true}return false};
 for(let y=1;y<MH-1;y++)for(let x=CITYW;x<MW-1;x++){if(m[K(x,y)]!==G)continue;if(x>=R.x0-3&&x<=R.x1+3&&y>=R.y0-3&&y<=R.y1+3)continue;if(nearPath(x,y))continue;
  const n=vnoise(x,y,9,3),pr=x<CITYW+4?.03:.05+.42*clamp((n-.32)/.4,0,1);if(Math.random()<pr)m[K(x,y)]=TREE}
 S.ref={...R,cx:169,cy:56,cabin:[169,52],shed:[174,57],well:0,wellP:[165,58],gate:[R.x0,55],edge:[R.x0,50]};
 addUpstairs();
}
function houseBlock(bx,by,bw,bh){
 if(Math.random()<.5){const lw=Math.floor((bw-1)/2);lot(bx,by,lw,bh);lot(bx+lw+1,by,bw-lw-1,bh)}
 else{const lh=Math.floor((bh-1)/2);lot(bx,by,bw,lh);lot(bx,by+lh+1,bw,bh-lh-1)}
}
function lot(x,y,w,h){let hw,hh;if(h>w){hw=Math.min(w,ri(7,9));hh=Math.min(h,ri(9,12))}else{hh=Math.min(h,ri(7,9));hw=Math.min(w,ri(9,12))}buildHouse(x+ri(0,w-hw),y+ri(0,h-hh),hw,hh)}
function buildHouse(x0,y0,w,h){
 const m=S.map,tr=w>h,U=tr?h:w,V=tr?w:h;
 const P2=(u,v)=>tr?[x0+v,y0+u]:[x0+u,y0+v];
 const set=(u,v,t)=>{const[x,y]=P2(u,v);m[K(x,y)]=t};
 for(let v=0;v<V;v++)for(let u=0;u<U;u++)set(u,v,(u===0||v===0||u===U-1||v===V-1)?WALL:WOOD);
 const gaps=[],junc=[];const sv=Math.floor(V/2)+ri(-1,0);
 for(let u=0;u<U;u++)set(u,sv,WALL);
 const su=U>=8?Math.floor(U/2):-1;let gu;do{gu=ri(1,U-2)}while(gu===su);
 set(gu,sv,WOOD);gaps.push(P2(gu,sv));junc.push(P2(0,sv),P2(U-1,sv));
 const rect=(u0,v0,u1,v1,role)=>{const a=P2(u0,v0),b=P2(u1,v1);return{x0:Math.min(a[0],b[0]),y0:Math.min(a[1],b[1]),x1:Math.max(a[0],b[0]),y1:Math.max(a[1],b[1]),role}};
 const rooms=[rect(1,1,U-2,sv-1,'k')];
 if(su>0){for(let v=sv;v<V;v++)set(su,v,WALL);const gv=ri(sv+1,V-2);set(su,gv,WOOD);gaps.push(P2(su,gv));junc.push(P2(su,V-1));rooms.push(rect(1,sv+1,su-1,V-2,'b'),rect(su+1,sv+1,U-2,V-2,'s'))}
 else rooms.push(rect(1,sv+1,U-2,V-2,'b'));
 const per=[];for(let u=1;u<U-1;u++)per.push(P2(u,0),P2(u,V-1));for(let v=1;v<V-1;v++)per.push(P2(0,v),P2(U-1,v));
 const cand=per.filter(([x,y])=>!junc.some(j=>j[0]===x&&j[1]===y)&&!oob(x-1,y-1)&&!oob(x+1,y+1));
 for(let i=cand.length-1;i>0;i--){const j=ri(0,i);[cand[i],cand[j]]=[cand[j],cand[i]]}
 const nd=Math.random()<.45?2:1,placed=[];
 for(const[x,y]of cand){if(placed.length>=nd)break;if(placed.some(p=>Math.abs(p[0]-x)+Math.abs(p[1]-y)<4))continue;m[K(x,y)]=DOOR;S.doors.set(K(x,y),{hp:60,max:60,bar:0});placed.push([x,y])}
 let nw=ri(3,5);
 for(const[x,y]of cand){if(nw<=0)break;const k=K(x,y);if(m[k]!==WALL)continue;if(placed.some(p=>Math.abs(p[0]-x)+Math.abs(p[1]-y)<2))continue;
  if(m[K(x-1,y)]===WIN||m[K(x+1,y)]===WIN||m[K(x,y-1)]===WIN||m[K(x,y+1)]===WIN)continue;m[k]=WIN;S.doors.set(k,{hp:15,max:15,bar:0,win:1});nw--}
 const nearD=(x,y)=>{for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){if(m[K(x+dx,y+dy)]===DOOR)return true;if(gaps.some(g=>g[0]===x+dx&&g[1]===y+dy))return true}return false};
 const place=(r,t)=>{const c=[];for(let y=r.y0;y<=r.y1;y++)for(let x=r.x0;x<=r.x1;x++){const k=K(x,y);if(S.furn.has(k)||nearD(x,y))continue;
  if(m[K(x-1,y)]===WALL||m[K(x+1,y)]===WALL||m[K(x,y-1)]===WALL||m[K(x,y+1)]===WALL)c.push(k)}if(c.length)S.furn.set(pick(c),{t,it:null,s:0})};
 const fill=(r,t)=>{for(let y=r.y0;y<=r.y1;y++)for(let x=r.x0;x<=r.x1;x++)m[K(x,y)]=t};
 const ch=p=>Math.random()<p;
 for(const r of rooms){
  const area=(r.x1-r.x0+1)*(r.y1-r.y0+1);
  if(r.role==='s'&&area<=12&&ch(.6))r.role='w'; // salón pequeño -> baño
  if(r.role==='k'){fill(r,TILE);place(r,'nevera');place(r,'cocina');place(r,'cocina');if(ch(.5))place(r,'lavadora');if(area>14&&ch(.5))place(r,'mesa')}
  else if(r.role==='b'){fill(r,CARPET);place(r,'cama');place(r,'armario');place(r,'mesita');if(ch(.6))place(r,'comoda');if(ch(.35))place(r,'escritorio');if(su<0)place(r,'estanteria')}
  else if(r.role==='w'){fill(r,TILE);place(r,'banera');place(r,'inodoro');place(r,'lavabo')}
  else{place(r,'estanteria');place(r,'sofa');if(ch(.7))place(r,'tv');if(ch(.6))place(r,'sillon');if(ch(.5))place(r,'lampara');if(ch(.35))place(r,'escritorio')}
 }
 // buzón delante de la puerta principal
 const dp=placed[0];if(dp){for(const[dx,dy]of D4){const ox=dp[0]+dx*2,oy=dp[1]+dy*2;if(oob(ox,oy)||m[K(dp[0]+dx,dp[1]+dy)]!==G)continue;
  for(const sd of[-1,1]){const bx=ox+(dy?sd:0),by=oy+(dx?sd:0);if(!oob(bx,by)&&m[K(bx,by)]===G&&!S.furn.has(K(bx,by))){S.furn.set(K(bx,by),{t:'buzon',it:null,s:0});break}}break}}
 S.houses.push({x0,y0,x1:x0+w-1,y1:y0+h-1,rooms});
}
// gasolinera: explanada de asfalto, marquesina con 4 surtidores y una tienda al fondo
function gasStation(bx,by,bw,bh){const m=S.map;
 for(let y=by;y<by+bh;y++)for(let x=bx;x<bx+bw;x++)m[K(x,y)]=ROAD;
 store(bx+8,by+1,9,10,'tienda');S.houses[S.houses.length-1].gas=1;
 for(const[x,y]of[[bx+3,by+5],[bx+3,by+10],[bx+6,by+5],[bx+6,by+10]])S.furn.set(K(x,y),{t:'surtidor',fuel:rnd(1.5,3.5)});
 S.gas.push({x0:bx+1,y0:by+3,x1:bx+7,y1:by+12})}
function store(bx,by,bw,bh,kind){
 const m=S.map,x0=bx+1,y0=by+1,w=bw-2,h=bh-2;
 for(let y=y0;y<y0+h;y++)for(let x=x0;x<x0+w;x++){const e=x===x0||y===y0||x===x0+w-1||y===y0+h-1;m[K(x,y)]=e?WALL:SFLOOR;if(e)S.wmat[K(x,y)]=1}
 const side=ri(0,3),len=side<2?w:h,mid=Math.floor(len/2);
 const E=(s,i)=>s===0?[x0+i,y0]:s===1?[x0+i,y0+h-1]:s===2?[x0,y0+i]:[x0+w-1,y0+i];
 const door=(x,y)=>{m[K(x,y)]=DOOR;S.doors.set(K(x,y),{hp:90,max:90,bar:0})};
 door(...E(side,mid-1));door(...E(side,mid));door(...E(side^1,Math.floor((side<2?w:h)/2)));
 for(let i=2;i<len-2;i+=2){if(i>=mid-2&&i<=mid+1)continue;const[x,y]=E(side,i);m[K(x,y)]=WIN;S.doors.set(K(x,y),{hp:20,max:20,bar:0,win:1})}
 const midY=y0+Math.floor(h/2);
 for(let x=x0+2;x<=x0+w-3;x+=3)for(let y=y0+3;y<=y0+h-4;y++){if(side<2?y===midY:Math.abs(y-midY)<1)continue;if(side>=2&&(x<=x0+2&&side===2||x>=x0+w-3&&side===3))continue;S.furn.set(K(x,y),{t:kind,it:kind==='tienda'?rollLoot(kind):null,s:0})}
 if(kind==='tienda'){const c=side===0?[x0+1,y0+h-2]:[x0+1,y0+1];S.furn.set(K(c[0],c[1]),{t:'caja',it:null,s:0});
  // neveras de bebidas contra la pared del fondo
  const os=side^1,L2=os<2?w:h;for(const f of[.3,.55,.75]){const i=Math.round(L2*f);const[wx,wy]=E(os,i);const ix=wx+(os===2?1:os===3?-1:0),iy=wy+(os===0?1:os===1?-1:0);const k=K(ix,iy);if(!S.furn.has(k)&&m[k]===SFLOOR)S.furn.set(k,{t:'frigo',it:null,s:0})}}
 S.houses.push({x0,y0,x1:x0+w-1,y1:y0+h-1,rooms:[],store:1});
}

/* ================= objetos e inventario ================= */
const mk=(id,q)=>ITEMS[id].k==='w'?{id,d:ITEMS[id].dur}:ITEMS[id].stack?{id,q:q||ri(8,25)}:{id};
const iw=it=>ITEMS[it.id].w*(it.q||1);
function rollLoot(t){const L=LOOT[t];if(!L)return[];let n=ri(L[0],L[1]);const lm=S&&S.lm||1;if(lm<1)n=Math.floor(n*lm+Math.random());if(P&&Math.random()<.07*lv('rebuscar'))n++;const out=[],ents=Object.entries(L[2]),tot=ents.reduce((s,e)=>s+e[1],0);
 for(let i=0;i<n;i++){let r=Math.random()*tot;for(const[id,w]of ents){r-=w;if(r<=0){out.push(mk(id));break}}}return out}
const lv=s=>P?P.sk[s].l:0;
const invW=()=>P.inv.reduce((s,i)=>s+iw(i),0);
const cap=()=>10+lv('fuerza')*.6+(has('mochila')?12:0);
const count=id=>P.inv.reduce((s,i)=>s+(i.id===id?(i.q||1):0),0);
const has=id=>P.inv.some(i=>i.id===id);
function addItem(it){if(ITEMS[it.id].stack){const e=P.inv.find(i=>i.id===it.id);if(e){e.q+=it.q;return}}P.inv.push(it)}
function removeN(id,n){for(let i=P.inv.length-1;i>=0&&n>0;i--){const it=P.inv[i];if(it.id!==id)continue;if(it.q){const t=Math.min(it.q,n);it.q-=t;n-=t;if(it.q<=0)P.inv.splice(i,1)}else{if(P.wep===it)P.wep=null;P.inv.splice(i,1);n--}}}
function give(it){if(invW()+iw(it)>cap()*1.4){dropAt(it);toast('No te cabe: lo dejas en el suelo');return}addItem(it)}
function dropAt(it){const k=KL(P,P.x,P.y);const a=S.piles.get(k)||[];a.push(it);S.piles.set(k,a);W3&&rebuildPiles()}
const wep=()=>P.wep?ITEMS[P.wep.id]:FIST;

/* ================= audio ================= */
const SFXN=['groan','growl','dooropen','doorclose','bang','glass','swing','hitblunt','hitblade','hurt','hammer','chop','eat','drink','pickup','search','sting','fall','saw'];
const LOOPN=['day','night','fire','m_explore','m_tension'];
const AU={ctx:null,b:{},raw:{},L:{}};
async function prefetch(onp){const all=[...SFXN,...LOOPN];let n=0;await Promise.all(all.map(async f=>{try{const r=await fetch('snd/'+f+'.mp3');AU.raw[f]=await r.arrayBuffer()}catch(e){}onp(++n/all.length)}))}
function audioInit(){
 if(AU.ctx){AU.ctx.resume&&AU.ctx.resume();return}
 const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;
 const C=new AC();AU.ctx=C;AU.master=C.createGain();AU.master.connect(C.destination);
 for(const g of['sfx','mus','amb']){AU[g]=C.createGain();AU[g].connect(AU.master)}applyVol();
 const nb=C.createBuffer(1,C.sampleRate*.12,C.sampleRate),nd=nb.getChannelData(0);for(let i=0;i<nd.length;i++)nd[i]=(Math.random()*2-1)*Math.pow(1-i/nd.length,2.5);AU.noise=nb;
 for(const n in AU.raw){C.decodeAudioData(AU.raw[n].slice(0)).then(b=>{AU.b[n]=b;if(LOOPN.includes(n))startLoop(n)}).catch(()=>{})}
}
function applyVol(){if(!AU.ctx)return;AU.sfx.gain.value=SET.sfx;AU.amb.gain.value=SET.sfx*.8;AU.mus.gain.value=SET.mus}
function startLoop(n){const C=AU.ctx,s=C.createBufferSource();s.buffer=AU.b[n];s.loop=true;const g=C.createGain();g.gain.value=0;s.connect(g);g.connect(n[0]==='m'?AU.mus:AU.amb);s.start();AU.L[n]={s,g}}
function loopTo(n,v){const l=AU.L[n];if(l)l.g.gain.setTargetAtTime(v,AU.ctx.currentTime,.6)}
function sfx(n,vol=1,pan=0,rate=1){const C=AU.ctx;if(!C||!AU.b[n]||vol<.01)return;const s=C.createBufferSource();s.buffer=AU.b[n];s.playbackRate.value=rate;const g=C.createGain();g.gain.value=vol;s.connect(g);
 if(C.createStereoPanner){const p=C.createStereoPanner();p.pan.value=clamp(pan,-1,1);g.connect(p);p.connect(AU.sfx)}else g.connect(AU.sfx);s.start()}
function sfxAt(n,x,y,vol=1,range=28){if(!P)return;const d=Math.hypot(x-P.x,y-P.y);if(d>range)return;const sx=((x-P.x)-(y-P.y))*.7071;sfx(n,vol*Math.pow(1-d/range,1.6),sx/10,rnd(.9,1.08))}
function step(vol){const C=AU.ctx;if(!C||!AU.noise)return;const s=C.createBufferSource();s.buffer=AU.noise;const f=C.createBiquadFilter();f.type='bandpass';f.frequency.value=rnd(500,900);f.Q.value=.8;const g=C.createGain();g.gain.value=vol;s.connect(f);f.connect(g);g.connect(AU.sfx);s.start()}
function chime(){const C=AU.ctx;if(!C)return;[523,659,784].forEach((f,i)=>{const o=C.createOscillator(),g=C.createGain();o.type='triangle';o.frequency.value=f;g.gain.setValueAtTime(0,C.currentTime+i*.09);g.gain.linearRampToValueAtTime(.12,C.currentTime+i*.09+.02);g.gain.exponentialRampToValueAtTime(.001,C.currentTime+i*.09+.6);o.connect(g);g.connect(AU.sfx);o.start(C.currentTime+i*.09);o.stop(C.currentTime+i*.09+.7)})}
function updAudio(dt){
 if(!AU.ctx)return;
 const chasing=Z.some(z=>z.st==='c'&&Math.hypot(z.x-P.x,z.y-P.y)<16);
 if(chasing)tensHold=10;else tensHold-=dt;
 tension=clamp(tension+(tensHold>0?.6:-.25)*dt,0,1);
 const m=paused||dead?.15:1;
 loopTo('m_explore',(1-tension)*.55*m);loopTo('m_tension',tension*.7*m);
 const night=1-light;loopTo('day',(1-night)*.55);loopTo('night',night*.6);
 let fd=99;for(const f of S.fires)fd=Math.min(fd,Math.hypot(f.x+.5-P.x,f.y+.5-P.y));loopTo('fire',fd<12?.8*(1-fd/12):0);
}

/* ================= three.js ================= */
const R=new THREE.WebGLRenderer({canvas:$('gl'),antialias:true,stencil:true,powerPreference:'high-performance'});
R.outputColorSpace=THREE.SRGBColorSpace;R.shadowMap.enabled=SET.q>0;R.shadowMap.type=THREE.PCFShadowMap;
const scene=new THREE.Scene();scene.background=new THREE.Color(0x0a0c0b);
const cam=new THREE.OrthographicCamera(-10,10,10,-10,.1,400);
const CAMOFF=new THREE.Vector3(30,37,30),camT=new THREE.Vector3(56,0,56);
const hemi=new THREE.HemisphereLight(0xd6dde6,0x3b3426,1);scene.add(hemi);
const sun=new THREE.DirectionalLight(0xfff0d8,2);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);sun.shadow.bias=-.0008;sun.shadow.normalBias=.03;scene.add(sun,sun.target);
const plight=new THREE.PointLight(0xffd7a8,0,8,1.2);scene.add(plight);
const flash=new THREE.SpotLight(0xfff1d0,0,20,.5,.55,1);scene.add(flash,flash.target);
const fireL=[new THREE.PointLight(0xff8a3a,0,11,1.3),new THREE.PointLight(0xff8a3a,0,11,1.3)];fireL.forEach(l=>scene.add(l));
const visData=new Uint8Array(MW*MH*4);const visTex=new THREE.DataTexture(visData,MW,MH,THREE.RGBAFormat);visTex.magFilter=visTex.minFilter=THREE.LinearFilter;visTex.needsUpdate=true;
const vis=new Uint8Array(MW*MH),visList=[];
const U={uVis:{value:visTex},uP:{value:new THREE.Vector2(56,56)},uMapSz:{value:new THREE.Vector2(MW,MH)},uPL:{value:0}};
let texLoaded=0;const TEXN=['grass','asphalt','sidewalk','wood','store','siding','brick','roof','tile','carpet','dirt','gravel','weeds','wp1','wp2','door1','door2','plank','decals.webp','fx.webp','trees.webp','window.webp','goods.webp'];
const TL=new THREE.TextureLoader();
const TX={};const fxClones=[];
for(const f of TEXN){const n=f.split('.')[0];const t=TL.load('tex/'+(f.includes('.')?f:f+'.jpg'),()=>{texLoaded++;if(n==='fx')fxClones.forEach(c=>c.needsUpdate=true)});t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=Math.min(4,R.capabilities.getMaxAnisotropy());TX[n]=t}
for(const n of['decals','fx','trees','window','door1','door2','plank','goods'])TX[n].wrapS=TX[n].wrapT=THREE.ClampToEdgeWrapping;
// mapa de interiores: qué papel pintado ve cada cara de muro (0 fachada, 1 rayas, 2 flores, 3 azulejo)
const inData=new Uint8Array(MW*MH*4);const inTex=new THREE.DataTexture(inData,MW,MH,THREE.RGBAFormat);inTex.magFilter=inTex.minFilter=THREE.NearestFilter;
// ruido suave precalculado (128x128, se repite) para mezclar hierba, maleza y tierra sin coste en el móvil
const noiseTex=(()=>{const N=128,d=new Uint8Array(N*N*4);const oct=(cells,seed)=>{const g=[];for(let i=0;i<cells*cells;i++)g.push(hs(i,seed));
  return(x,y)=>{const fx=x/N*cells,fy=y/N*cells,ix=Math.floor(fx),iy=Math.floor(fy),tx=fx-ix,ty=fy-iy,sx=tx*tx*(3-2*tx),sy=ty*ty*(3-2*ty);
   const v=(a,b)=>g[((b%cells+cells)%cells)*cells+((a%cells+cells)%cells)];return(v(ix,iy)*(1-sx)+v(ix+1,iy)*sx)*(1-sy)+(v(ix,iy+1)*(1-sx)+v(ix+1,iy+1)*sx)*sy}};
 const a1=oct(16,3),a2=oct(48,5),b1=oct(12,7),b2=oct(40,9);
 for(let y=0;y<N;y++)for(let x=0;x<N;x++){const i=(y*N+x)*4;d[i]=Math.round((a1(x,y)*.65+a2(x,y)*.35)*255);d[i+1]=Math.round((b1(x,y)*.7+b2(x,y)*.3)*255);d[i+3]=255}
 const t=new THREE.DataTexture(d,N,N,THREE.RGBAFormat);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.magFilter=t.minFilter=THREE.LinearFilter;t.needsUpdate=true;return t})();
const VNOISE=`float hh2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vno(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hh2(i),hh2(i+vec2(1,0)),f.x),mix(hh2(i+vec2(0,1)),hh2(i+vec2(1,1)),f.x),f.y);}
`;
function patch(mat,o={}){
 mat.onBeforeCompile=sh=>{
  Object.assign(sh.uniforms,U);if(o.ws)sh.uniforms.uTS={value:o.ws};
  if(o.ground)Object.assign(sh.uniforms,{uWeeds:{value:TX.weeds},uDirt:{value:TX.dirt},uNoise:{value:noiseTex}});
  if(o.wall)Object.assign(sh.uniforms,{uIn:{value:inTex},uWp1:{value:TX.wp1},uWp2:{value:TX.wp2},uTile:{value:TX.tile},uVY:{value:o.wall}});
  sh.vertexShader='varying vec3 vWP;\nuniform vec2 uP;\nuniform float uPL;\n'+(o.fade===2?'varying float vFd;\n':'')+(o.wall?'varying vec3 vWN;\n':'')+(o.cell?'attribute vec2 aCell;\nvarying vec2 vCell;\n':'')+sh.vertexShader.replace('#include <project_vertex>',`
   vec4 mvPosition=vec4(transformed,1.0);
   #ifdef USE_INSTANCING
   mvPosition=instanceMatrix*mvPosition;
   #endif
   vec4 wpos=modelMatrix*mvPosition;
   ${o.cut?`{
   #ifdef USE_INSTANCING
   vec4 org=modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.);
   #else
   vec4 org=modelMatrix*vec4(0.,0.,0.,1.);
   #endif
   vec2 dd=org.xz-uP;float al=(dd.x+dd.y)*0.7071;float pe=abs(dd.x-dd.y)*0.7071;if(${o.cutL?'true':'uPL<.5'}&&al>0.25&&al<6.5&&pe<4.6)wpos.y=min(wpos.y,${o.cutL?`uPL>.5?${(FH+.4).toFixed(2)}:.4`:'0.4'});}`:''}
   ${o.fade===2?`{
   #ifdef USE_INSTANCING
   vec4 og=modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.);
   #else
   vec4 og=modelMatrix*vec4(0.,0.,0.,1.);
   #endif
   vec2 d2=og.xz-uP;float a2=(d2.x+d2.y)*0.7071;float p2=abs(d2.x-d2.y)*0.7071;
   vFd=smoothstep(-.15,.45,a2)*(1.-smoothstep(2.5,3.3,a2))*(1.-smoothstep(1.25,2.05,p2));}`:''}
   ${o.wall?`
   #ifdef USE_INSTANCING
   vWN=normalize((modelMatrix*instanceMatrix*vec4(objectNormal,0.)).xyz);
   #else
   vWN=normalize((modelMatrix*vec4(objectNormal,0.)).xyz);
   #endif`:''}
   ${o.cell?'vCell=aCell;':''}
   vWP=wpos.xyz;mvPosition=viewMatrix*wpos;gl_Position=projectionMatrix*mvPosition;`);
  sh.fragmentShader=(o.fade===2?'varying float vFd;\n':'')+'varying vec3 vWP;\nuniform sampler2D uVis;\nuniform vec2 uMapSz;\nuniform vec2 uP;\n'+(o.ws?'uniform float uTS;\n':'')
   +(o.ground?'uniform sampler2D uWeeds;uniform sampler2D uDirt;uniform sampler2D uNoise;\n':'')
   +(o.wall?'varying vec3 vWN;uniform sampler2D uIn;uniform sampler2D uWp1;uniform sampler2D uWp2;uniform sampler2D uTile;uniform float uVY;\n':'')
   +(o.cell?'varying vec2 vCell;\n':'')+sh.fragmentShader;
  let mf=null;
  if(o.ground)mf=`vec2 gp=vWP.xz;vec4 cg=texture2D(map,gp*uTS);vec4 cw=texture2D(uWeeds,gp*.21);vec4 cd=texture2D(uDirt,gp*.27);
   vec4 nz=texture2D(uNoise,gp*.0125);float n1=nz.r,n2=nz.g;
   vec4 c=mix(cg,cw,smoothstep(.5,.64,n1));c=mix(c,cd,smoothstep(.6,.72,n2));diffuseColor*=c;`;
  else if(o.ws)mf=`vec4 sampledDiffuseColor=texture2D(map,vWP.xz*uTS);diffuseColor*=sampledDiffuseColor;`;
  else if(o.wall)mf=`vec2 wuv=vec2(abs(vWN.x)>.5?vWP.z:vWP.x,vWP.y);
   float wid=floor(texture2D(uIn,(vWP.xz+vWN.xz*.55)/uMapSz).g*255.+.5);
   vec4 ce=texture2D(map,vec2(wuv.x,wuv.y*uVY));vec4 c1=texture2D(uWp1,wuv*.72);vec4 c2=texture2D(uWp2,wuv*.66);vec4 c3=texture2D(uTile,wuv*.5);
   vec4 c=wid<.5?ce:wid<1.5?c1:wid<2.5?c2:c3;if(wid>.5&&vWP.y<.12)c.rgb*=.55;diffuseColor*=c;`;
  else if(o.cell)mf=`vec4 sampledDiffuseColor=texture2D(map,(vCell+vMapUv)/vec2(${o.cell[0]}.,${o.cell[1]}.));diffuseColor*=sampledDiffuseColor;`;
  if(mf)sh.fragmentShader=sh.fragmentShader.replace('#include <map_fragment>',`#ifdef USE_MAP
   ${mf}
   #endif`);
  if(o.dither)sh.fragmentShader=sh.fragmentShader.replace('void main() {',`void main() {
   {vec2 dd=vWP.xz-uP;float al=(dd.x+dd.y)*0.7071;float pe=abs(dd.x-dd.y)*0.7071;
    float ign=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715))));
    if(al>-1.2&&al<9.0&&pe<4.2+al*0.25&&ign<0.72)discard;}`);
  sh.fragmentShader=sh.fragmentShader.replace('#include <dithering_fragment>',`
   {float vv=clamp(texture2D(uVis,vWP.xz/uMapSz).r*1.2,0.0,1.0);${o.fogMin?`vv=max(vv,${o.fogMin.toFixed(2)});`:''}
    float g=dot(gl_FragColor.rgb,vec3(.299,.587,.114));vec3 dim=mix(vec3(g),gl_FragColor.rgb,.45)*vec3(.6,.63,.74);
    gl_FragColor.rgb=mix(dim,gl_FragColor.rgb,vv);}
   ${o.fade===1?`{vec2 dd=vWP.xz-uP;float al=(dd.x+dd.y)*0.7071;float pe=abs(dd.x-dd.y)*0.7071;
    float fdv=smoothstep(-1.7,-.5,al)*(1.-smoothstep(8.,9.6,al))*(1.-smoothstep(3.2+al*.25,4.8+al*.25,pe));gl_FragColor.a*=1.-${(o.fadeK||.75).toFixed(2)}*fdv;}`:''}
   ${o.fade===2?`gl_FragColor.a*=1.-${(o.fadeK||.7).toFixed(2)}*vFd;`:''}
   #include <dithering_fragment>`);
 };
 mat.customProgramCacheKey=()=>JSON.stringify(o);
 return mat;
}
// sombra recortada para materiales con atlas (árboles)
function cellDepth(map,cell,alphaTest){const m=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking,map,alphaTest});
 m.onBeforeCompile=sh=>{sh.vertexShader='attribute vec2 aCell;\nvarying vec2 vCell;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvCell=aCell;');
  sh.fragmentShader='varying vec2 vCell;\n'+sh.fragmentShader.replace('#include <map_fragment>',`#ifdef USE_MAP
   diffuseColor*=texture2D(map,(vCell+vMapUv)/vec2(${cell[0]}.,${cell[1]}.));
   #endif`)};m.customProgramCacheKey=()=>'cd'+cell;return m}
const LM=(o,p)=>patch(new THREE.MeshLambertMaterial(o),p||{});
// contorno estilo Project Zomboid: se pinta la cara trasera desplazada hacia fuera en pantalla (grosor fijo en píxeles)
const RES=new THREE.Vector2(1,1);
function hullMat(col,px){return new THREE.ShaderMaterial({uniforms:{uC:{value:new THREE.Color(col)},uPx:{value:px},uRes:{value:RES}},side:THREE.BackSide,
 vertexShader:`#include <common>
#include <skinning_pars_vertex>
uniform float uPx;uniform vec2 uRes;
void main(){
#include <beginnormal_vertex>
#include <skinbase_vertex>
#include <skinnormal_vertex>
#include <begin_vertex>
#include <skinning_vertex>
 vec4 wp=modelMatrix*vec4(transformed,1.);vec4 cp=projectionMatrix*viewMatrix*wp;
 vec3 vn=mat3(viewMatrix)*normalize(mat3(modelMatrix)*objectNormal);vec2 n2=(projectionMatrix*vec4(vn,0.)).xy;float l=length(n2);
 if(l>1e-5)cp.xy+=n2/l*min(1.,l*6.)*uPx*2./uRes*cp.w;gl_Position=cp;}`,
 fragmentShader:`uniform vec3 uC;void main(){gl_FragColor=vec4(uC,1.);}`})}
const HULLZ=hullMat(0xf2c94c,2.6),HULLF=hullMat(0xf6e3a1,2.2);
// el zombi marca la plantilla y su contorno solo se pinta fuera: así no salen líneas por dentro del cuerpo
Object.assign(HULLZ,{stencilWrite:true,stencilRef:1,stencilFunc:THREE.NotEqualStencilFunc,stencilZPass:THREE.KeepStencilOp});
const DOOREM=0x2a1d10;
const MAT={
 grass:LM({map:TX.grass},{ws:.25,ground:1}),asphalt:LM({map:TX.asphalt},{ws:.25}),sidewalk:LM({map:TX.sidewalk},{ws:.5}),wood:LM({map:TX.wood},{ws:.5}),
 kitchen:LM({map:TX.tile},{ws:.45}),store:LM({map:TX.store},{ws:.34}),carpet:LM({map:TX.carpet},{ws:.4}),gravel:LM({map:TX.gravel},{ws:.33}),
 water:LM({color:0x1d2a28},{}),lane:LM({color:0xa8913f},{}),
 siding:LM({map:TX.siding},{cut:1,wall:.478}),sidingU:LM({map:TX.siding},{cut:1,cutL:1,wall:.478}),wtopU:LM({color:0x2a2522},{cut:1,cutL:1}),brick:LM({map:TX.brick},{cut:1,wall:.5}),wtop:LM({color:0x2a2522},{cut:1}),
 door1:LM({map:TX.door1,emissive:DOOREM},{cut:1,fogMin:.85}),door2:LM({map:TX.door2,emissive:DOOREM},{cut:1,fogMin:.85}),doorE:LM({color:0x4a3828,emissive:DOOREM},{cut:1,fogMin:.85}),
 plank:LM({map:TX.plank},{cut:1,fogMin:.6}),window:LM({map:TX.window,transparent:true,side:THREE.DoubleSide,depthWrite:false,emissive:0x101418},{cut:1,fogMin:.8}),windowU:LM({map:TX.window,transparent:true,side:THREE.DoubleSide,depthWrite:false,emissive:0x101418},{cut:1,cutL:1,fogMin:.8}),
 furn:LM({color:0xffffff,transparent:true},{fade:2}),trunk:LM({color:0x4a3626},{}),
 tree:LM({map:TX.trees,alphaTest:.42,side:THREE.DoubleSide,transparent:true},{fade:1,fadeK:.72,cell:[3,1]}),
 roof:LM({map:TX.roof,transparent:true},{fade:1,fadeK:.8,fogMin:.55}),roofE:LM({map:TX.siding,transparent:true},{fade:1,fadeK:.8,fogMin:.55}),flat:LM({color:0x56524c,transparent:true},{fade:1,fadeK:.8,fogMin:.55}),
 goods:LM({map:TX.goods,transparent:true},{fade:2,cell:[1,8]}),
 car:LM({color:0xffffff},{}),pile:LM({color:0x7a5a33},{}),
 decal:LM({map:TX.decals,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2},{cell:[4,4]}),
 dirtm:LM({map:TX.dirt},{ws:.27}),fplank:LM({map:TX.plank},{fogMin:.5}),fpost:LM({map:TX.wood,color:0x8a6a4a},{fogMin:.5}),
 flog:LM({map:TX.wood,color:0x6e5038},{cut:1,fogMin:.5}),gate:LM({map:TX.plank,color:0xd8c8b0},{fogMin:.5}),rope:LM({color:0xd9b54a,emissive:0x3a2a08},{}),
 stone:LM({map:TX.brick,color:0xb8b0a4},{}),wellw:LM({color:0x0e1a1c},{}),
 canopy:LM({color:0xe6e1d6,transparent:true},{fade:1,fadeK:.85,fogMin:.55}),canopyR:LM({color:0xb8402e,transparent:true},{fade:1,fadeK:.85,fogMin:.55}),pillar:LM({color:0xcfcac0},{fogMin:.5})
};
const TREEDEPTH=cellDepth(TX.trees,[3,1],.42);
const GEO={plane:new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2),box:new THREE.BoxGeometry(1,1,1).translate(0,.5,0)};
const _m=new THREE.Matrix4(),_m2=new THREE.Matrix4(),_m3=new THREE.Matrix4(),_q=new THREE.Quaternion(),_e=new THREE.Euler(),_v=new THREE.Vector3(),_s=new THREE.Vector3(),_c=new THREE.Color(),ONE=new THREE.Vector3(1,1,1);
function setI(m,i,x,y,z,ry,sx,sy,sz){_e.set(0,ry||0,0);_q.setFromEuler(_e);_m.compose(_v.set(x,y,z),_q,_s.set(sx??1,sy??1,sz??1));m.setMatrixAt(i,_m)}
let W3=null;
function IM(geo,mat,n,sh=true){const m=new THREE.InstancedMesh(geo,mat,Math.max(1,n));m.count=n;m.castShadow=sh;m.receiveShadow=true;m.frustumCulled=false;W3.g.add(m);return m}
function floorOf(x,y){const k=K(x,y),t=S.map[k];if(t===G||t===ROAD||t===SIDE||t===DIRT||indoorT(t)||t===WATER)return t;if(t===TREE)return G;if(t===STAIR)return WOOD;if(fenceT(t)){const f=S.fence.get(k);return f&&f.b!==undefined?f.b:G}
 if(t===DOOR||t===DOPEN||t===DBROK){for(const[dx,dy]of D4){if(oob(x+dx,y+dy))continue;const n=S.map[K(x+dx,y+dy)];if(indoorT(n))return n}return SIDE}return-1}
const FMAT={[G]:'grass',[ROAD]:'asphalt',[SIDE]:'sidewalk',[WOOD]:'wood',[TILE]:'kitchen',[SFLOOR]:'store',[WATER]:'water',[CARPET]:'carpet',[DIRT]:'dirtm',99:'gravel'};
// cajas de reserva por si un modelo no carga
const FS={
 nevera:[[.8,1.8,.7,0xd9dcd8]],cocina:[[.96,.86,.66,0x9b8d7a],[.98,.06,.68,0x34302c,.86]],armario:[[.95,1.9,.56,0x4b3424]],mesita:[[.5,.55,.45,0x6b4a30]],
 cama:[[.96,.42,.96,0x5b6f96],[.7,.14,.26,0xe5e2da,.42,-.32]],estanteria:[[.95,1.75,.42,0x5c5246],[.85,.3,.3,0x8a4a3a,1.0],[.85,.3,.3,0x3d6a7a,.45]],
 sofa:[[.96,.45,.78,0x6e3434],[.96,.9,.2,0x552626,0,-.3]],surtidor:[[.56,1.45,.4,0xb8402e],[.48,.34,.42,0xe8e4d8,1.0],[.16,.55,.16,0x222222,.35,.26]],estufa:[[.72,.8,.62,0x2a2826],[.62,.08,.52,0x161514,.8],[.16,1.6,.16,0x3a3836,.85,-.16]],tienda:[[.88,1.4,.88,0x7d8b94],[.7,.28,.7,'r',1.4]],caja:[[.8,1.0,.5,0x2e2e2e]],almacen:[[.86,.86,.86,0x8a7448],[.6,.5,.6,0x7a6640,.86]]
};
// modelos 3D: [modelos, ancho, fondo, alto, suelto(1=no va contra pared), giro extra]
const FM={nevera:[['f_nevera'],.8,.7,1.8],cocina:[['f_cocina','f_fregadero','f_cajones'],1,.68,.95],armario:[['f_armario'],.95,.62,1.95],mesita:[['f_mesita'],.5,.45,.6],
 estanteria:[['f_estanteria'],.95,.45,1.8],cama:[['f_cama_doble','f_cama_ind'],.98,.98,.95],sofa:[['f_sofa'],.98,.8,.9],tienda:[['p_est_bebidas'],.98,.9,1.6,1,Math.PI/2,1.75],
 caja:[['p_mostrador'],.95,.9,1.15,1],almacen:[['p_palet','p_cajas','p_bidon'],.9,.9,1.1,1],frigo:[['p_nevera_beb'],.85,.7,1.9],comoda:[['f_comoda'],.8,.5,1.0],
 escritorio:[['f_escritorio'],.98,.6,.8],mesa:[['f_mesa'],.98,.75,.8],sillon:[['f_sillon'],.8,.8,.9],tv:[['f_tv'],.98,.5,.75],lampara:[['f_lampara'],.4,.4,1.6],
 lavadora:[['f_lavadora'],.7,.65,.95],inodoro:[['f_inodoro'],.5,.7,.8],banera:[['f_banera'],.98,.65,.62],lavabo:[['f_lavabo'],.7,.5,1.0],
 basura:[['p_contenedor'],.98,.8,1.25,1],cubo:[['p_cubo'],.55,.55,.8,1],bidon:[['p_bidon'],.62,.62,.95,1],buzon:[['p_buzon'],.5,.42,1.25,1],farola:[['p_farola'],.5,.5,3.2,1],banco:[['p_banco'],.98,.55,.85,1],
 cajon:[['p_cajas'],.85,.85,.85,1],barril:[['p_bidon'],.66,.66,1.05,1],catre:[['f_cama_ind'],.98,.98,.7]};
const CARM=['p_sedan','p_pickup','p_furgoneta'];
// árboles 3D: modelo, altura (m) y ensanche en x/z. Orden: roble, arce (otoño), abedul, pino; y el arbusto aparte
const TSP=[{m:'t_roble',h:4.4,xz:1,c:[.95,.97,.9]},{m:'t_arce',h:4.2,xz:1,c:[.9,.84,.84]},{m:'t_abedul',h:5,xz:1.2,c:[.74,.8,.68]},{m:'t_pino',h:6.2,xz:1.25,c:[.92,.98,.92]}],BUSH={m:'t_arbusto',h:.95,xz:1.05,c:[.85,.9,.82]};
// geometría lista para instanciar: flotante, con normales, centrada y apoyada en el suelo
const PREP={};
function prep(name){if(PREP[name]!==undefined)return PREP[name];const g=MD[name];if(!g){PREP[name]=null;return null}
 let mesh=null;g.scene.updateMatrixWorld(true);g.scene.traverse(o=>{if(o.isMesh&&!mesh)mesh=o});if(!mesh){PREP[name]=null;return null}
 const src=mesh.geometry,geo=new THREE.BufferGeometry();
 for(const a of['position','uv']){const A=src.getAttribute(a);if(!A)continue;const n=A.itemSize,arr=new Float32Array(A.count*n);for(let i=0;i<A.count;i++){arr[i*n]=A.getX(i);arr[i*n+1]=A.getY(i);if(n>2)arr[i*n+2]=A.getZ(i)}geo.setAttribute(a,new THREE.BufferAttribute(arr,n))}
 if(src.index)geo.setIndex(Array.from(src.index.array));
 geo.applyMatrix4(mesh.matrixWorld);
 if(CARM.includes(name)){geo.computeBoundingBox();const b=geo.boundingBox;if(b.max.z-b.min.z>b.max.x-b.min.x)geo.rotateY(Math.PI/2)}
 geo.computeBoundingBox();const b=geo.boundingBox,c=b.getCenter(new THREE.Vector3());geo.translate(-c.x,-b.min.y,-c.z);geo.computeVertexNormals();geo.computeBoundingBox();
 const size=geo.boundingBox.getSize(new THREE.Vector3());
 const map=mesh.material&&mesh.material.map;if(map){map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=2}
 const mat=LM({map:map||null,color:map?0xffffff:0x777777,transparent:true},{fade:2});
 return PREP[name]={geo,size,mat};
}
// colocación de un mueble con modelo: contra la pared si hay una al lado (deja la matriz en _m)
function furnXf(k,P2){const f=S.furn.get(k),fm=FM[f.t],up=k>=NK,kk=up?k-NK:k,x=kk%MW,y=(kk/MW)|0;let wx=0,wz=0;
 if(!fm[4])for(const[dx,dy]of D4){if(wallish(x+dx,y+dy)){wx=dx;wz=dy;break}}
 let ry=wx||wz?Math.atan2(-wx,-wz):fm[4]?(f.t==='tienda'||f.t==='caja'?0:Math.floor(hs(x,y,9)*4)*Math.PI/2):0;ry+=fm[5]||0;
 const sz=P2.size,s=Math.min(fm[3]/sz.y,fm[1]/sz.x*1.08,fm[2]/sz.z*1.15),dd=sz.z*s,back=(wx||wz)?-(1-dd)/2+.03:0;
 _e.set(0,ry,0);_q.setFromEuler(_e);_v.set(0,0,back).applyQuaternion(_q);_m.compose(_s.set(x+.5+_v.x,up?FH:0,y+.5+_v.z),_q,_v.set(s,s*(fm[6]||1),s));return _m}
// reparte elementos en trozos de 16x16 casillas para que la cámara descarte lo que no ve
function chunks(items,fx,fz,cs=12){const c={};for(const it of items){const key=Math.floor(fx(it)/cs)+','+Math.floor(fz(it)/cs);(c[key]=c[key]||[]).push(it)}return Object.values(c)}
function buildWorld(){
 if(W3){scene.remove(W3.g);W3.g.traverse(o=>{if(o.isInstancedMesh)o.dispose()})}
 W3={g:new THREE.Group(),furn:new Map(),tree:new Map(),door:new Map(),glass:new Map(),roofs:[],fires:new Map(),bm:new Map(),bld:[]};
 // grava alrededor de tiendas y almacenes
 const grav=new Uint8Array(MW*MH);for(const h of S.houses){if(!h.store)continue;for(let y=h.y0-1;y<=h.y1+1;y++)for(let x=h.x0-1;x<=h.x1+1;x++)if(!oob(x,y))grav[K(x,y)]=1}
 const lists={};
 for(let y=0;y<MH;y++)for(let x=0;x<MW;x++){let f=floorOf(x,y);if(f<0)continue;if(f===G&&grav[K(x,y)])f=99;(lists[f]=lists[f]||[]).push([x,y])}
 for(const f in lists){const L=lists[f],m=IM(GEO.plane,MAT[FMAT[f]],L.length,false);L.forEach(([x,y],i)=>setI(m,i,x+.5,f==WATER?-.06:0,y+.5))}
 const lane=[];for(let y=0;y<MH;y++)for(let x=0;x<MW;x++){if(S.map[K(x,y)]!==ROAD)continue;const mx=roadM(x),my=roadM(y);if(mx===2&&my>=5&&y%3===0)lane.push([x+.5,y+.5,0]);else if(my===2&&mx>=5&&x%3===0)lane.push([x+.5,y+.5,1])}
 const lm=IM(GEO.plane,MAT.lane,lane.length,false);lane.forEach(([x,z,o],i)=>setI(lm,i,x,.006,z,o?Math.PI/2:0,.12,1,1.1));
 // papel pintado por habitación
 inData.fill(0);
 for(const h of S.houses){if(h.store)continue;const pa=1+((h.x0*7+h.y0*13)%2),pb=3-pa;
  for(let y=h.y0;y<=h.y1;y++)for(let x=h.x0;x<=h.x1;x++)if(indoorT(S.map[K(x,y)]))inData[K(x,y)*4+1]=pa;
  for(const r of h.rooms||[]){const v=r.role==='k'||r.role==='w'?3:r.role==='s'?pb:pa;for(let y=r.y0;y<=r.y1;y++)for(let x=r.x0;x<=r.x1;x++)inData[K(x,y)*4+1]=v}}
 inTex.needsUpdate=true;
 // muros
 const wl=[[],[]],lint=[[],[]],sill=[[],[]];
 for(let y=0;y<MH;y++)for(let x=0;x<MW;x++){const k=K(x,y),t=S.map[k],b=S.wmat[k]?1:0;
  if(t===WALL)wl[b].push([x,y]);else if(t===DOOR||t===DOPEN||t===DBROK)lint[b].push([x,y]);else if(t===WIN||t===WINB)sill[b].push([x,y])}
 for(let b=0;b<2;b++){const side=b?MAT.brick:MAT.siding,mats=[side,side,MAT.wtop,MAT.wtop,side,side];
  const w=IM(GEO.box,mats,wl[b].length);wl[b].forEach(([x,y],i)=>setI(w,i,x+.5,0,y+.5,0,1,WH,1));
  const l=IM(GEO.box,mats,lint[b].length);lint[b].forEach(([x,y],i)=>setI(l,i,x+.5,2.05,y+.5,0,1,WH-2.05,1));
  const s1=IM(GEO.box,mats,sill[b].length),s2=IM(GEO.box,mats,sill[b].length);sill[b].forEach(([x,y],i)=>{setI(s1,i,x+.5,0,y+.5,0,1,.85,1);setI(s2,i,x+.5,1.85,y+.5,0,1,WH-1.85,1)})}
 // puertas (casa / tienda), ventanas, tablas
 const dl=[[],[]],wn=[];for(const[k,d]of S.doors){if(d.win)wn.push(k);else dl[S.wmat[k]?1:0].push(k)}
 const dg=new THREE.BoxGeometry(.92,2,.07).translate(.46,1,0);
 W3.doorM=[0,1].map(b=>{const fm=b?MAT.door2:MAT.door1;const m=IM(dg,[MAT.doorE,MAT.doorE,MAT.doorE,MAT.doorE,fm,fm],dl[b].length);dl[b].forEach((k,i)=>{W3.door.set(k,[m,i]);updDoor(k)});return m});
 W3.glassM=IM(new THREE.PlaneGeometry(1,1),MAT.window,wn.length,false);wn.forEach((k,i)=>{W3.glass.set(k,i);updGlass(k)});
 W3.plankM=IM(new THREE.BoxGeometry(1.08,.17,.07),MAT.plank,S.doors.size*4);rebuildPlanks();
 // muebles con modelo 3D (o cajas si falta el modelo)
 const byM={},boxT={};
 for(const[k,f]of S.furn){if(f.link!==undefined||f.t==='coche'||f.t==='hoguera'||k>=NK)continue;const fm=FM[f.t];const x=k%MW,y=(k/MW)|0;
  const name=fm?fm[0][Math.floor(hs(x,y)*fm[0].length*.999)]:null;
  if(name&&prep(name))(byM[name]=byM[name]||[]).push(k);else if(FS[f.t])(boxT[f.t]=boxT[f.t]||[]).push(k)}
 for(const name in byM){const P2=prep(name);const outd=name.startsWith('p_')&&!['p_est_bebidas','p_est_comida','p_mostrador','p_nevera_beb'].includes(name);for(const ks of chunks(byM[name],k=>k%MW,k=>(k/MW)|0)){const m=IM(P2.geo,P2.mat,ks.length,outd);m.frustumCulled=true;
  ks.forEach((k,i)=>{furnXf(k,P2);m.setMatrixAt(i,_m);const e=W3.furn.get(k)||[];e.push([m,i]);W3.furn.set(k,e)});m.computeBoundingSphere()}}
 buildGoods();
 for(const t in boxT){const ks=boxT[t];FS[t].forEach(p=>{const m=IM(GEO.box,MAT.furn,ks.length);ks.forEach((k,i)=>{
   const x=k%MW,y=(k/MW)|0;let wx=0,wz=0;if(t!=='tienda'&&t!=='almacen'&&t!=='caja')for(const[dx,dy]of D4){if(wallish(x+dx,y+dy)){wx=dx;wz=dy;break}}
   const ry=wx||wz?Math.atan2(-wx,-wz):0,[w,h,d,col,yb=0,zo=0]=p,back=(wx||wz)?-(1-d)/2+.02:0,lz=back+zo;
   _e.set(0,ry,0);_q.setFromEuler(_e);_v.set(0,0,lz).applyQuaternion(_q);
   _m.compose(_s.set(x+.5+_v.x,yb,y+.5+_v.z),_q,_v.set(w,h,d));m.setMatrixAt(i,_m);
   m.setColorAt(i,_c.setHex(col==='r'?pick([0xc9472e,0xe0a030,0x4aa3df,0x8fb36b,0xd8d2c0]):col).multiplyScalar(.9+hs(x,y)*.2));
   const e=W3.furn.get(k)||[];e.push([m,i]);W3.furn.set(k,e)})})}
 // coches
 W3.carI=[];const byC={};S.cars.forEach((c,i)=>{const n=CARM[c.mdl??0],key=prep(n)?n:'box';(byC[key]=byC[key]||[]).push(i)});
 for(const n in byC){const L=byC[n],m=n==='box'?IM(GEO.box,MAT.car,L.length):IM(prep(n).geo,prep(n).mat,L.length);
  L.forEach((ci,j)=>{W3.carI[ci]=[m,j,n];setCarM(ci);if(n==='box')m.setColorAt(j,_c.setHex(S.cars[ci].c))})}
 // árboles: modelos 3D troceados por zonas (la cámara descarta lo que no ve); si faltan modelos, láminas como antes
 const tl=[];for(let k=0;k<MW*MH;k++)if(S.map[k]===TREE)tl.push(k);
 W3.trunk=IM(new THREE.CylinderGeometry(.16,.2,.22,7).translate(0,.11,0),MAT.trunk,tl.length);tl.forEach((k,i)=>setI(W3.trunk,i,0,-20,0,0,0,0,0));
 if(TSP.every(t=>prep(t.m)))buildTrees3D(tl);
 else{const tg=new THREE.PlaneGeometry(1,1).translate(0,.5,0);{const nn=tg.getAttribute('normal');for(let i=0;i<nn.count;i++)nn.setXYZ(i,0,.94,.34)}const tc=new Float32Array(tl.length*2);
  tg.setAttribute('aCell',new THREE.InstancedBufferAttribute(tc,2));
  const leaf=IM(tg,MAT.tree,tl.length);leaf.customDepthMaterial=TREEDEPTH;
  tl.forEach((k,i)=>{W3.tree.set(k,{m:leaf,i,ti:i});const x=k%MW,z=(k/MW)|0,r=hs(k,7),ty=r<.55?0:r<.85?1:2,sc=.85+hs(k,3)*.3,w=[2.6,2.2,1.6][ty]*sc;
   tc[i*2]=ty;tc[i*2+1]=0;setI(leaf,i,x+.5+(hs(k,4)-.5)*.3,0,z+.5+(hs(k,5)-.5)*.3,Math.PI/4,w,w*1.99,1)})}
 buildBushes();
 // tejados
 for(const h of S.houses){const r=roofMesh(h);W3.g.add(r);W3.roofs.push([h,r])}
 // montones, calcas (basura y hojas), sangre, hogueras
 W3.pileM=IM(new THREE.SphereGeometry(.2,8,6).scale(1,.6,1),MAT.pile,200);rebuildPiles();
 const sc=[];const treeNear=(x,y)=>{for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++)if(!oob(x+dx,y+dy)&&S.map[K(x+dx,y+dy)]===TREE)return true;return false};
 for(let y=0;y<MH;y++)for(let x=0;x<MW;x++){const t=S.map[K(x,y)],h1=hs(x,y,11),h2=hs(x,y,13);let c=-1;
  if(t===SIDE&&h1<.06||t===ROAD&&h1<.014||t===SFLOOR&&h1<.05||(t===WOOD||t===CARPET||t===TILE)&&h1<.02)c=8+Math.floor(h2*4);
  else if((t===G||t===SIDE)&&(treeNear(x,y)?h2<.2:h2<.018))c=12+Math.floor(h1*4);
  if(c>=0)sc.push([x+.2+hs(x,y,17)*.6,y+.2+hs(x,y,19)*.6,c,hs(x,y,23)*6.28,.75+hs(x,y,29)*.5])}
 W3.scat=mkDecals(sc.length,false);sc.forEach((d,i)=>setDecal(W3.scat,i,...d));W3.scat.count=sc.length;
 W3.bloodM=mkDecals(240,true);W3.bloodM.count=0;rebuildBlood();
 for(const f of S.fires)addFireObj(f);
 rebuildBuilds();buildRef();buildGas();buildUp();
 for(const m of W3.g.children)if(m.isInstancedMesh){m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true;const a=m.geometry.getAttribute('aCell');if(a)a.needsUpdate=true}
 scene.add(W3.g);
}
function setCarM(i){const c=S.cars[i],e=W3&&W3.carI&&W3.carI[i];if(!e)return;const[m,j,n]=e;
 if(n==='box')setI(m,j,c.cx,0,c.cy,c.ry,4.3,1.45,1.8);else{const P2=prep(n),s=[4.25,4.7,4.6][CARM.indexOf(n)]/P2.size.x;setI(m,j,c.cx,0,c.cy,c.ry,s,s,s)}m.instanceMatrix.needsUpdate=true}
function mkDecals(n,blood){const g=GEO.plane.clone();g.setAttribute('aCell',new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1,n)*2),2));const m=IM(g,MAT.decal,n,false);m.receiveShadow=true;m.renderOrder=blood?2:1;return m}
function setDecal(m,i,x,z,c,a,r){setI(m,i,x,blood0(m),z,a,r,1,r);const A=m.geometry.getAttribute('aCell');A.setXY(i,c%4,3-(c>>2));A.needsUpdate=true}
const blood0=m=>m===W3.bloodM?.014:.008;
function roofMesh(h){
 const x0=h.x0-.12,x1=h.x1+1.12,z0=h.y0-.12,z1=h.y1+1.12;
 if(h.store||h.shed){const m=new THREE.Mesh(GEO.box,MAT.flat);m.position.set((x0+x1)/2,WH,(z0+z1)/2);m.scale.set(x1-x0,.25,z1-z0);m.castShadow=true;return m}
 const alongX=(x1-x0)>=(z1-z0),rh=1.25,pos=[],uv=[],pe=[];
 const quad=(a,b,c,d,u)=>{pos.push(...a,...b,...c,...a,...c,...d);uv.push(...u)};
 if(alongX){const zm=(z0+z1)/2,L=x1-x0,Wd=Math.hypot(zm-z0,rh);
  quad([x0,WH,z1],[x1,WH,z1],[x1,WH+rh,zm],[x0,WH+rh,zm],[0,0,L*.5,0,L*.5,Wd*.5,0,0,L*.5,Wd*.5,0,Wd*.5]);
  quad([x1,WH,z0],[x0,WH,z0],[x0,WH+rh,zm],[x1,WH+rh,zm],[0,0,L*.5,0,L*.5,Wd*.5,0,0,L*.5,Wd*.5,0,Wd*.5]);
  pe.push(x0,WH,z0,x0,WH,z1,x0,WH+rh,zm,x1,WH,z1,x1,WH,z0,x1,WH+rh,zm)}
 else{const xm=(x0+x1)/2,L=z1-z0,Wd=Math.hypot(xm-x0,rh);
  quad([x0,WH,z0],[x0,WH,z1],[xm,WH+rh,z1],[xm,WH+rh,z0],[0,0,L*.5,0,L*.5,Wd*.5,0,0,L*.5,Wd*.5,0,Wd*.5]);
  quad([x1,WH,z1],[x1,WH,z0],[xm,WH+rh,z0],[xm,WH+rh,z1],[0,0,L*.5,0,L*.5,Wd*.5,0,0,L*.5,Wd*.5,0,Wd*.5]);
  pe.push(x0,WH,z1,x1,WH,z1,xm,WH+rh,z1,x1,WH,z0,x0,WH,z0,xm,WH+rh,z0)}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.computeVertexNormals();
 const ge=new THREE.BufferGeometry();ge.setAttribute('position',new THREE.Float32BufferAttribute(pe,3));ge.setAttribute('uv',new THREE.Float32BufferAttribute([0,0,1,0,.5,.6,0,0,1,0,.5,.6],2));ge.computeVertexNormals();
 const grp=new THREE.Group(),a=new THREE.Mesh(g,MAT.roof),b=new THREE.Mesh(ge,MAT.roofE);a.castShadow=b.castShadow=true;grp.add(a,b);return grp;
}
function updDoor(k){if(!W3)return;const e=W3.door.get(k);if(!e)return;const[m,i]=e;const d=S.doors.get(k),t=S.map[k],x=k%MW,y=(k/MW)|0;
 if(t===DBROK){setI(m,i,0,-9,0,0,0,0,0)}
 else if(d.hz)setI(m,i,x+.04,0,y+.5,t===DOPEN?-Math.PI/2:0);
 else setI(m,i,x+.5,0,y+.04,t===DOPEN?0:-Math.PI/2);
 m.instanceMatrix.needsUpdate=true}
function updGlass(k){if(!W3)return;const i=W3.glass.get(k);if(i===undefined)return;const d=S.doors.get(k),x=k%MW,y=(k/MW)|0;
 if(S.map[k]===WINB)setI(W3.glassM,i,0,-9,0,0,0,0,0);else setI(W3.glassM,i,x+.5,1.35,y+.5,d.hz?0:Math.PI/2,1,1,1);W3.glassM.instanceMatrix.needsUpdate=true}
function rebuildPlanks(){if(!W3)return;let n=0;const m=W3.plankM;
 for(const[k,d]of S.doors){if(!d.bar)continue;const x=k%MW+.5,z=((k/MW)|0)+.5;for(let i=0;i<d.bar;i++){const y=d.win?1.05+i*.22:.55+i*.42;
  _e.set(0,d.hz?0:Math.PI/2,(i%2?.22:-.22));_q.setFromEuler(_e);_m.compose(_v.set(x,y,z),_q,ONE);m.setMatrixAt(n++,_m)}}
 m.count=n;m.instanceMatrix.needsUpdate=true}
function rebuildPiles(){if(!W3)return;let n=0;const pl=P&&P.lv;for(const[k,a]of S.piles){if(!a.length||n>=200)continue;const up=k>=NK,kk=up?k-NK:k;if(up&&!pl)continue;setI(W3.pileM,n++,kk%MW+.5,up?FH+.1:.1,((kk/MW)|0)+.5,hs(kk,1)*6)}W3.pileM.count=n;W3.pileM.instanceMatrix.needsUpdate=true}
function rebuildBlood(){const m=W3.bloodM;const L=S.decals.slice(-240);L.forEach((d,i)=>setDecal(m,i,d.x,d.y,d.c??Math.floor(hs(Math.round(d.x*10),Math.round(d.y*10))*4),d.a||0,d.r*1.6));m.count=L.length;m.instanceMatrix.needsUpdate=true}
function addBlood(x,y,s=1,c){S.decals.push({x:x+rnd(-.25,.25),y:y+rnd(-.25,.25),r:rnd(.5,1.1)*s,a:rnd(0,6),c:c??pick([0,1,2,3,6,7])});if(S.decals.length>240)S.decals.shift();if(W3)rebuildBlood()}
// filas de productos sobre las estanterías de tienda: se ven si queda botín y desaparecen al vaciarlas
const SHL=[.093,.335,.523,.712];
function buildGoods(){W3.shelf=[];const sp=prep('p_est_bebidas');const ks=[];
 for(const[k,f]of S.furn){if(f.t!=='tienda'||f.link!==undefined)continue;const e=W3.furn.get(k);if(sp&&e&&e[0]&&e[0][0].geometry===sp.geo)ks.push([k,e[0]])}
 const gg=new THREE.BoxGeometry(1,1,1).translate(0,.5,0),A=new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1,ks.length*4)*2),2);gg.setAttribute('aCell',A);
 const gm=IM(gg,MAT.goods,ks.length*4,false);W3.goodsM=gm;
 ks.forEach(([k,[m,i]],n)=>{const mm=new THREE.Matrix4();m.getMatrixAt(i,mm);const x=k%MW,y=(k/MW)|0,drink=hs(x,y,11)<.45,o=hs(x,y,12)*4|0;
  const ord=[0,1,2,3].sort((a,b)=>hs(x+a,y,21)-hs(x+b,y,21));
  for(let j=0;j<4;j++){const c=(j+o)%4;A.setXY(n*4+j,0,7-(drink?4+c:c));gm.setMatrixAt(n*4+j,_m.makeScale(0,0,0))}
  W3.shelf.push({k,n,mm,ord,c:-1})});
 updShelves()}
function updShelves(){if(!W3||!W3.shelf||!W3.shelf.length)return;const gm=W3.goodsM;let ch=0;
 for(const s of W3.shelf){const f=S.furn.get(s.k),it=f&&f.t==='tienda'?(f.it||[]).length:0,rows=it?Math.min(4,Math.ceil(it*1.5)):0;if(rows===s.c)continue;s.c=rows;ch=1;
  for(let j=0;j<4;j++){if(s.ord.indexOf(j)<rows){_m2.compose(_v.set(0,SHL[j]+.004,0),_q.identity(),_s.set(.9,.15,.34));_m.multiplyMatrices(s.mm,_m2)}else _m.makeScale(0,0,0);gm.setMatrixAt(s.n*4+j,_m)}}
 if(ch){gm.instanceMatrix.needsUpdate=true;gm.computeBoundingSphere()}}
function hideFurn(k){const b=W3&&W3.bm.get(k);if(b){W3.g.remove(b);W3.bm.delete(k);return}const e=W3&&W3.furn.get(k);if(!e)return;for(const[m,i]of e){m.getMatrixAt(i,_m);_m.decompose(_v,_q,_s);_m.compose(_v.set(0,-20,0),_q,_s.set(0,0,0));m.setMatrixAt(i,_m);m.instanceMatrix.needsUpdate=true}W3.furn.delete(k)}
// especie de cada árbol: en la ciudad robles, arces y abedules; en el campo manchas de pinar y bosque mixto
function treeSp(k){const x=k%MW,y=(k/MW)|0,r=hs(k,7);if(x<CITYW)return r<.45?0:r<.72?1:2;
 const reg=hs(x>>3,y>>3,21);return reg<.4?(r<.82?3:2):reg<.7?(r<.45?0:r<.75?3:r<.9?2:1):(r<.45?0:r<.75?1:r<.9?2:3)}
const TMAT={};
function treeMat(name){return TMAT[name]||(TMAT[name]=LM({map:prep(name).mat.map,transparent:true},{fade:1,fadeK:.78}))}
// instancias por trozos; cada árbol con su giro, tamaño y un tono algo distinto
function instTrees(list,sp,onEach){const P2=prep(sp.m),mat=treeMat(sp.m);
 for(const ks of chunks(list,([k])=>k%MW,([k])=>(k/MW)|0,16)){const m=IM(P2.geo,mat,ks.length,SET.q>0);m.frustumCulled=true;
  ks.forEach(([k,ti],j)=>{const x=k%MW,z=(k/MW)|0,sc=.82+hs(k,3)*.36,h=sp.h*sc,w=h*sp.xz*(.9+hs(k,8)*.2);
   setI(m,j,x+.5+(hs(k,4)-.5)*.35,0,z+.5+(hs(k,5)-.5)*.35,hs(k,6)*6.283,w,h,w);const t=.86+hs(k,9)*.24,c=sp.c;m.setColorAt(j,_c.setRGB(t*c[0],t*c[1]*(.96+hs(k,10)*.08),t*c[2]));if(onEach)onEach(k,m,j,ti)});
  m.computeBoundingSphere()}}
function buildTrees3D(tl){const by=TSP.map(()=>[]);tl.forEach((k,i)=>by[treeSp(k)].push([k,i]));
 by.forEach((L,s)=>{if(L.length)instTrees(L,TSP[s],(k,m,j,ti)=>W3.tree.set(k,{m,i:j,ti}))})}
// arbustos de adorno (no estorban): setos junto a las casas y sotobosque al lado de los árboles
function buildBushes(){if(!prep(BUSH.m))return;const bl=[];
 for(let y=1;y<MH-1;y++)for(let x=1;x<MW-1;x++){const k=K(x,y);if(S.map[k]!==G||S.furn.has(k)||inPlot(x,y,1))continue;const nb=t=>D4.some(([dx,dy])=>S.map[K(x+dx,y+dy)]===t);
  if(nb(DOOR)||nb(DOPEN)||nb(ROAD))continue;const p=x<CITYW?(nb(WALL)?.14:.006):(nb(TREE)?.1:.008);if(hs(x,y,31)<p)bl.push([k,0])}
 if(bl.length)instTrees(bl,BUSH)}
function cutTree(k){const e=W3.tree.get(k);if(!e)return;W3.tree.delete(k);const x=k%MW+.5,z=((k/MW)|0)+.5;setI(W3.trunk,e.ti,x,0,z,hs(k,1)*6,1,1,1);setI(e.m,e.i,0,-20,0,0,0,0,0);W3.trunk.instanceMatrix.needsUpdate=e.m.instanceMatrix.needsUpdate=true;fx('smoke',x,1.2,z,2.2)}
// hoguera: sprite animado de la hoja de efectos
function fxTex(){const t=TX.fx.clone();t.repeat.set(1/8,1/4);fxClones.push(t);if(TX.fx.image)t.needsUpdate=true;return t}
function addFireObj(f){const g=new THREE.Group();g.position.set(f.x+.5,0,f.y+.5);
 const t=fxTex();t.offset.set(0,0);const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:t,transparent:true,depthWrite:false}));sp.center.set(.5,.08);sp.scale.set(1.25,1.25,1);sp.position.y=.02;
 g.add(sp);g.userData={t,ph:Math.random()*6,smk:0};W3.g.add(g);W3.fires.set(f.k,g)}

/* ---- construcciones: vallas, portones, empalizadas, cuerda de la parcela, pozo ---- */
// con qué se une una valla: otras construcciones y paredes
const conT=t=>fenceT(t)||t===WALL||t===DOOR||t===DOPEN||t===DBROK||t===WIN||t===WINB;
function rebuildBuilds(){if(!W3)return;for(const m of W3.bld){W3.g.remove(m);m.dispose()}W3.bld=[];
 const posts=[],rails=[],logs=[],gates=[];
 for(const[k,f]of S.fence){const x=k%MW,y=(k/MW)|0,t=S.map[k],cx=x+.5,cz=y+.5;if(!fenceT(t))continue;
  const con=D4.map(([dx,dy])=>!oob(x+dx,y+dy)&&conT(S.map[K(x+dx,y+dy)]));
  const dirs=con.some(Boolean)?D4.filter((d,i)=>con[i]):[[1,0],[-1,0]],worn=f.hp/f.max<.4;
  if(t===FENCE){posts.push([cx,0,cz,0,.11,worn?1.05:1.25,.11]);
   for(const[dx,dy]of dirs)for(const h of[.4,.9])rails.push([cx+dx*.25,h,cz+dy*.25,worn&&h>.5?.12:0,dx?.52:.045,.1,dx?.045:.52])}
  else if(t===PALI){const L=[[0,0]];for(const[dx,dy]of dirs)L.push([dx*.34,dy*.34]);
   for(const[ox,oz]of L)logs.push([cx+ox,0,cz+oz,hs(Math.round((cx+ox)*9),Math.round((cz+oz)*9))*3,1,(worn?1.6:2.05)+hs(Math.round((cx+ox)*7),Math.round((cz+oz)*7))*.25,1])}
  else{const ax=con[0]||con[1]||!(con[2]||con[3]);
   for(const sg of[-1,1])posts.push([cx+(ax?sg*.47:0),0,cz+(ax?0:sg*.47),0,.14,1.45,.14]);
   if(t===GATE)gates.push([cx,.08,cz,ax?0:Math.PI/2,.86,1.15,.06]);
   else gates.push(ax?[cx-.47,.08,cz+.45,Math.PI/2,.86,1.15,.06]:[cx+.45,.08,cz-.47,0,.86,1.15,.06])}}
 const mk2=(geo,mat,L)=>{if(!L.length)return;const m=IM(geo,mat,L.length);L.forEach((a,i)=>setI(m,i,...a));m.instanceMatrix.needsUpdate=true;W3.bld.push(m)};
 mk2(GEO.box,MAT.fpost,posts);mk2(GEO.box,MAT.fplank,rails);mk2(GEO.box,MAT.gate,gates);
 W3.logG=W3.logG||new THREE.CylinderGeometry(.13,.15,1,7).translate(0,.5,0);mk2(W3.logG,MAT.flog,logs);
}
function buildGas(){for(const c of S.gas||[]){const x0=c.x0,x1=c.x1+1,z0=c.y0,z1=c.y1+1,cx=(x0+x1)/2,cz=(z0+z1)/2,w=x1-x0,d=z1-z0;
  const box=(mat,x,y,z,sx,sy,sz)=>{const m=new THREE.Mesh(GEO.box,mat);m.position.set(x,y,z);m.scale.set(sx,sy,sz);m.castShadow=true;m.receiveShadow=true;W3.g.add(m)};
  box(MAT.canopy,cx,3.05,cz,w,.22,d);for(const[x,z,sx,sz]of[[cx,z0,w,.08],[cx,z1,w,.08],[x0,cz,.08,d],[x1,cz,.08,d]])box(MAT.canopyR,x,2.85,z,sx+.06,.42,sz+.06);
  for(const[x,z]of[[x0+.6,z0+.6],[x1-.6,z0+.6],[x0+.6,z1-.6],[x1-.6,z1-.6]])box(MAT.pillar,x,0,z,.22,2.9,.22)}}
/* planta de arriba de la cabaña: suelo con hueco, paredes y ventanas, barandilla, escalera y muebles */
function buildUp(){if(!W3)return;for(const o of[W3.up,W3.stairs])if(o)W3.g.remove(o);W3.up=W3.stairs=null;if(!hasUp())return;
 const g=new THREE.Group(),st=new THREE.Group();W3.up=g;W3.stairs=st;W3.g.add(g,st);
 // cajas agrupadas por material en una sola InstancedMesh cada una
 const B=new Map(),add=(grp,mat,x,y,z,sx,sy,sz,ry=0)=>{const key=grp===g?mat:'s'+mat.uuid;if(!B.has(key))B.set(key,{grp,mat,L:[]});B.get(key).L.push([x,y,z,sx,sy,sz,ry])};
 const X0=UP.x0,X1=UP.x1+1,Y0=UP.y0,Y1=UP.y1+1,fy=FH-.14,ft=.14,hx=UP.sx,hy0=UP.st+1,hy1=UP.sb;
 // suelo: todo menos el hueco de la escalera
 add(g,MAT.wood,(X0+hx)/2,fy,(Y0+Y1)/2,hx-X0,ft,Y1-Y0);add(g,MAT.wood,(X1+hx+1)/2,fy,(Y0+Y1)/2,X1-hx-1,ft,Y1-Y0);
 add(g,MAT.wood,hx+.5,fy,(Y0+hy0)/2,1,ft,hy0-Y0);add(g,MAT.wood,hx+.5,fy,(hy1+Y1)/2,1,ft,Y1-hy1);
 // paredes y ventanas de arriba (mismo aspecto que abajo; se recortan según la planta en la que estés)
 const wm=[MAT.sidingU,MAT.sidingU,MAT.wtopU,MAT.wtopU,MAT.sidingU,MAT.sidingU],win=new Set(UP.win.map(([x,y])=>K(x,y))),wl=[],gl=[];
 for(let y=UP.y0;y<=UP.y1;y++)for(let x=UP.x0;x<=UP.x1;x++){if(x!==UP.x0&&x!==UP.x1&&y!==UP.y0&&y!==UP.y1)continue;
  if(win.has(K(x,y))){wl.push([x,y,0,.85],[x,y,1.85,WH-1.85]);gl.push([x,y])}
  else wl.push([x,y,0,WH])}
 const wmesh=new THREE.InstancedMesh(GEO.box,wm,wl.length);wl.forEach(([x,y,yb,h],i)=>setI(wmesh,i,x+.5,FH+yb,y+.5,0,1,h,1));
 const gm=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1),MAT.windowU,gl.length);gl.forEach(([x,y],i)=>setI(gm,i,x+.5,FH+1.35,y+.5,y===UP.y0||y===UP.y1?0:Math.PI/2,1,1,1));
 for(const m of[wmesh,gm]){m.castShadow=m===wmesh;m.receiveShadow=true;m.frustumCulled=false;g.add(m)}
 // barandilla alrededor del hueco
 for(const yy of[hy0,hy0+1,hy1])add(g,MAT.fpost,hx+.02,FH,yy,.07,1,.07);add(g,MAT.fpost,hx+1,FH,hy1,.07,1,.07);
 for(const h of[.5,.95]){add(g,MAT.fpost,hx+.02,FH+h,(hy0+hy1)/2,.06,.06,hy1-hy0);add(g,MAT.fpost,hx+.5,FH+h,hy1,1,.06,.06)}
 // escalera: peldaños macizos que suben hacia el norte (siempre visible)
 const n=9,run=UP.sb-UP.st-.9,dd=run/n;for(let i=0;i<n;i++)add(st,MAT.fpost,hx+.5,0,UP.sb-dd*(i+.5),.92,FH*(i+1)/n,dd);
 add(st,MAT.fpost,hx+.5,0,UP.st+.45,.92,FH-.02,.9);
 for(const{grp,mat,L}of B.values()){const m=new THREE.InstancedMesh(GEO.box,mat,L.length);L.forEach(([x,y,z,sx,sy,sz,ry],i)=>setI(m,i,x,y,z,ry,sx,sy,sz));m.castShadow=m.receiveShadow=true;m.frustumCulled=false;grp.add(m)}
 // muebles de arriba
 for(const[k,f]of S.furn){if(k<NK)continue;const fm=FM[f.t],name=fm&&fm[0][0],P2=name&&prep(name);if(!P2)continue;
  const m=new THREE.InstancedMesh(P2.geo,P2.mat,1);m.setMatrixAt(0,furnXf(k,P2));m.castShadow=m.receiveShadow=true;g.add(m);W3.furn.set(k,[[m,0]])}
 for(const[h,r]of W3.roofs)if(h.x0===UP.x0&&h.y0===UP.y0)r.position.y=FH}
function buildRef(){if(!S.ref||!W3)return;const R=S.ref,g=new THREE.Group();
 const seg=(x0,z0,x1,z1)=>{const m=new THREE.Mesh(GEO.box,MAT.rope);m.position.set((x0+x1)/2,.008,(z0+z1)/2);m.scale.set(Math.max(.05,Math.abs(x1-x0)),.02,Math.max(.05,Math.abs(z1-z0)));m.receiveShadow=true;g.add(m)};
 const a=R.x0+.5,b=R.x1+.5,c=R.y0+.5,d=R.y1+.5;seg(a,c,b,c);seg(a,d,b,d);seg(a,c,a,d);seg(b,c,b,d);
 for(const[x,z]of[[a,c],[b,c],[a,d],[b,d]]){const m=new THREE.Mesh(GEO.box,MAT.fpost);m.position.set(x,0,z);m.scale.set(.09,.6,.09);m.castShadow=true;g.add(m)}
 W3.g.add(g);W3.well=null;buildWell()}
function buildWell(){if(!S.ref||!W3)return;if(W3.well)W3.g.remove(W3.well);const[wx,wy]=S.ref.wellP,g=new THREE.Group(),fixed=S.ref.well;g.position.set(wx+.5,0,wy+.5);
 const ring=new THREE.Mesh(new THREE.CylinderGeometry(.46,.5,.72,14).translate(0,.36,0),MAT.stone);ring.castShadow=ring.receiveShadow=true;g.add(ring);
 const wat=new THREE.Mesh(new THREE.CircleGeometry(.4,14).rotateX(-Math.PI/2),MAT.wellw);wat.position.y=.725;g.add(wat);
 for(const sx of[-.43,.43]){const h=fixed?1.75:sx>0?.5:.8,pp=new THREE.Mesh(GEO.box,MAT.fpost);pp.position.set(sx,0,0);pp.scale.set(.09,h,.09);pp.castShadow=true;g.add(pp)}
 if(fixed){const bar=new THREE.Mesh(new THREE.CylinderGeometry(.045,.045,.95,6).rotateZ(Math.PI/2),MAT.fpost);bar.position.y=1.55;g.add(bar);
  for(const sd of[-1,1]){const r=new THREE.Mesh(new THREE.BoxGeometry(1.2,.05,.5),MAT.fplank);r.position.set(0,1.9,sd*.2);r.rotation.x=sd*.55;r.castShadow=true;g.add(r)}
  const bk=new THREE.Mesh(new THREE.CylinderGeometry(.1,.08,.17,8),MAT.fpost);bk.position.set(0,1.15,0);g.add(bk)}
 W3.g.add(g);W3.well=g}
// mueble colocado durante la partida: malla suelta (los del mapa van instanciados)
function addBuiltFurn(k){const f=S.furn.get(k),fm=FM[f.t];if(!fm||!W3)return;const P2=prep(fm[0][0]);let o;
 if(P2){o=new THREE.Mesh(P2.geo,P2.mat);furnXf(k,P2);o.matrixAutoUpdate=false;o.matrix.copy(_m)}
 else{o=new THREE.Mesh(GEO.box,MAT.furn);o.position.set(k%MW+.5,0,((k/MW)|0)+.5);o.scale.set(.8,fm[3],.8)}
 o.castShadow=o.receiveShadow=true;W3.g.add(o);W3.bm.set(k,o)}

/* ================= efectos (chispas, sangre, humo) ================= */
const FXK={spark:[0,6,.26],blood:[1,8,.42],smoke:[2,6,1.5]};
const fxPool=[];for(let i=0;i<28;i++){const t=fxTex(),m=new THREE.SpriteMaterial({map:t,transparent:true,depthWrite:false}),s=new THREE.Sprite(m);s.visible=false;s.renderOrder=5;scene.add(s);fxPool.push({s,t,m,on:0})}
function fx(kind,x,y,z,size=1,rot=0){const p=fxPool.find(p=>!p.on)||fxPool[0];const[row,n,life]=FXK[kind];Object.assign(p,{on:1,row,n,life,age:0,kind,sz:size});
 p.s.position.set(x,y,z);p.s.scale.set(size,size,1);p.m.rotation=rot;p.m.opacity=1;p.s.visible=true;p.t.offset.set(0,(3-row)/4)}
function updFx(dt){for(const p of fxPool){if(!p.on)continue;p.age+=dt;if(p.age>=p.life){p.on=0;p.s.visible=false;continue}
 const f=Math.min(p.n-1,Math.floor(p.age/p.life*p.n));p.t.offset.set(f/8,(3-p.row)/4);
 if(p.kind==='smoke'){p.s.position.y+=dt*.5;const s=p.sz*(1+p.age*.35);p.s.scale.set(s,s,1)}}}
// ángulo en pantalla de una dirección del mundo (para orientar la salpicadura)
const scrAng=(dx,dz)=>Math.atan2(-(dx+dz)*.656,(dx-dz));

/* ================= personajes (modelos 3D animados) ================= */
const GL=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const MD={};
const MODELS=['superviviente','zcivil','zmujer',...TSP.map(t=>t.m),BUSH.m,'w_bate','w_hacha','w_palanca','w_cuchillo','w_sarten','w_martillo',...new Set(Object.values(FM).flatMap(v=>v[0])),...CARM];
let mdLoaded=0;
// modelos 3D optimizados en public/m/
const murl=n=>'m/'+n+'.glb';
function loadModels(){return Promise.all(MODELS.map(n=>GL.loadAsync(murl(n)).then(g=>{MD[n]=g}).catch(e=>console.warn('modelo',n,e)).finally(()=>mdLoaded++)))}
const CH={};
// plantilla de personaje: cada modelo trae sus clips ya adaptados a su esqueleto (tools/build-chars.mjs)
function mkTpl(name){const g=MD[name];if(!g||!g.animations.length)return null;const sc=g.scene;
 sc.traverse(o=>{if(o.isSkinnedMesh){const map=o.material.map;if(map)map.colorSpace=THREE.SRGBColorSpace;o.material=new THREE.MeshLambertMaterial({map});if(name!=='superviviente')Object.assign(o.material,{stencilWrite:true,stencilRef:1,stencilFunc:THREE.AlwaysStencilFunc,stencilZPass:THREE.ReplaceStencilOp});o.castShadow=true;o.frustumCulled=false}});
 const clips={};for(const c of g.animations)clips[c.name]=c;
 // caer de espaldas = levantarse al revés (así la caída acaba justo en la pose de la que arranca al levantarse)
 if(clips.rise){clips.fall=clips.rise.clone();clips.fall.name='fall'}
 return{scene:sc,clips}}
// clips que se reproducen una vez y se quedan en la última pose
const ONCE=['swing','zattack','death','kick','push','stomp','window','hit','rise','fall'];
function mkChar(tpl){const o=skClone(tpl.scene),mixer=new THREE.AnimationMixer(o),acts={};
 for(const k in tpl.clips)acts[k]=mixer.clipAction(tpl.clips[k]);
 for(const k of ONCE)if(acts[k]){acts[k].setLoop(THREE.LoopOnce,1);acts[k].clampWhenFinished=true}
 const root=new THREE.Group();root.add(o);scene.add(root);let hand=null;o.traverse(b=>{if(b.name==='RightHand')hand=b});
 let hull=null;if(tpl!==CH.superviviente){const sms=[];o.traverse(m=>{if(m.isSkinnedMesh)sms.push(m)});const m=sms[0];
  if(m){hull=new THREE.SkinnedMesh(m.geometry,HULLZ);hull.position.copy(m.position);hull.quaternion.copy(m.quaternion);hull.scale.copy(m.scale);hull.bindMode=m.bindMode;hull.bind(m.skeleton,m.bindMatrix);hull.frustumCulled=false;hull.visible=false;hull.renderOrder=1;m.parent.add(hull)}}
 return{root,o,mixer,acts,cur:null,hand,busy:0,hull}}
function playA(c,name,fade=.18,ts=1,from=0){const a=c.acts[name];if(!a)return;a.timeScale=ts;
 if(c.cur===name&&!from)return;const prev=c.cur&&c.acts[c.cur];a.reset();if(from)a.time=from*a.getClip().duration;a.enabled=true;a.setEffectiveWeight(1);a.play();
 if(prev&&prev!==a)prev.crossFadeTo(a,fade,false);c.cur=name}
// grupos de zombis reutilizables
const ZT=['zcivil','zmujer'],zPool=[[],[]];let zAll=[];
// si el modelo no carga, un muñeco simple para que los zombis nunca sean invisibles
const ZBOX=new THREE.BoxGeometry(.45,1.7,.3).translate(0,.85,0),ZBM=new THREE.MeshLambertMaterial({color:0x6d7a5e});
function dummyChar(){const root=new THREE.Group(),o=new THREE.Mesh(ZBOX,ZBM);o.castShadow=true;root.add(o);scene.add(root);return{root,o,mixer:new THREE.AnimationMixer(o),acts:{},cur:null,busy:0}}
function getZM(t){let c=zPool[t].pop();if(!c){c=CH[ZT[t]]?mkChar(CH[ZT[t]]):dummyChar();c.t=t;zAll.push(c)}c.root.visible=true;c.cur=null;c.mixer.stopAllAction();if(!c.acts.death)c.o.rotation.x=0;return c}
function relZM(c){if(!c)return;if(c.hull)c.hull.visible=false;c.root.visible=false;c.mixer.stopAllAction();c.cur=null;zPool[c.t].push(c)}
// jugador
const pl={root:new THREE.Group(),c:null,w:null};scene.add(pl.root);
// armas: eje largo, mango en el extremo (+1/-1), largo real en metros
const WM={bate:['w_bate','y',-1,.86],bateclavos:['w_bate','y',-1,.86],porra:['w_bate','y',-1,.6],hacha:['w_hacha','y',-1,.72],palanca:['w_palanca','z',1,.7],cuchillo:['w_cuchillo','z',-1,.3],sarten:['w_sarten','z',-1,.48],martillo:['w_martillo','z',1,.36]};
const WPREP={};
function weaponObj(id){const d=WM[id];if(!d||!MD[d[0]])return null;let P2=WPREP[d[0]];
 if(!P2){const g=MD[d[0]];let mesh=null;g.scene.updateMatrixWorld(true);g.scene.traverse(o=>{if(o.isMesh&&!mesh)mesh=o});const src=mesh.geometry,geo=new THREE.BufferGeometry();
  for(const a of['position','uv']){const A=src.getAttribute(a);if(!A)continue;const n=A.itemSize,arr=new Float32Array(A.count*n);for(let i=0;i<A.count;i++){arr[i*n]=A.getX(i);arr[i*n+1]=A.getY(i);if(n>2)arr[i*n+2]=A.getZ(i)}geo.setAttribute(a,new THREE.BufferAttribute(arr,n))}
  geo.setIndex(Array.from(src.index.array));geo.applyMatrix4(mesh.matrixWorld);
  // eje largo -> +Y con el mango en el origen
  if(d[1]==='z')geo.rotateX(d[2]>0?-Math.PI/2:Math.PI/2);else if(d[2]>0)geo.rotateX(Math.PI);
  geo.computeBoundingBox();const b=geo.boundingBox;geo.translate(-(b.min.x+b.max.x)/2,-b.min.y,-(b.min.z+b.max.z)/2);geo.computeVertexNormals();geo.computeBoundingBox();
  const map=mesh.material.map;if(map)map.colorSpace=THREE.SRGBColorSpace;P2=WPREP[d[0]]={geo,mat:new THREE.MeshLambertMaterial({map}),len:geo.boundingBox.max.y}}
 const m=new THREE.Mesh(P2.geo,P2.mat);m.castShadow=true;const s=d[3]/P2.len;m.scale.setScalar(s);m.position.y=-.06*d[3];return m}
let GRIP=[Math.PI/2,0,0],GPOS=[0,.08,.02];// orientación y posición del arma en la mano (ajustadas a ojo)
// arma en la mano: la equipada o, mientras dura una acción, la herramienta que se usa (hacha al talar, martillo al construir)
let wShown=null;
function setWeaponMesh(){if(!pl.c||!pl.c.hand)return;const id=P&&(P.act&&P.act.tool||P.wep&&P.wep.id)||null;wShown=id;if(pl.w){pl.w.parent&&pl.w.parent.remove(pl.w);pl.w=null}if(!id)return;
 const m=weaponObj(id);if(!m)return;const g=new THREE.Group();g.add(m);
 // compensar la escala del esqueleto para que el arma mida lo mismo en cualquier modelo
 pl.c.o.updateMatrixWorld(true);const ws=new THREE.Vector3();pl.c.hand.getWorldScale(ws);g.scale.setScalar(1/ws.x*pl.c.root.scale.x);
 g.rotation.set(...GRIP);g.position.set(...GPOS.map(v=>v/ws.x));pl.c.hand.add(g);pl.w=g}
function initChars(){
 for(const n of['superviviente',...ZT]){const t=mkTpl(n);if(t)CH[n]=t}
 if(CH.superviviente){pl.c=mkChar(CH.superviviente);scene.remove(pl.c.root);pl.root.add(pl.c.root);playA(pl.c,'idle')}
 else{const b=new THREE.Mesh(new THREE.BoxGeometry(.45,1.7,.3).translate(0,.85,0),new THREE.MeshLambertMaterial({color:0x33536e}));b.castShadow=true;pl.root.add(b)}
}

/* ================= LOS, campo de flujo, visión ================= */
function los(x0,y0,x1,y1){
 let tx=Math.floor(x0),ty=Math.floor(y0);const ex=Math.floor(x1),ey=Math.floor(y1),dx=x1-x0,dy=y1-y0,sx=dx>0?1:-1,sy=dy>0?1:-1;
 const tdx=dx?Math.abs(1/dx):1e9,tdy=dy?Math.abs(1/dy):1e9;let mx=dx?(sx>0?tx+1-x0:x0-tx)*tdx:1e9,my=dy?(sy>0?ty+1-y0:y0-ty)*tdy:1e9,n=0;
 while((tx!==ex||ty!==ey)&&n++<90){if(mx<my){mx+=tdx;tx+=sx}else{my+=tdy;ty+=sy}if(tx===ex&&ty===ey)return true;if(opaque(tx,ty))return false}return true}
const fd=new Int16Array(MW*MH).fill(-1),fdList=[],Q=new Int32Array(MW*MH);
function flow(){for(const k of fdList)fd[k]=-1;fdList.length=0;const s=P.lv?K(UP.sx,UP.sb):K(P.x|0,P.y|0);// arriba: los zombis van al pie de la escalera
let h=0,t=0;Q[t++]=s;fd[s]=0;fdList.push(s);
 while(h<t){const k=Q[h++],d=fd[k];if(d>=40)continue;const x=k%MW,y=(k/MW)|0;for(const[dx,dy]of D4){const nx=x+dx,ny=y+dy;if(oob(nx,ny))continue;const nk=K(nx,ny);if(fd[nk]>=0)continue;if(blocked(nx,ny)&&!bashable(nx,ny))continue;fd[nk]=d+1;fdList.push(nk);Q[t++]=nk}}}
function flowStep(z){const tx=z.x|0,ty=z.y|0,d0=fd[K(tx,ty)];if(d0<=0)return null;let best=null,bd=d0;
 for(const[dx,dy]of D8){const nx=tx+dx,ny=ty+dy;if(oob(nx,ny))continue;const d=fd[K(nx,ny)];if(d<0||d>=bd)continue;if(dx&&dy&&(blocked(tx+dx,ty)||blocked(tx,ty+dy)||bashable(nx,ny)))continue;bd=d;best=[nx,ny]}return best}
const isVisZ=z=>{if(!(vis[K(clamp(z.x|0,0,MW-1),clamp(z.y|0,0,MH-1))]>0))return false;if(z.clm)return true;const zl=z.lv|0,pl=P?P.lv|0:0;
 // desde arriba se ve la calle, pero no la planta baja de la cabaña; desde abajo no se ve la de arriba
 return zl===pl||zl===0&&!inCab(z.x,z.y)};
// se le puede pegar/empujar: misma planta y no está en la escalera
const reachZ=z=>(z.lv|0)===(P.lv|0)&&!z.clm;
let VR=14;
// radio en el que notas todo lo que pasa a tu alrededor, también a tu espalda
const NEARV=4.6;
function computeVis(){
 for(const k of visList){vis[k]=0;visData[k*4]=0}visList.length=0;
 const Rv=7+11*light+(has('linterna')&&light<.6?5:0);VR=Rv;
 const x0=Math.max(0,Math.floor(P.x-Rv)),x1=Math.min(MW-1,Math.floor(P.x+Rv)),y0=Math.max(0,Math.floor(P.y-Rv)),y1=Math.min(MH-1,Math.floor(P.y+Rv));
 for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){const cx=x+.5,cy=y+.5,dx=cx-P.x,dy=cy-P.y,d=Math.hypot(dx,dy);if(d>Rv)continue;
  if(d>NEARV&&(dx*P.fx+dy*P.fy)/d<-.45)continue;if(!los(P.x,P.y,cx,cy))continue;
  const k=K(x,y);vis[k]=1;visData[k*4]=Math.round(255-(d/Rv)**2*90);visList.push(k);if(!S.explored[k]){S.explored[k]=1;mmPix(k)}}
 visTex.needsUpdate=true;
}

/* ================= entidades ================= */
const RAD=.3;
function collide(x,y,r){for(let ty=Math.floor(y-r);ty<=Math.floor(y+r);ty++)for(let tx=Math.floor(x-r);tx<=Math.floor(x+r);tx++){if(!blocked(tx,ty))continue;const cx=Math.max(tx,Math.min(x,tx+1)),cy=Math.max(ty,Math.min(y,ty+1));if((x-cx)**2+(y-cy)**2<r*r)return true}return false}
function moveE(e,dx,dy){const C=e.lv?collideUp:collide;if(!C(e.x+dx,e.y,RAD))e.x+=dx;if(!C(e.x,e.y+dy,RAD))e.y+=dy}
function newZ(x,y){const d=S?S.lastDay:1;return{x,y,hp:rnd(55,95)+d*3,st:'w',tx:x,ty:y,lx:x,ly:y,lost:9,th:Math.random()*.3,cd:0,bcd:1,down:0,spd:rnd(.8,1.25),wt:0,vx:0,vy:0,fx:0,fy:1,ph:Math.random()*6,gt:rnd(3,20),t:Math.random()<.55?0:1}}
const inHouse=(x,y,h)=>x>=h.x0&&x<=h.x1&&y>=h.y0&&y<=h.y1;
function spawnZ(n,minD,outdoor,chase){let tries=0;
 while(n>0&&tries++<n*60&&Z.length<340){const x=ri(1,MW-2),y=ri(1,MH-2);if(blocked(x,y))continue;const ind=indoorT(S.map[K(x,y)]);if(outdoor&&ind)continue;if(!outdoor&&ind&&Math.random()<.5)continue;
  const d=Math.hypot(x+.5-P.x,y+.5-P.y);if(d<minD||chase&&d>minD+5)continue;if(S.start&&inHouse(x,y,S.start))continue;if(inPlot(x,y,3))continue;if(x>=CITYW&&!chase&&Math.random()>.14)continue;const z=newZ(x+.5,y+.5);if(chase){z.st='c';z.lost=0;z.lx=P.x;z.ly=P.y}Z.push(z);n--}}
function noise(x,y,r,show){for(const z of Z){if(z.st==='c')continue;if(Math.hypot(z.x-x,z.y-y)<r){z.st='i';z.tx=x;z.ty=y}}}

/* ================= coches ================= */
// el coche es un rectángulo de 4,3 x 1,85 m; c.ry es el giro del modelo y CARF dice hacia dónde mira el morro de cada modelo
const CARL=4.3,CARW=1.85,CARF=[-1,1,1];
const carAx=c=>[Math.cos(c.ry),-Math.sin(c.ry)];
const carFwd=c=>{const[ax,ay]=carAx(c),s=CARF[c.mdl??0];return[ax*s,ay*s]};
function carLocal(c,x,y){const[ax,ay]=carAx(c),dx=x-c.cx,dy=y-c.cy;return[dx*ax+dy*ay,-dx*ay+dy*ax]}
function inCar(c,x,y,m=0){const[l,w]=carLocal(c,x,y);return Math.abs(l)<=CARL/2+m&&Math.abs(w)<=CARW/2+m}
const CARPTS=[];for(const l of[-2.12,-1.06,0,1.06,2.12])for(const w of[-.9,0,.9])if(Math.abs(l)>2||Math.abs(w)>.8)CARPTS.push([l,w]);
function carHits(cx,cy,ry){const ax=Math.cos(ry),ay=-Math.sin(ry);
 for(const[l,w]of CARPTS){const x=cx+ax*l-ay*w,y=cy+ay*l+ax*w;if(blocked(Math.floor(x),Math.floor(y)))return true}return false}
// casillas que ocupa un coche aparcado (bloquean el paso y sirven para interactuar)
function carFurn(i,on){const c=S.cars[i];if(c.tiles)for(const k of c.tiles){const f=S.furn.get(k);if(f&&f.t==='coche'&&f.car===i)S.furn.delete(k)}c.tiles=[];
 if(!on)return;const r=Math.ceil(CARL/2)+1;
 for(let y=Math.floor(c.cy-r);y<=Math.floor(c.cy+r);y++)for(let x=Math.floor(c.cx-r);x<=Math.floor(c.cx+r);x++){if(oob(x,y)||!inCar(c,x+.5,y+.5,.12))continue;const k=K(x,y);if(S.furn.has(k)||blocked(x,y))continue;S.furn.set(k,{t:'coche',car:i});c.tiles.push(k)}}
const driving=()=>P&&P.car!=null;
function enterCar(i){const c=S.cars[i];if(P.act)cancelAct();
 if(c.hp<=0){toast('Este coche está destrozado','bad');return}
 if(!c.ok){c.known=1;toast('Giras la llave… nada. La batería está muerta','bad');sfx('dooropen',.4,0,.7);return}
 if(c.fuel<=.005){c.known=1;toast('El depósito está vacío. Échale un bidón de gasolina','bad');return}
 P.car=i;carFurn(i,false);c.spd=0;P.x=c.cx;P.y=c.cy;[P.fx,P.fy]=carFwd(c);document.body.classList.add('drv');pl.root.visible=false;PED.gas=PED.brk=false;if(joy.on)jend({pointerId:joy.id});placeJoy();
 sfx('doorclose',.7);engineStart();P.st.cars++;toast('Arrancas. El motor hace ruido: los zombis lo oyen');fdT=0;visT=0;updHUD()}
function exitCar(){const i=P.car,c=S.cars[i];if(Math.abs(c.spd)>1.2){toast('Frena antes de bajar');return}
 c.spd=0;for(const z of Z)if(inCar(c,z.x,z.y,.4))pushOut(c,z,.45);carFurn(i,true);
 const[ax,ay]=carAx(c),s=CARF[c.mdl??0];let spot=null;
 for(const[l,w]of[[.3*s,-1.55],[.3*s,1.55],[-.9*s,-1.55],[-.9*s,1.55],[1.2,-1.6],[1.2,1.6],[2.9,0],[-2.9,0],[0,-2.2],[0,2.2]]){const x=c.cx+ax*l-ay*w,y=c.cy+ay*l+ax*w;
  if(!oob(x|0,y|0)&&!collide(x,y,RAD)&&!Z.some(z=>Math.hypot(z.x-x,z.y-y)<.7)){spot=[x,y];break}}
 if(!spot){carFurn(i,false);toast('No puedes abrir la puerta: hay algo pegado','bad');return}
 P.x=spot[0];P.y=spot[1];P.car=null;engineStop();document.body.classList.remove('drv');pl.root.visible=true;PED.gas=PED.brk=false;if(joy.on)jend({pointerId:joy.id});placeJoy();
 for(const z of Z)if(!z.lv&&collide(z.x,z.y,RAD))unstick(z);sfx('doorclose',.6);fdT=0;visT=0;updHUD()}
function pushOut(c,z,m){const[l,w]=carLocal(c,z.x,z.y),[ax,ay]=carAx(c),sw=w>=0?1:-1,d=CARW/2+m-Math.abs(w);if(d>0){z.x+=-ay*sw*d;z.y+=ax*sw*d}}
// si algo ha quedado dentro de una casilla bloqueada, lo saca a la casilla libre más cercana
function unstick(e){for(let r=1;r<5;r++)for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++){const x=(e.x|0)+dx+.5,y=(e.y|0)+dy+.5;if(!collide(x,y,RAD)){e.x=x;e.y=y;return}}}
// pedales del móvil
const PED={gas:false,brk:false};
function updDrive(dt){const c=S.cars[P.car];let thr=0,str=0;
 const kx=(keys.d||keys.arrowright?1:0)-(keys.a||keys.arrowleft?1:0),ky=(keys.w||keys.arrowup?1:0)-(keys.s||keys.arrowdown?1:0);
 // teclado (W/S, A/D) o móvil: pedal de gas / freno-marcha atrás y joystick izquierdo para girar (izquierda/derecha del conductor)
 thr=ky||(PED.gas?1:PED.brk?-1:0);str=kx||(joy.on&&Math.abs(joy.x)>.12?clamp(joy.x*1.25,-1,1):0);
 const run=c.fuel>0&&c.hp>0;if(!run)thr=0;
 const top=11*(c.hp<30?.6:1),tgt=thr>0?thr*top:thr<0?thr*4.5:0,brk=(thr>0&&c.spd<-.1)||(thr<0&&c.spd>.1);
 const a=brk?16:thr?6.5:3.2;c.spd+=clamp(tgt-c.spd,-a*dt,a*dt);
 const sf=Math.min(1,Math.abs(c.spd)/2.2),nry=c.ry-str*1.9*dt*sf*Math.sign(c.spd),s=CARF[c.mdl??0];
 const nfx=Math.cos(nry)*s,nfy=-Math.sin(nry)*s,nx=c.cx+nfx*c.spd*dt,ny=c.cy+nfy*c.spd*dt;
 const ox=c.cx,oy=c.cy;
 if(!carHits(nx,ny,nry)){c.cx=nx;c.cy=ny;c.ry=nry}
 else{if(!carHits(c.cx,c.cy,nry))c.ry=nry;const as=Math.abs(c.spd);if(as>2.5){c.hp=Math.max(0,c.hp-as*1.6);sfx('bang',.8,0,.8);shake=Math.max(shake,.2);noise(c.cx,c.cy,12);if(c.hp<=0)toast('El coche ha quedado destrozado','bad')}c.spd*=-.25}
 const dd=Math.hypot(c.cx-ox,c.cy-oy);if(dd>0){c.fuel=Math.max(0,c.fuel-dd*.0022);P.st.drove+=dd;if(c.fuel<=0){toast('Te has quedado sin gasolina','bad');engineStop()}}
 P.x=c.cx;P.y=c.cy;[P.fx,P.fy]=carFwd(c);setCarM(P.car);engineUpd(c.spd);
 if(run){P.nt-=dt;if(P.nt<=0){P.nt=.6;noise(c.cx,c.cy,Math.abs(c.spd)>4?14:10)}}
 // zombis: atropellar a los que están delante y apartar al resto
 const as=Math.abs(c.spd);let hit=0;
 for(const z of Z){if(Math.abs(z.x-c.cx)>3.6||Math.abs(z.y-c.cy)>3.6)continue;if(!inCar(c,z.x,z.y,.38))continue;
  if(as>2.8&&!(z.down>0)){hit++;z.hp-=as*7.5;z.down=rnd(1.6,3);z.st='c';addBlood(z.x,z.y,.8);fx('blood',z.x,1,z.y,1.4,scrAng(z.x-c.cx,z.y-c.cy));c.hp=Math.max(0,c.hp-.8);c.spd*=.86;if(z.hp<=0){killZ(z);P.st.roadkill++}}
  pushOut(c,z,.4)}
 if(hit){sfx('hitblunt',1,0,.75);thump();shake=Math.max(shake,.16);Z=Z.filter(z=>!z.dead)}}
// los zombis golpean el coche; cuando está muy dañado rompen las ventanillas y te alcanzan
function hitCar(z){const c=S.cars[P.car];c.hp=Math.max(0,c.hp-rnd(2.5,5));sfxAt('bang',z.x,z.y,.8);shake=Math.max(shake,.1);
 if(c.hp<35){if(!c.warn){c.warn=1;toast('¡Están rompiendo las ventanillas!','bad')}if(Math.random()<.45)hitPlayer(z)}}
// motor y claxon con osciladores (sin archivos de sonido)
let ENG=null;
function engineStart(){const C=AU.ctx;if(!C||ENG)return;const o=C.createOscillator(),o2=C.createOscillator(),f=C.createBiquadFilter(),g=C.createGain();
 o.type='sawtooth';o2.type='square';o.frequency.value=40;o2.frequency.value=20;f.type='lowpass';f.frequency.value=320;g.gain.value=0;
 o.connect(f);o2.connect(f);f.connect(g);g.connect(AU.sfx);o.start();o2.start();g.gain.setTargetAtTime(.09,C.currentTime,.25);ENG={o,o2,f,g}}
function engineStop(){if(!ENG)return;const C=AU.ctx,e=ENG;e.g.gain.setTargetAtTime(0,C.currentTime,.12);setTimeout(()=>{try{e.o.stop();e.o2.stop()}catch(_){}},500);ENG=null}
function engineUpd(spd){if(!ENG)return;const C=AU.ctx,f=38+Math.abs(spd)*6.5;ENG.o.frequency.setTargetAtTime(f,C.currentTime,.12);ENG.o2.frequency.setTargetAtTime(f/2,C.currentTime,.12);ENG.f.frequency.setTargetAtTime(280+Math.abs(spd)*70,C.currentTime,.12)}
function horn(){const C=AU.ctx;if(C){const t=C.currentTime;for(const fq of[392,494]){const o=C.createOscillator(),g=C.createGain();o.type='square';o.frequency.value=fq;g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.07,t+.02);g.gain.setValueAtTime(.07,t+.45);g.gain.exponentialRampToValueAtTime(.0001,t+.55);o.connect(g);g.connect(AU.sfx);o.start(t);o.stop(t+.6)}}
 noise(P.x,P.y,26);toast('¡Piiii! Todo zombi cercano viene hacia aquí')}

/* ================= jugador ================= */
function mkPlayer(x,y,prof){const sk={};for(const[s]of SKILLS)sk[s]={l:0,x:0};const pr=PROFS.find(p=>p.id===prof)||PROFS[0];for(const s in pr.sk)sk[s].l=pr.sk[s];
 return{x,y,fx:0,fy:1,hp:100,food:80,water:75,energy:85,stam:100,bleed:false,inf:0,sick:0,kills:0,mode:'walk',acd:0,swing:0,hurt:0,nt:0,walk:0,stepD:0,inv:[],wep:null,cause:'',bornAt:9*60,prof:pr.id,xpm:pr.xpm||1,sk,act:null,car:null,scd:0,shv:0,st:newStats()}}
// contadores para las misiones y los retos
const newStats=()=>({moved:0,searched:0,closed:0,chop:0,sawn:0,built:{},crafted:{},drove:0,cars:0,roadkill:0,refuel:0,barred:0,shoveKd:0,shed:0,fireRef:0,sleptRef:0,nightsRef:0});
const xpNeed=l=>Math.round(30*Math.pow(l+1,1.6));
function gainXP(s,a){const o=P.sk[s];if(!o||o.l>=10)return;o.x+=a*P.xpm;let n=xpNeed(o.l);while(o.x>=n&&o.l<10){o.x-=n;o.l++;toast(SKN[s]+' sube a nivel '+o.l,'lvl');chime();n=xpNeed(o.l)}}
function hitPlayer(z){
 P.hp-=rnd(5,11);P.hurt=.4;shake=.3;P.cause='Atacado por zombis';if(P.act)cancelAct();const r=Math.random();
 if(r<.07&&!P.inf){P.inf=1;toast('Te ha mordido. La herida arde…','bad')}else if(r<.42){if(!P.bleed)toast('Arañazo: estás sangrando','bad');P.bleed=true}
 addBlood(P.x,P.y,.7);fx('blood',P.x,1.15,P.y,1.2,scrAng(P.x-z.x,P.y-z.y));sfx('hurt',.9,0,rnd(.92,1.08));sfxAt('growl',z.x,z.y,.8);try{navigator.vibrate&&navigator.vibrate(60)}catch(e){}
}
function killZ(z){z.dead=1;P.kills++;killFx(z);const cp={x:z.x,y:z.y,a:Math.atan2(z.fx,z.fy),t:z.t??0,lv:z.lv||0};
 // si estaba en el suelo (o levantándose) se queda tumbado boca arriba; si no, cae de bruces
 if(z.down>0||z.rise>0)cp.fl=1;
 if(z.m){cp.m=z.m;z.m=null;cp.m.busy=0;const m=cp.m;if(cp.fl){if(m.cur==='rise'&&m.acts.fall){const t=m.acts.rise.time;playA(m,'fall',.05,-3.2,1);m.acts.fall.time=t}else if(m.cur!=='fall')playA(m,'fall',.1,-3.2,1)}else playA(m,'death',.12,1.15)}S.corpses.push(cp);if(S.corpses.length>60){const o=S.corpses.shift();relZM(o.m)}addBlood(z.x,z.y,rnd(.55,.75),4);gainXP(wep().cat==='filo'?'filo':wep().cat==='cont'?'contundente':'fuerza',8);
 if(Math.random()<.18){const k=KL(z,z.x,z.y);if(!S.furn.has(k)){const a=S.piles.get(k)||[];a.push(...rollLoot('zombi'));S.piles.set(k,a);rebuildPiles()}}}
function thump(){const C=AU.ctx;if(!C)return;const t=C.currentTime,o=C.createOscillator(),g=C.createGain();o.type='sine';o.frequency.setValueAtTime(140,t);o.frequency.exponentialRampToValueAtTime(40,t+.25);
 g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.95,t+.012);g.gain.exponentialRampToValueAtTime(.001,t+.36);o.connect(g);g.connect(AU.sfx);o.start(t);o.stop(t+.4)}
function floatTxt(x,y,txt,cls=''){if(!cam)return;_v.set(x,2.15,y).project(cam);const d=document.createElement('div');d.className='flt '+cls;d.textContent=txt;
 d.style.left=((_v.x+1)/2*innerWidth)+'px';d.style.top=((1-_v.y)/2*innerHeight)+'px';$('floats').appendChild(d);setTimeout(()=>d.remove(),1350)}
function killFx(z){sfx('hitblunt',1,0,.62);sfx('fall',.85,0,rnd(.92,1.05));thump();shake=Math.max(shake,.14);floatTxt(z.x,z.y,'☠ Zombi abatido');}
function nearZ(r){let b=null,bd=r;for(const z of Z){if(z.dead||!reachZ(z))continue;const d=Math.hypot(z.x-P.x,z.y-P.y);if(d<bd&&isVisZ(z)){bd=d;b=z}}return b}
function zInReach(){const w=wep();return Z.some(z=>!z.dead&&reachZ(z)&&Math.hypot(z.x-P.x,z.y-P.y)<w.rng+.35&&isVisZ(z))}
function attack(){
 if(P.acd>0||dead||driving())return;if(!P.wep){const dz=downZ();if(dz){stomp(dz);P.acd=.8;return}}if(P.act)cancelAct();const w=wep(),cat=w.cat,sl=cat==='filo'?lv('filo'):cat==='cont'?lv('contundente'):0;
 let best=null,bd=w.rng+1;for(const z of Z){const d=Math.hypot(z.x-P.x,z.y-P.y);if(d<bd&&isVisZ(z)&&reachZ(z)){bd=d;best=z}}
 if(best){const d=bd||1;P.fx=(best.x-P.x)/d;P.fy=(best.y-P.y)/d}
 const tired=P.stam<15;P.acd=w.cd*(1-.03*sl)*(tired?1.5:1);P.stam=Math.max(0,P.stam-6*(1-.05*lv('forma')));P.swing=.28;sfx('swing',.6,0,rnd(.9,1.1));
 let n=0;const maxHit=cat==='fist'?1:w.rng>=1.3?3:2,cone=w.rng>=1.3?.2:.35;
 const tg=Z.filter(z=>{if(!reachZ(z))return false;const ex=z.x-P.x,ey=z.y-P.y,d=Math.hypot(ex,ey)||.01;return d<=w.rng+.3&&(d<=.4||(ex*P.fx+ey*P.fy)/d>=cone)}).sort((a,b)=>Math.hypot(a.x-P.x,a.y-P.y)-Math.hypot(b.x-P.x,b.y-P.y));
 for(const z of tg){if(n>=maxHit)break;const ex=z.x-P.x,ey=z.y-P.y,d=Math.hypot(ex,ey)||.01;if(!los(P.x,P.y,z.x,z.y))continue;
  n++;const crit=Math.random()<.03*sl;let dm=w.dmg*rnd(.85,1.15)*(1+.08*sl)*(1+.05*lv('fuerza'))*(z.down>0?2:1)*(tired?.6:1)*(crit?2:1);z.hp-=dm;
  z.st='c';z.lx=P.x;z.ly=P.y;z.lost=0;z.cd=Math.max(z.cd,.6);moveE(z,ex/d*.32,ey/d*.32);if(Math.random()<w.kd*(1+.05*lv('fuerza')))z.down=rnd(1.8,3);else if(!(z.down>0))z.hitT=1;
  addBlood(z.x,z.y,.6);fx('blood',z.x-ex/d*.15,1.2,z.y-ey/d*.15,1.5,scrAng(ex,ey));if(cat!=='filo')fx('spark',z.x-ex/d*.3,1.3,z.y-ey/d*.3,.75);sfx(cat==='filo'?'hitblade':'hitblunt',1,0,rnd(.92,1.08));gainXP(cat==='filo'?'filo':cat==='cont'?'contundente':'fuerza',3);gainXP('fuerza',1);if(crit)toast('¡Golpe crítico!');
  if(z.hp<=0)killZ(z)}
 if(n>1)floatTxt(P.x,P.y,'×'+n+' de un golpe','multi');
 if(n){Z=Z.filter(z=>!z.dead);if(P.wep&&Math.random()>Math.min(.6,.07*sl)){P.wep.d--;if(P.wep.d<=0){toast('Se ha roto: '+ITEMS[P.wep.id].n,'bad');P.inv.splice(P.inv.indexOf(P.wep),1);P.wep=null;setWeaponMesh()}}}
 noise(P.x,P.y,n?w.ns+2:w.ns);
}
// empujón: aparta a los zombis de delante, los aturde y a veces los tira; no hace daño pero da aire
// zombi tirado delante, al alcance del pie
function downZ(){let b=null,bd=1.25;for(const z of Z){if(z.dead||!(z.down>0)||!reachZ(z))continue;const ex=z.x-P.x,ey=z.y-P.y,d=Math.hypot(ex,ey);if(d<bd&&(d<.5||(ex*P.fx+ey*P.fy)/d>-.2)){bd=d;b=z}}return b}
function stomp(z){if(P.scd>0||dead||driving())return;if(P.act)cancelAct();const d=Math.hypot(z.x-P.x,z.y-P.y)||1;P.fx=(z.x-P.x)/d;P.fy=(z.y-P.y)/d;
 P.scd=.8;P.gest={k:'stomp',t:0};P.stam=Math.max(0,P.stam-9*(1-.05*lv('forma')));P.stompZ=z;P.stompT=.42}
function stompHit(){const z=P.stompZ;P.stompZ=null;if(!z||z.dead||Math.hypot(z.x-P.x,z.y-P.y)>1.5){sfx('fall',.4,0,1.4);return}
 const crit=Math.random()<.18+.03*lv('fuerza');z.hp-=crit?999:28+4*lv('fuerza');z.down=Math.max(z.down,1.2);addBlood(z.x,z.y,.7);fx('blood',z.x,.35,z.y,1.3,0);sfx('hitblunt',1,0,.7);thump();shake=Math.max(shake,.12);gainXP('fuerza',3);noise(P.x,P.y,4);
 if(crit)floatTxt(z.x,z.y,'¡Pisotón en la cabeza!','multi');if(z.hp<=0){killZ(z);Z=Z.filter(q=>!q.dead)}}
function shove(){if(P.scd>0||dead||driving())return;const dz=downZ();if(dz){stomp(dz);return}if(P.act)cancelAct();P.scd=.7;P.shv=.3;P.gest={k:'push',t:0};P.stam=Math.max(0,P.stam-7*(1-.05*lv('forma')));sfx('swing',.5,0,1.25);
 const z0=nearZ(1.9);if(z0){const d=Math.hypot(z0.x-P.x,z0.y-P.y)||1;P.fx=(z0.x-P.x)/d;P.fy=(z0.y-P.y)/d}
 let n=0;for(const z of Z){if(!reachZ(z))continue;const ex=z.x-P.x,ey=z.y-P.y,d=Math.hypot(ex,ey)||.01;if(d>1.5)continue;if(d>.45&&(ex*P.fx+ey*P.fy)/d<.2)continue;n++;
  for(let i=0;i<5;i++)moveE(z,ex/d*.19,ey/d*.19);z.stun=Math.max(z.stun||0,.9);z.cd=Math.max(z.cd,1);z.atk=0;z.st='c';z.lx=P.x;z.ly=P.y;z.lost=0;
  if(!(z.down>0)&&Math.random()<(P.stam<10?.15:.33)+.04*lv('fuerza')){z.down=rnd(1.4,2.4);P.st.shoveKd++}}
 if(n){sfx('hitblunt',.5,0,1.3);shake=Math.max(shake,.08);gainXP('fuerza',1)}noise(P.x,P.y,3)}
/* saltar por una ventana rota: animación y paso al otro lado */
function tryVault(dx,dy){if(dead||driving()||P.lv)return false;const nx=P.x+dx*.5,ny=P.y+dy*.5,tx=Math.floor(nx),ty=Math.floor(ny);
 if(oob(tx,ty)||(P.x|0)===tx&&(P.y|0)===ty)return false;const k=K(tx,ty);if(S.map[k]!==WINB)return false;const d=S.doors.get(k);if(d&&d.bar>0)return false;
 const hz=d?!!d.hz:wallish(tx-1,ty)||wallish(tx+1,ty);// ventana en pared horizontal: se cruza en y
 const s=hz?Math.sign(P.y-(ty+.5))||1:Math.sign(P.x-(tx+.5))||1;
 if(hz?Math.abs(dy)<.35:Math.abs(dx)<.35)return false;// hay que ir hacia la ventana, no rozarla de lado
 const ex=hz?tx+.5:tx+.5-s*.95,ey=hz?ty+.5-s*.95:ty+.5;if(collide(ex,ey,RAD))return false;
 P.vlt={sx:P.x,sy:P.y,ex,ey,t:0,dur:1.45};P.fx=hz?0:-s;P.fy=hz?-s:0;noise(P.x,P.y,3);P.st.vault=(P.st.vault||0)+1;return true}
// transiciones con el control bloqueado (ventana, escaleras)
function updTrans(dt){const T=P.vlt||P.clm;T.t+=dt;const u=Math.min(1,T.t/T.dur),e=u*u*(3-2*u);
 P.x=T.sx+(T.ex-T.sx)*e;P.y=T.sy+(T.ey-T.sy)*e;
 if(P.clm)P.h=stairH(P.y);
 if(u>=1){if(P.clm){P.lv=T.lv1;P.h=P.lv*FH;onLevel()}P.vlt=P.clm=null}}
/* acciones con tiempo */
function faceTo(x,y){const dx=x-P.x,dy=y-P.y,d=Math.hypot(dx,dy);if(d>.05){P.fx=dx/d;P.fy=dy/d}}
function startAct(lbl,dur,done,snd,every){if(P.act)cancelAct();P.act={lbl,dur,t:0,done,snd,every,st:0};const AA=actA(P.act);if(AA&&AA.tool&&has(AA.tool))P.act.tool=AA.tool;if(snd)sfx(snd,.8);$('prog').classList.remove('off');$('progL').textContent=lbl}
function cancelAct(){P.act=null;$('prog').classList.add('off')}
function updAct(dt){const a=P.act;if(!a)return;a.t+=dt;if(a.every){a.st+=dt;if(a.st>=a.every){a.st=0;sfx(a.snd,.8,0,rnd(.92,1.08))}}$('progB').style.width=Math.min(100,a.t/a.dur*100)+'%';if(a.t>=a.dur){P.act=null;$('prog').classList.add('off');a.done()}}

/* ================= interacción ================= */
function near(){if(driving())return[];const fx=P.x+P.fx*.85,fy=P.y+P.fy*.85,out=[];
 if(P.lv){for(let ty=(P.y|0)-1;ty<=(P.y|0)+1;ty++)for(let tx=(P.x|0)-1;tx<=(P.x|0)+1;tx++){const k=KU(tx,ty),d=Math.hypot(tx+.5-fx,ty+.5-fy);if(d>1.5)continue;
   if(tx===UP.sx&&ty===UP.st+1)out.push({kind:'stair',up:0,k,tx,ty,d});
   const f=S.furn.get(k);if(f)out.push({kind:f.t==='cama'||f.t==='catre'?'bed':NOLOOT.has(f.t)?'deco':'cont',k,f,tx,ty,d});
   if(S.piles.has(k)&&S.piles.get(k).length)out.push({kind:'pile',k,tx,ty,d:d-.4})}
  return out.sort((a,b)=>a.d-b.d)}
 for(let ty=(P.y|0)-1;ty<=(P.y|0)+1;ty++)for(let tx=(P.x|0)-1;tx<=(P.x|0)+1;tx++){if(oob(tx,ty))continue;const k=K(tx,ty),t=S.map[k];const d=Math.hypot(tx+.5-fx,ty+.5-fy);if(d>1.5)continue;
  if(t===DOOR||t===DOPEN)out.push({kind:'door',k,tx,ty,d});else if(t===WIN||t===WINB)out.push({kind:'win',k,tx,ty,d});else if(t===TREE)out.push({kind:'tree',k,tx,ty,d});else if(t===WATER)out.push({kind:'water',k,tx,ty,d});else if(t===STAIR&&tx===UP.sx&&ty===UP.sb-1)out.push({kind:'stair',up:1,k,tx,ty,d});
  else if(t===GATE||t===GATEO)out.push({kind:'gate',k,tx,ty,d});else if(t===FENCE||t===PALI)out.push({kind:'fence',k,tx,ty,d:d+.05});
  const f=S.furn.get(k);if(f){if(f.t==='coche'){out.push({kind:'car',car:f.car,k,tx,ty,d:d+.1});continue}const fk=f.link!==undefined?f.link:k,ff=S.furn.get(fk);
   if(ff)out.push({kind:ff.t==='cama'||ff.t==='sofa'||ff.t==='catre'?'bed':ff.t==='hoguera'?'fire':ff.t==='pozo'?'well':ff.t==='barril'?'barrel':ff.t==='surtidor'?'pump':NOLOOT.has(ff.t)?'deco':'cont',k:fk,f:ff,tx,ty,d})}
  if(S.piles.has(k)&&S.piles.get(k).length)out.push({kind:'pile',k,tx,ty,d:d-.4})}
 return out.sort((a,b)=>a.d-b.d)}
const canBar=()=>has('martillo')&&has('tablon')&&count('clavos')>=2;
function primary(n){
 for(const a of n){
  if(a.kind==='stair')return{l:a.up?'Subir':'Bajar',a};
  if(a.kind==='door'){const d=S.doors.get(a.k);if(S.map[a.k]===DOPEN)return{l:'Cerrar',a};if(d.bar>0)return{l:'Quitar tabla',a};return{l:'Abrir',a}}
  if(a.kind==='win'){const d=S.doors.get(a.k);if(d.bar>0)return{l:'Quitar tabla',a};if(S.map[a.k]===WIN)return{l:'Romper',a};continue}
  if(a.kind==='gate')return{l:S.map[a.k]===GATE?'Abrir':'Cerrar',a};
  if(a.kind==='car'){const c=S.cars[a.car];return{l:c.known&&(!c.ok||c.fuel<=.005)?(c.ok?'Sin gasolina':'No arranca'):'Conducir',a}}
  if(a.kind==='well')return{l:S.ref&&S.ref.well?'Sacar agua':'Reparar pozo',a};
  if(a.kind==='barrel')return{l:'Barril',a};
  if(a.kind==='pump')return{l:'Surtidor',a};
  if(a.kind==='cont')return{l:a.f.s?'Mirar':'Buscar',a};if(a.kind==='bed')return{l:'Dormir',a};if(a.kind==='pile')return{l:'Recoger',a};
  if(a.kind==='fire'&&(has('tronco')||has('tablon')))return{l:'Echar leña',a}}
 return null}
function contexts(n){const out=[],seen=new Set();const add=(l,a,fn)=>{if(!seen.has(l)){seen.add(l);out.push({l,a,fn})}};
 for(const a of n){
  if((a.kind==='door'&&S.map[a.k]===DOOR||a.kind==='win')&&canBar()&&S.doors.get(a.k).bar<4)add('Atrancar',a,'bar');
  if((a.kind==='cont'||a.kind==='bed'||a.kind==='deco')&&!NODIS.has(a.f.t)&&has('martillo'))add('Desmontar',a,'dis');
  if(a.kind==='tree'&&has('hacha'))add('Talar',a,'chop');
  if(a.kind==='water'&&has('vacia'))add('Llenar botella',a,'fillp');
  if(a.kind==='cont'&&(a.f.t==='cocina'||a.f.t==='lavabo')&&has('vacia')&&curDay()<S.waterOff)add('Llenar en el grifo',a,'fillt');
  if(a.kind==='car'){add('Maletero',a,'trunk');if(has('gasolina'))add('Echar gasolina',a,'refuel')}
  if((a.kind==='fence'||a.kind==='gate')&&has('martillo')){const f=S.fence.get(a.k);if(f&&f.hp<f.max&&has('tablon')&&count('clavos')>=2)add('Reparar',a,'fix');add('Desmontar',a,'unbuild')}
  if(a.kind==='barrel'&&has('vacia')&&(a.f.w||0)>=1)add('Llenar botella',a,'fillb');
 }return out.slice(0,3)}
const curDay=()=>Math.floor(S.gmin/1440)+1;
function doAction(){if(!running||paused||dead)return;if(driving()){exitCar();return}if(BM){placeBuild();return}const pr=primary(near());if(!pr)return;const a=pr.a;if(a.tx!==undefined&&a.kind!=='car')faceTo(a.tx+.5,a.ty+.5);
 if(a.kind==='gate'){if(S.map[a.k]===GATE){S.map[a.k]=GATEO;sfx('dooropen',.7,0,.8)}else{if(occupied(a.tx,a.ty)){toast('Algo bloquea el portón');return}S.map[a.k]=GATE;sfx('doorclose',.7,0,.8);P.st.closed++}noise(P.x,P.y,3);rebuildBuilds();fdT=0;visT=0;return}
 if(a.kind==='car'){enterCar(a.car);return}
 if(a.kind==='stair'){startClimb(a.up);return}
 if(a.kind==='pump'){const f=a.f,px=a.k%MW+.5,py=((a.k/MW)|0)+.5;if(curDay()>=S.powerOff){toast('Sin luz, el surtidor no bombea','bad');return}if((f.fuel||0)<.05){toast('Este surtidor está seco','bad');return}
  const ci=S.cars.findIndex((c,i)=>i!==P.car&&c.fuel<.97&&Math.hypot(c.cx-px,c.cy-py)<3.9);
  if(ci>=0){const c=S.cars[ci];startAct('Llenando el depósito',3,()=>{const add=Math.min(1-c.fuel,f.fuel);c.fuel+=add;f.fuel-=add;c.known=0;P.st.refuel++;toast('Depósito al '+Math.round(c.fuel*100)+'%','good')},'drink');return}
  if(has('bidonv')){startAct('Llenando el bidón',2.2,()=>{const i=P.inv.findIndex(x=>x.id==='bidonv');if(i<0||f.fuel<.5)return;P.inv[i]=mk('gasolina');f.fuel-=.5;toast('Bidón lleno','good')},'drink');return}
  toast('Aparca un coche al lado del surtidor o trae un bidón vacío');return}
 if(a.kind==='well'){if(S.ref.well){if(!has('vacia')){toast('Necesitas una botella vacía');return}startAct('Sacando agua',2,()=>{const i=P.inv.findIndex(x=>x.id==='vacia');if(i<0)return;P.inv[i]=mk('aguasucia');toast('Agua del pozo: hiérvela antes de beber','good')},'drink');return}
  const miss=[];if(!has('martillo'))miss.push('martillo');if(count('tablon')<2)miss.push('2 tablones');if(count('clavos')<4)miss.push('4 clavos');if(!has('cuerda'))miss.push('cuerda');
  if(miss.length){toast('Para repararlo te falta: '+miss.join(', '),'bad');return}
  startAct('Reparando el pozo',5,()=>{removeN('tablon',2);removeN('clavos',4);removeN('cuerda',1);S.ref.well=1;buildWell();gainXP('carpinteria',15);toast('¡El pozo funciona! Su agua hay que hervirla','good');noise(P.x,P.y,8)},'hammer',1.2);return}
 if(a.kind==='barrel'){const w=Math.floor(a.f.w||0);toast(w?`Barril de lluvia: ${w} ${w===1?'botella':'botellas'} de agua limpia`:'El barril está vacío. Se llena cuando llueve');return}
 if(a.kind==='door'||a.kind==='win'){const d=S.doors.get(a.k);
  if(d.bar>0){if(!has('martillo')){toast('Necesitas un martillo para quitar tablas');return}startAct('Quitando tabla',2.4,()=>{d.bar--;d.max=Math.max(d.win?15:60,d.max-(30+6*lv('carpinteria')));d.hp=Math.min(d.hp,d.max);give(mk('tablon'));rebuildPlanks();noise(P.x,P.y,5);gainXP('carpinteria',3)},'hammer');return}
  if(a.kind==='win'){startAct('Rompiendo ventana',.8,()=>{S.map[a.k]=WINB;updGlass(a.k);sfxAt('glass',a.tx+.5,a.ty+.5,1);noise(P.x,P.y,10);if(!P.wep&&Math.random()<.35){P.bleed=true;toast('Te cortas con el cristal','bad')}fdT=0;visT=0});return}
  if(S.map[a.k]===DOOR){S.map[a.k]=DOPEN;sfx('dooropen',.8);noise(P.x,P.y,3)}else{if(occupied(a.tx,a.ty)){toast('Algo bloquea la puerta');return}S.map[a.k]=DOOR;sfx('doorclose',.8);noise(P.x,P.y,3);P.st.closed++}
  updDoor(a.k);visT=0;fdT=0;return}
 if(a.kind==='cont'){startAct('Buscando',Math.max(.35,.9-.05*lv('rebuscar')),()=>{if(!a.f.s){a.f.s=1;if(!a.f.it)a.f.it=rollLoot(a.f.t);gainXP('rebuscar',3);P.st.searched++}
  if(S.ref){const x=a.k%MW,y=(a.k/MW)|0;if(x>=172&&x<=175&&y>=56&&y<=59)P.st.shed=1}
  if(!a.f.it)a.f.it=[];openSheet('loot',{arr:a.f.it,title:FN[a.f.t],k:null})},'search');noise(P.x,P.y,1.5);return}
 if(a.kind==='pile'){openSheet('loot',{arr:S.piles.get(a.k),title:'En el suelo',k:a.k});return}
 if(a.kind==='bed'){sleep();return}
 if(a.kind==='fire'){const fuel=has('tronco')?'tronco':'tablon';startAct('Echando leña',1.2,()=>{removeN(fuel,1);const f=S.fires.find(f=>f.k===a.k);if(f)f.t=Math.min(f.t+(fuel==='tronco'?240:120),720);toast('El fuego aguantará más','good')},'search')}
}
function doContext(c){if(!running||paused||dead)return;const a=c.a,carp=lv('carpinteria');if(a&&a.tx!==undefined)faceTo(a.tx+.5,a.ty+.5);
 if(c.fn==='bar'){startAct('Atrancando',Math.max(1.6,3.6-.2*carp),()=>{if(!canBar())return;const d=S.doors.get(a.k);removeN('tablon',1);removeN('clavos',2);d.bar++;P.st.barred++;const add=30+6*carp;d.max+=add;d.hp+=add;rebuildPlanks();noise(P.x,P.y,11);gainXP('carpinteria',10);toast(`Atrancado (${d.bar}/4)`,'good');visT=0},'hammer',1.2);return}
 if(c.fn==='dis'){startAct('Desmontando '+FN[a.f.t].toLowerCase(),Math.max(2,4.5-.25*carp),()=>{if(!S.furn.has(a.k))return;
   if(!a.f.s&&!NOLOOT.has(a.f.t)){a.f.s=1;if(!a.f.it)a.f.it=rollLoot(a.f.t)}const left=(a.f.it||[]);
   S.furn.delete(a.k);hideFurn(a.k);if(left.length){S.piles.set(a.k,(S.piles.get(a.k)||[]).concat(left));rebuildPiles()}
   const pl=ri(1,2)+(carp>=4?1:0)+(carp>=8?1:0);for(let i=0;i<pl;i++)give(mk('tablon'));if(Math.random()<.7)give(mk('clavos',ri(2,6)+carp));gainXP('carpinteria',12);noise(P.x,P.y,8);toast(`Obtienes ${pl} tablón${pl>1?'es':''}`,'good');fdT=0},'hammer',1.3);return}
 if(c.fn==='chop'){startAct('Talando',Math.max(3,7-.3*lv('fuerza')),()=>{if(S.map[a.k]!==TREE)return;S.map[a.k]=G;cutTree(a.k);give(mk('tronco'));give(mk('tronco'));gainXP('fuerza',6);noise(P.x,P.y,12);fdT=0;visT=0;P.st.chop++;toast('Dos troncos','good')},'chop',1.1);return}
 if(c.fn==='trunk'){const cr=S.cars[a.car];if(!cr.it)cr.it=rollLoot('coche');sfx('dooropen',.5,0,.7);openSheet('loot',{arr:cr.it,title:'Maletero',k:null,cap:60});return}
 if(c.fn==='refuel'){const cr=S.cars[a.car];startAct('Echando gasolina',2.6,()=>{if(!has('gasolina'))return;removeN('gasolina',1);give(mk('bidonv'));cr.fuel=Math.min(1,cr.fuel+.5);cr.known=0;P.st.refuel++;toast('Depósito al '+Math.round(cr.fuel*100)+'%','good')},'drink');return}
 if(c.fn==='fillb'){startAct('Llenando',1.6,()=>{const i=P.inv.findIndex(x=>x.id==='vacia');if(i<0||(a.f.w||0)<1)return;a.f.w-=1;P.inv[i]=mk('agua');toast('Botella de agua de lluvia','good')},'drink');return}
 if(c.fn==='fix'){startAct('Reparando',2.5,()=>{const f=S.fence.get(a.k);if(!f||!has('tablon')||count('clavos')<2)return;removeN('tablon',1);removeN('clavos',2);f.hp=f.max;rebuildBuilds();gainXP('carpinteria',4);noise(P.x,P.y,8)},'hammer',1.1);return}
 if(c.fn==='unbuild'){startAct('Desmontando',3,()=>{const f=S.fence.get(a.k);if(!f)return;const t=S.map[a.k];S.map[a.k]=f.b??G;S.fence.delete(a.k);rebuildBuilds();
   if(t===PALI)give(mk('tronco'));else{const n=t===GATE||t===GATEO?2:1;for(let i=0;i<n;i++)give(mk('tablon'))}noise(P.x,P.y,8);fdT=0;visT=0},'hammer',1.2);return}
 if(c.fn==='fillp'||c.fn==='fillt'){startAct('Llenando',1.8,()=>{const i=P.inv.findIndex(x=>x.id==='vacia');if(i<0)return;P.inv[i]=mk(c.fn==='fillt'?'agua':'aguasucia');toast(c.fn==='fillt'?'Botella llena de agua del grifo':'Agua sin hervir: mejor hervirla','good')},'drink')}
}
function occupied(tx,ty){for(const e of[P,...Z]){const cx=Math.max(tx,Math.min(e.x,tx+1)),cy=Math.max(ty,Math.min(e.y,ty+1));if((e.x-cx)**2+(e.y-cy)**2<RAD*RAD)return true}return false}
function useItem(it){
 const d=ITEMS[it.id];if(!it||!d)return;
 if(d.k==='w'){P.wep=P.wep===it?null:it;setWeaponMesh();sfx('pickup',.6);return}
 if(!['f','d','h'].includes(d.k))return;
 const dur=d.k==='h'?(d.band?Math.max(1,2.6-.15*lv('auxilios')):.8):d.k==='d'?1.2:1.5;
 startAct(d.k==='f'?'Comiendo':d.k==='d'?'Bebiendo':'Curándote',dur,()=>{const i=P.inv.indexOf(it);if(i<0)return;
  const cb=d.cook?1+.08*lv('cocina'):1;
  if(d.food)P.food=clamp(P.food+d.food*cb,0,100);if(d.water)P.water=clamp(P.water+d.water,0,100);if(d.en)P.energy=clamp(P.energy+d.en,0,100);
  if(d.heal)P.hp=clamp(P.hp+d.heal*(1+.15*lv('auxilios')),0,100);if(d.band){if(P.bleed){P.bleed=false;toast('Herida vendada','good')}gainXP('auxilios',8)}
  if(d.sick&&Math.random()<d.sick){P.sick=150;toast('El agua estaba mala. Te encuentras fatal','bad')}
  P.inv.splice(i,1);if(d.empty)addItem(mk(d.empty));if(sheet)renderSheet();updHUD()},d.k==='f'?'eat':d.k==='d'?'drink':'pickup');
}
function craftable(r){const miss=[];
 for(const[id,n]of Object.entries(r.in)){const have=id==='@comida'?FOODG.reduce((s,f)=>s+count(f),0):count(id);if(have<n)miss.push(id)}
 for(const t of r.tools||[])if(!has(t))miss.push(t);
 if(r.lvl&&lv(r.lvl[0])<r.lvl[1])miss.push('lvl');if(r.heat&&!heatNear())miss.push('heat');return miss}
function heatNear(){if(S.fires.some(f=>Math.hypot(f.x+.5-P.x,f.y+.5-P.y)<2.2))return true;
 for(let ty=(P.y|0)-1;ty<=(P.y|0)+1;ty++)for(let tx=(P.x|0)-1;tx<=(P.x|0)+1;tx++){const f=!oob(tx,ty)&&S.furn.get(K(tx,ty));if(f&&f.t==='estufa')return true;if(f&&f.t==='cocina'&&curDay()<S.powerOff)return true}
 return false}
function craft(r){if(craftable(r).length)return;closeSheet();
 startAct(r.n,r.t,()=>{if(craftable(r).length)return;
  if(r.place){const tx=Math.floor(P.x+P.fx),ty=Math.floor(P.y+P.fy);const t=oob(tx,ty)?-1:S.map[K(tx,ty)];if(!(t===G||t===SIDE||t===ROAD)||blocked(tx,ty)){toast('Ponte delante de un sitio libre al aire libre','bad');return}
   const k=K(tx,ty);S.furn.set(k,{t:'hoguera'});const f={k,x:tx,y:ty,t:360};S.fires.push(f);addFireObj(f);fdT=0}
  for(const[id,n]of Object.entries(r.in)){if(id==='@comida'){let left=n;for(const f of FOODG){const c=Math.min(count(f),left);removeN(f,c);left-=c}}else{removeN(id,n);if(ITEMS[id].empty&&!(r.out&&r.out[id]))addItem(mk(ITEMS[id].empty))}}
  if(r.out)for(const[id,n]of Object.entries(r.out)){const extra=r.bonus==='carp'&&lv('carpinteria')>=4?1:0;for(let i=0;i<n+extra;i++)give(mk(id))}
  gainXP(r.xp[0],r.xp[1]);toast(r.n+': hecho','good');noise(P.x,P.y,4);P.st.crafted[r.n]=(P.st.crafted[r.n]||0)+1;if(r.n==='Serrar tronco')P.st.sawn++},r.snd,r.snd==='saw'||r.snd==='hammer'?1.2:0);
}
function sleep(){
 if(P.bleed){toast('Primero véndate la herida','bad');return}if(P.energy>70){toast('No tienes sueño');return}
 if(Z.some(z=>z.st==='c'||Math.hypot(z.x-P.x,z.y-P.y)<9)){toast('No puedes dormir con zombis cerca','bad');return}
 paused=true;$('zz').classList.remove('off');
 setTimeout(()=>{let m=Math.min(540,(100-P.energy)/.2),woke=false;if(Math.random()<.22){m*=rnd(.3,.75);woke=true}
  P.energy=clamp(P.energy+m*.2,0,100);P.food=clamp(P.food-m*.026,0,100);P.water=clamp(P.water-m*.04,0,100);S.gmin+=m;if(P.inf)P.inf+=m;
  if(!(P.inf>600)&&P.food>20&&P.water>20)P.hp=clamp(P.hp+m*.05,0,100);
  $('zz').classList.add('off');paused=false;visT=0;if(inPlot(P.x,P.y)){P.st.sleptRef=1;const h0=(S.gmin-m)%1440/60;if(h0+m/60>=(h0<5?5:29)){P.st.nightsRef++;S.q.nd=curDay()}}if(woke){spawnZ(2,6,true,true);toast('Te despiertan golpes ahí fuera…','bad');sfx('bang',.8)}else toast('Has dormido '+Math.round(m/60)+' h','good');updHUD()},1600);
}

/* ================= construir ================= */
let BM=null;// modo colocar: {b, tx, ty, ok}
function buildMiss(b){const miss=[];for(const[id,n]of Object.entries(b.in))if(count(id)<n)miss.push(id);for(const t of b.tools||[])if(!has(t))miss.push(t);if(b.lvl&&lv(b.lvl[0])<b.lvl[1])miss.push('lvl');return miss}
function startBuild(b){if(buildMiss(b).length)return;closeSheet();BM={b,tx:-1,ty:-1,ok:false};document.body.classList.add('bld');$('bpN').textContent=b.n;updGhost();updHUD()}
function endBuild(){BM=null;document.body.classList.remove('bld');if(W3&&W3.ghost)W3.ghost.visible=false;updHUD()}
function ghostTile(){if(PC&&MS.has){mouseWorld();const tx=Math.floor(MS.wx),ty=Math.floor(MS.wy),d=Math.hypot(tx+.5-P.x,ty+.5-P.y);if(d<3.4&&d>.6)return[tx,ty]}
 return[Math.floor(P.x+P.fx*1.15),Math.floor(P.y+P.fy*1.15)]}
function canPlace(b,tx,ty){if(oob(tx,ty))return'';const k=K(tx,ty),t=S.map[k],outT=t===G||t===DIRT||t===SIDE||t===ROAD;
 if(b.out||b.tile){if(!outT)return'Tiene que ser al aire libre'}else if(!outT&&!indoorT(t))return'Aquí no cabe';
 if(blocked(tx,ty)||S.furn.has(k)||S.fires.some(f=>f.k===k))return'Hay algo en medio';if(occupied(tx,ty))return'Apártate un poco';return true}
function updGhost(){if(!BM||!W3)return;const[tx,ty]=ghostTile();BM.tx=tx;BM.ty=ty;const r=canPlace(BM.b,tx,ty);BM.ok=r===true;BM.why=r===true?'':r;
 if(!W3.ghost){const g=new THREE.Mesh(GEO.box,new THREE.MeshBasicMaterial({color:0x6fd36b,transparent:true,opacity:.4,depthWrite:false}));g.renderOrder=6;W3.g.add(g);W3.ghost=g}
 const g=W3.ghost;g.visible=!oob(tx,ty);g.position.set(tx+.5,0,ty+.5);g.scale.set(.96,BM.b.h||1,.96);g.material.color.setHex(BM.ok?0x6fd36b:0xd4472f);
 const miss=buildMiss(BM.b);$('bpM').textContent=miss.length?'Te faltan materiales':BM.ok?'Pulsa Colocar':BM.why;$('bpGo').disabled=!BM.ok||!!miss.length}
function placeBuild(){if(!BM)return;updGhost();if(!BM.ok)return;const b=BM.b,tx=BM.tx,ty=BM.ty,carp=lv('carpinteria');if(buildMiss(b).length){toast('Te faltan materiales','bad');endBuild();return}
 startAct('Construyendo',Math.max(1.2,b.t-.15*carp),()=>{if(canPlace(b,tx,ty)!==true||buildMiss(b).length)return;
  for(const[id,n]of Object.entries(b.in))removeN(id,n);const k=K(tx,ty);
  if(b.tile){const hp=Math.round(b.hp*(1+.06*carp));S.fence.set(k,{hp,max:hp,b:S.map[k]});S.map[k]=b.tile;rebuildBuilds()}
  else if(b.furn==='hoguera'){S.furn.set(k,{t:'hoguera'});const f={k,x:tx,y:ty,t:360};S.fires.push(f);addFireObj(f);if(inPlot(tx,ty))P.st.fireRef=1}
  else{S.furn.set(k,{t:b.furn,it:b.furn==='cajon'?[]:null,s:1,w:0});addBuiltFurn(k)}
  P.st.built[b.id]=(P.st.built[b.id]||0)+1;gainXP(b.xp[0],b.xp[1]);noise(P.x,P.y,9);fdT=0;visT=0;
  if(buildMiss(b).length){toast(b.n+': hecho. No te quedan materiales para otra','good');endBuild()}else updGhost()},b.furn==='hoguera'?'chop':'hammer',1.1)}

/* ================= tiempo: lluvia ================= */
const RAINN=700,rainG=new THREE.BufferGeometry(),rainP=new Float32Array(RAINN*6);rainG.setAttribute('position',new THREE.BufferAttribute(rainP,3));
const rainM=new THREE.LineBasicMaterial({color:0xaec0d0,transparent:true,opacity:0,depthWrite:false}),rain=new THREE.LineSegments(rainG,rainM);rain.frustumCulled=false;rain.renderOrder=7;scene.add(rain);
for(let i=0;i<RAINN;i++){rainP[i*6]=rnd(-18,18);rainP[i*6+1]=rnd(0,16);rainP[i*6+2]=rnd(-18,18)}
let rainSnd=null;
function updWeather(dt){const w=S.wx;w.t-=dt;
 if(w.t<=0){if(w.on){w.on=0;w.t=rnd(500,1300)}else{w.on=1;w.t=rnd(70,200);if(running)toast('Empieza a llover. Los barriles se llenan')}}
 w.rain+=((w.on?1:0)-w.rain)*Math.min(1,dt*.15);
 w.bt=(w.bt||0)-dt;if(w.bt<=0){w.bt=1;if(w.rain>.05)for(const[,f]of S.furn)if(f.t==='barril')f.w=Math.min(20,(f.w||0)+w.rain/16)}
 const C=AU.ctx;if(C&&AU.noise){if(!rainSnd&&w.rain>.02){const len=C.sampleRate*2,b=C.createBuffer(1,len,C.sampleRate),d=b.getChannelData(0);for(let i=0;i<len;i++)d[i]=Math.random()*2-1;
   const src=C.createBufferSource();src.buffer=b;src.loop=true;const f=C.createBiquadFilter();f.type='lowpass';f.frequency.value=1400;const g=C.createGain();g.gain.value=0;src.connect(f);f.connect(g);g.connect(AU.amb);src.start();rainSnd={src,g}}
  if(rainSnd)rainSnd.g.gain.setTargetAtTime(w.rain*.22,C.currentTime,.5)}}
function drawRain(dt){const r=S.wx.rain;rain.visible=r>.02;if(!rain.visible)return;rainM.opacity=.38*r;
 for(let i=0;i<RAINN;i++){const o=i*6;let y=rainP[o+1]-dt*17;if(y<0){y+=16;rainP[o]=rnd(-18,18);rainP[o+2]=rnd(-18,18)}rainP[o+1]=y;rainP[o+3]=rainP[o]+.12;rainP[o+4]=y+.75;rainP[o+5]=rainP[o+2]+.12}
 rain.position.set(camT.x,0,camT.z);rainG.attributes.position.needsUpdate=true}

/* ================= actualización ================= */
const lightAt=h=>h>=7&&h<19?1:h>=19&&h<21.5?1-(h-19)/2.5:h>=4.5&&h<7?(h-4.5)/2.5:0;
const joy={on:false,id:null,cx:0,cy:0,x:0,y:0};
function updP(dt){
 let runF=false;
 if(driving()){updDrive(dt);updAct(dt)}else{
 let jx=(keys.d||keys.arrowright?1:0)-(keys.a||keys.arrowleft?1:0),jy=(keys.s||keys.arrowdown?1:0)-(keys.w||keys.arrowup?1:0);if(joy.on){jx+=joy.x;jy+=joy.y}
 let m=Math.hypot(jx,jy);if(m>1){jx/=m;jy/=m;m=1}
 let ix=(jx+jy)*.7071,iy=(jy-jx)*.7071;
 if(m>.12&&P.act)cancelAct();
 const aim=(atkHeld||keys[' ']||MS.aim)&&!P.act&&!dead,over=invW()>cap(),mode=keys.shift?'run':P.mode,run=mode==='run'&&P.stam>3&&m>.3&&!over&&!aim,sneak=mode==='sneak';runF=run;
 const sp=(run?4.1*(1+.03*lv('correr')):sneak?1.35*(1+.03*lv('sigilo')):2.45)*(P.energy<15?.8:1)*(P.hp<25?.85:1)*(over?.7:1)*(P.act?0:1);
 if(aim){let tx=0,ty=0;if(MS.aim){mouseWorld();tx=MS.wx-P.x;ty=MS.wy-P.y}else{const z=nearZ(5.5);if(z){tx=z.x-P.x;ty=z.y-P.y}}
  if(Math.hypot(tx,ty)>.1){const a=Math.atan2(ty,tx),c0=Math.atan2(P.fy,P.fx);let d=a-c0;d=Math.atan2(Math.sin(d),Math.cos(d));const na=c0+clamp(d,-dt*11,dt*11);P.fx=Math.cos(na);P.fy=Math.sin(na)}}
 P.mvd=1;
 if(P.vlt||P.clm)updTrans(dt);
 else if(m>.12&&!P.act&&(tryStairs(ix/m,iy/m)||tryVault(ix/m,iy/m))){/* escalera o ventana */}
 else if(m>.12&&!P.act){if(!aim){P.fx=ix/m;P.fy=iy/m}const dot=aim?(ix*P.fx+iy*P.fy)/m:1,sp2=aim?sp*(dot<-.3?.66:.82):sp;P.mvd=dot;const ox=P.x,oy=P.y;moveE(P,ix*sp2*dt,iy*sp2*dt);const dd=Math.hypot(P.x-ox,P.y-oy);P.walk+=dd*3.2;P.stepD+=dd;P.st.moved+=dd;
  if(P.stepD>(run?.85:.62)){P.stepD=0;step(sneak?.05:run?.22:.12)}}
 if(run){P.stam-=12*(1-.06*lv('forma'))*dt;P.nt-=dt;gainXP('correr',.5*dt);gainXP('forma',.3*dt);if(P.nt<=0){P.nt=.45;noise(P.x,P.y,7.5)}}
 else{P.stam=Math.min(100,P.stam+(P.energy<20?4:9*(1+.05*lv('forma')))*dt);if(m>.5){P.nt-=dt;if(P.nt<=0){P.nt=.8;noise(P.x,P.y,sneak?Math.max(.6,1.4-.08*lv('sigilo')):2.2)}}
  if(sneak&&m>.3&&Z.some(z=>z.st!=='c'&&Math.hypot(z.x-P.x,z.y-P.y)<8))gainXP('sigilo',1.2*dt)}
 if(P.acd>0)P.acd-=dt;if(P.swing>0)P.swing-=dt;if((atkHeld||keys[' ']||MS.atk)&&zInReach())attack();
 updAct(dt)}
 if(P.scd>0)P.scd-=dt;if(P.shv>0)P.shv-=dt;if(P.stompT>0){P.stompT-=dt;if(P.stompT<=0)stompHit()}
 const dm=dt;
 P.food=Math.max(0,P.food-.042*dm-(runF?.02*dt:0));P.water=Math.max(0,P.water-.065*dm-(runF?.04*dt:0));P.energy=Math.max(0,P.energy-.06*dm);
 if(P.food<=0){P.hp-=.06*dm;P.cause='Hambre'}if(P.water<=0){P.hp-=.12*dm;P.cause='Sed'}
 if(P.bleed){P.hp-=.2*dm*(1-.05*lv('auxilios'));P.cause='Desangrado'}
 if(P.sick>0){P.sick-=dm;P.hp-=.05*dm;P.food=Math.max(0,P.food-.03*dm);P.cause='Intoxicación'}
 if(P.inf){P.inf+=dm;if(P.inf>1200){P.hp-=(.03+(P.inf-1200)/40000)*dm;P.cause='La infección'}}
 if(P.hp<=0){P.hp=0;die();return}
 if(!P.bleed&&!(P.inf>600)&&!(P.sick>0)&&P.food>25&&P.water>25)P.hp=Math.min(100,P.hp+.05*dm);
 if(P.hurt>0)P.hurt-=dt;
}
function updZ(z,dt){
 const dx=P.x-z.x,dy=P.y-z.y,d=Math.hypot(dx,dy);
 z.gt-=dt;if(z.gt<=0){z.gt=z.st==='c'?rnd(3,7):rnd(10,28);if(d<22)sfxAt('groan',z.x,z.y,z.st==='c'?.75:.5,22)}
 if(d>50)return;if(z.clm){zClimb(z,dt);return}if(z.down>0){z.down-=dt;if(z.down<=0)z.rise=1.45;return}if(z.rise>0){z.rise-=dt;return}if(z.stun>0){z.stun-=dt;return}
 z.cd-=dt;z.th-=dt;
 if(z.th<=0){z.th=.25+Math.random()*.15;
  const sneakF=P.mode==='sneak'?Math.max(.3,.55-.03*lv('sigilo')):1,vr=(5+8*light)*sneakF*(P.mode==='run'?1.15:1);
  const facing=(dx*z.fx+dy*z.fy)/(d||1)>-.2,same=(z.lv|0)===(P.lv|0);
  // abajo en la cabaña con el jugador arriba: lo oyen y van a por la escalera
  if(!z.lv&&P.lv&&inCab(z.x,z.y)&&z.st!=='c'){z.st='c';z.lx=P.x;z.ly=P.y;z.lost=0}
  if(same&&d<1.4||d<vr&&facing&&(same||!z.lv)&&los(z.x,z.y,P.x,P.y)){if(z.st!=='c'&&isVisZ(z)&&stingT<=0){stingT=40;sfx('sting',.7)}z.st='c';z.lx=P.x;z.ly=P.y;z.lost=0}
  else if(z.st==='c'){z.lost+=.3;if(z.lost>5){z.st='i';z.tx=z.lx;z.ty=z.ly}}}
 let mx=0,my=0,sp=z.spd*(light<.3?1.1:1);const onWin=S.map[K(z.x|0,z.y|0)]===WINB;if(onWin)sp*=.45;
 if(z.st==='c'){const same=(z.lv|0)===(P.lv|0);
  if(same&&(driving()?inCar(S.cars[P.car],z.x,z.y,.5):d<.72)){z.atk=.3;if(z.cd<=0){z.cd=1.25;if(driving())hitCar(z);else hitPlayer(z)}}
  else if(z.lv){// arriba: a por el jugador o al rellano para bajar
   let gx=P.x,gy=P.y;if(!same){gx=UP.sx+.5;gy=UP.st+.5;if(Math.hypot(gx-z.x,gy-z.y)<.45){zClimbStart(z,0);return}}
   const ex=gx-z.x,ey=gy-z.y,el=Math.hypot(ex,ey)||1;mx=ex/el;my=ey/el}
  else{let gx=null,gy=null;const seen=z.lost===0,bx=UP.sx+.5,by=UP.sb+.5;
   if(!same&&Math.hypot(bx-z.x,by-z.y)<.45){zClimbStart(z,1);return}
   if(same&&d<3&&seen&&los(z.x,z.y,P.x,P.y)){gx=P.x;gy=P.y}
   else{const s=flowStep(z);if(s){const cx=s[0]+.5,cy=s[1]+.5;if(bashable(s[0],s[1])&&Math.hypot(cx-z.x,cy-z.y)<1.05)bash(z,s[0],s[1],dt);else{gx=cx;gy=cy}}
    else if(fd[K(z.x|0,z.y|0)]===0){if(same){gx=P.x;gy=P.y}else{gx=bx;gy=by}}else{gx=z.lx;gy=z.ly}}
   if(gx!==null){const ex=gx-z.x,ey=gy-z.y,el=Math.hypot(ex,ey)||1;mx=ex/el;my=ey/el}}
 }else if(z.st==='i'){const ex=z.tx-z.x,ey=z.ty-z.y,el=Math.hypot(ex,ey);if(el<1.2){z.st='w';z.wt=0}else{mx=ex/el;my=ey/el;sp*=.8}}
 else{z.wt-=dt;if(z.wt<=0){z.wt=rnd(2,6);if(Math.random()<.5){const a=Math.random()*6.283;z.vx=Math.cos(a);z.vy=Math.sin(a)}else z.vx=z.vy=0}mx=z.vx;my=z.vy;sp*=.35}
 if(z.atk>0)z.atk-=dt;
 if(mx||my){z.fx+=(mx-z.fx)*Math.min(1,dt*6);z.fy+=(my-z.fy)*Math.min(1,dt*6);moveE(z,mx*sp*dt,my*sp*dt);z.ph+=dt*sp*5}
}
// zombis en la escalera
function zClimbStart(z,up){z.clm={up:up?1:0,sx:z.x,sy:z.y,ex:UP.sx+.5,ey:up?UP.st+.45:UP.sb+.5,t:0,dur:up?3.4:2.4};z.fx=0;z.fy=up?-1:1;z.atk=0}
function zClimb(z,dt){const T=z.clm;T.t+=dt;const u=Math.min(1,T.t/T.dur);z.x=T.sx+(T.ex-T.sx)*u;z.y=T.sy+(T.ey-T.sy)*u;z.h=stairH(z.y);if(u>=1){z.lv=T.up;z.h=z.lv*FH;z.clm=null}}
function bash(z,x,y,dt){
 z.fx=x+.5-z.x;z.fy=y+.5-z.y;z.bcd-=dt;if(z.bcd>0)return;z.bcd=rnd(1.2,1.8);z.atk=.3;
 const k=K(x,y),fe=S.fence.get(k),near0=Math.hypot(x+.5-P.x,y+.5-P.y);
 if(fe&&fenceT(S.map[k])){fe.hp-=rnd(6,12);noise(x+.5,y+.5,6);sfxAt(S.map[k]===PALI?'bang':'hitblunt',x+.5,y+.5,.75);
  if(near0<14&&knockT<=0){knockT=25;toast('Algo golpea la valla…','bad')}
  if(fe.hp<=0){S.map[k]=fe.b??G;S.fence.delete(k);rebuildBuilds();fdT=0;visT=0;sfxAt('bang',x+.5,y+.5,1);if(near0<24)toast('Han roto un tramo de valla','bad')}
  else if(fe.hp/fe.max<.4&&!fe.w){fe.w=1;rebuildBuilds()}return}
 const dr=S.doors.get(k);if(!dr)return;dr.hp-=rnd(6,12);noise(x+.5,y+.5,7);sfxAt(S.map[k]===DOOR?'bang':'hitblunt',x+.5,y+.5,.9);
 const near=Math.hypot(x+.5-P.x,y+.5-P.y);if(near<6)shake=Math.max(shake,.15);
 if(near<12&&knockT<=0){knockT=25;toast('Algo golpea '+(dr.win?'una ventana':'una puerta')+'…','bad')}
 if(dr.hp<=0){const t=S.map[k];if(t===WIN){S.map[k]=WINB;sfxAt('glass',x+.5,y+.5,1)}else if(t===DOOR){S.map[k]=DBROK;updDoor(k)}dr.bar=0;dr.hp=0;rebuildPlanks();updGlass(k);fdT=0;visT=0;if(near<14)toast(dr.win?'Han roto una ventana':'Han reventado una puerta','bad')}
}
function separate(){const act=Z.filter(z=>Math.abs(z.x-P.x)<22&&Math.abs(z.y-P.y)<22);
 for(let i=0;i<act.length;i++){const a=act[i];
  if(a.clm)continue;for(let j=i+1;j<act.length;j++){const b=act[j],dx=b.x-a.x,dy=b.y-a.y;if(Math.abs(dx)>.6||Math.abs(dy)>.6||(a.lv|0)!==(b.lv|0)||b.clm)continue;const d=Math.hypot(dx,dy)||.01;if(d<.55){const s=(.55-d)/2,ux=dx/d,uy=dy/d;moveE(a,-ux*s,-uy*s);moveE(b,ux*s,uy*s)}}
  const dx=P.x-a.x,dy=P.y-a.y,d=Math.hypot(dx,dy)||.01;if(d<.6&&reachZ(a)&&!P.clm&&!P.vlt){const s=.6-d;moveE(a,-dx/d*s*.8,-dy/d*s*.8);moveE(P,dx/d*s*.2,dy/d*s*.2)}}}
function update(dt){
 S.gmin+=dt;light=lightAt(S.gmin%1440/60);
 updP(dt);if(dead)return;
 fdT-=dt;if(fdT<=0){fdT=.35;flow()}
 for(const z of Z)updZ(z,dt);separate();
 visT-=dt;if(visT<=0){visT=.09;computeVis()}
 if(shake>0)shake-=dt;if(knockT>0)knockT-=dt;if(stingT>0)stingT-=dt;
 for(let i=S.fires.length-1;i>=0;i--){const f=S.fires[i];f.t-=dt;if(f.t<=0){S.fires.splice(i,1);S.furn.delete(f.k);const o=W3.fires.get(f.k);if(o){W3.g.remove(o);W3.fires.delete(f.k)}toast('La hoguera se ha apagado');fdT=0}}
 const day=curDay();
 if(day>S.lastDay){S.lastDay=day;spawnZ(Math.round((10+day*3)*[.6,1,1.5][S.den]),24,true);toast('Día '+day+'. Sigues vivo.','good');save()}
 if(day>=S.powerOff&&!S.ev.p){S.ev.p=1;toast('Se ha ido la luz. Las cocinas ya no funcionan.','bad')}
 if(day>=S.waterOff&&!S.ev.w){S.ev.w=1;toast('Han cortado el agua. Busca estanques y hierve el agua.','bad')}
 updAudio(dt);updWeather(dt);updQuests(dt);
 const hh=S.gmin%1440/60;if(hh>=5&&hh<6&&S.q.nd!==day){S.q.nd=day;if(inPlot(P.x,P.y))P.st.nightsRef++}
 saveT-=dt;if(saveT<=0){saveT=30;save()}
 uiT-=dt;if(uiT<=0){uiT=.15;updHUD()}
}

/* ================= render ================= */
function resize(){const W=innerWidth,H=innerHeight;R.setPixelRatio(Math.min(devicePixelRatio||1,SET.q?1.75:1));R.setSize(W,H,false);R.getDrawingBufferSize(RES);setCam();placeJoy();checkRot()}
function setCam(){const a=innerWidth/innerHeight;cam.left=-zoomV*a;cam.right=zoomV*a;cam.top=zoomV;cam.bottom=-zoomV;cam.updateProjectionMatrix()}
/* ---- poses añadidas encima de la animación: agacharse, empujar, pisotón ----
 La mezcladora de three.js solo reescribe un hueso cuando su valor animado cambia; si no cambia, un giro añadido
 se acumularía fotograma a fotograma. Por eso se guarda el valor de cada hueso tocado y se restaura antes de mixer.update. */
const _sq=[];let _sqn=0;
function bones(c){if(!c.bn){c.bn={};c.o.traverse(b=>{if(b.isBone)c.bn[b.name]=b})}return c.bn}
function poseBegin(c){const L=c.saved;if(L){for(let i=L.length-1;i>=0;i--){const e=L[i];e.b.quaternion.copy(e.q);if(e.p)e.b.position.copy(e.p)}L.length=0}}
function poseSave(c,b,pos){const L=c.saved||(c.saved=[]);const e={b,q:b.quaternion.clone(),p:pos?b.position.clone():null};L.push(e)}
function poseRot(c,name,rx,ry,rz){const b=bones(c)[name];if(!b||!(rx||ry||rz))return;poseSave(c,b);if(rx)b.rotateX(rx);if(ry)b.rotateY(ry);if(rz)b.rotateZ(rz)}
function poseHip(c,k){const b=bones(c).Hips;if(!b||!k)return;poseSave(c,b,1);b.position.y*=1-k}
// gestos (empujón, pisotón): duración en segundos; la animación la pone el clip
let DBGPOSE=null;
const GEST={push:.42,stomp:.6};
/* ---- animación del jugador ----
 Acciones con barra: qué clip suena y qué herramienta se ve en la mano */
const HAM={a:'chop',ts:1.3,tool:'martillo'},ACTA={Talando:{a:'chop',ts:1,tool:'hacha'},Construyendo:HAM,Reparando:HAM,Desmontando:HAM,Atrancando:HAM,Quitando:HAM,Rompiendo:{a:'break'}};
const actA=a=>a&&ACTA[a.lbl.split(' ')[0]];
function plAnim(c,dt){
 const tool=P.act&&P.act.tool||P.wep&&P.wep.id||null;if(tool!==wShown)setWeaponMesh();
 if(c.busy>0)c.busy-=dt;
 if(dead){if(c.cur!=='death')playA(c,'death',.15,1);return}
 if(P.clm){const up=P.clm.up;playA(c,up?'climb':'walk',.15,up?c.acts.climb.getClip().duration/P.clm.dur*.9:.9);return}
 if(P.vlt){if(c.cur!=='window')playA(c,'window',.1,c.acts.window.getClip().duration/P.vlt.dur);return}
 if(P.swing>(c.lsw||0)+.01){playA(c,'swing',.05,1.9,.3);c.busy=.45}c.lsw=P.swing;
 if(P.gest&&c.lg!==P.gest){c.lg=P.gest;if(P.gest.k==='push'){playA(c,'push',.06,c.acts.push.getClip().duration/.5);c.busy=.48}else{playA(c,'stomp',.06,STOMPTS);c.busy=GEST.stomp}}
 if(P.hurt>(c.lh||0)+.05&&c.busy<=0&&c.sp<.25&&!P.act){playA(c,'hit',.06,1.7);c.busy=.4}c.lh=P.hurt;
 if(c.busy>0)return;
 const A=actA(P.act);
 if(A){if(A.a==='break'){if(!c.brk){c.brk=1;playA(c,P.wep?'swing':'kick',.08,P.wep?1.6:1.3,P.wep?.25:0)}}else playA(c,A.a,.2,A.ts);return}c.brk=0;
 const sneak=P.mode==='sneak';
 if(c.sp>.25&&!P.act){
  if(sneak){playA(c,'crouch',.25);c.acts.crouch.timeScale=clamp(c.sp/1.6,.5,1.6)}
  else if(c.sp>3.2){playA(c,'run',.2);c.acts.run.timeScale=clamp(c.sp/4.6,.7,1.3)}
  else if(P.mvd<-.3){playA(c,'back',.2);c.acts.back.timeScale=clamp(c.sp/1.25,.6,1.8)}
  else{playA(c,'walk',.2);c.acts.walk.timeScale=clamp(c.sp/1.35,.6,2.1)}}
 else if(sneak){playA(c,'crouch',.3);c.acts.crouch.timeScale=0}
 else playA(c,'idle',.25,1)}
const STOMPTS=1.33;// el pie baja a ~0,45 s (P.stompT)
function render(dt){
 if(!P)return;
 camT.x+=(P.x-camT.x)*Math.min(1,dt*6);camT.z+=(P.y-camT.z)*Math.min(1,dt*6);camT.y+=((P.h||0)-camT.y)*Math.min(1,dt*5);U.uPL.value=(P.h||0)>FH*.9?1:0;
 const zt=zoom+(driving()?2.4:0);if(Math.abs(zt-zoomV)>.01){zoomV+=(zt-zoomV)*Math.min(1,dt*2.5);setCam()}
 cam.position.copy(camT).add(CAMOFF);if(shake>0){cam.position.x+=rnd(-.08,.08);cam.position.z+=rnd(-.08,.08)}cam.lookAt(camT);
 U.uP.value.set(P.x,P.y);
 const h=S.gmin%1440/60,night=1-light,sa=(h-6)/12*Math.PI;
 const wr=1-.38*S.wx.rain;sun.intensity=(.12+1.9*light)*wr;sun.color.setHex(light<1&&light>0?0xffb47a:0xfff0d8);hemi.intensity=(.22+.75*light)*(1-.2*S.wx.rain);hemi.color.setHex(light>.3?0xd6dde6:0x6d7fa8);
 sun.position.set(camT.x+Math.cos(sa)*22,20+Math.max(0,Math.sin(sa))*14,camT.z-14);sun.target.position.copy(camT);
 const sc=zoomV*1.9;Object.assign(sun.shadow.camera,{left:-sc,right:sc,top:sc,bottom:-sc});sun.shadow.camera.updateProjectionMatrix();
 scene.background.setHex(light>.5?0x0f1211:0x05070a);
 plight.position.set(P.x,2.2,P.y);plight.intensity=night*6;
 const fl=has('linterna')&&light<.55;flash.intensity=fl?40:0;flash.position.set(P.x,1.4,P.y);flash.target.position.set(P.x+P.fx*6,0,P.y+P.fy*6);
 // hogueras cercanas
 const fs=S.fires.slice().sort((a,b)=>Math.hypot(a.x-P.x,a.y-P.y)-Math.hypot(b.x-P.x,b.y-P.y));
 fireL.forEach((l,i)=>{const f=fs[i];if(f&&Math.hypot(f.x-P.x,f.y-P.y)<26){l.position.set(f.x+.5,1,f.y+.5);l.intensity=(6+Math.random()*2)*(.4+night)}else l.intensity=0});
 const now=performance.now()/1000;
 for(const[,g]of W3.fires){const u=g.userData;u.t.offset.set(Math.floor(now*11+u.ph)%6/8,0);u.smk-=dt;if(u.smk<=0&&Math.abs(g.position.x-P.x)<18&&Math.abs(g.position.z-P.y)<18){u.smk=rnd(.9,1.6);fx('smoke',g.position.x+rnd(-.1,.1),1.3,g.position.z+rnd(-.1,.1),rnd(.8,1.2))}}
 updFx(dt);updShelves();drawRain(dt);if(BM)updGhost();
 // tejados
 for(const[ho,r]of W3.roofs)r.visible=!(P.x>=ho.x0&&P.x<=ho.x1+1&&P.y>=ho.y0&&P.y<=ho.y1+1);
 // planta de arriba: se oculta si estás abajo dentro de la cabaña (para ver la planta baja)
 if(W3.up)W3.up.visible=!(inCab(P.x,P.y)&&(P.h||0)<FH*.9);
 // cadáveres (pose final de la caída) y zombis animados
 let cn=0;
 for(const c of S.corpses){const near=Math.abs(c.x-P.x)<20&&Math.abs(c.y-P.y)<16;
  if(near&&!c.m&&cn<26){c.m=getZM(c.t??0);if(c.m){const an=c.fl&&c.m.acts.fall?'fall':'death';playA(c.m,an,0,1);const a=c.m.acts[an];if(a){a.time=an==='fall'?0:a.getClip().duration;c.m.mixer.update(0)}c.m.still=1}}
  else if(!near&&c.m){relZM(c.m);c.m=null}
  if(!c.m)continue;cn++;c.m.root.position.set(c.x,c.lv?FH:0,c.y);c.m.root.rotation.y=c.a;c.m.root.visible=!((c.lv|0)!==(P.lv|0)&&inCab(c.x,c.y));
  if(!c.m.acts.death)c.m.o.rotation.x=-Math.PI/2;if(!c.m.still){c.m.mixer.update(dt);if(!c.m.acts.death||!c.m.acts.death.isRunning())c.m.still=1}}
 let zn=0;const tz=targetZ();
 for(const z of Z){const v=isVisZ(z);
  if(v&&!z.m&&zn<46){z.m=getZM(z.t??0);if(z.m){z.m.px=z.x;z.m.py=z.y;z.m.sp=0;z.m.busy=0;z.m.still=0}}
  else if(!v&&z.m){relZM(z.m);z.m=null}
  const c=z.m;if(!c)continue;zn++;if(c.hull)c.hull.visible=z===tz;
  c.root.position.set(z.x,z.h??(z.lv?FH:0),z.y);c.root.rotation.y=Math.atan2(z.fx,z.fy);
  const sp=Math.hypot(z.x-c.px,z.y-c.py)/Math.max(dt,1e-3);c.sp+=(sp-c.sp)*Math.min(1,dt*5);c.px=z.x;c.py=z.y;
  if(c.busy>0)c.busy-=dt;
  if(z.clm){playA(c,z.clm.up&&c.acts.climb?'climb':'zwalk',.2,z.clm.up&&c.acts.climb?c.acts.climb.getClip().duration/z.clm.dur*.9:.8)}
  else if(z.down>0){if(c.cur!=='fall'&&c.acts.fall)playA(c,'fall',.1,-c.acts.fall.getClip().duration/1.25,1)}
  else if(z.rise>0){if(c.cur!=='rise'&&c.acts.rise)playA(c,'rise',.12,c.acts.rise.getClip().duration/1.45)}
  else if(z.hitT>0&&c.busy<=0){z.hitT=0;playA(c,'hit',.06,1.8);c.busy=.45}
  else if(z.atk>0&&c.busy<=0){playA(c,'zattack',.08,1.7,.12);c.busy=1}
  else if(c.busy<=0){if(c.sp>.12){playA(c,'zwalk',.3);if(c.acts.zwalk)c.acts.zwalk.timeScale=clamp(c.sp/.5,.6,2.2)}else playA(c,'idle',.4,.7)}
  c.mixer.update(dt)}
 // jugador
 pl.root.position.set(P.x,P.h||0,P.y);pl.root.rotation.y=Math.atan2(P.fx,P.fy);
 if(pl.c){const c=pl.c,sp=Math.hypot(P.x-(c.px??P.x),P.y-(c.py??P.y))/Math.max(dt,1e-3);c.sp=(c.sp||0)+(sp-(c.sp||0))*Math.min(1,dt*8);c.px=P.x;c.py=P.y;
  plAnim(c,dt);
  poseBegin(c);c.mixer.update(dt);
  if(P.gest){if(!P.gest.hold)P.gest.t+=dt;if(P.gest.t>=GEST[P.gest.k])P.gest=null}if(DBGPOSE)for(const n in DBGPOSE)poseRot(c,n,...DBGPOSE[n])}
 else{pl.root.scale.set(1,P.mode==='sneak'?.86:1,1)}
 drawMarks();if(W3)updHL();
 $('hurt').style.opacity=P.hurt>0?1:P.hp<30?.5*(1-P.hp/30):0;
 if(P.act){_v.set(P.x,2.3,P.y).project(cam);const pr=$('prog');pr.style.left=((_v.x+1)/2*innerWidth)+'px';pr.style.top=((1-_v.y)/2*innerHeight)+'px'}
 R.render(scene,cam);
}

/* ================= interfaz ================= */
function icon(id,cls=''){const d=ITEMS[id];if(d&&d.em)return`<i class="ic em ${cls}"${d.dim?' style="opacity:.5;filter:grayscale(.7)"':''}>${d.em}</i>`;const ic=d?d.ic:0;return`<i class="ic ${cls}" style="background-position:${(ic%8)*100/7}% ${Math.floor(ic/8)*100/3}%;${d&&d.dim?'opacity:.55;filter:grayscale(.6)':''}"></i>`}
function toast(m,c){const box=$('toasts'),d=document.createElement('div');d.className='toast '+(c||'');d.textContent=m;box.appendChild(d);while(box.children.length>3)box.firstChild.remove();setTimeout(()=>{d.style.opacity=0;setTimeout(()=>d.remove(),450)},3200)}
let curCtx=[];
function updHUD(){
 if(!P)return;const bw=(id,v)=>{$(id).style.width=clamp(v,0,100)+'%'};
 $('kc').textContent='☠ '+P.kills+(P.kills===1?' abatido':' abatidos');bw('bHp',P.hp);bw('bFood',P.food);bw('bWater',P.water);bw('bEn',P.energy);bw('bSt',P.stam);
 const hh=S.gmin%1440/60;$('clock').textContent=`Día ${curDay()} · ${String(Math.floor(hh)).padStart(2,'0')}:${String(Math.floor(S.gmin%60)).padStart(2,'0')}`;
 const m=[];if(P.bleed)m.push(['Sangrando','#b3362a']);if(P.inf>360)m.push(['Fiebre','#6f8f3a']);if(P.sick>0)m.push(['Intoxicado','#7a8a2a']);if(P.food<20)m.push(['Hambre','#a8741c']);if(P.water<20)m.push(['Sed','#2e78a8']);
 if(P.energy<20)m.push(['Agotado','#7a5a9c']);if(P.stam<15)m.push(['Sin aliento','#5f7f3a']);if(invW()>cap())m.push(['Sobrecargado','#7a5a3a']);if(tension>.5)m.push(['Pánico','#8a1f14']);if(light<.3)m.push(['Noche','#2d3550']);
 $('mood').innerHTML=m.map(([t,c])=>`<b style="background:${c}">${t}</b>`).join('');
 const n=near(),pr=primary(n),drv=driving();curPr=pr;$('actL').textContent=drv?'Bajar':BM?'Colocar':pr?pr.l:'Acción';$('bAct').classList.toggle('dim',!pr&&!drv&&!(BM&&BM.ok));
 $('atkL').textContent=drv?'Claxon':P.wep?ITEMS[P.wep.id].n:'Puños';$('pushL').textContent=downZ()?'Pisotón':'Empujar';
 if(drv){const c=S.cars[P.car];$('chS').textContent=Math.round(Math.abs(c.spd)*3.6)+' km/h';$('chF').style.width=Math.round(c.fuel*100)+'%';$('chH').style.width=Math.round(c.hp)+'%'}
 updQP();
 curCtx=BM||drv?[]:contexts(n);const cs=curCtx.map((c,i)=>`<button class="pill" data-c="${i}">${c.l}</button>`).join('');if($('ctxs').dataset.h!==cs){$('ctxs').innerHTML=cs;$('ctxs').dataset.h=cs}
 $('bRun').classList.toggle('on',P.mode==='run');$('bSneak').classList.toggle('on',P.mode==='sneak');
 const q=quickSlots(),qh=q.map((s,i)=>`<button class="qs ${s.it?'':'empty'}" data-q="${i}"><small>${s.l}</small>${icon(s.id)}${s.n>1?`<em>${s.n}</em>`:''}</button>`).join('');if($('quick').dataset.h!==qh){$('quick').innerHTML=qh;$('quick').dataset.h=qh}
 drawMM();
}
function quickSlots(){
 const wps=P.inv.filter(i=>ITEMS[i.id].k==='w');
 const best=(ids)=>{for(const id of ids){const it=P.inv.find(i=>i.id===id);if(it)return it}return null};
 const med=P.bleed?best(['venda','botiquin']):best(['botiquin','venda','pastillas']),food=best(['guiso','lata','pan','patatas','manzana','choco']),drink=best(['agua','refresco','cafe','aguasucia']);
 return[{l:'Arma',it:P.wep||wps[0]||null,id:P.wep?P.wep.id:wps[0]?wps[0].id:'bate',n:wps.length,fn:'wep'},{l:'Curar',it:med,id:med?med.id:'venda',n:med?count(med.id):0},{l:'Comer',it:food,id:food?food.id:'lata',n:food?count(food.id):0},{l:'Beber',it:drink,id:drink?drink.id:'agua',n:drink?count(drink.id):0}]}
function useQuick(i){const s=quickSlots()[i];if(!s||!s.it)return;if(s.fn==='wep'){const wps=P.inv.filter(x=>ITEMS[x.id].k==='w');if(!wps.length)return;const j=P.wep?wps.indexOf(P.wep):-1;P.wep=wps[(j+1)%(wps.length+1)]||null;setWeaponMesh();sfx('pickup',.5);toast(P.wep?'Equipas: '+ITEMS[P.wep.id].n:'Puños');updHUD();return}useItem(s.it)}
const MMC={[G]:'#3a5530',[ROAD]:'#3b3d40',[SIDE]:'#76746e',[WOOD]:'#7a5f44',[WALL]:'#c9c2b0',[DOOR]:'#b0663a',[DOPEN]:'#b0663a',[WIN]:'#8fb3c4',[WINB]:'#8fb3c4',[TREE]:'#1f3822',[TILE]:'#9b9585',[DBROK]:'#b0663a',[SFLOOR]:'#7c8286',[WATER]:'#2d5d78',[CARPET]:'#6e5a48',[DIRT]:'#7d6646',[FENCE]:'#c8a46a',[STAIR]:'#7a5f44',[GATE]:'#e0bb7a',[GATEO]:'#e0bb7a',[PALI]:'#a07a50'};
// tipo de edificio por casilla para colorear el mapa: 1 casa, 2 súper, 3 almacén, 4 gasolinera, 5 refugio
const HT=new Uint8Array(MW*MH),HTC=['','#9c6b4a','#4a7fa8','#b8843f','#c4503c','#8a6a3c'],HTW=['','#c99a76','#86b4d6','#e0b072','#ec8a74','#b89466'];
function buildHT(){HT.fill(0);for(const h of S.houses){const t=h.gas?4:h.cabin||h.shed?5:h.store?houseKind(h):1;for(let y=h.y0;y<=h.y1;y++)for(let x=h.x0;x<=h.x1;x++)HT[K(x,y)]=t}}
// ¿tienda o almacén? se mira qué muebles tiene dentro
function houseKind(h){for(let y=h.y0;y<=h.y1;y++)for(let x=h.x0;x<=h.x1;x++){const f=S.furn.get(K(x,y));if(f&&f.t==='tienda')return 2;if(f&&f.t==='almacen')return 3}return 3}
const mmBase=document.createElement('canvas');mmBase.width=MW;mmBase.height=MH;const mbx=mmBase.getContext('2d'),mctx=$('mm').getContext('2d');
function mmPix(k){const h=HT[k],t=S.map[k];mbx.fillStyle=h?(t===WALL||t===WIN||t===WINB?HTW[h]:HTC[h]):MMC[t]||'#333';mbx.fillRect(k%MW,(k/MW)|0,1,1)}
function mmRebuild(){mbx.fillStyle='#050606';mbx.fillRect(0,0,MW,MH);for(let k=0;k<MW*MH;k++)if(S.explored[k])mmPix(k)}
function drawMM(){const c=mctx,s=112,v=34;c.imageSmoothingEnabled=false;c.fillStyle='#050606';c.fillRect(0,0,s,s);c.drawImage(mmBase,P.x-v,P.y-v,v*2,v*2,0,0,s,s);
 // marcas: refugio y objetivo de la misión (en el borde si quedan lejos)
 const mark=(x,y,col,r)=>{let dx=(x-P.x)/(2*v)*s,dy=(y-P.y)/(2*v)*s;const l=Math.hypot(dx,dy),mx=40;if(l>mx){dx*=mx/l;dy*=mx/l}c.fillStyle=col;c.beginPath();c.arc(s/2+dx,s/2+dy,r,0,7);c.fill()};
 if(S.ref)mark(S.ref.cx+.5,S.ref.cy+.5,'#7fa85a',3.2);if(qTgt)mark(qTgt[0]+.5,qTgt[1]+.5,'#f2c94c',3.6);
 c.fillStyle='#e4402a';c.beginPath();c.arc(s/2,s/2,3,0,7);c.fill()}

/* ================= misiones ================= */
let qT=0,encT=0,encV=false;
function qctx(){return{P,S,st:P.st,ref:S.ref,count,has,day:curDay(),
 food:P.inv.reduce((a,i)=>a+(ITEMS[i.id].k==='f'?(i.q||1):0),0),drinks:P.inv.reduce((a,i)=>a+(ITEMS[i.id].k==='d'?1:0),0),
 inPlot:inPlot(P.x,P.y),tree:treeNearRef,enclosed:()=>encV,stored:storedN()}}
function storedN(){let n=0;for(const[,f]of S.furn)if(f.t==='cajon'&&f.it)n+=f.it.length;return n}
function treeNearRef(){if(!S.ref)return null;let b=null,bd=1e9;for(let y=S.ref.cy-16;y<=S.ref.cy+16;y++)for(let x=S.ref.cx-18;x<=S.ref.cx+18;x++){if(oob(x,y)||S.map[K(x,y)]!==TREE)continue;const d=Math.hypot(x-P.x,y-P.y);if(d<bd){bd=d;b=[x,y]}}return b}
// ¿el patio de la cabaña está cerrado? Relleno desde la puerta: si escapa lejos sin cruzar nada que bloquee, hay un hueco
function enclosedCheck(){const R=S.ref;if(!R)return false;const s0=K(169,55),seen=new Set([s0]),q=[s0];let n=0;
 while(q.length){const k=q.pop(),x=k%MW,y=(k/MW)|0;if(++n>1600||x<R.x0-5||x>R.x1+5||y<R.y0-5||y>R.y1+5)return false;
  for(const[dx,dy]of D4){const nx=x+dx,ny=y+dy;if(oob(nx,ny))return false;const nk=K(nx,ny);if(seen.has(nk))continue;if(blocked(nx,ny)&&S.map[nk]!==DOOR)continue;seen.add(nk);q.push(nk)}}
 return true}
function updQuests(dt){qT-=dt;if(qT>0||!S.ref)return;qT=.5;encT-=.5;if(encT<=0){encT=2;encV=enclosedCheck()}
 const c=qctx();
 for(const ch of CHALLENGES){if(S.q.ch.includes(ch.id))continue;const[a,b]=ch.goal(c);if(a>=b){S.q.ch.push(ch.id);toast('Reto superado: '+ch.t,'lvl');chime()}}
 const q=QUESTS[S.q.i];if(!q)return;const[a,b]=q.goal(c);if(a>=b)completeQuest(q)}
function completeQuest(q){const r=q.rw||{},got=[];
 for(const[id,n]of r.it||[]){if(ITEMS[id].stack)give(mk(id,n));else for(let i=0;i<n;i++)give(mk(id));got.push(n+' × '+ITEMS[id].n)}
 for(const[sk,x]of r.xp||[]){gainXP(sk,x);got.push('+XP '+SKN[sk])}
 S.q.i++;chime();const nx=QUESTS[S.q.i];
 if(S.guide)banner('Misión cumplida: '+q.t,got.length?'Recompensa: '+got.join(', '):'',nx?'Siguiente: '+nx.t:'Has terminado la guía. Ahora, sobrevive a tu manera');
 else toast('Misión cumplida: '+q.t,'good');updHUD();save()}
let bannerT=null;
function banner(a,b,c){const el=$('qdone');el.innerHTML=`<b>✓ ${esc(a)}</b>${b?`<small>${esc(b)}</small>`:''}${c?`<em>${esc(c)}</em>`:''}`;el.classList.remove('off');el.style.animation='none';void el.offsetWidth;el.style.animation='';clearTimeout(bannerT);bannerT=setTimeout(()=>el.classList.add('off'),5200)}
function updQP(){const q=QUESTS[S.q.i],el=$('qp');if(!S.guide||!q){el.classList.add('off');qTgt=null;return}const c=qctx(),[a,b]=q.goal(c);
 el.classList.remove('off');$('qpT').textContent=q.t;$('qpP').textContent=b>1?`${a}/${b}`:'';$('qpB').style.width=(a/b*100)+'%';
 const hint=q.d.split('. ')[0];if($('qpD').textContent!==hint)$('qpD').textContent=hint;qTgt=q.tgt?q.tgt(c):null}
// a quién vas a golpear: el zombi visible más cercano a tu alcance (o el que está en el suelo para pisotearlo)
function targetZ(){if(!P||driving()||dead)return null;const dz=downZ();if(dz&&!P.wep)return dz;const r=wep().rng+1.1;let b=null,bd=r;for(const z of Z){if(z.dead||!reachZ(z))continue;const d=Math.hypot(z.x-P.x,z.y-P.y);if(d<bd&&isVisZ(z)){bd=d;b=z}}return b||dz}
let curPr=null;
// contorno del objeto con el que vas a interactuar (mueble, coche, puerta…)
function updHL(){const pr=BM||driving()?null:curPr,a=pr&&pr.a;let key=null;
 if(a){if(a.kind==='car')key='c'+a.car;else if(a.kind==='door')key='d'+a.k;else if(['cont','bed','deco','well','barrel','fire','pump'].includes(a.kind))key='f'+a.k;else if(a.kind==='pile')key='p'+a.k}
 if(key===W3.hlKey)return;W3.hlKey=key;if(W3.hl)for(const m of W3.hl)W3.g.remove(m);W3.hl=[];if(!key)return;
 const add=(geo,mat4)=>{const h=new THREE.Mesh(geo,HULLF);h.matrixAutoUpdate=false;h.matrix.copy(mat4);h.renderOrder=1;W3.g.add(h);W3.hl.push(h)};
 const fromIM=(m,i)=>{m.getMatrixAt(i,_m3);add(m.geometry,_m3)};
 if(key[0]==='c'){const e=W3.carI&&W3.carI[a.car];if(e)fromIM(e[0],e[1])}
 else if(key[0]==='d'){const e=W3.door.get(a.k);if(e)fromIM(e[0],e[1])}
 else if(key[0]==='p'){_m3.makeTranslation(a.k%MW+.5,.1,((a.k/MW)|0)+.5);add(W3.pileM.geometry,_m3)}
 else{const b=W3.bm.get(a.k);if(b){b.updateMatrixWorld(true);add(b.geometry,b.matrixWorld)}for(const[m,i]of W3.furn.get(a.k)||[])fromIM(m,i);
  if(a.kind==='well'&&W3.well){W3.well.updateMatrixWorld(true);W3.well.traverse(o=>{if(o.isMesh&&o.geometry.type==='CylinderGeometry')add(o.geometry,o.matrixWorld)})}}}
// marcador del objetivo y avisos de zombis que te persiguen fuera de tu vista
function drawMarks(){const W=innerWidth,H=innerHeight,qm=$('qmark');
 if(qTgt&&running){const dist=Math.round(Math.hypot(qTgt[0]+.5-P.x,qTgt[1]+.5-P.y));_v.set(qTgt[0]+.5,1.4,qTgt[1]+.5).project(cam);let sx=(_v.x+1)/2*W,sy=(1-_v.y)/2*H;const m=58;
  if(dist<2)qm.style.display='none';else{qm.style.display='';const on=sx>m&&sx<W-m&&sy>m&&sy<H-m;
   if(!on){const cx=W/2,cy=H/2,dx=sx-cx,dy=sy-cy,t=Math.min((W/2-m)/Math.abs(dx||1e-3),(H/2-m)/Math.abs(dy||1e-3));sx=cx+dx*t;sy=cy+dy*t;qm.classList.add('edge');$('qmA').style.transform=`rotate(${Math.atan2(dy,dx)}rad)`}
   else{qm.classList.remove('edge');$('qmA').style.transform=''}
   qm.style.left=sx+'px';qm.style.top=sy+'px';$('qmD').textContent=dist+' m'}}else qm.style.display='none';
 const zi=$('zind').children;let n=0;
 if(running&&!dead){_v.set(P.x,1,P.y).project(cam);const px=(_v.x+1)/2*W,py=(1-_v.y)/2*H;
  const L=Z.filter(z=>!z.dead&&z.st==='c'&&!isVisZ(z)&&Math.hypot(z.x-P.x,z.y-P.y)<16).sort((a,b)=>Math.hypot(a.x-P.x,a.y-P.y)-Math.hypot(b.x-P.x,b.y-P.y));
  for(const z of L){if(n>=zi.length)break;_v.set(z.x,1,z.y).project(cam);const zx=(_v.x+1)/2*W,zy=(1-_v.y)/2*H,a=Math.atan2(zy-py,zx-px),d=Math.hypot(z.x-P.x,z.y-P.y),e=zi[n++];
   e.style.display='';e.style.left=(px+Math.cos(a)*92)+'px';e.style.top=(py+Math.sin(a)*92)+'px';e.style.transform=`translate(-50%,-50%) rotate(${a}rad)`;e.style.opacity=(.35+.65*(1-d/16)).toFixed(2)}}
 for(;n<zi.length;n++)zi[n].style.display='none'}

/* hoja: mochila / fabricar / habilidades / botín / pausa */
function openSheet(tab,ctx){if(tab==='map'){mapBase=null;MAPV.cx=P.x;MAPV.cy=P.y}sheet={tab,ctx:ctx||sheet&&sheet.ctx};paused=true;atkHeld=false;$('sheet').classList.remove('off');renderSheet()}
function closeSheet(){sheet=null;$('sheet').classList.add('off');paused=false;updHUD()}
function wtxt(){return`Peso ${invW().toFixed(1)} / ${cap().toFixed(0)}`}
function itemRow(it,i,btns){const d=ITEMS[it.id];const det=d.k==='w'?`Daño ${d.dmg} · alcance ${d.rng} · ${it.d}/${d.dur} usos`:[d.food&&`+${d.food} comida`,d.water&&`${d.water>0?'+':''}${d.water} agua`,d.en&&`+${d.en} energía`,d.heal&&`+${d.heal} salud`,d.band&&'corta el sangrado',d.desc].filter(Boolean).join(' · ');
 return`<div class="row">${icon(it.id)}<div><b>${d.n}${it.q?' ×'+it.q:''}</b>${P.wep===it?'<span class="eq">EN MANO</span>':''}<small>${det} · ${iw(it).toFixed(1)} kg</small></div><div class="acts">${btns}</div></div>`}
function invRows(mode){const order=['w','h','f','d','t','m','p'];const list=P.inv.map((it,i)=>({it,i})).sort((a,b)=>order.indexOf(ITEMS[a.it.id].k)-order.indexOf(ITEMS[b.it.id].k));
 if(!list.length)return'<p class="empty">Vacía. Busca en neveras, armarios, coches y estanterías.</p>';
 return list.map(({it,i})=>{const d=ITEMS[it.id];const v=d.k==='w'?(P.wep===it?'Guardar':'Empuñar'):d.k==='f'?'Comer':d.k==='d'?'Beber':d.k==='h'?'Usar':'';
  return itemRow(it,i,mode==='loot'?`<button class="sb" data-put="${i}">Dejar</button>`:(v?`<button class="sb pri" data-use="${i}">${v}</button>`:'')+`<button class="sb" data-drop="${i}">Soltar</button>`)}).join('')}
function renderSheet(){if(!sheet)return;const t=sheet.tab;
 const tabs=[['inv','Mochila'],['craft','Fabricar'],['build','Construir'],['skills','Habilidades'],['quests','Misiones']];if(sheet.ctx&&t==='loot')tabs.unshift(['loot',sheet.ctx.title]);if(t==='pause')tabs.splice(0,9,['pause','Pausa']);if(t==='map')tabs.splice(0,9,['map','Mapa']);
 $('shH').innerHTML=tabs.map(([id,l])=>`<button class="tab ${t===id?'on':''}" data-tab="${id}">${esc(l)}</button>`).join('')+`<span id="shW">${t==='pause'?'':wtxt()}</span><button id="shX">Cerrar</button>`;
 const B=$('shB');B.className='';
 if(t==='loot'){B.className='two';const a=sheet.ctx.arr;
  B.innerHTML=`<div class="col"><h3>${esc(sheet.ctx.title)}</h3>${a.length?a.map((it,i)=>itemRow(it,i,`<button class="sb pri" data-take="${i}">Coger</button>`)).join('')+`<p style="margin:8px 2px"><button class="sb pri" data-all="1">Coger todo</button></p>`:'<p class="empty">No queda nada.</p>'}</div><div class="col"><h3>Tu mochila</h3>${invRows('loot')}</div>`}
 else if(t==='inv'){B.className='two';B.innerHTML=`<div class="col">${invRows()}</div><div class="col"><h3>Estado</h3><div class="kv"><span>Oficio</span><b>${PROFS.find(p=>p.id===P.prof).n}</b><span>Arma</span><b>${P.wep?ITEMS[P.wep.id].n:'Puños'}</b><span>Zombis abatidos</span><b>${P.kills}</b><span>Heridas</span><b>${P.bleed?'Sangrando':'Sin heridas abiertas'}</b><span>Infección</span><b>${P.inf>360?'Fiebre':'No hay síntomas'}</b><span>Luz</span><b>${curDay()<S.powerOff?'Funciona':'Cortada'}</b><span>Agua corriente</span><b>${curDay()<S.waterOff?'Funciona':'Cortada'}</b></div></div>`}
 else if(t==='craft'){B.innerHTML=`<div class="col">${RECIPES.map((r,i)=>{const miss=craftable(r);
   const chips=Object.entries(r.in).map(([id,n])=>{const have=id==='@comida'?FOODG.reduce((s,f)=>s+count(f),0):count(id);return`<span class="chip ${have<n?'no':''}">${icon(id==='@comida'?'lata':id)}${id==='@comida'?'Comida':ITEMS[id].n} ${have}/${n}</span>`}).join('')
    +(r.tools||[]).map(id=>`<span class="chip ${has(id)?'':'no'}">${icon(id)}${ITEMS[id].n} (herramienta)</span>`).join('')
    +(r.lvl?`<span class="chip ${lv(r.lvl[0])<r.lvl[1]?'no':''}">${SKN[r.lvl[0]]} ${r.lvl[1]}</span>`:'')+(r.heat?`<span class="chip ${heatNear()?'':'no'}">Fuego o cocina con luz</span>`:'');
   const out=r.place?'hoguera':Object.keys(r.out)[0];
   return`<div class="row">${icon(r.place?'tronco':out)}<div><b>${r.n}</b><small>${r.note||('Da: '+Object.entries(r.out).map(([id,n])=>n+' × '+ITEMS[id].n).join(', '))} · +XP ${SKN[r.xp[0]]}</small><div class="chips">${chips}</div></div><div class="acts"><button class="sb pri" data-craft="${i}" ${miss.length?'disabled':''}>Fabricar</button></div></div>`}).join('')}
   <p class="empty" style="text-align:left">También: con martillo, tablones y clavos puedes atrancar puertas y ventanas; con martillo, desmontar muebles; con hacha, talar árboles. Busca el botón marrón al acercarte.</p></div>`}
 else if(t==='build'){B.innerHTML=`<div class="col">${BUILDS.map((b,i)=>{const miss=buildMiss(b);
   const chips=Object.entries(b.in).map(([id,n])=>`<span class="chip ${count(id)<n?'no':''}">${icon(id)}${ITEMS[id].n} ${count(id)}/${n}</span>`).join('')+(b.tools||[]).map(id=>`<span class="chip ${has(id)?'':'no'}">${icon(id)}${ITEMS[id].n} (herramienta)</span>`).join('')+(b.lvl?`<span class="chip ${lv(b.lvl[0])<b.lvl[1]?'no':''}">${SKN[b.lvl[0]]} ${b.lvl[1]}</span>`:'');
   return`<div class="row">${icon(Object.keys(b.in)[0])}<div><b>${b.n}</b><small>${b.d}</small><div class="chips">${chips}</div></div><div class="acts"><button class="sb pri" data-build="${i}" ${miss.length?'disabled':''}>Construir</button></div></div>`}).join('')}
   <p class="empty" style="text-align:left">Al pulsar Construir aparece una silueta delante de ti (en PC, donde apuntes con el ratón): verde se puede, roja no. Muévete o gira y pulsa Colocar. Puedes encadenar varios tramos seguidos. Con martillo puedes reparar o desmontar lo construido.</p></div>`}
 else if(t==='quests'){const c=qctx(),q=QUESTS[S.q.i];
  const cur=q?(()=>{const[a,b]=q.goal(c);return`<div class="qcard"><small>Misión ${S.q.i+1} de ${QUESTS.length}</small><b>${esc(q.t)}</b><p>${esc(q.d)}</p>${b>1?`<div class="xpb"><b style="width:${a/b*100}%"></b></div><small>${a} / ${b}</small>`:''}</div>`})():'<div class="qcard"><b>Has terminado la guía</b><p>Ya sabes lo básico. A partir de aquí, sobrevive a tu manera. Los retos siguen ahí.</p></div>';
  const list=QUESTS.map((x,i)=>`<div class="ql ${i<S.q.i?'ok':i===S.q.i?'cur':''}"><i>${i<S.q.i?'✓':i+1}</i>${i<=S.q.i?esc(x.t):'???'}</div>`).join('');
  const ch=CHALLENGES.map(x=>{const done=S.q.ch.includes(x.id),[a,b]=x.goal(c);return`<div class="ql ${done?'ok':''}"><i>${done?'✓':''}</i>${esc(x.t)}${done||b<2?'':` <small>${a}/${b}</small>`}</div>`}).join('');
  B.className='two';B.innerHTML=`<div class="col">${cur}<p style="margin:10px 2px"><button class="sb ${S.guide?'pri':''}" data-guide="1">Guía: ${S.guide?'activada':'desactivada'}</button></p><h3>Recorrido</h3>${list}</div><div class="col"><h3>Retos</h3>${ch}</div>`}
 else if(t==='skills'){B.innerHTML=`<div class="col">${SKILLS.map(([id,n,d])=>{const o=P.sk[id];const pct=o.l>=10?100:o.x/xpNeed(o.l)*100;
   return`<div class="sk"><div><b>${n}</b><small style="display:block;color:var(--mut);font-size:11.5px">${d}</small></div><div><div class="pips">${Array.from({length:10},(_,i)=>`<i class="${i<o.l?'on':''}"></i>`).join('')}</div><div class="xpb"><b style="width:${pct}%"></b></div></div><b style="text-align:right">${o.l}</b></div>`}).join('')}</div>`}
 else if(t==='map'){B.className='';B.innerHTML=`<div class="col mapc"><div class="mapw"><canvas id="bigmap"></canvas><div class="mzb"><button data-mz="1">+</button><button data-mz="-1">−</button><button data-mz="0" title="Centrar">◎</button></div></div>
   <div class="legend">${[[HTC[1],'Casa'],[HTC[2],'Supermercado'],[HTC[3],'Almacén'],[HTC[4],'Gasolinera'],[HTC[5],'Refugio'],['#1f3822','Bosque'],['#2d5d78','Agua'],['#f2c94c','Objetivo']].map(([c,l])=>`<span><i style="background:${c}"></i>${l}</span>`).join('')}</div></div>`;
  requestAnimationFrame(drawBigMap)}
 else if(t==='pause'){const lived=S.gmin-P.bornAt;B.className='two';
  B.innerHTML=`<div class="col"><div class="kv"><span>Tiempo sobrevivido</span><b>${fmtD(lived)}</b><span>Zombis abatidos</span><b>${P.kills}</b><span>Zombis en la zona</span><b>${Z.length}</b></div>
   <p style="display:flex;gap:8px;flex-wrap:wrap;margin:10px 2px"><button class="sb pri" data-close="1">Seguir</button><button class="sb" data-quit="1">Guardar y salir</button></p></div>
   <div class="col"><div class="set"><span>Música</span><input type="range" min="0" max="1" step=".05" value="${SET.mus}" data-set="mus"></div><div class="set"><span>Efectos</span><input type="range" min="0" max="1" step=".05" value="${SET.sfx}" data-set="sfx"></div>
   <div class="set"><span>Gráficos</span><div class="seg"><button class="sb ${SET.q?'pri':''}" data-q="1">Altos (sombras)</button><button class="sb ${SET.q?'':'pri'}" data-q="0">Ligeros</button></div></div>
   <p class="empty" style="text-align:left;padding:6px 2px">Mover: joystick a la derecha. Atacar: mantén el botón rojo. Acción: abrir, buscar, dormir. Mantén el botón del arma para encarar al zombi más cercano y retroceder sin darle la espalda. Empujar aparta y aturde; a un zombi en el suelo le pisas la cabeza. El contorno amarillo marca a quién vas a golpear y con qué vas a interactuar. En coche (móvil): joystick izquierdo para girar, pedales de gas y freno/marcha atrás a la derecha. PC: WASD mover (en coche W/S acelerar y frenar, A/D girar), clic izquierdo atacar (también con el derecho pulsado), mantén clic derecho para apuntar y retroceder, F o rueda pulsada empujar, rueda zoom, E usar, Q acción extra, B construir, J misiones, Mayús correr, C agacharse, Tab mochila, M mapa.</p></div>`}
}
/* ---- mapa grande: girado como la cámara, con nombres de los sitios, zoom y arrastrar ---- */
const MAPV={z:1.8,cx:0,cy:0};let mapBase=null,mapDrag=null;
function buildMapBase(){const c=document.createElement('canvas'),Q=4;c.width=MW*Q;c.height=MH*Q;const g=c.getContext('2d');
 for(let y=0;y<MH;y++)for(let x=0;x<MW;x++){const k=K(x,y),t=S.map[k],h=HT[k];let col=h?(t===WALL||t===WIN||t===WINB||t===DOOR||t===DOPEN||t===DBROK?HTW[h]:HTC[h]):MMC[t]||'#333';
  if(t===G&&!h){const n=hs(x,y,5);col=n<.33?'#3a5530':n<.66?'#3e5a33':'#36502d'}g.fillStyle=col;g.fillRect(x*Q,y*Q,Q,Q);if(t===TREE){g.fillStyle='#162c19';g.beginPath();g.arc(x*Q+2,y*Q+2,1.6,0,7);g.fill()}}
 for(const c2 of S.gas||[]){g.fillStyle='rgba(230,225,214,.55)';g.fillRect(c2.x0*Q,c2.y0*Q,(c2.x1-c2.x0+1)*Q,(c2.y1-c2.y0+1)*Q);g.strokeStyle='#c4503c';g.lineWidth=2;g.strokeRect(c2.x0*Q,c2.y0*Q,(c2.x1-c2.x0+1)*Q,(c2.y1-c2.y0+1)*Q)}
 if(S.ref){const R=S.ref;g.setLineDash([5,4]);g.strokeStyle='#d9b54a';g.lineWidth=2;g.strokeRect(R.x0*Q,R.y0*Q,(R.x1-R.x0+1)*Q,(R.y1-R.y0+1)*Q);g.setLineDash([])}
 const id=g.getImageData(0,0,c.width,c.height),d=id.data;
 for(let y=0;y<MH;y++)for(let x=0;x<MW;x++){if(S.explored[K(x,y)])continue;for(let py=0;py<Q;py++){let i=((y*Q+py)*c.width+x*Q)*4;for(let px=0;px<Q;px++,i+=4){d[i]=d[i]*.14+5;d[i+1]=d[i+1]*.14+7;d[i+2]=d[i+2]*.14+8}}}
 g.putImageData(id,0,0);mapBase=c}
function mapLabels(){const L=[];const seen=(x,y)=>S.explored[K(clamp(Math.round(x),0,MW-1),clamp(Math.round(y),0,MH-1))];
 for(const h of S.houses){const t=HT[K(h.x0,h.y0)],cx=(h.x0+h.x1+1)/2,cy=(h.y0+h.y1+1)/2;if(!seen(cx,cy))continue;
  if(t===2)L.push([cx,cy,'🛒','Súper']);else if(t===3)L.push([cx,cy,'📦','Almacén']);else if(t===4)L.push([cx-4,cy+1,'⛽','Gasolinera']);else if(h.cabin)L.push([cx,cy-2,'🛖','Refugio'])}
 if(seen(183,73))L.push([183,73,'💧','Estanque']);return L}
function drawBigMap(){const cv=$('bigmap');if(!cv||!S)return;const r=cv.getBoundingClientRect(),dp=Math.min(2,devicePixelRatio||1);cv.width=Math.max(10,r.width*dp);cv.height=Math.max(10,r.height*dp);
 if(!mapBase)buildMapBase();const W=cv.width,H=cv.height,g=cv.getContext('2d'),fit=Math.min(W,H)/((MW+MH)*.7071*4),sc=fit*MAPV.z,k=.7071*sc,cx4=MAPV.cx*4,cy4=MAPV.cy*4;
 g.setTransform(1,0,0,1,0,0);g.fillStyle='#060807';g.fillRect(0,0,W,H);
 g.setTransform(k,k,-k,k,W/2-(cx4-cy4)*k,H/2-(cx4+cy4)*k);g.imageSmoothingEnabled=MAPV.z<2.5;g.drawImage(mapBase,0,0);
 g.setTransform(1,0,0,1,0,0);const tf=(x,y)=>[W/2+((x*4-cx4)-(y*4-cy4))*k,H/2+((x*4-cx4)+(y*4-cy4))*k];
 const fs=Math.round(12*dp*clamp(MAPV.z/1.8,.85,1.35));g.font=`600 ${fs}px Inter,system-ui,sans-serif`;g.textAlign='center';g.textBaseline='middle';
 const placed=[];
 for(const[x,y,ic,l]of mapLabels()){const[px,py]=tf(x,y);if(px<-50||py<-20||px>W+50||py>H+20)continue;const txt=ic+' '+l,w=g.measureText(txt).width+10*dp,hh=fs*1.5;
  if(placed.some(([ax,ay,aw])=>Math.abs(ax-px)<(aw+w)/2+2*dp&&Math.abs(ay-py)<hh+2*dp))continue;placed.push([px,py,w]);
  g.fillStyle='rgba(8,10,9,.78)';g.beginPath();g.roundRect(px-w/2,py-fs*.75,w,fs*1.5,6*dp);g.fill();g.fillStyle='#f1ead8';g.fillText(txt,px,py+dp)}
 if(qTgt){const[px,py]=tf(qTgt[0]+.5,qTgt[1]+.5);g.fillStyle='#f2c94c';g.beginPath();g.moveTo(px,py);g.lineTo(px-7*dp,py-14*dp);g.lineTo(px+7*dp,py-14*dp);g.closePath();g.fill();g.strokeStyle='#000';g.lineWidth=dp;g.stroke()}
 const[px,py]=tf(P.x,P.y),a=Math.atan2((P.fx+P.fy)*.7071,(P.fx-P.fy)*.7071);g.save();g.translate(px,py);g.rotate(a);g.fillStyle='#e4402a';g.strokeStyle='#fff';g.lineWidth=1.6*dp;
 g.beginPath();g.moveTo(10*dp,0);g.lineTo(-6*dp,-6.5*dp);g.lineTo(-3*dp,0);g.lineTo(-6*dp,6.5*dp);g.closePath();g.fill();g.stroke();g.restore()}
function mapZoom(dz){if(dz===0){MAPV.cx=P.x;MAPV.cy=P.y;MAPV.z=1.8}else MAPV.z=clamp(MAPV.z*(dz>0?1.35:1/1.35),.9,6);drawBigMap()}
$('sheet').addEventListener('pointerdown',e=>{if(e.target.id!=='bigmap')return;mapDrag={x:e.clientX,y:e.clientY};try{e.target.setPointerCapture(e.pointerId)}catch(_){}});
$('sheet').addEventListener('pointermove',e=>{if(!mapDrag||e.target.id!=='bigmap')return;const cv=e.target,dp=cv.width/cv.getBoundingClientRect().width,fit=Math.min(cv.width,cv.height)/((MW+MH)*.7071*4),k=.7071*fit*MAPV.z,
 dx=(e.clientX-mapDrag.x)*dp,dy=(e.clientY-mapDrag.y)*dp;mapDrag={x:e.clientX,y:e.clientY};MAPV.cx-=(dx+dy)/(2*k*4);MAPV.cy-=(dy-dx)/(2*k*4);MAPV.cx=clamp(MAPV.cx,0,MW);MAPV.cy=clamp(MAPV.cy,0,MH);drawBigMap()});
addEventListener('pointerup',()=>{mapDrag=null});
$('sheet').addEventListener('wheel',e=>{if(e.target.id!=='bigmap')return;e.preventDefault();mapZoom(e.deltaY<0?1:-1)},{passive:false});
$('sheet').addEventListener('click',e=>{
 if(e.target.id==='sheet'){closeSheet();return}const b=e.target.closest('button');if(!b)return;const ds=b.dataset;
 if(b.id==='shX'||ds.close){closeSheet();return}
 if(ds.tab){sheet.tab=ds.tab;renderSheet();return}
 if(ds.mz!==undefined){mapZoom(+ds.mz);return}
 if(ds.take!==undefined){takeLoot(+ds.take);renderSheet();return}
 if(ds.all){let i=0;while(i<sheet.ctx.arr.length){if(!takeLoot(i))i++}renderSheet();return}
 if(ds.put!==undefined){const it=P.inv[+ds.put];if(it&&sheet.ctx.cap&&sheet.ctx.arr.reduce((a,x)=>a+iw(x),0)+iw(it)>sheet.ctx.cap){toast('No cabe más en el maletero','bad');return}if(it){P.inv.splice(+ds.put,1);if(P.wep===it){P.wep=null;setWeaponMesh()}sheet.ctx.arr.push(it);if(sheet.ctx.k!==null){S.piles.set(sheet.ctx.k,sheet.ctx.arr);rebuildPiles()}sfx('pickup',.5)}renderSheet();return}
 if(ds.use!==undefined){const it=P.inv[+ds.use];if(!it)return;if(ITEMS[it.id].k==='w'){useItem(it);renderSheet()}else{closeSheet();useItem(it)}return}
 if(ds.drop!==undefined){const it=P.inv[+ds.drop];if(it){P.inv.splice(+ds.drop,1);if(P.wep===it){P.wep=null;setWeaponMesh()}dropAt(it)}renderSheet();return}
 if(ds.craft!==undefined){craft(RECIPES[+ds.craft]);return}
 if(ds.build!==undefined){startBuild(BUILDS[+ds.build]);return}
 if(ds.guide){S.guide=S.guide?0:1;renderSheet();updHUD();return}
 if(ds.q!==undefined){SET.q=+ds.q;saveSet();R.shadowMap.enabled=SET.q>0;scene.traverse(o=>{if(o.material){(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>m.needsUpdate=true)}});resize();renderSheet();return}
 if(ds.quit){save();closeSheet();running=false;engineStop();$('hud').classList.add('off');showMenu()}
});
$('sheet').addEventListener('input',e=>{const s=e.target.dataset.set;if(!s)return;SET[s]=+e.target.value;applyVol();saveSet()});
function saveSet(){try{localStorage.setItem('cuar3d_set',JSON.stringify(SET))}catch(e){}}
function takeLoot(i){const c=sheet.ctx,it=c.arr[i];if(!it)return false;if(invW()+iw(it)>cap()*1.4+1e-6){toast('No puedes cargar más','bad');return false}
 addItem(it);c.arr.splice(i,1);if(c.k!==null&&!c.arr.length){S.piles.delete(c.k);rebuildPiles()}sfx('pickup',.45,0,rnd(.95,1.1));return true}

/* ================= controles ================= */
const cv=$('gl');
function placeJoy(){if(joy.on)return;const j=$('joy');j.style.left=(driving()?Math.max(100,innerWidth*.13):innerWidth-Math.max(100,innerWidth*.12))+'px';j.style.top=(innerHeight-Math.max(100,innerHeight*.24))+'px';$('knob').style.transform=''}
const MS={aim:false,atk:false,sx:0,sy:0,wx:0,wy:0},_v9=new THREE.Vector3();
const PC=matchMedia('(hover:hover) and (pointer:fine)').matches;if(PC)document.body.classList.add('pc');
function mouseWorld(){_v.set(MS.sx/innerWidth*2-1,-(MS.sy/innerHeight)*2+1,-1).unproject(cam);_v9.set(0,0,-1).applyQuaternion(cam.quaternion);const t=(.9-_v.y)/_v9.y;MS.wx=_v.x+_v9.x*t;MS.wy=_v.z+_v9.z*t}
// mousedown/mouseup y no pointerdown: con un botón ya pulsado, el navegador no manda pointerdown del segundo
// en móvil, un toque genera después un clic de ratón «de compatibilidad»: se ignora si el último puntero no fue un ratón
let lastPT='mouse';addEventListener('pointerdown',e=>{lastPT=e.pointerType},true);
cv.addEventListener('mousedown',e=>{if(lastPT!=='mouse')return;MS.sx=e.clientX;MS.sy=e.clientY;MS.has=1;if(!running||paused||dead)return;e.preventDefault();
 if(e.button===2){if(BM){endBuild();return}MS.aim=true}
 else if(e.button===0){if(BM){placeBuild();return}if(driving()){horn();return}MS.atk=true;attack()}
 else if(e.button===1)shove()});
addEventListener('mousemove',e=>{if(lastPT!=='mouse')return;MS.sx=e.clientX;MS.sy=e.clientY;MS.has=1});
addEventListener('mouseup',e=>{if(e.button===2)MS.aim=false;else if(e.button===0)MS.atk=false});
cv.addEventListener('contextmenu',e=>e.preventDefault());
cv.addEventListener('wheel',e=>{if(!running||paused)return;e.preventDefault();zoom=clamp(zoom+(e.deltaY>0?.8:-.8),5,15);saveZoom();resize()},{passive:false});
cv.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse'||!running||paused||dead||joy.on)return;if(driving()?e.clientX>innerWidth*.55:e.clientX<innerWidth*.42)return;e.preventDefault();
 joy.on=true;joy.id=e.pointerId;joy.cx=e.clientX;joy.cy=e.clientY;joy.x=joy.y=0;try{cv.setPointerCapture(e.pointerId)}catch(_){}const j=$('joy');j.style.left=e.clientX+'px';j.style.top=e.clientY+'px';j.classList.add('on')});
cv.addEventListener('pointermove',e=>{if(!joy.on||e.pointerId!==joy.id)return;let dx=e.clientX-joy.cx,dy=e.clientY-joy.cy;const r=54,l=Math.hypot(dx,dy);if(l>r){dx*=r/l;dy*=r/l}
 const m=Math.hypot(dx,dy)/r;joy.x=m<.15?0:dx/r;joy.y=m<.15?0:dy/r;$('knob').style.transform=`translate(${dx}px,${dy}px)`});
const jend=e=>{if(e.pointerId!==joy.id)return;joy.on=false;joy.id=null;joy.x=joy.y=0;$('joy').classList.remove('on');placeJoy()};
cv.addEventListener('pointerup',jend);cv.addEventListener('pointercancel',jend);
const press=(id,fn)=>$(id).addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();if(running&&!dead)fn()});
press('bAtk',()=>{if(paused)return;if(driving()){horn();return}atkHeld=true;attack()});
press('bPush',()=>{if(!paused)shove()});
for(const[id,k]of[['pGas','gas'],['pBrk','brk']]){const el=$(id);el.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();PED[k]=true;el.classList.add('on');try{el.setPointerCapture(e.pointerId)}catch(_){}});
 for(const ev of['pointerup','pointercancel','lostpointercapture'])el.addEventListener(ev,()=>{PED[k]=false;el.classList.remove('on')})}
press('pOut',()=>{if(!paused&&driving())exitCar()});press('pHorn',()=>{if(!paused&&driving())horn()});
press('bBuild',()=>{if(!paused){if(BM)endBuild();else openSheet('build')}});
press('qp',()=>{if(!paused)openSheet('quests')});
press('bpGo',placeBuild);press('bpX',endBuild);
['pointerup','pointercancel','pointerleave'].forEach(ev=>$('bAtk').addEventListener(ev,()=>atkHeld=false));
press('bAct',doAction);
press('bRun',()=>{P.mode=P.mode==='run'?'walk':'run';updHUD()});
press('bSneak',()=>{P.mode=P.mode==='sneak'?'walk':'sneak';updHUD()});
press('bBag',()=>{if(!paused)openSheet('inv')});
press('clock',()=>{if(!paused)openSheet('pause')});press('mmw',()=>{if(!paused)openSheet('map')});
press('zIn',()=>{zoom=clamp(zoom-1.5,5,15);saveZoom();resize()});press('zOut',()=>{zoom=clamp(zoom+1.5,5,15);saveZoom();resize()});
function saveZoom(){try{localStorage.setItem('cuar3d_zoom',zoom)}catch(e){}}
$('ctxs').addEventListener('pointerdown',e=>{const b=e.target.closest('[data-c]');if(!b)return;e.preventDefault();e.stopPropagation();const c=curCtx[+b.dataset.c];if(c)doContext(c)});
$('quick').addEventListener('pointerdown',e=>{const b=e.target.closest('[data-q]');if(!b)return;e.preventDefault();e.stopPropagation();if(!paused)useQuick(+b.dataset.q)});
addEventListener('keydown',e=>{const k=e.key.toLowerCase();keys[k]=true;if(!running||dead)return;
 if(k==='e'&&!paused)doAction();if(k===' '&&!e.repeat&&!paused){if(driving())horn();else attack()}if(k==='f'&&!paused)shove();if(k==='b'&&!paused){if(BM)endBuild();else openSheet('build')}if(k==='j'){sheet?closeSheet():!paused&&openSheet('quests')}if(k==='m'){sheet?closeSheet():!paused&&openSheet('map')}if(k==='q'&&!paused&&curCtx[0])doContext(curCtx[0]);
 if(k==='i'||k==='tab'){e.preventDefault();sheet?closeSheet():!paused&&openSheet('inv')}
 if(k==='c'&&!paused&&!driving()){P.mode=P.mode==='sneak'?'walk':'sneak';updHUD()}if(k==='r'&&!paused&&!driving()){P.mode=P.mode==='run'?'walk':'run';updHUD()}
 if(k==='escape'){if(BM){endBuild();return}sheet?closeSheet():!paused&&openSheet('pause')}if(k===' ')e.preventDefault();if(k>='1'&&k<='4'&&!paused)useQuick(+k-1)});
addEventListener('keyup',e=>{keys[e.key.toLowerCase()]=false});
addEventListener('blur',()=>{for(const k in keys)keys[k]=false;atkHeld=false;MS.aim=MS.atk=false});
let rotOk=false;function checkRot(){$('rot').classList.toggle('off',rotOk||innerWidth>=innerHeight||!running)}
$('rotOk').addEventListener('click',()=>{rotOk=true;checkRot()});

/* ================= guardado ================= */
function save(){if(dead||!running||!P)return;try{localStorage.setItem(SK,JSON.stringify(serial()))}catch(e){}}
// la partida actual como objeto guardable
function serial(){
 let ms='',wm='';for(let i=0;i<S.map.length;i++){ms+=String.fromCharCode(65+S.map[i]);wm+=S.wmat[i]}
 const s={v:SAVEV,mw:MW,mh:MH,ms,wm,ex:Array.from(S.explored).join(''),furn:[...S.furn],doors:[...S.doors],piles:[...S.piles],houses:S.houses.map(h=>({x0:h.x0,y0:h.y0,x1:h.x1,y1:h.y1,store:h.store})),
  cars:S.cars.map(c=>({...c,spd:0})),corpses:S.corpses.slice(-40).map(c=>({x:c.x,y:c.y,a:c.a,t:c.t,lv:c.lv||0,fl:c.fl||0})),decals:S.decals.slice(-120),fires:S.fires,gmin:S.gmin,lastDay:S.lastDay,powerOff:S.powerOff,waterOff:S.waterOff,den:S.den,lm:S.lm,ev:S.ev,
  fence:[...S.fence],ref:S.ref,gas:S.gas,wx:S.wx,guide:S.guide,q:S.q,
  z:Z.map(z=>[+z.x.toFixed(2),+z.y.toFixed(2),Math.round(z.hp),+z.spd.toFixed(2),z.t,z.lv|0]),p:{...P,act:null,clm:null,vlt:null,wi:P.inv.indexOf(P.wep),wep:null}};
 return s}
/* partidas de la versión antigua (v2: mapa 128×128, solo ciudad): se genera un mundo nuevo y se le pone encima tu ciudad
 con todo lo que tenías (casas, muebles, montones, coches, zombis, jugador). El campo y el refugio salen nuevos. */
function fromV2(s){const OW=s.mw||128,OH=Math.min(MH,(s.ms.length/OW)|0),re=k=>K(k%OW,(k/OW)|0);
 genWorld(s.den||1,s.lm||1);const m=S.map;
 for(let y=0;y<OH;y++)for(let x=0;x<Math.min(OW,CITYW);x++){const i=y*OW+x,k=K(x,y);m[k]=s.ms.charCodeAt(i)-65;S.wmat[k]=s.wm.charCodeAt(i)-48;S.explored[k]=s.ex.charCodeAt(i)===49?1:0}
 const city=k=>k<NK&&k%MW<CITYW;
 for(const k of[...S.furn.keys()])if(city(k))S.furn.delete(k);for(const k of[...S.doors.keys()])if(city(k))S.doors.delete(k);for(const k of[...S.piles.keys()])if(city(k))S.piles.delete(k);
 S.houses=S.houses.filter(h=>h.x0>=CITYW).concat(s.houses||[]);S.gas=S.gas.filter(g=>g.x0>=CITYW);
 const trunk=new Map();
 for(const[k,f]of s.furn||[]){if(f.t==='coche'){if(f.link===undefined)trunk.set(k,f);continue}const nf={...f};if(nf.link!==undefined)nf.link=re(nf.link);S.furn.set(re(k),nf)}
 for(const[k,d]of s.doors||[]){const kk=re(k),x=kk%MW,y=(kk/MW)|0;S.doors.set(kk,{...d,hz:wallish(x-1,y)||wallish(x+1,y)})}
 for(const[k,a]of s.piles||[])S.piles.set(re(k),a);
 for(const c of S.cars)carFurn(S.cars.indexOf(c),false);
 S.cars=(s.cars||[]).map(c=>{const v=!!c.v,t=trunk.get(c.x+c.y*OW);return{...c,cx:c.cx??(v?c.x+1:c.x+2),cy:c.cy??(v?c.y+2:c.y+1),ry:c.ry??((v?Math.PI/2:0)+(c.r||0)),
  fuel:c.fuel??(Math.random()<.6?rnd(.12,.6):0),ok:c.ok??(Math.random()<.72?1:0),hp:c.hp??100,spd:0,it:c.it??(t&&t.s?t.it||[]:null),tiles:[]}});
 S.cars.forEach((c,i)=>carFurn(i,true));
 S.fires=(s.fires||[]).map(f=>({...f,k:re(f.k)}));
 Object.assign(S,{corpses:s.corpses||[],decals:s.decals||[],gmin:s.gmin,lastDay:s.lastDay,powerOff:s.powerOff,waterOff:s.waterOff,ev:s.ev||{}});
 const q=s.p;P=Object.assign(mkPlayer(q.x,q.y,q.prof),q);P.st=Object.assign(newStats(),q.st||{});P.wep=q.wi>=0?P.inv[q.wi]:null;delete P.wi;P.act=P.clm=P.vlt=null;P.lv=0;P.h=0;
 Z=(s.z||[]).map(([x,y,hp,spd,t])=>{const z=newZ(x,y);z.hp=hp;z.spd=spd;if(t===0||t===1)z.t=t;return z});
 return serial()}
// texto de una partida importada → partida guardada; devuelve el día en que va
function importSave(o){if(!o||typeof o!=='object'||!o.ms||!o.p)throw new Error('Eso no parece una partida de Cuarentena');
 let s;if(o.v===SAVEV&&o.mw===MW&&o.mh===MH)s=o;else if(o.v===2)s=fromV2(o);else throw new Error('Partida de una versión que no conozco (v'+o.v+')');
 localStorage.setItem(SK,JSON.stringify(s));S=null;P=null;Z=[];return Math.floor(s.gmin/1440)+1}
function readSave(){try{const s=JSON.parse(localStorage.getItem(SK));return s&&s.v===SAVEV&&s.mw===MW&&s.mh===MH?s:null}catch(e){return null}}
function load(s){
 S={map:new Uint8Array(MW*MH),wmat:new Uint8Array(MW*MH),explored:new Uint8Array(MW*MH),furn:new Map(s.furn),doors:new Map(s.doors),piles:new Map(s.piles),fence:new Map(s.fence||[]),houses:s.houses,cars:s.cars,corpses:s.corpses||[],decals:s.decals||[],fires:s.fires||[],
  gmin:s.gmin,lastDay:s.lastDay,powerOff:s.powerOff,waterOff:s.waterOff,den:s.den||1,lm:s.lm||1,ev:s.ev||{},ref:s.ref,gas:s.gas||[],wx:s.wx||{rain:0,on:0,t:600},guide:s.guide??1,q:s.q||{i:0,ch:[],nd:0}};
 for(let i=0;i<MW*MH;i++){S.map[i]=s.ms.charCodeAt(i)-65;S.wmat[i]=s.wm.charCodeAt(i)-48;S.explored[i]=s.ex.charCodeAt(i)===49?1:0}
 // partidas de antes de la planta de arriba: se añade la escalera y el dormitorio
 if(S.ref&&!S.ref.up)addUpstairs();
 const q=s.p;P=Object.assign(mkPlayer(q.x,q.y,q.prof),q);P.st=Object.assign(newStats(),q.st||{});P.wep=q.wi>=0?P.inv[q.wi]:null;delete P.wi;P.act=null;P.clm=P.vlt=null;P.lv=P.lv&&hasUp()?1:0;P.h=P.lv*FH;
 Z=s.z.map(([x,y,hp,spd,t,lv])=>{const z=newZ(x,y);z.hp=hp;z.spd=spd;if(t===0||t===1)z.t=t;if(lv===1&&hasUp()){z.lv=1;z.h=FH}return z});
}

/* ================= menús ================= */
const fmtD=m=>`${Math.floor(m/1440)} d ${Math.floor(m%1440/60)} h`;
function showMenu(){const s=readSave(),b=$('mCont');if(s){b.classList.remove('off');b.textContent=`Continuar · Día ${Math.floor(s.gmin/1440)+1}`}else b.classList.add('off');$('mExp').classList.toggle('off',!s);$('xfer').classList.add('off');
 let best=0;try{best=+localStorage.getItem(BK)||0}catch(e){}$('mRec').textContent=best?'Tu mejor marca: '+fmtD(best):'';
 $('menu').classList.remove('off');$('dead').classList.add('off');$('prof').classList.add('off');checkRot()}
function renderProfs(){$('pg').innerHTML=PROFS.map(p=>{const kit=[...p.kit.map(k=>Array.isArray(k)?k[0]:k)];
 return`<button class="pc ${selProf===p.id?'on':''}" data-p="${p.id}"><b class="h">${p.n}</b><small>${p.d}</small><span class="sks">${Object.entries(p.sk).map(([s,l])=>SKN[s]+' '+l).join(' · ')||'Aprendizaje +30%'}</span><span class="kit">${kit.map(k=>icon(k)).join('')}</span></button>`}).join('')}
$('pg').addEventListener('click',e=>{const b=e.target.closest('[data-p]');if(!b)return;selProf=b.dataset.p;renderProfs()});
function tryLandscape(){try{const el=document.documentElement;if(el.requestFullscreen&&!document.fullscreenElement)el.requestFullscreen().then(()=>screen.orientation&&screen.orientation.lock&&screen.orientation.lock('landscape').catch(()=>{})).catch(()=>{})}catch(e){}}
function newGame(){
 audioInit();const den=+$('oDen').value;genWorld(den,[.4,.65,1][+$('oLoot').value]);Z=[];
 S.guide=$('oGuide').checked?1:0;if($('oMap').checked)S.explored.fill(1);
 const c=S.houses.filter(h=>!h.store&&!h.cabin&&!h.shed).sort((a,b)=>Math.hypot(a.x0-CITYW/2,a.y0-MH/2)-Math.hypot(b.x0-CITYW/2,b.y0-MH/2))[0];S.start=c||null;
 let s=[MW/2,MH/2];if(c){const tl=[];for(const r of c.rooms)for(let y=r.y0;y<=r.y1;y++)for(let x=r.x0;x<=r.x1;x++)if(!blocked(x,y))tl.push([x,y]);if(tl.length)s=pick(tl)}
 P=mkPlayer(s[0]+.5,s[1]+.5,selProf);const pr=PROFS.find(p=>p.id===selProf);
 P.inv=[mk('agua'),mk('choco')];for(const k of pr.kit)Array.isArray(k)?addItem(mk(k[0],k[1])):addItem(mk(k));
 if($('oKit').checked){addItem(mk('mochila'));if(!P.inv.some(i=>ITEMS[i.id].k==='w'))addItem(mk('bate'))}
 P.wep=P.inv.find(i=>ITEMS[i.id].k==='w')||null;
 spawnZ([125,200,300][den],16,false);start();
 toast('Día 1. Llevas dos días sin noticias de fuera.');if(S.guide)setTimeout(()=>running&&banner('Guía paso a paso','','Arriba a la derecha tienes tu misión. Tócala para ver cómo hacerla (PC: J)'),1500);else setTimeout(()=>running&&toast(PC?'PC: clic izq. ataca · mantén clic der. para encarar y retroceder · F empujar · M mapa':'Mantén el botón del arma para encarar a los zombis y retroceder sin darles la espalda.'),3600);
}
function resetChars(){zPool[0].length=0;zPool[1].length=0;for(const c of zAll){c.root.visible=false;c.mixer.stopAllAction();c.cur=null;zPool[c.t].push(c)}
 if(pl.c){pl.c.mixer.stopAllAction();pl.c.cur=null;pl.c.busy=0;playA(pl.c,'idle',0)}}
function start(){resetChars();running=true;paused=false;dead=false;atkHeld=false;sheet=null;BM=null;engineStop();document.body.classList.remove('drv','bld');pl.root.visible=true;light=lightAt(S.gmin%1440/60);camT.set(P.x,0,P.y);
 ['menu','dead','prof','sheet'].forEach(i=>$(i).classList.add('off'));$('hud').classList.remove('off');
 buildHT();buildWorld();setWeaponMesh();if(P.car!=null){carFurn(P.car,false);document.body.classList.add('drv');pl.root.visible=false;engineStart()}for(const k of visList)vis[k]=0;visList.length=0;visData.fill(0);mmRebuild();flow();computeVis();placeJoy();updHUD();saveT=30;checkRot();tryLandscape()}
function die(){dead=true;atkHeld=false;cancelAct();engineStop();BM=null;document.body.classList.remove('bld');try{localStorage.removeItem(SK)}catch(e){}sfx('fall',1);
 const lived=S.gmin-P.bornAt,d=Math.floor(lived/1440),h=Math.floor(lived%1440/60);let best=0;try{best=+localStorage.getItem(BK)||0;if(lived>best)localStorage.setItem(BK,lived)}catch(e){}
 const top=SKILLS.map(([id,n])=>[n,P.sk[id].l]).sort((a,b)=>b[1]-a[1]).slice(0,3).filter(s=>s[1]>0);
 $('dTxt').textContent=`Aguantaste ${d} ${d===1?'día':'días'} y ${h} ${h===1?'hora':'horas'} como ${PROFS.find(p=>p.id===P.prof).n.toLowerCase()}.`;
 $('dKv').innerHTML=`<span>Causa</span><b>${P.cause||'Desconocida'}</b><span>Zombis abatidos</span><b>${P.kills}</b><span>Mejores habilidades</span><b>${top.map(s=>s[0]+' '+s[1]).join(', ')||'Ninguna'}</b><span>Mejor marca</span><b>${fmtD(Math.max(best,lived))}</b>`;
 setTimeout(()=>{$('hud').classList.add('off');$('dead').classList.remove('off');running=false},1400)}
$('mNew').addEventListener('click',()=>{audioInit();renderProfs();$('menu').classList.add('off');$('prof').classList.remove('off')});
$('pBack').addEventListener('click',showMenu);
$('pGo').addEventListener('click',newGame);
$('mCont').addEventListener('click',()=>{audioInit();const s=readSave();if(s){load(s);start();toast('Partida recuperada')}else showMenu()});
/* exportar e importar partida: un código de texto para llevarla a otro móvil, al PC o a otro enlace */
const xMsg=(t,c='')=>{const e=$('xMsg');e.textContent=t;e.className='xmsg '+c};
function xferOpen(exp){$('menu').classList.add('off');$('xfer').classList.remove('off');$('xT').textContent=exp?'Exportar partida':'Importar partida';
 $('xS').textContent=exp?'Copia este código (o descarga el archivo) y pégalo en «Importar partida» en el otro móvil, en el PC o en el otro enlace del juego.':'Pega aquí el código de tu partida o abre el archivo que descargaste. Sustituye la partida guardada en este navegador.';
 $('xExpB').classList.toggle('off',!exp);$('xImpB').classList.toggle('off',exp);$('xLoad').classList.toggle('off',exp);const t=$('xTxt');t.readOnly=exp;t.value='';xMsg('')}
$('mExp').addEventListener('click',async()=>{xferOpen(1);const raw=localStorage.getItem(SK);if(!raw){xMsg('No hay partida guardada en este navegador','err');return}
 try{const code=await packSave(raw);$('xTxt').value=code;xMsg(`Código listo (${Math.round(code.length/1024)} KB)`)}catch(e){xMsg('No se pudo preparar el código: '+e.message,'err')}});
$('mImp').addEventListener('click',()=>xferOpen(0));
$('xBack').addEventListener('click',showMenu);
$('xCopy').addEventListener('click',async()=>{const t=$('xTxt');try{await navigator.clipboard.writeText(t.value);xMsg('Copiado. Ahora pégalo en «Importar partida».','ok')}
 catch(e){t.focus();t.select();try{document.execCommand('copy');xMsg('Copiado. Ahora pégalo en «Importar partida».','ok')}catch(e2){xMsg('No se pudo copiar solo: mantén pulsado el texto, «Seleccionar todo» y «Copiar».','err')}}});
$('xFile').addEventListener('click',()=>{const t=$('xTxt').value;if(!t)return;const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([t],{type:'text/plain'}));
 a.download=`cuarentena-partida-dia-${(()=>{try{return Math.floor(JSON.parse(localStorage.getItem(SK)).gmin/1440)+1}catch(e){return 0}})()}.txt`;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},2000)});
$('xPaste').addEventListener('click',async()=>{try{$('xTxt').value=await navigator.clipboard.readText();xMsg('Pegado. Pulsa «Cargar esta partida».')}catch(e){$('xTxt').focus();xMsg('Mantén pulsado el cuadro y elige «Pegar».')}});
$('xOpen').addEventListener('change',async e=>{const f=e.target.files&&e.target.files[0];if(!f)return;$('xTxt').value=await f.text();xMsg('Archivo leído. Pulsa «Cargar esta partida».');e.target.value=''});
$('xLoad').addEventListener('click',async()=>{const t=$('xTxt').value;if(!t.trim()){xMsg('Pega primero el código.','err');return}
 if(readSave()&&!confirm('Esto sustituye la partida guardada en este navegador. ¿Seguir?'))return;
 xMsg('Cargando…');try{const d=importSave(await unpackSave(t));showMenu();toast(`Partida importada · Día ${d}`)}catch(e){xMsg(e.message||'Código no válido','err')}});
$('mHow').addEventListener('click',()=>{$('mHow').outerHTML=`<p class="sub" style="font-size:14px;margin:4px 0 10px">Joystick: pulgar derecho en la mitad derecha. Rojo: atacar (mantén para encarar y retroceder). Empujar: aparta y aturde. Mano: abrir, buscar, conducir, dormir. Botones marrones: atrancar, desmontar, talar, llenar, maletero. Martillo: construir vallas, portones y más. Arriba a la derecha, tu misión: tócala para ver cómo hacerla. Al este de la ciudad está la parcela de tu refugio. Correr y conducir hacen ruido; agachado te ven más tarde. Un mordisco no tiene cura.</p>`});
$('dNew').addEventListener('click',()=>{renderProfs();$('dead').classList.add('off');$('prof').classList.remove('off')});
$('dMenu').addEventListener('click',showMenu);
document.addEventListener('visibilitychange',()=>{if(document.hidden){save();for(const k in keys)keys[k]=false;atkHeld=false;if(joy.on)jend({pointerId:joy.id});if(AU.ctx&&AU.ctx.suspend)AU.ctx.suspend()}else if(AU.ctx&&running)AU.ctx.resume()});
addEventListener('pagehide',save);
addEventListener('resize',resize);

/* ================= arranque ================= */
function frame(t){const dt=Math.min(.05,(t-lastT)/1000);lastT=t;
 if(running&&!paused&&!dead)update(dt);
 if(P&&S&&W3)render(dt);
 requestAnimationFrame(frame)}
resize();
(async()=>{
 let ap=0;const upd=()=>{$('loadB').style.width=Math.round((ap*.35+texLoaded/TEXN.length*.2+mdLoaded/MODELS.length*.45)*100)+'%'};
 const iv=setInterval(upd,100);await Promise.all([prefetch(p=>{ap=p;upd()}),loadModels()]);initChars();
 const t0=performance.now();while(texLoaded<TEXN.length&&performance.now()-t0<8000)await new Promise(r=>setTimeout(r,80));
 clearInterval(iv);$('load').classList.add('off');showMenu();requestAnimationFrame(frame);
})();


/* ================= modo depuración (?debug) ================= */
// Ganchos para los tests automáticos y para probar cosas a mano desde la consola.
if(import.meta.env.DEV||new URLSearchParams(location.search).has('debug')){
 let fpsv=0,fc=0,ft=performance.now();(function fp(){fc++;const n=performance.now();if(n-ft>1000){fpsv=fc;fc=0;ft=n}requestAnimationFrame(fp)})();
 window.__dbg=()=>P&&({x:+P.x.toFixed(2),y:+P.y.toFixed(2),lv:P.lv|0,h:+(P.h||0).toFixed(2),clm:!!P.clm,vlt:!!P.vlt,tool:wShown,hp:Math.round(P.hp),z:Z.length,zm:Z.filter(z=>z.m).length,corp:S.corpses.length,chase:Z.filter(z=>z.st==='c').length,inv:P.inv.map(i=>i.id),wep:P.wep&&P.wep.id,kills:P.kills,paused,dead,running,day:curDay(),models:Object.keys(MD).length,chars:Object.keys(CH),plc:pl.c&&pl.c.cur,act:P.act&&P.act.lbl,car:P.car,mode:P.mode});
 window.__info=()=>({calls:R.info.render.calls,tris:R.info.render.triangles,geo:R.info.memory.geometries,tex:R.info.memory.textures,prog:R.info.programs.length,fps:fpsv});
 window.__t={save:()=>save(),kill:()=>{P.hp=0},spawn:n=>{spawnZ(n,3,true,true);spawnZ(n,4,false,true)},give:(id,q)=>{addItem(mk(id,q));updHUD()},
  night:()=>{S.gmin=Math.floor(S.gmin/1440)*1440+23*60},noon:()=>{S.gmin=Math.floor(S.gmin/1440)*1440+12*60},atk:()=>attack(),
  face:(fx,fy)=>{P.fx=fx;P.fy=fy},stop:()=>{running=false},go:()=>{running=true},zoom:z=>{zoom=z;resize()},hold:v=>{atkHeld=v},
  joy:(x,y)=>{joy.on=x!==0||y!==0;joy.x=x;joy.y=y},ped:(g,b)=>{PED.gas=!!g;PED.brk=!!b},
  tp:()=>{for(let i=0;i<400;i++){const x=ri(10,MW-10),y=ri(10,MH-10);if(S.map[K(x,y)]===ROAD&&!blocked(x,y)){P.x=x+.5;P.y=y+.5;camT.set(P.x,0,P.y);computeVis();return[x,y]}}},
  tpT:t=>{for(const[k,f]of S.furn){if(f.t!==t||f.link!==undefined)continue;const x=k%MW,y=(k/MW)|0;for(const[dx,dy]of D4){if(!blocked(x+dx,y+dy)){P.x=x+dx+.5;P.y=y+dy+.5;P.fx=-dx;P.fy=-dy;camT.set(P.x,0,P.y);computeVis();updHUD();return[x,y]}}}},
  qtick:()=>{qT=0;encT=0;updQuests(0);return S.q.i},
  finish:()=>{const a=P.act;if(!a)return false;P.act=null;$('prog').classList.add('off');a.done();return true},
  encl:()=>{const R=S.ref,b=BUILDS[0],put=(x,y)=>{if(canPlace(b,x,y)===true){const k=K(x,y);S.fence.set(k,{hp:90,max:90,b:S.map[k]});S.map[k]=b.tile}};
   for(let x=R.x0;x<=R.x1;x++){put(x,R.y0);put(x,R.y1)}for(let y=R.y0;y<=R.y1;y++){put(R.x0,y);put(R.x1,y)}rebuildBuilds();encV=enclosedCheck();encT=99;return encV},
  open:(x,y)=>{const k=K(x,y);if(S.fence.has(k)){S.map[k]=GATEO;rebuildBuilds()}encV=enclosedCheck();return encV},
  zat:(x,y)=>{const z=newZ(x,y);Z.push(z);return Z.length},
  zhere:(n,d)=>{for(let i=0;i<n;i++){const a=i/n*6.28;const z=newZ(P.x+Math.cos(a)*(d||2),P.y+Math.sin(a)*(d||2));if(!blocked(z.x|0,z.y|0))Z.push(z)}computeVis();return Z.length},
  clear:()=>{for(const z of Z)if(z.m){relZM(z.m);z.m=null}Z.length=0},
  killnear:()=>{for(const z of Z)if(Math.hypot(z.x-P.x,z.y-P.y)<3){z.hp=1}for(let i=0;i<3;i++){P.acd=0;attack()}return Z.length},
  types:()=>{const c={};for(const[,f]of S.furn)c[f.t]=(c[f.t]||0)+1;return c},
  shelves:()=>({n:W3.shelf.length,rows:W3.shelf.reduce((a,s)=>a+Math.max(0,s.c),0),lm:S.lm,cars:S.cars.length}),
  at:(x,y)=>{P.x=x+.5;P.y=y+.5;camT.set(P.x,0,P.y);computeVis();updHUD()},ref:()=>S.ref,q:()=>({i:S.q.i,id:QUESTS[S.q.i]&&QUESTS[S.q.i].id,ch:S.q.ch,st:P.st,enc:encV,tgt:qTgt}),
  qset:i=>{S.q.i=i;updHUD()},aim:v=>{MS.aim=v},shove:()=>shove(),act:()=>doAction(),ctx:i=>{const c=curCtx[i||0];if(c)doContext(c);return curCtx.map(c=>c.l)},
  build:id=>{startBuild(BUILDS.find(b=>b.id===id));return!!BM},place:()=>{placeBuild();return BM&&{ok:BM.ok,why:BM.why,tx:BM.tx,ty:BM.ty}},endb:()=>endBuild(),
  fence:()=>[...S.fence].map(([k,f])=>[k%MW,(k/MW)|0,S.map[k],Math.round(f.hp)]),zstat:()=>Z.slice(0,5).map(z=>({d:+Math.hypot(z.x-P.x,z.y-P.y).toFixed(2),down:+(z.down||0).toFixed(2),stun:+(z.stun||0).toFixed(2),rise:+(z.rise||0).toFixed(2),hp:Math.round(z.hp),lv:z.lv|0,clm:!!z.clm,st:z.st,x:+z.x.toFixed(2),y:+z.y.toFixed(2)})),
  car:free=>{// free: un coche con sitio alrededor para maniobrar (los tests de conducción)
   const open=(c,j)=>{for(let y=Math.floor(c.cy-4);y<=c.cy+4;y++)for(let x=Math.floor(c.cx-4);x<=c.cx+4;x++){if(Math.hypot(x+.5-c.cx,y+.5-c.cy)>4)continue;const f=!oob(x,y)&&S.furn.get(K(x,y));if(f&&f.t==='coche'&&f.car===j)continue;if(blocked(x,y))return false}return true};
   let i=S.cars.findIndex((c,j)=>c.ok&&c.fuel>0&&(!free||open(c,j)));if(i<0)i=S.cars.findIndex(c=>c.ok&&c.fuel>0);const c=S.cars[i];return{i,cx:c.cx,cy:c.cy,ry:c.ry}},carIn:i=>{enterCar(i);return P.car},carOut:()=>{exitCar();return P.car},
  carSt:()=>P.car!=null&&{...S.cars[P.car],tiles:undefined,it:undefined},cars:()=>S.cars.map((c,i)=>({i,mdl:c.mdl,cx:c.cx,cy:c.cy,ry:+c.ry.toFixed(2),ok:c.ok,fuel:+c.fuel.toFixed(2)})),keys:(k,v)=>{keys[k]=v},rain:v=>{S.wx.on=v;S.wx.t=999;S.wx.rain=v},
  bpose:o=>{DBGPOSE=o},up:()=>({up:!!(S.ref&&S.ref.up),stair:S.map[K(UP.sx,UP.sb-1)]===STAIR,bed:!!S.furn.get(KU(167,50)),win:S.map[K(172,53)],old:S.map[K(172,51)]}),treesVis:v=>{let n=0;W3.g.traverse(o=>{if(o.isInstancedMesh&&Object.values(TMAT).includes(o.material)){o.visible=v;n++}});return n},tile:(x,y)=>S.map[K(x,y)],upb:(x,y)=>({b:blockedUp(x,y),in:upIn(x,y),hole:upHole(x,y),f:S.furn.get(KU(x,y))||null}),wepoff:()=>{P.wep=null;setWeaponMesh()},grip:(r,p)=>{if(r)GRIP=r;if(p)GPOS=p;setWeaponMesh();return{GRIP,GPOS}},gest:k=>{P.gest={k,t:0}},gestAt:(k,t)=>{P.gest={k,t,hold:1}},head:()=>{const b=pl.c&&bones(pl.c).Head;if(!b)return null;b.updateWorldMatrix(true,false);const e=b.matrixWorld.elements;const up=new THREE.Vector3(e[4],e[5],e[6]).normalize();const p=new THREE.Vector3().setFromMatrixPosition(b.matrixWorld);return{y:+p.y.toFixed(2),up:+up.y.toFixed(2)}},
  hl:()=>({key:W3&&W3.hlKey,z:Z.some(z=>z.m&&z.m.hull&&z.m.hull.visible)}),expl:()=>S.explored.reduce((a,v)=>a+v,0),
  knock:t=>{for(const z of Z)if(Math.hypot(z.x-P.x,z.y-P.y)<4)z.down=t||2},sneak:v=>{P.mode=v?'sneak':'walk'},carf:a=>{CARF.splice(0,3,...a)},
  gather:()=>{for(const[id,n]of[['tablon',20],['clavos',60],['tronco',10],['martillo',1],['trapos',8],['cuerda',1],['mechero',1],['hacha',1],['sierra',1],['olla',1],['vacia',2],['gasolina',2]])if(ITEMS[id].stack)addItem(mk(id,n));else for(let i=0;i<n;i++)addItem(mk(id));updHUD()}};
}
