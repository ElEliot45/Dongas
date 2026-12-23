// Piezas y transformaciones para modelar sobre Escena3D (enemigos, objetos).
import { circulo } from './escena3d.mjs';

/** Dibuja `fn` con una transformación más (se acumulan: antebrazo dentro de brazo...). */
export function con(e, T, fn) {
  const antes = e.previo;
  e.previo = antes ? (p) => antes(T(p)) : T;
  fn();
  e.previo = antes;
}

/** Giro de `g` grados en el plano de los ejes i, j (0 = a, 1 = h, 2 = l) alrededor de `c`. */
export function giro(i, j, g, c = [0, 0, 0]) {
  const q = (g * Math.PI) / 180, co = Math.cos(q), se = Math.sin(q);
  return (p) => {
    const r = [...p], x = p[i] - c[i], y = p[j] - c[j];
    r[i] = c[i] + x * co - y * se;
    r[j] = c[j] + x * se + y * co;
    return r;
  };
}

/** Prisma vertical de h0 a h1; el perfil es [a, l] (visto desde arriba). */
export function columna(e, h0, h1, perfil, color, op) {
  con(e, ([t, a, l]) => [a, t, l], () => e.tubo(h0, h1, perfil, color, op));
}

/** Pieza alargada entre dos puntos cualesquiera, con radios r0 y r1 (cono si r1 es casi 0). */
export function miembro(e, P, Q, r0, r1, color, { lados = 8, ...op } = {}) {
  const d = Q.map((v, i) => v - P[i]), largo = Math.hypot(...d), u = d.map((v) => v / largo);
  const ref = Math.abs(u[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0];
  const cruz = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
  const v0 = cruz(u, ref), lv = Math.hypot(...v0), v = v0.map((x) => x / lv), w = cruz(u, v);
  con(e, ([t, y, z]) => [0, 1, 2].map((i) => P[i] + u[i] * t + v[i] * y + w[i] * z), () =>
    e.tubo(0, largo, circulo(1, 0, 0, lados), color, { k0: r0, k1: r1, suave: lados > 8, ...op }));
}
