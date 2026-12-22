// Funciones de sombreado compartidas por los generadores de assets.
import { mezclar, escalar, clamp } from './raster.mjs';

export const normalizar = (v) => {
  const l = Math.hypot(...v);
  return v.map((x) => x / l);
};

export const LUZ = normalizar([-0.5, -0.65, 0.58]); // luz desde arriba a la izquierda

/** Sombreado de esfera: devuelve un callback para Raster.elipse/disco. */
export const esfera = (oscuro, claro, brillo = 80, extra) => (nx, ny, x, y) => {
  const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
  const d = clamp(nx * LUZ[0] + ny * LUZ[1] + nz * LUZ[2]);
  let c = mezclar(oscuro, claro, d).map((v) => v + Math.pow(d, 24) * brillo);
  if (extra) c = extra(c, nx, ny, x, y);
  return [c[0], c[1], c[2], 255];
};

/** Sombreado cilíndrico horizontal (luz desde la izquierda). */
export const cilindro = (x0, x1, base, min = 0.5, max = 1.25) => (x) => {
  const t = clamp((x + 0.5 - x0) / (x1 - x0));
  const luz = clamp(1 - Math.abs(t - 0.35) * 1.5);
  return escalar(base, min + luz * (max - min));
};

/** Barra gruesa de (x0,y0) a (x1,y1): un cuadrilátero alrededor de la línea. */
export function barra(r, x0, y0, x1, y1, grosor, color) {
  const l = Math.hypot(x1 - x0, y1 - y0) || 1;
  const nx = (-(y1 - y0) / l) * (grosor / 2), ny = ((x1 - x0) / l) * (grosor / 2);
  r.poligono([[x0 + nx, y0 + ny], [x1 + nx, y1 + ny], [x1 - nx, y1 - ny], [x0 - nx, y0 - ny]], color);
}

/** Fogonazo: rayos + discos concéntricos. `c` = [halo, medio, centro]. */
export function fogonazo(r, cx, cy, tam, [halo, medio, centro]) {
  for (let a = 0; a < 10; a++) {
    const ang = (a * Math.PI) / 5 + 0.15;
    const l = (a % 2 ? 0.6 : 1) * tam * 1.7;
    r.linea(cx, cy, cx + Math.cos(ang) * l, cy + Math.sin(ang) * l * 0.7, [...medio.slice(0, 3), 200]);
  }
  r.disco(cx, cy, tam, [...halo.slice(0, 3), 110]);
  r.disco(cx, cy, tam * 0.7, [...medio.slice(0, 3), 220]);
  r.disco(cx, cy, tam * 0.38, centro);
}
