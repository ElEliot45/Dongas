// Mapas que se pueden elegir en el menú, en orden. Para añadir uno: crea su
// archivo aquí al lado, ponlo en esta lista y comprueba con `npm run prueba:mapas`.
import estacion from './estacion.js';
import muelle from './muelle.js';
import tuneles from './tuneles.js';
import cuadrilatero from './cuadrilatero.js';
import anillo from './anillo.js';
import salon from './salon.js';

export const MAPAS = [muelle, estacion, tuneles, cuadrilatero, anillo, salon];
