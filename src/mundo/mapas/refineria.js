// Campaña 1: Refinería Umbral. Una sola llave.
// La leyenda del mapa y el formato de escaleras y plataformas están en estacion.js.
//
// Recorrido: hangar (suroeste) → atrio, donde ya se ve la llave en lo alto de la isla
// central y la puerta roja al este → sala de bombas (oeste): escalera y rampa hasta la
// galería a 2.5 → puente a la isla → llave. Al tomarla se abren dos trampas del atrio y
// el atajo del almacén; desde la isla se salta abajo, junto a la puerta roja → salida.
// El almacén (noreste, al final de la galería) es opcional: láser y celdas.
//
// Además de lo que lleva cualquier mapa, los de la campaña usan:
//   techo     altura del techo (por defecto, la de CONFIG)
//   base      (escaleras) altura a la que empieza; así se encadenan tramos
//   llaves    { x, z, id }: ver src/entidades/llaves.js
//   puertas   hueco en coordenadas de borde de casilla, entre dos paredes
//               llave: 'roja'    se abre si la llevas · sin nada, se abre al acercarse
//               alTomar: 'roja'  parece pared y se abre sola al recoger esa llave (trampas y atajos)
//   salida    { x, z }: al pisarla acaba el nivel
//   luces     con `y`, a esa altura en vez de pegadas al techo
export default {
  id: 'refineria',
  nombre: 'Refinería Umbral',
  descripcion: 'La llave está a la vista desde el principio. Llegar a ella es otra cosa.',
  anguloInicial: -Math.PI / 2, // mirando hacia +x
  techo: 5,
  colores: { pared: 0xffe2c4, piso: 0xffe8d0 },

  mapa: [
    '################################################',
    '################################################',
    '################################################',
    '################################################',
    '####################################...........W',
    '####################################.........c.W',
    '####################################.......d...W',
    '####################################...........#',
    '####################################.....#.....W',
    '####################################.....#.....W',
    'W...........########################.........p.W',
    'W........h..########################....b......W',
    'W.b.........########################...........W',
    'W...............................H............p.W',
    '#.c................m....a.....m................#',
    'W.......b...##....................##...........W',
    'W...........##....................##...........W',
    'WA..........##.a..................##........L..W',
    'W......P....##.................................W',
    'W...........##..........X......................W',
    'W...........##....P..d.......P....##############',
    '#......P....##....................#............#',
    'W...........##....................#..h.......m.W',
    'W...........##.................................W',
    'W.......d......................................W',
    'W........................................d.....W',
    'W.........h.##....................#..........m.W',
    'W...........##....P..........P....#..c.........W',
    '##############.................d..#....b.......#',
    '##############....................#............W',
    '##############....................#.p..........W',
    'W...................c......b....h.#.........b..W',
    'W.h......c........................#............W',
    'W...........##....................#............W',
    'W.....P.....#####...########...####............W',
    '#...........#####...########...####.g........g.#',
    'W...S....E..#####b.b########b.b####............W',
    'W...........#######################...H........W',
    'W...........#######################............W',
    '#WWWWWW#WWWW########################WWWWWW#WWWWW',
  ],

  escaleras: [
    // Bombas: del suelo al rellano, y rampa del rellano a la altura de la galería
    { x: 2, z: 21, dir: '-z', ancho: 3, largo: 4, alto: 1.25, pasos: 6 },
    { x: 4.5, z: 10, dir: '+x', ancho: 3, largo: 4, base: 1.25, alto: 2.5, tipo: 'rampa' },
    // Almacén: de la galería al suelo
    { x: 44.5, z: 15, dir: '-x', ancho: 2, largo: 6, alto: 2.5, pasos: 12 },
    // Sala final: gradas hacia la salida
    { x: 42, z: 30, dir: '+z', ancho: 3, largo: 2.5, alto: 1.25, pasos: 6 },
  ],

  puentes: [
    // De la galería a la isla de la llave (por debajo se pasa)
    { x0: 23, x1: 25, z0: 15.5, z1: 21.5, alto: 2.5 },
  ],

  plataformas: [
    // Bombas: rellano a media altura y zona alta
    { x0: 0.5, x1: 4.5, z0: 9.5, z1: 17, alto: 1.25 },
    { x0: 8.5, x1: 11.5, z0: 9.5, z1: 14.5, alto: 2.5 },
    // Paso alto y galería norte del atrio, hasta el balcón del almacén
    { x0: 11.5, x1: 13.5, z0: 12.5, z1: 14.5, alto: 2.5 },
    { x0: 13.5, x1: 33.5, z0: 12.5, z1: 15.5, alto: 2.5 },
    { x0: 33.5, x1: 38.5, z0: 11.5, z1: 15.5, alto: 2.5 },
    // Isla de la llave, con su pedestal
    { x0: 21.5, x1: 26.5, z0: 21.5, z1: 26.5, alto: 2.5 },
    { x0: 23.7, x1: 24.3, z0: 23.7, z1: 24.3, alto: 2.95 },
    // Atrio: cajas para cubrirse
    { x0: 15.5, x1: 17.5, z0: 22.5, z1: 23.5, alto: 0.75 },
    { x0: 30.5, x1: 31.5, z0: 23.5, z1: 25.5, alto: 0.75 },
    // Almacén: estanterías
    { x0: 38.5, x1: 40.5, z0: 3.5, z1: 5.5, alto: 0.8 },
    { x0: 44.5, x1: 46.5, z0: 3.5, z1: 5.5, alto: 0.8 },
    // Sala final: terraza de los legionarios (se sube por las cajas) y estrado de la salida
    { x0: 43.5, x1: 46.5, z0: 20.5, z1: 27.5, alto: 1.5 },
    { x0: 42.5, x1: 43.5, z0: 26.5, z1: 27.5, alto: 0.75 },
    { x0: 34.5, x1: 46.5, z0: 32.5, z1: 38.5, alto: 1.25 },
  ],

  llaves: [{ x: 24, z: 24, id: 'roja' }],
  puertas: [
    { x0: 12.5, x1: 13.5, z0: 30.5, z1: 32.5 },                     // hangar → atrio
    { x0: 11.5, x1: 12.5, z0: 23.5, z1: 25.5 },                     // atrio → bombas
    { x0: 33.5, x1: 34.5, z0: 22.5, z1: 25.5, llave: 'roja' },      // atrio → sala final
    { x0: 16.5, x1: 19.5, z0: 33.5, z1: 34.5, alTomar: 'roja' },    // trampas del atrio
    { x0: 27.5, x1: 30.5, z0: 33.5, z1: 34.5, alTomar: 'roja' },
    { x0: 33.5, x1: 34.5, z0: 17.5, z1: 19.5, alTomar: 'roja' },    // atajo al almacén
  ],
  salida: { x: 41, z: 37 },

  luces: [
    { x: 6, y: 3.4, z: 35, color: 0x9fd8ff, intensidad: 17, alcance: 14 },
    { x: 24, y: 3.4, z: 24, color: 0xff6040, intensidad: 31, alcance: 14 },  // isla de la llave
    { x: 18, y: 3.4, z: 17, color: 0xffd0a0, intensidad: 20, alcance: 18 },
    { x: 30, y: 3.4, z: 17, color: 0xffd0a0, intensidad: 20, alcance: 18 },
    { x: 18, y: 3.4, z: 31, color: 0xffd0a0, intensidad: 20, alcance: 18 },
    { x: 31, y: 3.4, z: 31, color: 0xffd0a0, intensidad: 20, alcance: 18 },
    { x: 6, y: 3.4, z: 23, color: 0x40ffd0, intensidad: 20, alcance: 18 },
    { x: 5, y: 3.4, z: 13, color: 0x40ffd0, intensidad: 20, alcance: 18 },
    { x: 40, y: 3.4, z: 10, color: 0x7fa8ff, intensidad: 24, alcance: 18 },
    { x: 40, y: 3.4, z: 25, color: 0xff7050, intensidad: 24, alcance: 18 },
    { x: 41, y: 3.4, z: 36, color: 0x50ffa0, intensidad: 24, alcance: 16 },
  ],
};
