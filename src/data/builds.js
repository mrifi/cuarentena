// lo que se puede construir con el botón Construir
// tile: casilla de construcción (valla, portón, empalizada) · furn: mueble que se coloca · out: solo al aire libre
import {FENCE,GATE,PALI} from '../core/util.js';

export const BUILDS=[
 {id:'valla',n:'Valla de tablones',in:{tablon:1,clavos:2},tools:['martillo'],tile:FENCE,hp:90,h:1.25,t:2.2,xp:['carpinteria',6],d:'Cerca baja. Frena a los zombis, pero la acaban rompiendo.'},
 {id:'porton',n:'Portón',in:{tablon:3,clavos:4},tools:['martillo'],tile:GATE,hp:110,h:1.3,t:3.5,xp:['carpinteria',10],d:'Puerta para la valla. Se abre y se cierra con la mano. Pon dos juntos para que quepa un coche.'},
 {id:'empalizada',n:'Empalizada',in:{tronco:2,clavos:2},tools:['martillo'],lvl:['carpinteria',2],tile:PALI,hp:240,h:2.1,t:4,xp:['carpinteria',12],d:'Muro alto de troncos. Aguanta mucho más y no deja ver.'},
 {id:'cajon',n:'Caja de almacén',in:{tablon:3,clavos:4},tools:['martillo'],furn:'cajon',h:.8,t:3,xp:['carpinteria',8],d:'Guarda lo que quieras, sin límite de peso.'},
 {id:'barril',n:'Barril de lluvia',in:{tablon:3,clavos:4,trapos:2},tools:['martillo'],furn:'barril',out:1,h:1,t:3.5,xp:['carpinteria',10],d:'Al aire libre. Se llena cuando llueve y da agua limpia.'},
 {id:'catre',n:'Catre',in:{tablon:2,trapos:3},tools:['martillo'],furn:'catre',h:.6,t:3,xp:['carpinteria',6],d:'Una cama sencilla para dormir en el refugio.'},
 {id:'hoguera',n:'Hoguera',in:{tronco:2},tools:['mechero'],furn:'hoguera',out:1,h:.5,t:3,xp:['cocina',4],d:'Luz, calor y fuego para hervir agua y cocinar.'}
];
