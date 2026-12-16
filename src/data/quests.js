// Misiones guiadas: una cadena principal (de los básicos al refugio) y retos sueltos.
// goal(c) devuelve [hecho, total]; tgt(c) devuelve la casilla [x,y] a marcar o null.
// c es el contexto que pasa el juego: {P, S, st, count, has, food, drinks, ref, tree, enclosed, fences, stored, inPlot}

const n=(v,of)=>[Math.min(v,of),of];
const b=v=>[v?1:0,1];

export const QUESTS=[
 {id:'mover',t:'Muévete',d:'Arrastra el pulgar en la mitad derecha de la pantalla (PC: WASD). Sal a echar un vistazo.',
  goal:c=>n(Math.floor(c.st.moved),10)},
 {id:'buscar',t:'Rebusca en la casa',d:'Acércate a armarios, neveras o encimeras y pulsa la mano (PC: E). Mira en 4 muebles.',
  goal:c=>n(c.st.searched,4),rw:{xp:[['rebuscar',15]]}},
 {id:'arma',t:'Ármate',d:'Toca la casilla «Arma» de abajo o equípate algo desde la Mochila. Si no tienes, busca en armarios, cocinas y estanterías.',
  goal:c=>b(c.P.wep),rw:{it:[['venda',1]]}},
 {id:'puerta',t:'Cierra al entrar',d:'Si dejas la puerta abierta, los zombis entran detrás de ti. Pulsa la mano junto a una puerta abierta para cerrarla.',
  goal:c=>n(c.st.closed,1)},
 {id:'zombi',t:'Tu primer zombi',d:'Mantén el botón rojo para golpear. Mientras lo mantienes encaras al zombi y retrocedes sin darle la espalda (PC: mantén clic derecho y golpea con el izquierdo). Si te agobian, Empuja (PC: F): si el zombi cae, vuelve a empujar para pisarle la cabeza. Su contorno amarillo te dice a quién vas a dar.',
  goal:c=>n(c.P.kills,1),rw:{it:[['venda',2]],xp:[['fuerza',10]]}},
 {id:'provisiones',t:'Provisiones',d:'Llena la mochila para el viaje: 3 comidas y 2 bebidas. Mira en neveras, cocinas y tiendas.',
  goal:c=>n(Math.min(c.food,3)+Math.min(c.drinks,2),5),rw:{it:[['choco',2]]}},
 {id:'refugio',t:'Rumbo al refugio',d:'Al este de la ciudad sale un camino de tierra hacia el bosque. Allí hay una cabaña con terreno para hacerte fuerte. Sigue la marca amarilla. Un coche te ahorra el paseo y en el maletero cabe mucho (pulsa la mano junto a un coche; en el móvil, joystick izquierdo para girar y pedales a la derecha). Si no tiene gasolina, en las gasolineras puedes llenar un bidón vacío.',
  goal:c=>b(c.inPlot),tgt:c=>[c.ref.cx,c.ref.cy],rw:{xp:[['forma',20]]}},
 {id:'cobertizo',t:'Revisa el cobertizo',d:'Junto a la cabaña hay un cobertizo con herramientas. Busca en la estantería y en las cajas.',
  goal:c=>b(c.st.shed),tgt:c=>c.ref.shed},
 {id:'lena',t:'Leña',d:'Lleva el hacha encima (no hace falta empuñarla), acércate a un árbol y pulsa «Talar». Cada árbol da dos troncos. Tala 3.',
  goal:c=>n(c.st.chop,3),tgt:c=>c.tree(),rw:{xp:[['fuerza',15]]}},
 {id:'tablones',t:'Tablones',d:'Abre la Mochila › Fabricar › «Serrar tronco» (necesitas la sierra). Cada tronco da 3 tablones. Sierra 2.',
  goal:c=>n(c.st.sawn,2),rw:{it:[['clavos',10]]}},
 {id:'vallas',t:'Primeras vallas',d:'Pulsa «Construir» (el martillo) › Valla de tablones. Aparece una silueta delante de ti: verde se puede, roja no. Ponla sobre la cuerda amarilla que marca la parcela y pulsa «Colocar». Construye 4 tramos.',
  goal:c=>n(c.st.built.valla||0,4),tgt:c=>c.ref.edge,rw:{xp:[['carpinteria',15]]}},
 {id:'porton',t:'Una entrada',d:'Construye un Portón en la línea de la valla para poder entrar y salir. Se abre y se cierra con la mano.',
  goal:c=>n(c.st.built.porton||0,1),tgt:c=>c.ref.gate},
 {id:'cuerda',t:'Cuerda',d:'Mochila › Fabricar: «Rasgar camiseta» te da trapos y «Trenzar cuerda» usa 3 trapos. En el armario de la cabaña hay camisetas.',
  goal:c=>b(c.has('cuerda')||c.S.ref.well),tgt:c=>c.ref.cabin},
 {id:'pozo',t:'Agua propia',d:'Acércate al pozo y pulsa «Reparar pozo» (2 tablones, 4 clavos, la cuerda y el martillo). Después podrás llenar botellas. Ese agua hay que hervirla.',
  goal:c=>b(c.S.ref.well),tgt:c=>c.ref.wellP,rw:{it:[['vacia',2]],xp:[['carpinteria',15]]}},
 {id:'hoguera',t:'Fuego',d:'Construir › Hoguera (2 troncos y un mechero) dentro de la parcela. Con fuego cerca y una olla puedes hervir agua: Mochila › Fabricar › «Hervir agua». La estufa de la cabaña también sirve.',
  goal:c=>b(c.st.fireRef),tgt:c=>[c.ref.cx,c.ref.cy],rw:{it:[['lata',2]],xp:[['cocina',10]]}},
 {id:'almacen',t:'Despensa',d:'Construye una Caja de almacén (en la cabaña, por ejemplo) y guarda dentro 5 cosas. Lo que guardes ahí no pesa en la mochila.',
  goal:c=>n(c.stored,5),tgt:c=>c.ref.cabin},
 {id:'barril',t:'Agua de lluvia',d:'Construye un Barril de lluvia al aire libre dentro de la parcela. Cuando llueve se llena y da agua limpia, sin hervir.',
  goal:c=>n(c.st.built.barril||0,1),rw:{xp:[['carpinteria',10]]}},
 {id:'cerca',t:'Cierra el perímetro',d:'Rodea la cabaña con vallas, empalizada y portones cerrados para que no haya ningún hueco. La cuerda amarilla es una guía: puedes apoyarte en las paredes de la cabaña y del cobertizo. Con Carpintería 2 desbloqueas la empalizada, que aguanta el triple.',
  goal:c=>c.enclosed()?[1,1]:[0,1],tgt:c=>c.ref.edge,rw:{it:[['clavos',20],['botiquin',1]],xp:[['carpinteria',30]]}},
 {id:'dormir',t:'Duerme en casa',d:'La cama está arriba: en la cabaña, camina hacia la escalera del fondo para subir (o pulsa «Subir»). También vale un catre que construyas dentro de la parcela. Para dormir necesitas sueño (energía baja) y no tener zombis cerca. Ojo: los zombis también suben escaleras.',
  goal:c=>b(c.st.sleptRef),tgt:c=>c.ref.stair||c.ref.cabin},
 {id:'aguanta',t:'Aguanta',d:'Pasa 3 noches dentro de tu refugio. Sal de día a buscar comida, clavos y gasolina, y vuelve antes de que oscurezca.',
  goal:c=>n(c.st.nightsRef,3),rw:{it:[['botiquin',1]],xp:[['forma',30]]}}
];

export const CHALLENGES=[
 {id:'conducir',t:'Conduce 200 metros',goal:c=>n(Math.floor(c.st.drove),200)},
 {id:'atropello',t:'Atropella a un zombi',goal:c=>n(c.st.roadkill,1)},
 {id:'repostar',t:'Llena un depósito con un bidón',goal:c=>n(c.st.refuel,1)},
 {id:'atrancar',t:'Atranca una puerta o ventana',goal:c=>n(c.st.barred,1)},
 {id:'empujon',t:'Tira al suelo a un zombi de un empujón',goal:c=>n(c.st.shoveKd,1)},
 {id:'ventana',t:'Cuélate por una ventana rota',goal:c=>n(c.st.vault||0,1)},
 {id:'guiso',t:'Cocina un guiso',goal:c=>n(c.st.crafted['Guiso']||0,1)},
 {id:'sigilo',t:'Sube Sigilo a nivel 2',goal:c=>n(c.P.sk.sigilo.l,2)},
 {id:'cazador',t:'Abate 25 zombis',goal:c=>n(c.P.kills,25)},
 {id:'semana',t:'Sobrevive 7 días',goal:c=>n(c.day-1,7)}
];
