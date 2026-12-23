// Mapas que se pueden elegir en el menú, en orden. Para añadir uno: crea su
// archivo aquí al lado, ponlo en esta lista y comprueba con `npm run prueba:mapas`.
import estacion from './estacion.js';
import muelle from './muelle.js';
import tuneles from './tuneles.js';
import cuadrilatero from './cuadrilatero.js';
import anillo from './anillo.js';
import salon from './salon.js';
import refineria from './refineria.js';
import ciudadela from './ciudadela.js';

export const MAPAS = [muelle, estacion, tuneles, cuadrilatero, anillo, salon];

/**
 * Niveles de la campaña, en orden: hay que encontrar las llaves y llegar a la salida (ver refineria.js).
 * Los dos últimos son mapas de siempre con puertas y llaves encima; los originales no cambian.
 */
export const CAMPANA = [
  refineria,
  ciudadela,
  {
    // La llave amarilla (camarotes) abre el almacén; allí, sobre las cajas, está la azul, que abre el puente de mando.
    ...estacion,
    id: 'campana-estacion',
    descripcion: 'La nave que ya conoces, ahora cerrada por dentro. Dos llaves hasta el puente de mando.',
    llaves: [{ x: 2, z: 24, id: 'amarilla' }, { x: 42, z: 29, id: 'azul' }],
    puertas: [
      { x0: 30.5, x1: 31.5, z0: 4.5, z1: 7.5, llave: 'azul' },       // reactor → puente de mando
      { x0: 41.5, x1: 43.5, z0: 11.5, z1: 12.5, llave: 'azul' },     // almacén → puente de mando
      { x0: 35.5, x1: 36.5, z0: 16.5, z1: 18.5, llave: 'amarilla' }, // sala central → almacén
      { x0: 36.5, x1: 37.5, z0: 26.5, z1: 28.5, llave: 'amarilla' }, // observación → almacén
    ],
    salida: { x: 40, z: 2 },
  },
  {
    // La azul (armería este) abre el ala oeste; en ella está la roja, que abre el paso a la guardia final.
    ...salon,
    id: 'campana-salon',
    descripcion: 'Dos alas, dos llaves y una guardia que no perdona.',
    llaves: [{ x: 30, z: 34, id: 'azul' }, { x: 2, z: 30, id: 'roja' }],
    puertas: [
      { x0: 7.5, x1: 8.5, z0: 35.5, z1: 37.5, llave: 'azul' },   // salón → ala oeste
      { x0: 15.5, x1: 18.5, z0: 19.5, z1: 20.5, llave: 'roja' }, // salón → guardia final
    ],
    salida: { x: 17, z: 1 },
  },
];
