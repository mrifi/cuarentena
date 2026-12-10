// datos del juego: objetos, botín, recetas, habilidades y profesiones
import {$,MW,MH,WH,CITYW,DIRT,FENCE,GATE,GATEO,PALI,G,ROAD,SIDE,WOOD,WALL,DOOR,DOPEN,WIN,WINB,TREE,TILE,DBROK,SFLOOR,WATER,CARPET,K,oob,rnd,ri,pick,clamp,hs,roadM,D4,D8,esc} from '../core/util.js';

const ITEMS={
 lata:{n:'Lata de comida',k:'f',w:.6,food:30,water:-2,ic:0},
 patatas:{n:'Patatas fritas',k:'f',w:.2,food:14,water:-5,ic:1},
 manzana:{n:'Manzana',k:'f',w:.2,food:9,water:5,ic:2},
 pan:{n:'Pan de molde',k:'f',w:.4,food:20,ic:3},
 choco:{n:'Chocolatina',k:'f',w:.1,food:9,en:5,ic:4},
 guiso:{n:'Guiso caliente',k:'f',w:.8,food:60,en:8,cook:1,ic:30},
 agua:{n:'Botella de agua',k:'d',w:.5,water:40,empty:'vacia',ic:5},
 aguasucia:{n:'Agua sin hervir',k:'d',w:.5,water:30,sick:.45,empty:'vacia',ic:29},
 refresco:{n:'Refresco',k:'d',w:.4,water:25,food:3,ic:6},
 cafe:{n:'Café en lata',k:'d',w:.3,water:8,en:25,ic:7},
 venda:{n:'Venda',k:'h',w:.1,band:1,heal:4,ic:8},
 botiquin:{n:'Botiquín',k:'h',w:.8,band:1,heal:30,ic:9},
 pastillas:{n:'Analgésicos',k:'h',w:.1,heal:10,ic:10},
 cuchillo:{n:'Cuchillo',k:'w',cat:'filo',w:.4,dmg:14,rng:1.0,cd:.42,kd:.06,ns:2,dur:30,ic:11,len:.32,col:0xc8ccd0},
 lanza:{n:'Lanza de madera',k:'w',cat:'filo',w:1.2,dmg:20,rng:1.75,cd:.75,kd:.25,ns:2,dur:25,ic:27,len:1.15,col:0x9a7a4a},
 hacha:{n:'Hacha',k:'w',cat:'filo',w:2.5,dmg:44,rng:1.35,cd:1.1,kd:.5,ns:4,dur:40,ic:15,len:.75,col:0x8a8f94,tool:1},
 sarten:{n:'Sartén',k:'w',cat:'cont',w:1.2,dmg:19,rng:1.1,cd:.75,kd:.35,ns:6,dur:35,ic:12,len:.45,col:0x2c2c2c},
 bate:{n:'Bate',k:'w',cat:'cont',w:1.5,dmg:25,rng:1.45,cd:.85,kd:.5,ns:4,dur:45,ic:13,len:.85,col:0xc9a36b},
 bateclavos:{n:'Bate con clavos',k:'w',cat:'cont',w:1.7,dmg:34,rng:1.45,cd:.85,kd:.5,ns:4,dur:55,ic:28,len:.85,col:0xa8865a},
 palanca:{n:'Palanca',k:'w',cat:'cont',w:2,dmg:27,rng:1.3,cd:.9,kd:.4,ns:4,dur:90,ic:14,len:.7,col:0xb23a2a},
 porra:{n:'Porra',k:'w',cat:'cont',w:.8,dmg:18,rng:1.15,cd:.55,kd:.35,ns:3,dur:70,ic:31,len:.55,col:0x151515},
 martillo:{n:'Martillo',k:'w',cat:'cont',w:1,dmg:13,rng:1.0,cd:.6,kd:.2,ns:3,dur:50,ic:16,len:.35,col:0x6b6f73,tool:1},
 tablon:{n:'Tablón',k:'m',w:1.5,ic:17,desc:'Barricadas y fabricación'},
 clavos:{n:'Clavos',k:'m',w:.01,stack:1,ic:20,desc:'Barricadas y armas'},
 tronco:{n:'Tronco',k:'m',w:3,ic:26,desc:'Sierra en tablones o haz una hoguera'},
 trapos:{n:'Trapos',k:'m',w:.1,ic:24,desc:'Para vendas caseras'},
 camiseta:{n:'Camiseta vieja',k:'m',w:.2,ic:25,desc:'Rásgala para hacer trapos'},
 vacia:{n:'Botella vacía',k:'m',w:.1,ic:5,dim:1,desc:'Llénala en un grifo o un estanque'},
 sierra:{n:'Sierra',k:'t',w:.8,ic:21,desc:'Herramienta: serrar troncos'},
 mechero:{n:'Mechero',k:'t',w:.05,ic:22,desc:'Herramienta: encender fuego'},
 olla:{n:'Olla',k:'t',w:1,ic:23,desc:'Herramienta: hervir y cocinar'},
 linterna:{n:'Linterna',k:'p',w:.4,ic:18,desc:'Se enciende sola de noche'},
 mochila:{n:'Mochila',k:'p',w:.5,ic:19,desc:'+12 de capacidad'},
 gasolina:{n:'Bidón de gasolina',k:'m',w:4,em:'⛽',desc:'Junto a un coche: medio depósito'},
 bidonv:{n:'Bidón vacío',k:'m',w:.8,em:'⛽',dim:1,desc:'Llénalo en el surtidor de una gasolinera'},
 cuerda:{n:'Cuerda',k:'m',w:.3,em:'🪢',desc:'Para reparar el pozo'}
};
const FIST={n:'Puños',cat:'fist',dmg:5,rng:.9,cd:.5,kd:.4,ns:2};
const LOOT={
 nevera:[0,3,{agua:3,refresco:3,manzana:3,pan:2,lata:1}],
 cocina:[0,3,{lata:4,patatas:2,cuchillo:1.3,sarten:1,choco:2,cafe:1.4,agua:1,olla:1,mechero:.8,vacia:.7}],
 armario:[0,2,{mochila:.7,bate:.7,camiseta:2.5,venda:1,linterna:.8,palanca:.25}],
 mesita:[0,2,{pastillas:2,venda:2,choco:1,linterna:.7,cafe:.5,mechero:.6}],
 estanteria:[0,2,{martillo:1,tablon:1.4,clavos:1.6,sierra:.6,linterna:.7,hacha:.25,botiquin:.4,camiseta:.8,gasolina:.15,cuerda:.25,bidonv:.2}],
 tienda:[1,3,{lata:3,agua:3,refresco:2,patatas:3,choco:2,cafe:1.5,pastillas:.6,venda:.8,pan:1,mechero:.5}],
 caja:[0,2,{choco:2,pastillas:1,linterna:.5,mechero:.8}],
 almacen:[1,3,{tablon:3,martillo:1.4,clavos:2.5,palanca:1.1,sierra:1,hacha:.6,linterna:.6,botiquin:.3,mochila:.4,gasolina:.9,cuerda:.4,bidonv:.5}],
 coche:[0,2,{agua:1.2,choco:1,linterna:.8,palanca:.6,botiquin:.4,refresco:1,mechero:.6,gasolina:.35}],
 zombi:[1,1,{choco:1,pastillas:1,venda:1,agua:.8,patatas:1,cuchillo:.4,linterna:.3,camiseta:1,mechero:.5}],
 comoda:[0,2,{camiseta:2.2,venda:1,pastillas:.8,linterna:.5,mechero:.4,trapos:.6}],
 escritorio:[0,2,{pastillas:1,choco:1,mechero:.6,linterna:.5,clavos:.5,cafe:.5}],
 lavabo:[0,2,{pastillas:2,venda:2,botiquin:.5,trapos:.6}],
 lavadora:[0,1,{camiseta:2,trapos:1.2}],
 frigo:[1,3,{agua:3,refresco:4,cafe:1.2}],
 basura:[0,2,{trapos:1,camiseta:.8,vacia:1.2,patatas:.5,clavos:.5,tablon:.3}],
 bidon:[0,1,{clavos:.6,trapos:.8,mechero:.3,gasolina:.5}]
};
const FN={nevera:'Nevera',cocina:'Encimera',armario:'Armario',mesita:'Mesita',estanteria:'Estantería',tienda:'Estante',caja:'Caja registradora',almacen:'Cajas',cama:'Cama',sofa:'Sofá',coche:'Coche',hoguera:'Hoguera',
 comoda:'Cómoda',escritorio:'Escritorio',mesa:'Mesa',sillon:'Sillón',tv:'Mueble de la tele',lampara:'Lámpara',lavadora:'Lavadora',inodoro:'Inodoro',banera:'Bañera',lavabo:'Lavabo',frigo:'Nevera de bebidas',
 basura:'Contenedor',cubo:'Cubo de basura',bidon:'Bidón',buzon:'Buzón',farola:'Farola',banco:'Banco',
 estufa:'Estufa de leña',pozo:'Pozo',cajon:'Caja de almacén',barril:'Barril de lluvia',catre:'Catre',surtidor:'Surtidor de gasolina'};
