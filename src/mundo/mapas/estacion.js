// Nivel 1: Estación orbital "Kepler-7".
//
// Leyenda del mapa (cada carácter = 1 casilla de 1x1):
//   #  pared de casco          P  pared con consola luminosa
//   W  ventana al espacio (ponlas solo en el borde exterior)
//   .  piso                    S  inicio del jugador
//   d  Centinela (dron)        b  Bruto (alienígena cuerpo a cuerpo)
//   m  Legionario (rifle)      g  Trasgo (lanzacohetes)  ← ponlos en lo alto
//   Armas:    E escopeta   L láser   R lanzacohetes   X hoja gemela
//   Munición: c cartuchos  p celdas  k cohetes
//   Curas:    h salud +10  H salud +25  a escudo +10  A escudo +25
//
// Coordenadas: x = columna, z = fila. La casilla (x, z) está centrada en (x, z).
//
// Zonas: hangar (oeste) → reactor con escalera y pasarela (norte) → puente de
// mando (noreste) → almacén (este) → sala central → cubierta de observación
// (sur) → camarotes (suroeste).
export default {
  id: 'estacion',
  nombre: 'Estación Kepler-7',
  descripcion: 'La estación completa: varias zonas, pasarelas y balcones.',
  anguloInicial: -Math.PI / 2, // mirando hacia +x

  mapa: [
    '####################################WWWWWWWW####',
    '#.........c######..............##..............#',
    '#..........######.d..........b.##..p....m...L..#',
    'W..P..a.P..######..............##..............W',
    'W..........######..............##.....b........W',
    'W.S..........c.....g.......................A...W',
    'W.......h......h.....................P....P....W',
    'W..........######..............................W',
    'W..P....P..######........PPP...##..............W',
    '#....E.....######.....b..PPP...##...h.......d..#',
    '#..........######.....a..PPPd..##..d...........#',
    '####..###########..............##..............#',
    '####..################...#################..####',
    '####..################...#################..####',
    '#..........#..m.....................##.........#',
    '#..........#.....................d..##.k.H...b.#',
    '#..h.......#...#....#......#....#...##..##.....#',
    '#.....................H..b..............##.....#',
    '#........a...h.................................#',
    '#..........#...#....#......#....#a..##.........#',
    '###.####.###.b................c.....##......##.#',
    '#....#.....#........................##......##.#',
    '#....#.....####..#############..######.........#',
    '#..d.#.....####..#############..######......b..#',
    '#....#.....####..#############..######..##.....#',
    '##.#####.###......P.....P........P...#..##.....#',
    '#....H.....#k........................#...a.....#',
    '#.........................d.................##.#',
    '#.X.....b.......h...d.........A.............##.#',
    '#..........#............p........b...#..d.....R#',
    '#........g.#............m............#.....g...#',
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
    // Sala central: sube al balcón del muro norte
    { x: 21, z: 14, dir: '-x', ancho: 1, largo: 2.5, alto: 1.5, pasos: 6 },
    // Puente de mando: escalones a la cubierta frente a los ventanales
    { x: 41, z: 5, dir: '-z', ancho: 3, largo: 1.5, alto: 1, pasos: 4 },
    // Observación: escalones a la galería junto a las ventanas (uno en cada punta)
    { x: 12, z: 30, dir: '+x', ancho: 1, largo: 1.5, alto: 1, pasos: 4 },
    { x: 36, z: 30, dir: '-x', ancho: 1, largo: 1.5, alto: 1, pasos: 4 },
  ],

  // Puentes/pasarelas: se puede caminar encima o pasar por debajo.
  puentes: [
    { x0: 20.5, x1: 24.5, z0: 3.5, z1: 5.5, alto: 1.25 },
  ],

  // Plataformas: bloques macizos desde el suelo (en coordenadas de borde de casilla,
  // como los puentes). El salto sube 0.7 + un escalón (0.25): con una diferencia
  // de 0.95 o menos se puede subir saltando; con más, hace falta una escalera.
  plataformas: [
    // Hangar: cajas para practicar el salto (cartuchos arriba)
    { x0: 8.5, x1: 10.5, z0: 0.5, z1: 2.5, alto: 0.75 },
    { x0: 9.5, x1: 10.5, z0: 0.5, z1: 1.5, alto: 1.5 },
    // Sala central: balcón del muro norte (escalera al este)
    { x0: 11.5, x1: 18.5, z0: 13.5, z1: 14.5, alto: 1.5 },
    // Puente de mando: cubierta frente a los ventanales
    { x0: 38.5, x1: 46.5, z0: 0.5, z1: 3.5, alto: 1 },
    // Observación: galería junto a las ventanas
    { x0: 13.5, x1: 34.5, z0: 29.5, z1: 30.5, alto: 1 },
    // Almacén: pila de cajas en escalera; arriba vigila un trasgo
    { x0: 38.5, x1: 40.5, z0: 28.5, z1: 30.5, alto: 0.75 },
    { x0: 40.5, x1: 41.5, z0: 28.5, z1: 30.5, alto: 1.5 },
    { x0: 41.5, x1: 43.5, z0: 28.5, z1: 30.5, alto: 2.25 },
    // Camarotes: litera alta (se sube por la baja)
    { x0: 6.5, x1: 7.5, z0: 29.5, z1: 30.5, alto: 0.6 },
    { x0: 7.5, x1: 10.5, z0: 29.5, z1: 30.5, alto: 1.25 },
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
