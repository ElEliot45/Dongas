// Túneles de desecho. Inspirado en la idea de MAP05 (Doom II): salas en hilera unidas por puertas y una red de túneles en cruz.
// La leyenda del mapa y el formato de escaleras y plataformas están en estacion.js.
export default {
  id: 'tuneles',
  nombre: 'Túneles de desecho',
  descripcion: 'Salas apiladas y un cruce de túneles donde es fácil perderse.',
  anguloInicial: -Math.PI / 2, // mirando hacia +x
  // tinte de las texturas (se multiplica por su color)
  colores: { pared: 0xd8ffc8, piso: 0xe4f8d0 },

  mapa: [
    '##################################WWWWWWWW######',
    '#...............################............####',
    'W.............................##.m...c....p.####',
    'W.S..#....#.............h...................####',
    'W............d................##...P....P...####',
    '#...............##.X############............####',
    '###..#######..####..############......d.H...####',
    '#...............##............##............####',
    'W............h..##..c..d....................####',
    'W.....PPPP....E.##............##...#....#...####',
    'W.........b.....############..##............####',
    '#...............############..##g...........####',
    '#######..###################.a##............####',
    '#...............#.........##..############..####',
    '#.................................########..####',
    '#.......b...............b.........########.A####',
    '#c.H..........a.......h...........########..####',
    '#...............#.........#######..............#',
    '#######..##############..########.d...........p#',
    '#######..##############..########..####..####..W',
    '####.........##########..########..####..####..W',
    '###...........#########..########..####..####..W',
    '##.........ab..########..########..####..####..W',
    'W#.............#######....#######..####..####..W',
    'W#.............######......######k.....b.....d.W',
    'W#....#PPP#....######......######..............W',
    'W#....#####....######.d....######..####..####..W',
    'W#....#####....######...L..######..####..####.aW',
    'W#.............######......######.h####..####..W',
    'W#....A............................####..####..W',
    'W#..b...................................b....R.#',
    '##...........c.######....H.######..............#',
    '###.....m.....#######.gp...#####################',
    '####.........#########....######################',
    '################################################',
    '################################################',
  ],

  escaleras: [
    { x: 36, z: 2, dir: '-x', ancho: 2, largo: 1.5, alto: 1, pasos: 4 },
    { x: 36, z: 12, dir: '-x', ancho: 2, largo: 1.5, alto: 1, pasos: 4 },
  ],

  plataformas: [
    // Depósito: puesto de tiro noroeste
    { x0: 31.5, x1: 34.5, z0: 0.5, z1: 2.5, alto: 1 },
    // Depósito: puesto de tiro suroeste
    { x0: 31.5, x1: 34.5, z0: 10.5, z1: 12.5, alto: 1 },
    // Sala del láser: caja en la esquina
    { x0: 20.5, x1: 22.5, z0: 31.5, z1: 33.5, alto: 0.9 },
    // Bombas: cajas al fondo
    { x0: 5.5, x1: 10.5, z0: 31.5, z1: 33.5, alto: 0.75 },
  ],

  luces: [
    { x: 8, z: 3, color: 0x9fd8ff, intensidad: 12, alcance: 18 },
    { x: 8, z: 9, color: 0x40ffd0, intensidad: 15, alcance: 18 },
    { x: 8, z: 15, color: 0xffc890, intensidad: 12, alcance: 18 },
    { x: 8, z: 23, color: 0xa0ff60, intensidad: 15, alcance: 18 },
    { x: 8, z: 30, color: 0xa0ff60, intensidad: 12, alcance: 18 },
    { x: 21, z: 15, color: 0xffffff, intensidad: 12, alcance: 18 },
    { x: 23, z: 5, color: 0xffffff, intensidad: 9, alcance: 18 },
    { x: 37, z: 7, color: 0xffa040, intensidad: 18, alcance: 18 },
    { x: 34, z: 24, color: 0xa0ff60, intensidad: 12, alcance: 18 },
    { x: 40, z: 24, color: 0xa0ff60, intensidad: 15, alcance: 18 },
    { x: 45, z: 24, color: 0xa0ff60, intensidad: 12, alcance: 18 },
    { x: 24, z: 28, color: 0xff70c0, intensidad: 15, alcance: 18 },
  ],
};
