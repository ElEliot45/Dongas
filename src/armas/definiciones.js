// Datos de las armas y la munición (solo datos: sin Three.js ni DOM, para que
// también los pueda leer el servidor). Para balancear el juego, cambia números aquí.
const grados = (g) => (g * Math.PI) / 180;

/** Tipos de munición: máximo que puedes cargar, icono en objetos.png y cuánto da una caja. */
export const MUNICION = {
  cartuchos: { nombre: 'Cartuchos', max: 50, icono: 5, caja: 8 },
  celdas: { nombre: 'Celdas', max: 200, icono: 6, caja: 40 },
  cohetes: { nombre: 'Cohetes', max: 20, icono: 7, caja: 4 },
};

/**
 * `ranura` = tecla 1..5 · `icono` = cuadro en objetos.png
 * `hoja` = sprite del HUD · `cuadros` = cuadros de esa hoja
 * `hoja` = PNG del HUD dentro de armas/<color del jugador>/ (los tentáculos llevan su color)
 * `tamano` = píxeles de cada cuadro (por defecto 240x144) · `duracionSacar` = segundos
 * `municion` = tipo que gasta (null = no gasta) · `costo` = cuánta por disparo
 * `municionInicial` = la que trae el arma al recogerla
 * `especial` = ataque del click derecho (su `costo` va en la misma munición)
 */
export const ARMAS = {
  blaster: {
    nombre: 'Blaster', ranura: 1, icono: 0, hoja: 'blaster.png', cuadros: 2,
    municion: null, costo: 0, cadencia: 0.2,
    energiaMax: 100, costoEnergia: 5, recargaPorSegundo: 14, retrasoRecarga: 0.6,
    danio: [9, 14], velocidad: 24, ruido: 14,
    // rayo que atraviesa enemigos: gasta TODA la energía y daña en proporción a ella
    especial: { cadencia: 0.8, energiaMinima: 50, danio: 200, radio: 0.3, alcance: 40, duracion: 0.35, ruido: 22, falta: 'Energía baja' },
  },
  escopeta: {
    nombre: 'Escopeta', ranura: 2, icono: 1, hoja: 'escopeta.png', cuadros: 3,
    municion: 'cartuchos', costo: 2, cadencia: 1.05, municionInicial: 12,
    // doble cañón: dispara los dos cartuchos a la vez (o uno si solo queda uno)
    perdigonesPorCanon: 7, apertura: grados(7), danio: [5, 9], alcance: 40, ruido: 18,
    // estallido frente al cañón: daño en área, sin autodaño
    especial: { cadencia: 1.4, costo: 4, distancia: 1.5, radioExplosion: 3.2, danio: 170, falta: 'Faltan cartuchos' },
  },
  laser: {
    nombre: 'Láser', ranura: 3, icono: 2, hoja: 'laser.png', cuadros: 2,
    municion: 'celdas', costo: 0, cadencia: 0, municionInicial: 80,
    consumoPorSegundo: 12, danioPorSegundo: 60, alcance: 30, ruido: 10,
    // mantener para cargar; luego un rayo gigante que atraviesa enemigos
    especial: {
      cadencia: 0.4, costo: 40, tiempoCarga: 1.2, duracion: 1, danioPorSegundo: 320,
      radio: 0.4, alcance: 40, ruido: 24, falta: 'Faltan celdas',
    },
  },
  lanzacohetes: {
    nombre: 'Lanzacohetes', ranura: 4, icono: 3, hoja: 'lanzacohetes.png', cuadros: 2,
    municion: 'cohetes', costo: 1, cadencia: 0.85, municionInicial: 5,
    velocidad: 11, radioExplosion: 2.5, danio: 110, autodanio: 0.5, ruido: 20,
    // los 4 cañones a la vez
    especial: { cadencia: 1.6, costo: 4, cohetes: 4, apertura: grados(1.5), autodanio: 0.2, falta: 'Faltan cohetes' },
  },
  espada: {
    nombre: 'Hoja gemela', ranura: 5, icono: 4, hoja: 'espada.png', cuadros: 8, tamano: [400, 256],
    manoLibre: 'mano_libre.png', // el otro tentáculo, a la izquierda de la pantalla
    duracionSacar: 0.5, // se enciende al sacarla (con click se interrumpe)
    municion: null, costo: 0, cadencia: 0.45,
    alcance: 1.5, anguloMedio: grados(60), danio: [40, 55], momentoGolpe: 0.13, ruido: 6,
    // embestida: velocidad = distancia / duracion
    especial: { cadencia: 1.2, distancia: 4, duracion: 0.22, danio: [80, 100], alcance: 0.8, ruido: 10 },
  },
};

/**
 * Daños en todos contra todos: los de arriba están pensados para los enemigos, y un
 * jugador solo tiene 100 de vida (y hasta 100 de escudo). Aquí ningún ataque mata de
 * un golpe a alguien sano, salvo la salva de 4 cohetes si aciertan casi todos.
 */
const DUELO = {
  blaster: { especial: { danio: 70 } },                      // a energía completa; el tiro normal no cambia
  escopeta: { danio: [3, 6], especial: { danio: 90 } },      // de cerca, 2 escopetazos
  laser: { especial: { danioPorSegundo: 130 } },             // hay que mantenerlo encima ~0.8 s
  lanzacohetes: { danio: 85, especial: { danio: 35 } },      // `especial.danio` = de cada cohete
  espada: { danio: [34, 45], especial: { danio: [55, 65] } }, // 3 tajos, o embestida y un tajo
};

const ARMAS_DUELO = Object.fromEntries(Object.entries(ARMAS).map(([id, arma]) => {
  const { especial, ...resto } = DUELO[id];
  return [id, { ...arma, ...resto, especial: { ...arma.especial, ...especial } }];
}));

/** Los datos de las armas en un modo: 'duelo', 'coop' o null (un jugador). */
export const armasDe = (modo) => (modo === 'duelo' ? ARMAS_DUELO : ARMAS);

/** Ids ordenados por ranura (tecla 1, 2, 3...). */
export const ORDEN = Object.keys(ARMAS).sort((a, b) => ARMAS[a].ranura - ARMAS[b].ranura);
