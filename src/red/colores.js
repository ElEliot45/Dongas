// Colores de los jugadores: el servidor reparte uno libre a cada quien. Solo datos: lo
// usan el servidor, el juego y el generador de sprites (tools/jugadores.mjs).
/** Sangre de los calamares. */
export const SANGRE = [158, 24, 208];

/**
 * `piel` (por encima de 255 = brilla incluso en sombra) · `luz` = luces del traje (por defecto, la piel) · `contorno` = borde del sprite
 * `sangre` = tono de la sangre, siempre púrpura (solo si el normal no se distingue de la piel)
 */
export const COLORES = [
  { id: 'verde', nombre: 'Verde', piel: [62, 158, 70], luz: [90, 230, 100] },
  { id: 'azul', nombre: 'Azul', piel: [50, 92, 226], luz: [84, 130, 255] },
  { id: 'rojo', nombre: 'Rojo', piel: [222, 44, 44], luz: [255, 70, 60] },
  { id: 'naranja', nombre: 'Naranja', piel: [246, 136, 30] },
  { id: 'cian', nombre: 'Cian', piel: [44, 214, 230] },
  { id: 'amarillo', nombre: 'Amarillo', piel: [252, 216, 40] },
  { id: 'morado', nombre: 'Morado', piel: [146, 66, 206], luz: [186, 100, 255], sangre: [84, 0, 128] },
  { id: 'negro', nombre: 'Negro neón', piel: [40, 38, 54], luz: [255, 50, 210], contorno: [255, 50, 210] },
  { id: 'blanco', nombre: 'Blanco', piel: [240, 244, 252] },
  { id: 'fosforescente', nombre: 'Verde fosforescente', piel: [250, 350, 60], luz: [200, 255, 0], contorno: [60, 150, 0] },
];
