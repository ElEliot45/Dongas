// Matemática para mover suavemente a los jugadores remotos. Funciones puras.
const lerp = (a, b, t) => a + (b - a) * t;

/** Interpola ángulos por el camino corto. */
export function lerpAngulo(a, b, t) {
  const d = Math.atan2(Math.sin(b - a), Math.cos(b - a));
  return a + d * t;
}

/**
 * @param historial [{ ms, x, y, z, a }] ordenado de viejo a nuevo
 * @param ms        instante que queremos dibujar (reloj del servidor)
 */
export function muestrear(historial, ms) {
  if (historial.length === 0) return null;
  const ultimo = historial[historial.length - 1];
  if (ms >= ultimo.ms) return ultimo;         // no hay futuro: espera quieto
  if (ms <= historial[0].ms) return historial[0];
  const i = historial.findIndex((h) => h.ms > ms);
  const A = historial[i - 1], B = historial[i];
  const t = (ms - A.ms) / (B.ms - A.ms);
  return {
    x: lerp(A.x, B.x, t), y: lerp(A.y, B.y, t), z: lerp(A.z, B.z, t),
    a: lerpAngulo(A.a, B.a, t),
  };
}
