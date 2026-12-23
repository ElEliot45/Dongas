// Lo que cliente y servidor deben compartir. Sin DOM ni Three.js: Node también lo importa.
export const RUTA = '/red';
export const HZ = 20;                 // estados por segundo
export const MAX_JUGADORES = 10;       // no más que COLORES (colores.js)
export const MODOS = ['coop', 'duelo'];
export const REAPARICION_S = 3;       // segundos muerto
export const NUEVA_RONDA_S = 10;     // pausa entre el final de una ronda y la siguiente
export const BAJAS_PARA_GANAR = 20;  // todos contra todos: gana quien llegue primero...
export const DURACION_RONDA_S = 600; // ...o quien vaya ganando al acabarse el tiempo
export const RETRASO_MS = 100;        // cuánto "en el pasado" se dibuja a los demás

export const codificar = (tipo, datos = {}) => JSON.stringify({ t: tipo, ...datos });

/** Devuelve el mensaje como objeto, o null si no es válido. */
export function decodificar(texto) {
  try {
    const m = JSON.parse(texto);
    return m && typeof m.t === 'string' ? m : null;
  } catch {
    return null;
  }
}
