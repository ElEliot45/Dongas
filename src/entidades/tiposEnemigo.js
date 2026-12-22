// Definición de los enemigos. Para crear uno nuevo: añade una entrada aquí,
// su hoja de sprites (5 cuadros: mover A, mover B, ataque, dolor, muerto)
// y una letra en mundo/nivel.js (ENEMIGOS).
export const TIPOS = {
  // Dron flotante: mantiene la distancia y dispara plasma rojo.
  centinela: {
    textura: 'centinela',
    tamano: 0.9,         // lado del sprite en unidades
    radio: 0.3,          // radio de colisión
    golpe: [0.25, 0.8],  // franja vertical (sobre su base) donde recibe impactos
    vida: 30,
    velocidad: 2.3,
    vuela: true,
    alturaVuelo: 0.45,
    distanciaPreferida: 5,
    probDolor: 0.7,
    ataque: {
      tipo: 'disparo',
      alcance: 11,
      preparacion: 0.45,
      recarga: [1.4, 2.6],
      danio: 8,
      velocidadProyectil: 8,
    },
  },

  // Alienígena acorazado: lento de matar, carga y golpea cuerpo a cuerpo.
  bruto: {
    textura: 'bruto',
    tamano: 1.3,
    radio: 0.35,
    golpe: [0, 1.2],
    vida: 90,
    velocidad: 2.1,
    vuela: false,
    probDolor: 0.3,
    ataque: {
      tipo: 'cuerpo',
      alcance: 1.0,
      preparacion: 0.35,
      recarga: [0.9, 1.3],
      danio: 15,
    },
  },

  // Soldado acorazado: se aposta en lugares altos y dispara ráfagas de 3 tiros.
  legionario: {
    textura: 'legionario',
    tamano: 1.2,
    radio: 0.3,
    golpe: [0, 1.1],
    vida: 60,
    velocidad: 1.6,
    vuela: false,
    apostado: true,      // no deja su puesto: solo se mueve de lado sin bajar del borde
    probDolor: 0.45,
    ataque: {
      tipo: 'rafaga',
      alcance: 18,
      preparacion: 0.4,
      recarga: [1.6, 2.6],
      danio: 6,
      velocidadProyectil: 15,
      disparos: 3,
      intervalo: 0.12,   // segundos entre tiros de la ráfaga
      dispersion: 0.35,  // imprecisión (en unidades, a la altura del jugador)
    },
  },

  // Criatura pequeña con lanzacohetes: también se aposta en alto.
  trasgo: {
    textura: 'trasgo',
    tamano: 0.85,
    radio: 0.25,
    golpe: [0, 0.75],
    vida: 40,
    velocidad: 2.4,
    vuela: false,
    apostado: true,
    alturaArma: 0.55,    // el cohete sale del hombro
    probDolor: 0.6,
    ataque: {
      tipo: 'cohete',
      alcance: 20,
      preparacion: 0.6,
      recarga: [2.6, 3.6],
      danio: 34,
      radioExplosion: 1.8,
      velocidadProyectil: 7,
    },
  },
};
