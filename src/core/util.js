// utilidades y constantes del mapa (sin estado)
const $=i=>document.getElementById(i);
// el mapa: ciudad de 128x128 a la izquierda y campo con el refugio a la derecha
const MW=192,MH=128,WH=2.3,CITYW=128;
const G=0,ROAD=1,SIDE=2,WOOD=3,WALL=4,DOOR=5,DOPEN=6,WIN=7,WINB=8,TREE=9,TILE=10,DBROK=11,SFLOOR=12,WATER=13,CARPET=14;
// campo y construcción: camino de tierra, valla, portón (cerrado/abierto), empalizada
const DIRT=15,FENCE=16,GATE=17,GATEO=18,PALI=19;
// escalera (planta baja de la cabaña) y altura de la planta de arriba
const STAIR=20,FH=2.5;
const K=(x,y)=>y*MW+x, oob=(x,y)=>x<0||y<0||x>=MW||y>=MH;
const rnd=(a,b)=>a+Math.random()*(b-a), ri=(a,b)=>Math.floor(rnd(a,b+1)), pick=a=>a[Math.floor(Math.random()*a.length)];
const clamp=(v,a,b)=>v<a?a:v>b?b:v;
const hs=(x,y)=>{let h=Math.imul(x,374761393)+Math.imul(y,668265263);h=Math.imul(h^(h>>>13),1274126177);return((h^(h>>>16))>>>0)/4294967296};
const roadM=v=>((v-4)%24+24)%24;
const D4=[[1,0],[-1,0],[0,1],[0,-1]],D8=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));


export {$,MW,MH,WH,FH,CITYW,DIRT,FENCE,GATE,GATEO,PALI,STAIR,G,ROAD,SIDE,WOOD,WALL,DOOR,DOPEN,WIN,WINB,TREE,TILE,DBROK,SFLOOR,WATER,CARPET,K,oob,rnd,ri,pick,clamp,hs,roadM,D4,D8,esc};