// muebles que no se registran (solo decorado o se desmontan)
const NOLOOT=new Set(['cama','sofa','mesa','sillon','tv','lampara','inodoro','banera','buzon','farola','banco','estufa','pozo','barril','catre','surtidor']);
// lo que no se puede desmontar en tablones (metal, loza, coches, fuego)
const NODIS=new Set(['coche','hoguera','inodoro','banera','farola','buzon','basura','cubo','bidon','frigo','lavadora','nevera','estufa','pozo','surtidor']);
LOOT.cubo=[0,1,{trapos:1,vacia:1,patatas:.4,camiseta:.4}];
const FOODG=['lata','patatas','manzana','pan'];
const RECIPES=[
 {n:'Rasgar camiseta',in:{camiseta:1},out:{trapos:3},t:1.5,xp:['auxilios',3],snd:'search'},
 {n:'Venda casera',in:{trapos:2},out:{venda:1},t:2,xp:['auxilios',5],snd:'search'},
 {n:'Botiquín casero',in:{venda:2,pastillas:1},out:{botiquin:1},lvl:['auxilios',3],t:2.5,xp:['auxilios',10],snd:'pickup'},
 {n:'Serrar tronco',in:{tronco:1},tools:['sierra'],out:{tablon:3},t:3.5,xp:['carpinteria',10],snd:'saw',bonus:'carp'},
 {n:'Lanza de madera',in:{tablon:1},tools:['cuchillo'],out:{lanza:1},lvl:['carpinteria',1],t:3,xp:['carpinteria',8],snd:'saw'},
 {n:'Bate con clavos',in:{bate:1,clavos:5},tools:['martillo'],out:{bateclavos:1},lvl:['carpinteria',2],t:3,xp:['carpinteria',12],snd:'hammer'},
 {n:'Trenzar cuerda',in:{trapos:3},out:{cuerda:1},t:2.5,xp:['carpinteria',3],snd:'search'},
 {n:'Hervir agua',in:{aguasucia:1},tools:['olla'],heat:1,out:{agua:1},t:3,xp:['cocina',6],snd:'drink'},
 {n:'Guiso',in:{agua:1,'@comida':2},tools:['olla'],heat:1,out:{guiso:1},lvl:['cocina',1],t:4,xp:['cocina',15],snd:'search'}
];
const SKILLS=[['fuerza','Fuerza','Más daño y más capacidad de carga'],['forma','Forma física','Más aguante, te cansas menos'],['correr','Correr','Corres más rápido'],['sigilo','Sigilo','Menos ruido y te ven más tarde'],['filo','Filo','Cuchillos, lanzas y hachas'],['contundente','Contundente','Bates, palancas, porras, sartenes'],['carpinteria','Carpintería','Barricadas, desmontar y fabricar'],['auxilios','Primeros auxilios','Curas más y más rápido'],['cocina','Cocina','Comida cocinada más nutritiva'],['rebuscar','Rebuscar','Encuentras más cosas']];
const SKN=Object.fromEntries(SKILLS.map(s=>[s[0],s[1]]));
const PROFS=[
 {id:'des',n:'Desempleado',d:'Sin oficio, pero aprende un 30% más rápido.',sk:{},xpm:1.3,kit:[]},
 {id:'car',n:'Carpintero',d:'Barricadas más duras y más tablas al desmontar muebles.',sk:{carpinteria:3},kit:['martillo',['clavos',24],'tablon','tablon']},
 {id:'pol',n:'Policía',d:'Entrenado para reducir con la porra.',sk:{contundente:2,forma:1},kit:['porra','linterna']},
 {id:'coc',n:'Cocinero',d:'Saca más de cada comida y maneja bien el cuchillo.',sk:{cocina:3,filo:1},kit:['cuchillo','olla','lata','mechero']},
 {id:'enf',n:'Enfermera',d:'Cura heridas antes y mejor.',sk:{auxilios:3,sigilo:1},kit:['botiquin','venda','venda','pastillas']},
 {id:'len',n:'Leñador',d:'Fuerte y hábil con el hacha.',sk:{filo:2,fuerza:2},kit:['hacha']},
 {id:'atl',n:'Atleta',d:'Corre más y se cansa menos.',sk:{correr:3,forma:2},kit:['agua','choco']}
];


export {ITEMS,FIST,LOOT,FN,NOLOOT,NODIS,FOODG,RECIPES,SKILLS,SKN,PROFS};
