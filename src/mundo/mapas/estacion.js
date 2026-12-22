// Nivel 1: Estación orbital "Kepler-7".
//
// Leyenda del mapa (cada carácter = 1 casilla de 1x1):
//   #  pared de casco          P  pared con consola luminosa
//   W  ventana al espacio (ponlas solo en el borde exterior)
//   .  piso                    S  inicio del jugador
//   d  Centinela (dron)        b  Bruto (alienígena cuerpo a cuerpo)
//
// Coordenadas: x = columna, z = fila. La casilla (x, z) está centrada en (x, z).
//
// Zonas: hangar (oeste) → reactor con escalera y pasarela (norte) → puente de
// mando (noreste) → almacén (este) → sala central → cubierta de observación
// (sur) → camarotes (suroeste).
export default {
  nombre: 'Estación Kepler-7',
  anguloInicial: -Math.PI / 2, // mirando hacia +x

  mapa: [
    '####################################WWWWWWWW####',
    '#..........######..............##..............#',
    '#..........######.d..........b.##..............#',
    'W..P....P..######..............##..............W',
    'W..........######..............##.....b........W',
    'W.S................b...........................W',
    'W....................................P....P....W',
    'W..........######..............................W',
    'W..P....P..######........PPP...##..............W',
    '#..........######........PPP...##...........d..#',
    '#..........######........PPPd..##..d...........#',
    '####..###########..............##..............#',
    '####..################...#################..####',
    '####..################...#################..####',
    '#..........#........................##.........#',
    '#..........#.....................d..##.......b.#',
    '#..........#...#....#......#....#...##..##.....#',
    '#........................b..............##.....#',
    '#..............................................#',
    '#..........#...#....#......#....#...##.........#',
    '###.####.###.b......................##......##.#',
    '#....#.....#........................##......##.#',
    '#....#.....####..#############..######.........#',
    '#..d.#.....####..#############..######......b..#',
    '#....#.....####..#############..######..##.....#',
    '##.#####.###......P.....P........P...#..##.....#',
    '#..........#.........................#.........#',
    '#.........................d.................##.#',
    '#.......b...........d.......................##.#',
    '#..........#.....................b...#..d......#',
    '#..........#.........................#.........#',
    '##############WWWWWWWWWWWWWWWWWWWWW#############',
  ],

  // Escaleras/rampas (mismo sistema que tenías):
  //   x, z     casilla donde empieza (el pie de la escalera)
  //   dir      hacia dónde sube: '+x' | '-x' | '+z' | '-z'
  //   ancho    casillas de ancho (se extiende hacia la derecha de `dir`)
  //   largo    casillas que ocupa la subida
  //   alto     altura final
  //   pasos    número de escalones (ignorado si tipo = 'rampa')
  //   descanso largo de la plataforma de arriba
  // Las casillas que ocupan deben ser piso ('.') en el mapa.
  escaleras: [
    // Reactor: sube hacia el norte hasta una plataforma
    { x: 19, z: 10, dir: '-z', ancho: 2, largo: 4, alto: 1.25, pasos: 6, descanso: 3 },
    // Reactor: baja de la pasarela hacia el este
    { x: 29, z: 5, dir: '-x', ancho: 2, largo: 4, alto: 1.25, pasos: 6, descanso: 1 },
  ],

  // Puentes/pasarelas: se puede caminar encima o pasar por debajo.
  puentes: [
    { x0: 20.5, x1: 24.5, z0: 3.5, z1: 5.5, alto: 1.25 },
  ],

  // Luces puntuales (cuestan rendimiento: usa pocas, ~12 máx.)
  luces: [
    { x: 6, z: 5.5, color: 0x9fd8ff, intensidad: 5 },  // hangar
    { x: 14, z: 5.5, color: 0xffffff, intensidad: 3 }, // pasillo
    { x: 22, z: 9, color: 0x40ffd0, intensidad: 6 },   // reactor
    { x: 26, z: 2, color: 0x40ffd0, intensidad: 4 },
    { x: 39, z: 4, color: 0x7fa8ff, intensidad: 5 },   // puente de mando
    { x: 41, z: 9, color: 0x7fa8ff, intensidad: 4 },
    { x: 18, z: 17.5, color: 0xffffff, intensidad: 4 }, // sala central
    { x: 30, z: 17.5, color: 0xffffff, intensidad: 4 },
    { x: 6, z: 16, color: 0xffc890, intensidad: 4 },   // camarotes
    { x: 5, z: 28, color: 0xffc890, intensidad: 3 },
    { x: 42, z: 21, color: 0xffa040, intensidad: 5 },  // almacén
    { x: 24, z: 27.5, color: 0xb090ff, intensidad: 5 }, // observación
  ],
};
