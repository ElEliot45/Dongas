// Plano de un mapa visto desde arriba, para el selector del menú.
import { Nivel } from '../mundo/nivel.js';

const PARED = '#5f7396', VENTANA = '#48dcff', PISO = '#18202f', TARIMA = '#36507a', INICIO = '#ff9a3c';

/** Un píxel por casilla (el CSS lo amplía). Solo pinta las paredes que dan a una sala. */
export function miniatura(datos) {
  const nivel = new Nivel(datos);
  const lienzo = document.createElement('canvas');
  lienzo.width = nivel.ancho;
  lienzo.height = nivel.alto;
  const g = lienzo.getContext('2d');
  const punto = (x, z, color) => {
    g.fillStyle = color;
    g.fillRect(x, z, 1, 1);
  };
  nivel.celdas.forEach((fila, z) => fila.forEach((c, x) => {
    if (c === '.') return punto(x, z, nivel.altura(x, z, 99) > 0.3 ? TARIMA : PISO);
    const daASala = [-1, 0, 1].some((dz) => [-1, 0, 1].some((dx) => nivel.celdas[z + dz]?.[x + dx] === '.'));
    if (daASala) punto(x, z, c === 'W' ? VENTANA : PARED);
  }));
  g.fillStyle = INICIO;
  g.fillRect(nivel.inicio.x - 1, nivel.inicio.z - 1, 3, 3);
  return { lienzo, hostiles: nivel.spawns.length };
}
