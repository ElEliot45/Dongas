// Campaña 2: Ciudadela Vértigo. Dos llaves (azul → roja) y cuatro alturas.
// La leyenda está en estacion.js; llaves, puertas y salida, en refineria.js.
//
// Recorrido: patio con una torre en espiral. Arriba, a 3.75, un puente lleva a la puerta
// roja: la salida se ve casi desde el principio. Este: la fundición, con rampa y pasarela
// hasta la llave azul; su balcón deja caer otra vez al patio. Suroeste: la puerta azul da
// al archivo, que sube en tres tramos hasta la llave roja. Al tomarla se abre un atajo por
// lo alto, de vuelta a la puerta roja → santuario y salida.
export default {
  id: 'ciudadela',
  nombre: 'Ciudadela Vértigo',
  descripcion: 'Dos llaves, una torre y mucho hueco por el que caerse.',
  anguloInicial: 0, // mirando hacia -z
  techo: 6.5,
  colores: { pared: 0xd8d0ff, piso: 0xe0dcff },

  mapa: [
    '################WWWWW#WWWWWW#WWWWW######################',
    '################..................######################',
    '################..................######################',
    '################..................######################',
    '################.............k....######################',
    '################g................g######################',
    '################...b..........b...######################',
    '################..................######################',
    '################..................######################',
    '################....P........P....######################',
    '################..................######################',
    '################........b.........######################',
    '################..h..d......d..h..######################',
    '################..................######################',
    '################..................######################',
    '################..................######################',
    '######b.b#######..................######################',
    '######...#######..................######################',
    '######...#######...............m..######################',
    'W.............##.k....c..H.A....p.######################',
    'W.H.........k.##........m.........######################',
    '#.............##########..##############################',
    'W.g...........##........................################',
    'W................c......................################',
    'W....................................h..################',
    'W.............##....d...................################',
    'W...p.........##........................################',
    'W.............##........................################',
    '#...........a.##...P................P........m.........#',
    'W..........m..##..............................A......H.W',
    'W.............##........A......m........##.............W',
    'W.............##.....................b..##..b..........W',
    'W.b........p..##........................##.............W',
    'W.............##.X......g.m.R...........##...........L.W',
    'W....h........##........................##...d.........W',
    '#.............##...........k............##...........m.#',
    'W.............##......................a.##.............W',
    'W......P......##........................##.............W',
    'W.........d...##..............................P...P....W',
    'W.............##.......................................W',
    'W.....d...........................d.....##.............W',
    'W..................P................P...##.............W',
    '#.......................................##..p.......d..#',
    'W.............##....b...................##.............W',
    'W...b.........##.H................c.....##......b......W',
    'W.c......a..h.##........................##.h.........c.W',
    'W.............###...#######..#############.............W',
    '#################...#######..#################...#######',
    '#################b.b#######..#################...#######',
    '######################............############b.b#######',
    '######################.h........a.######################',
    '######################............######################',
    '######################............######################',
    '######################............######################',
    '######################......S.....######################',
    '######################..E......c..######################',
    '######################............######################',
    '######################WWWWWW#WWWWW######################',
  ],

  escaleras: [
    // Torre del patio: tres tramos en espiral
    { x: 25.5, z: 36, dir: '+x', ancho: 2, largo: 4, alto: 1.25, pasos: 6 },
    { x: 30, z: 35.5, dir: '-z', ancho: 2, largo: 4, base: 1.25, alto: 2.5, pasos: 6 },
    { x: 29.5, z: 31, dir: '-x', ancho: 2, largo: 4, base: 2.5, alto: 3.75, pasos: 6 },
    // Fundición: rampa junto a las ventanas y escalera a la pasarela de la llave
    { x: 52, z: 44.5, dir: '-z', ancho: 3, largo: 7, alto: 2, tipo: 'rampa' },
    { x: 51.5, z: 29, dir: '-x', ancho: 2, largo: 4, base: 2, alto: 3, pasos: 5 },
    // Archivo: escalera, rampa y escalera hasta la sala alta
    { x: 1, z: 42.5, dir: '-z', ancho: 3, largo: 6, alto: 1.5, pasos: 8 },
    { x: 3.5, z: 31, dir: '+x', ancho: 3, largo: 5, base: 1.5, alto: 2.75, tipo: 'rampa' },
    { x: 11, z: 27.5, dir: '-z', ancho: 3, largo: 3, base: 2.75, alto: 3.75, pasos: 5 },
    // Santuario: dos escaleras que bajan de la terraza y gradas a la salida
    { x: 18, z: 11.5, dir: '+z', ancho: 3, largo: 6, alto: 3.75, pasos: 16 },
    { x: 33, z: 11.5, dir: '+z', ancho: 3, largo: 6, alto: 3.75, pasos: 16 },
    { x: 24, z: 6.5, dir: '-z', ancho: 2, largo: 1.5, alto: 1, pasos: 4 },
  ],

  puentes: [
    { x0: 23.5, x1: 25.5, z0: 21.5, z1: 29.5, alto: 3.75 }, // torre → puerta roja
    { x0: 15.5, x1: 23.5, z0: 22.5, z1: 24.5, alto: 3.75 }, // atajo del archivo → puerta roja
  ],

  plataformas: [
    // Torre: rellanos de las esquinas y cima
    { x0: 29.5, x1: 31.5, z0: 35.5, z1: 37.5, alto: 1.25 },
    { x0: 29.5, x1: 31.5, z0: 29.5, z1: 31.5, alto: 2.5 },
    { x0: 23.5, x1: 25.5, z0: 29.5, z1: 35.5, alto: 3.75 },
    { x0: 25.5, x1: 29.5, z0: 31.5, z1: 35.5, alto: 3.75 },
    // Patio: cajas para cubrirse
    { x0: 20.5, x1: 22.5, z0: 38.5, z1: 39.5, alto: 0.75 },
    { x0: 34.5, x1: 35.5, z0: 33.5, z1: 35.5, alto: 0.75 },
    // Fundición: terraza este, pasarela de la llave y balcón al patio
    { x0: 51.5, x1: 54.5, z0: 27.5, z1: 37.5, alto: 2 },
    { x0: 41.5, x1: 47.5, z0: 27.5, z1: 30.5, alto: 3 },
    { x0: 39.5, x1: 41.5, z0: 27.5, z1: 29.5, alto: 3 },
    // Archivo: rellanos y sala alta
    { x0: 0.5, x1: 3.5, z0: 30.5, z1: 36.5, alto: 1.5 },
    { x0: 8.5, x1: 13.5, z0: 27.5, z1: 33.5, alto: 2.75 },
    { x0: 0.5, x1: 13.5, z0: 18.5, z1: 24.5, alto: 3.75 },
    { x0: 13.5, x1: 15.5, z0: 22.5, z1: 24.5, alto: 3.75 },
    { x0: 5.5, x1: 8.5, z0: 15.5, z1: 18.5, alto: 3.75 }, // trampa
    // Santuario: umbral, terraza de entrada, estrado de la salida y puestos de los trasgos
    { x0: 23.5, x1: 25.5, z0: 20.5, z1: 21.5, alto: 3.75 },
    { x0: 15.5, x1: 33.5, z0: 17.5, z1: 20.5, alto: 3.75 },
    { x0: 20.5, x1: 28.5, z0: 0.5, z1: 5, alto: 1 },
    { x0: 15.5, x1: 17.5, z0: 3.5, z1: 8.5, alto: 2 },
    { x0: 17.5, x1: 18.5, z0: 7.5, z1: 8.5, alto: 0.7 },
    { x0: 17.5, x1: 18.5, z0: 6.5, z1: 7.5, alto: 1.4 },
    { x0: 31.5, x1: 33.5, z0: 3.5, z1: 8.5, alto: 2 },
    { x0: 30.5, x1: 31.5, z0: 7.5, z1: 8.5, alto: 0.7 },
    { x0: 30.5, x1: 31.5, z0: 6.5, z1: 7.5, alto: 1.4 },
  ],

  llaves: [{ x: 43, z: 29, id: 'azul' }, { x: 3, z: 21, id: 'roja' }],
  puertas: [
    { x0: 26.5, x1: 28.5, z0: 46.5, z1: 47.5 },                     // inicio → patio
    { x0: 40.5, x1: 41.5, z0: 37.5, z1: 39.5 },                     // patio → fundición
    { x0: 14.5, x1: 15.5, z0: 39.5, z1: 42.5, llave: 'azul' },      // patio → archivo
    { x0: 23.5, x1: 25.5, z0: 20.5, z1: 21.5, llave: 'roja' },      // puente → santuario
    { x0: 45.5, x1: 48.5, z0: 46.5, z1: 47.5, alTomar: 'azul' },    // trampa de la fundición
    { x0: 16.5, x1: 19.5, z0: 45.5, z1: 46.5, alTomar: 'azul' },    // trampa del patio
    { x0: 5.5, x1: 8.5, z0: 17.5, z1: 18.5, alTomar: 'roja' },      // trampa del archivo
    { x0: 13.5, x1: 14.5, z0: 22.5, z1: 24.5, alTomar: 'roja' },    // atajo por lo alto
  ],
  salida: { x: 25, z: 2 },

  luces: [
    { x: 28, y: 4.6, z: 53, color: 0xffffff, intensidad: 24, alcance: 18 },
    { x: 27, y: 4.6, z: 33, color: 0xb090ff, intensidad: 41, alcance: 20 },  // torre
    { x: 20, y: 4.6, z: 41, color: 0x9fd8ff, intensidad: 27, alcance: 20 },
    { x: 36, y: 4.6, z: 41, color: 0x9fd8ff, intensidad: 27, alcance: 20 },
    { x: 24, y: 4.6, z: 24, color: 0xff5040, intensidad: 31, alcance: 16 },  // puerta roja
    { x: 47, y: 4.6, z: 41, color: 0xff9040, intensidad: 34, alcance: 20 },  // fundición
    { x: 45, y: 4.6, z: 30, color: 0x4a90ff, intensidad: 31, alcance: 16 },  // llave azul
    { x: 7, y: 4.6, z: 41, color: 0x40ffd0, intensidad: 31, alcance: 20 },   // archivo
    { x: 8, y: 4.6, z: 31, color: 0x40ffd0, intensidad: 24, alcance: 18 },
    { x: 5, y: 4.6, z: 21, color: 0xff5040, intensidad: 24, alcance: 16 },   // llave roja
    { x: 24, y: 4.6, z: 14, color: 0xff70c0, intensidad: 34, alcance: 20 },  // santuario
    { x: 25, y: 4.6, z: 4, color: 0x50ffa0, intensidad: 31, alcance: 18 },   // salida
  ],
};
