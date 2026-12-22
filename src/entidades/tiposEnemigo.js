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
};
