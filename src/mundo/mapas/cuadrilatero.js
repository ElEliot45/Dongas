// Cuadrilátero. Inspirado en la idea de MAP07 (Doom II): patio cuadrado con pedestal y cuatro tarimas, rodeado por un anillo.
// La leyenda del mapa y el formato de escaleras y plataformas están en estacion.js.
export default {
  id: 'cuadrilatero',
  nombre: 'Cuadrilátero',
  descripcion: 'Un patio, cuatro puertas y ningún sitio donde esconderse.',
  anguloInicial: -Math.PI / 2, // mirando hacia +x
  // tinte de las texturas (se multiplica por su color)
  colores: { pared: 0xffd8c4, piso: 0xffe0d4 },

  mapa: [
    '########WWWWWWWWWWWWWWWWWWWWWWWWWWW####',
    '#####................a................#',
    '#....................d..............c.#',
    '#.S...................................#',
    '#.....................................W',
    '#####....##########.....##########....W',
    '#####....#.......................#....W',
    '#####....#.k...................c.#....W',
    '#####..E.#.....PPP...b...PPP.....#..h.W',
    '#####....#.......................#....W',
    '#####....#....d.............d....#....W',
    '#####....#.......................#....W',
    '#####....#.......m........m......#..b.W',
    '#####....#...........A...........#....W',
    '#####..h.#..a#...............#...#....W',
    '#####.................................W',
    '#####...................h.............W',
    '#####.......b........R........b.....X.W',
    '#####.................................W',
    '#####.................................W',
    '#####.p..#...#...............#a..#....W',
    '#####....#.......................#....W',
    '#####....#.......m........g......#....W',
    '#####....#.......................#....W',
    '#####....#....d.............d....#..H.W',
    '#####....#.......................#....W',
    '#####.H..#.....PPP...b...PPP.....#..d.W',
    '#####....#.c...................p.#....W',
    '#####....#.......................#....W',
    '#####....##########.....##########....W',
    '#####.................................W',
    '#####...b............h................#',
    '#####.c..............L..............k.#',
    '#####.................................#',
    '########WWWWWWWWWWWWWWWWWWWWWWWWWWW####',
  ],

  escaleras: [
    { x: 21, z: 21, dir: '-z', ancho: 1, largo: 2.5, alto: 1.25, pasos: 6 },
  ],

  plataformas: [
    // Pedestal central: arriba espera el lanzacohetes
    { x0: 19.5, x1: 22.5, z0: 15.5, z1: 18.5, alto: 1.25 },
    // Cuatro tarimas: se sube de un salto
    { x0: 15.5, x1: 18.5, z0: 10.5, z1: 13.5, alto: 0.9 },
    { x0: 24.5, x1: 27.5, z0: 10.5, z1: 13.5, alto: 0.9 },
    { x0: 15.5, x1: 18.5, z0: 20.5, z1: 23.5, alto: 0.9 },
    { x0: 24.5, x1: 27.5, z0: 20.5, z1: 23.5, alto: 0.9 },
  ],

  luces: [
    { x: 21, z: 17, color: 0xff6040, intensidad: 18, alcance: 18 },
    { x: 13, z: 9, color: 0xffa040, intensidad: 12, alcance: 18 },
    { x: 29, z: 9, color: 0xffa040, intensidad: 12, alcance: 18 },
    { x: 13, z: 25, color: 0xffa040, intensidad: 12, alcance: 18 },
    { x: 29, z: 25, color: 0xffa040, intensidad: 12, alcance: 18 },
    { x: 21, z: 3, color: 0x9fd8ff, intensidad: 12, alcance: 18 },
    { x: 7, z: 17, color: 0x9fd8ff, intensidad: 12, alcance: 18 },
    { x: 35, z: 17, color: 0x9fd8ff, intensidad: 12, alcance: 18 },
    { x: 21, z: 31, color: 0x9fd8ff, intensidad: 12, alcance: 18 },
    { x: 3, z: 3, color: 0xffffff, intensidad: 9, alcance: 18 },
  ],
};
