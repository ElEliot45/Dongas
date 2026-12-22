// Genera los assets base del juego (texturas, sprites, arma, cielo) como PNG.
// Uso:  npm run assets      (escribe en public/assets/)
//
// Todo es procedural y determinista: puedes reemplazar cualquier PNG por arte
// propio con el mismo tamaño/estructura y el juego lo usará sin tocar código.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Raster, fbm, rng, mezclar, escalar, clamp } from './lib/raster.mjs';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'assets');

function guardar(ruta, raster) {
  const destino = join(RAIZ, ruta);
  mkdirSync(dirname(destino), { recursive: true });
  writeFileSync(destino, raster.png());
  console.log(`  ✓ ${ruta}  (${raster.w}x${raster.h})`);
}

const normalizar = (v) => {
  const l = Math.hypot(...v);
  return v.map((x) => x / l);
};
const LUZ = normalizar([-0.5, -0.65, 0.58]); // luz desde arriba a la izquierda

/** Sombreado de esfera: devuelve un callback para Raster.elipse/disco. */
const esfera = (oscuro, claro, brillo = 80, extra) => (nx, ny, x, y) => {
  const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
  const d = clamp(nx * LUZ[0] + ny * LUZ[1] + nz * LUZ[2]);
  let c = mezclar(oscuro, claro, d).map((v) => v + Math.pow(d, 24) * brillo);
  if (extra) c = extra(c, nx, ny, x, y);
  return [c[0], c[1], c[2], 255];
};

/** Sombreado cilíndrico horizontal (luz desde la izquierda). */
const cilindro = (x0, x1, base, min = 0.5, max = 1.25) => (x) => {
  const t = clamp((x + 0.5 - x0) / (x1 - x0));
  const luz = clamp(1 - Math.abs(t - 0.35) * 1.5);
  return escalar(base, min + luz * (max - min));
};

// =====================================================================
//  TEXTURAS DEL MUNDO (64x64, repetibles)
// =====================================================================
const JUNTA = [26, 30, 38];
const BRILLO = [118, 126, 142];

function remache(r, x, y) {
  r.set(x, y, [168, 174, 186]);
  r.set(x + 1, y, [120, 126, 138]);
  r.set(x, y + 1, [96, 100, 112]);
  r.set(x + 1, y + 1, [34, 38, 46]);
}

/** Placas de casco metálico: base de las paredes. */
function casco(semilla = 1) {
  const r = new Raster(64, 64);
  r.envolver = true;
  const azar = rng(semilla);
  const base = [70, 78, 92];
  r.sombrear(0, 0, 64, 64, (x, y) => {
    const n = fbm(x / 8, y / 8, { escala: 8, semilla });
    const v = azar() * 0.04;
    return escalar(base, 0.84 + n * 0.3 + v);
  });

  // [y inicial, alto, cortes verticales]
  const filas = [[0, 22, [0, 32]], [22, 22, [16, 48]], [44, 20, [8, 40]]];
  for (const [y0, h, cortes] of filas) {
    // suciedad acumulada en la parte baja de cada placa
    r.sombrear(0, y0, 64, h, (x, y, c) => {
      const t = (y - y0) / h;
      return t > 0.65 ? escalar(c, 1 - (t - 0.65) * 0.45) : null;
    });
    r.rect(0, y0, 64, 1, JUNTA);
    r.rect(0, y0 + 1, 64, 1, BRILLO);
    for (let i = 0; i < cortes.length; i++) {
      const x = cortes[i];
      const sig = cortes[(i + 1) % cortes.length] + (i + 1 === cortes.length ? 64 : 0);
      r.rect(x, y0, 1, h, JUNTA);
      r.rect(x + 1, y0 + 1, 1, h - 1, BRILLO);
      for (const rx of [x + 3, sig - 4]) for (const ry of [y0 + 3, y0 + h - 4]) remache(r, rx, ry);
    }
  }

  // rejillas de ventilación en la fila central
  for (const cx of [32, 0]) {
    for (let i = 0; i < 4; i++) {
      r.rect(cx - 7, 28 + i * 3, 14, 1, [20, 22, 28]);
      r.rect(cx - 7, 29 + i * 3, 14, 1, [100, 106, 120]);
    }
  }

  // arañazos
  for (let i = 0; i < 10; i++) {
    const x = azar() * 64, y = azar() * 64, l = 2 + azar() * 5;
    r.linea(x, y, x + l, y + l * (azar() - 0.5), [150, 156, 170, 90]);
  }
  return r;
}

function texturaPared() {
  return casco(3);
}

/** Pared con consola luminosa + su mapa emisivo. */
function texturaPanel() {
  const r = casco(7);
  const em = new Raster(64, 64, [0, 0, 0, 255]);
  const azar = rng(42);
  const brilla = (x, y, w, h, c) => {
    r.rect(x, y, w, h, c);
    em.rect(x, y, w, h, c);
  };

  // marco de la consola
  r.rect(11, 9, 42, 34, [50, 56, 68]);
  r.bisel(11, 9, 42, 34, [130, 138, 154], [22, 24, 30]);
  // pantalla hundida
  r.rect(14, 12, 36, 26, [6, 14, 26]);
  r.bisel(14, 12, 36, 26, [130, 138, 154], [12, 14, 18], true);
  // líneas de "texto" y gráfico de barras
  for (let y = 15; y < 35; y += 3) {
    let x = 17;
    while (x < 36) {
      const l = 2 + Math.floor(azar() * 6);
      if (azar() > 0.25) brilla(x, y, Math.min(l, 36 - x), 1, [70, 200, 255]);
      x += l + 1;
    }
  }
  for (let i = 0; i < 4; i++) {
    const h = 4 + Math.floor(azar() * 16);
    brilla(38 + i * 3, 35 - h, 2, h, [90, 255, 150]);
  }
  // líneas de barrido de la pantalla
  for (let y = 13; y < 37; y += 2) r.rect(15, y, 34, 1, [0, 0, 0, 70]);

  // LEDs de estado
  for (const [x, c] of [[17, [80, 255, 120]], [22, [255, 70, 60]], [27, [255, 190, 60]]]) brilla(x, 47, 3, 2, c);
  // rejilla
  for (let i = 0; i < 3; i++) r.rect(36, 46 + i * 2, 14, 1, [18, 20, 26]);
  return { color: r, emisivo: em };
}

function texturaPiso() {
  const r = new Raster(64, 64);
  r.envolver = true;
  const base = [58, 61, 68];
  r.sombrear(0, 0, 64, 64, (x, y) => escalar(base, 0.82 + fbm(x / 8, y / 8, { escala: 8, semilla: 11 }) * 0.32));

  for (let ty = 0; ty < 2; ty++) for (let tx = 0; tx < 2; tx++) {
    const x0 = tx * 32, y0 = ty * 32;
    if (tx === 1 && ty === 1) {
      // rejilla de ventilación
      r.rect(x0 + 4, y0 + 4, 24, 24, [16, 18, 22]);
      for (let i = 0; i < 6; i++) {
        r.rect(x0 + 5, y0 + 5 + i * 4, 22, 2, [70, 74, 84]);
        r.rect(x0 + 5, y0 + 5 + i * 4, 22, 1, [104, 110, 122]);
      }
      r.bisel(x0 + 3, y0 + 3, 26, 26, [24, 26, 30], [100, 104, 114]);
    } else {
      // chapa diamantada
      const giro = (tx + ty) % 2;
      for (let gy = 0; gy < 4; gy++) for (let gx = 0; gx < 4; gx++) {
        const cx = x0 + 4 + gx * 7 + (gy % 2 ? 3 : 0), cy = y0 + 4 + gy * 7;
        for (let k = 0; k < 3; k++) {
          const yy = cy + (giro ? k : 2 - k);
          r.set(cx + k, yy, [104, 108, 118]);
          r.set(cx + k, yy + 1, [34, 36, 42]);
        }
      }
    }
    r.bisel(x0, y0, 32, 32, [96, 100, 110], [26, 28, 34]);
    for (const [bx, by] of [[2, 2], [28, 2], [2, 28], [28, 28]]) remache(r, x0 + bx, y0 + by);
  }
  // manchas de desgaste
  r.sombrear(0, 0, 64, 64, (x, y, c) => {
    const n = fbm(x / 16, y / 16, { escala: 4, semilla: 5 });
    return n > 0.62 ? escalar(c, 0.8) : null;
  });
  return r;
}

function texturaTecho() {
  const r = new Raster(64, 64);
  r.envolver = true;
  const em = new Raster(64, 64, [0, 0, 0, 255]);
  r.sombrear(0, 0, 64, 64, (x, y) => escalar([40, 44, 54], 0.85 + fbm(x / 8, y / 8, { escala: 8, semilla: 21 }) * 0.3));
  for (let ty = 0; ty < 2; ty++) for (let tx = 0; tx < 2; tx++) {
    r.bisel(tx * 32, ty * 32, 32, 32, [72, 78, 92], [18, 20, 26]);
    for (const [bx, by] of [[3, 3], [27, 3], [3, 27], [27, 27]]) remache(r, tx * 32 + bx, ty * 32 + by);
  }
  // lámpara central
  r.rect(22, 22, 20, 20, [28, 30, 36]);
  r.bisel(22, 22, 20, 20, [90, 96, 110], [14, 16, 20]);
  r.sombrear(25, 25, 14, 14, (x, y) => {
    const d = Math.hypot(x - 31.5, y - 31.5) / 10;
    const c = mezclar([235, 245, 255], [150, 190, 235], d);
    em.set(x, y, c);
    return c;
  });
  return { color: r, emisivo: em };
}

/** Ventana: marco opaco + cristal semitransparente (canal alfa). */
function texturaVentana() {
  const r = new Raster(32, 64);
  r.rect(0, 0, 32, 64, [120, 175, 235, 40]);
  // reflejos diagonales
  r.linea(5, 22, 14, 9, [220, 240, 255, 60]);
  r.linea(6, 25, 17, 10, [220, 240, 255, 40]);
  r.linea(18, 56, 26, 44, [220, 240, 255, 45]);
  // marco
  const MARCO = [78, 86, 100];
  for (const [x, y, w, h] of [[0, 0, 32, 3], [0, 61, 32, 3], [0, 0, 3, 64], [29, 0, 3, 64], [0, 31, 32, 2]]) {
    r.rect(x, y, w, h, MARCO);
  }
  r.rect(0, 0, 32, 1, [140, 148, 164]);
  r.rect(0, 63, 32, 1, [24, 26, 32]);
  r.rect(3, 3, 26, 1, [30, 34, 42]);
  r.rect(3, 33, 26, 1, [30, 34, 42]);
  return r;
}

// =====================================================================
//  CIELO
// =====================================================================
function texturaNebulosa() {
  const W = 1024, H = 512;
  const r = new Raster(W, H, [2, 3, 8, 255]);
  const azar = rng(99);
  r.filtrar((_, x, y) => {
    const u = x / W, v = y / H;
    const banda = Math.exp(-Math.pow((v - 0.47) / 0.18, 2)); // nebulosa cerca del "ecuador"
    const n1 = fbm(u * 6, v * 3, { periodoX: 6, periodoY: 1e6, octavas: 5, semilla: 3 });
    const n2 = fbm(u * 10, v * 5, { periodoX: 10, periodoY: 1e6, octavas: 3, semilla: 8 });
    const intensidad = clamp((n1 - 0.42) / 0.4) ** 1.6 * (0.25 + banda * 0.9);
    const tono = mezclar([110, 40, 150], [30, 110, 160], n2);
    return [2 + tono[0] * intensidad * 0.55, 3 + tono[1] * intensidad * 0.55, 8 + tono[2] * intensidad * 0.6, 255];
  });
  for (let i = 0; i < 1800; i++) {
    const x = Math.floor(azar() * W), y = Math.floor(azar() * H);
    const b = 90 + azar() * 165;
    r.set(x, y, [b, b, Math.min(255, b + 20)]);
  }
  return r;
}

function texturaPlaneta() {
  const S = 256, C = 128, R = 104;
  const r = new Raster(S, S);
  const L = normalizar([-0.75, -0.35, 0.55]);
  r.filtrar((_, x, y) => {
    const dx = (x + 0.5 - C) / R, dy = (y + 0.5 - C) / R;
    const d = Math.hypot(dx, dy);
    if (d > 1) {
      // halo atmosférico
      const t = (d - 1) / 0.13;
      if (t > 1) return null;
      const lado = clamp(0.3 - (dx * L[0] + dy * L[1]) * 0.9);
      return [255, 160, 110, (1 - t) ** 2 * 150 * lado];
    }
    const nz = Math.sqrt(1 - d * d);
    const turb = fbm(x / 20, y / 6, { escala: 1e6, octavas: 4, semilla: 31 });
    const bandas = Math.sin(dy * 16 + turb * 4) * 0.5 + 0.5;
    let c = mezclar([196, 112, 70], [242, 196, 140], bandas);
    c = mezclar(c, [140, 60, 70], clamp((turb - 0.55) * 2));
    const luz = clamp(dx * L[0] + dy * L[1] + nz * L[2]);
    const borde = Math.pow(1 - nz, 3) * 0.6 * luz;
    c = c.map((v, i) => v * (0.05 + luz * 0.95) + [255, 170, 120][i] * borde);
    return [c[0], c[1], c[2], 255];
  });
  return r;
}

// =====================================================================
//  ENEMIGOS  (hojas de 5 cuadros de 64x64)
//  Cuadros: 0-1 movimiento, 2 ataque, 3 dolor, 4 muerto
// =====================================================================
const CONTORNO = [10, 10, 16];

function centinela(r, ox, f) {
  const muerto = f === 4;
  const cx = ox + 32, cy = (muerto ? 47 : 27) + (f === 1 ? -1 : 0), R = 16;

  if (!muerto) {
    // llama del propulsor
    const largo = f === 1 ? 13 : 9;
    r.poligono([[cx - 5, cy + R - 3], [cx + 5, cy + R - 3], [cx, cy + R - 3 + largo]], [90, 200, 255]);
    r.poligono([[cx - 2, cy + R - 3], [cx + 2, cy + R - 3], [cx, cy + R - 3 + largo * 0.6]], [235, 250, 255]);
    // aletas laterales
    for (const s of [-1, 1]) {
      const x0 = s < 0 ? cx - R - 6 : cx + R - 1;
      r.rect(x0, cy - 4, 7, 10, [58, 62, 76]);
      r.rect(x0, cy - 4, 7, 1, [130, 136, 150]);
      r.rect(x0, cy + 5, 7, 1, [30, 32, 40]);
      r.rect(x0 + (s < 0 ? 1 : 4), cy - 1, 2, 4, [255, 130, 60]);
    }
    // antena
    r.linea(cx + 6, cy - R + 2, cx + 11, cy - R - 7, [120, 126, 140]);
    r.rect(cx + 10, cy - R - 9, 3, 3, [255, 60, 60]);
  } else {
    r.rect(cx + R + 2, 58, 8, 4, [58, 62, 76]); // aleta arrancada
  }

  // cuerpo esférico con bandas
  r.disco(cx, cy, R, esfera([30, 34, 46], [168, 176, 194], 90, (c, nx, ny) =>
    Math.abs(ny + 0.38) < 0.06 || Math.abs(ny - 0.5) < 0.06 ? escalar(c, 0.55) : c));

  if (!muerto) {
    // ojo
    r.disco(cx, cy + 1, 8, [18, 10, 14]);
    const [centro, borde] = f === 2 ? [[255, 245, 170], [255, 160, 50]]
      : f === 3 ? [[255, 255, 255], [255, 150, 150]]
      : [[255, 140, 100], [200, 30, 40]];
    r.disco(cx, cy + 1, f === 3 ? 3 : 6, (nx, ny) => [...mezclar(centro, borde, Math.hypot(nx, ny)), 255]);
    r.rect(cx - 3, cy - 2, 2, 2, [255, 255, 255]);
  } else {
    r.disco(cx, cy + 1, 6, [34, 26, 28]);
    for (const [a, b, c, d] of [[-9, -11, -2, 0], [-2, 0, -5, 9], [4, -13, 9, -3], [9, -3, 6, 4]]) {
      r.linea(cx + a, cy + b, cx + c, cy + d, [14, 14, 18]);
    }
    r.tenir([ox, 0, 64, 64], [24, 24, 30], 0.35);
    for (const [x, y] of [[-12, -6], [14, -10], [3, -18]]) r.rect(cx + x, cy + y, 2, 2, [255, 220, 90]); // chispas
  }

  if (f === 3) r.tenir([ox, 0, 64, 64], [255, 255, 255], 0.4);
  r.contorno(CONTORNO, [ox, 0, 64, 64]);

  if (f === 2) {
    // destello al disparar (encima del contorno)
    for (let a = 0; a < 8; a++) {
      const ang = (a * Math.PI) / 4;
      r.linea(cx + Math.cos(ang) * 9, cy + 1 + Math.sin(ang) * 9, cx + Math.cos(ang) * 15, cy + 1 + Math.sin(ang) * 15, [255, 220, 120]);
    }
  }
}

function bruto(r, ox, f) {
  const cx = ox + 32;
  const PIEL_CL = [176, 124, 196], PIEL_OSC = [62, 34, 82];
  const ARMA = [98, 106, 120], ARMA_OSC = [44, 48, 58];
  const OJO = [150, 255, 120], GARRA = [235, 228, 200];
  const piel = (x0, x1) => (x) => cilindro(x0, x1, mezclar(PIEL_OSC, PIEL_CL, 0.55), 0.55, 1.25)(x);
  const metal = (x0, x1) => (x) => cilindro(x0, x1, ARMA, 0.5, 1.4)(x);
  const zona = [ox, 0, 64, 64];

  if (f === 4) {
    // muerto: tendido en el suelo
    r.elipse(cx, 59, 27, 4, [52, 130, 40]);
    r.elipse(cx - 2, 54, 20, 6, esfera(PIEL_OSC, PIEL_CL, 30));
    r.elipse(cx - 4, 51, 9, 4, esfera(ARMA_OSC, [160, 168, 182], 60));
    r.disco(cx - 22, 54, 5, esfera(PIEL_OSC, PIEL_CL, 30));
    r.rect(cx - 24, 53, 2, 1, [40, 60, 40]);
    r.rect(cx + 14, 50, 10, 4, PIEL_OSC);
    for (let i = 0; i < 3; i++) r.linea(cx + 24, 50 + i * 2, cx + 27, 49 + i * 2, GARRA);
    r.elipse(cx + 20, 59, 5, 3, esfera(ARMA_OSC, [160, 168, 182], 60));
    r.contorno(CONTORNO, zona);
    return;
  }

  const ataque = f === 2;
  const zancada = f === 1 ? -1 : 1;

  // piernas
  for (const s of [-1, 1]) {
    const lx = cx + (s < 0 ? -12 : 3);
    const lev = s * zancada > 0 && !ataque ? 3 : 0;
    r.sombrear(lx, 40 - lev, 9, 12, piel(lx, lx + 9));
    r.sombrear(lx, 50 - lev, 9, 8, metal(lx, lx + 9));
    r.rect(lx + 2, 50 - lev, 5, 2, [170, 178, 192]);
    r.rect(lx - 1, 58 - lev, 11, 4, ARMA_OSC);
    r.rect(lx - 1, 58 - lev, 11, 1, [90, 96, 110]);
  }

  // torso (trapecio)
  r.poligono([[cx - 17, 18], [cx + 17, 18], [cx + 11, 43], [cx - 11, 43]], piel(cx - 17, cx + 17));
  for (const y of [37, 40]) r.rect(cx - 7, y, 14, 1, PIEL_OSC);
  // peto
  r.poligono([[cx - 11, 21], [cx + 11, 21], [cx + 8, 35], [cx - 8, 35]], metal(cx - 11, cx + 11));
  r.rect(cx - 11, 21, 22, 1, [176, 184, 198]);
  r.disco(cx, 27, 2.6, OJO);
  // cinturón
  r.rect(cx - 12, 41, 24, 3, ARMA_OSC);
  r.rect(cx - 2, 41, 4, 3, OJO);

  // cabeza con casco
  r.disco(cx, 13, 6.5, esfera(PIEL_OSC, PIEL_CL, 30, (c, nx, ny) => (ny < -0.1 ? escalar(mezclar(c, ARMA, 0.7), 1.1) : c)));
  r.rect(cx - 1, 4, 2, 4, [160, 168, 182]);
  r.rect(cx - 4, 12, 3, 1, OJO);
  r.rect(cx + 2, 12, 3, 1, OJO);
  if (ataque) {
    r.rect(cx - 3, 15, 6, 4, [130, 20, 34]);
    for (const x of [-3, -1, 1]) { r.set(cx + x, 15, [255, 255, 240]); r.set(cx + x + 1, 18, [255, 255, 240]); }
  } else {
    r.rect(cx - 3, 16, 6, 2, [44, 16, 30]);
    for (const x of [-2, 0, 2]) r.set(cx + x, 16, [255, 255, 240]);
  }

  // brazos
  for (const s of [-1, 1]) {
    const ax = s < 0 ? cx - 27 : cx + 19;
    if (ataque) {
      r.sombrear(ax, 8, 8, 16, piel(ax, ax + 8));
      r.sombrear(ax - 1, 2, 10, 8, metal(ax - 1, ax + 9));
      for (let i = 0; i < 3; i++) r.linea(ax + 1 + i * 3, 2, ax + i * 3 + (s < 0 ? 0 : 2), -1, GARRA);
    } else {
      const sw = s * zancada * 3;
      r.sombrear(ax, 24 + sw, 8, 14, piel(ax, ax + 8));
      r.sombrear(ax - 1, 36 + sw, 10, 9, metal(ax - 1, ax + 9));
      for (let i = 0; i < 3; i++) r.linea(ax + i * 3 + 1, 45 + sw, ax + i * 3 + 1, 49 + sw, GARRA);
    }
  }
  // hombreras con púas
  for (const s of [-1, 1]) {
    const hx = cx + s * 19;
    r.poligono([[hx - 2, 17], [hx + 2, 17], [hx + s * 2, 10]], [170, 178, 192]);
    r.elipse(hx, 21, 7.5, 5, esfera(ARMA_OSC, [170, 178, 192], 60));
  }

  if (f === 3) r.tenir(zona, [255, 236, 236], 0.45);
  r.contorno(CONTORNO, zona);
}

function hoja(cuadros, dibujar) {
  const r = new Raster(64 * cuadros, 64);
  for (let f = 0; f < cuadros; f++) dibujar(r, f * 64, f);
  return r;
}

// =====================================================================
//  ARMA (vista en primera persona): 2 cuadros de 128x96 => reposo, disparo
// =====================================================================
function blaster(r, ox, disparo) {
  const cx = ox + 64, dy = disparo ? 5 : 0;
  const METAL = [70, 78, 96], OSC = [28, 32, 42], CLARO = [150, 160, 182];
  const ENERGIA = disparo ? [200, 252, 255] : [70, 210, 255];
  const GUANTE = [196, 200, 210];
  const zona = [ox, 0, 128, 96];

  // guante (detrás del arma)
  r.elipse(cx + 6, 96, 24, 12, esfera([80, 84, 96], [230, 234, 240], 20));
  for (let i = 0; i < 4; i++) r.elipse(cx - 24, 72 + dy + i * 6, 6, 3.5, esfera([90, 94, 106], GUANTE, 20));
  r.rect(cx + 8, 90, 18, 3, [230, 120, 40]);

  // cuerpo
  r.poligono([[cx - 26, 96], [cx + 26, 96], [cx + 13, 50 + dy], [cx - 13, 50 + dy]], cilindro(cx - 26, cx + 26, METAL));
  r.poligono([[cx - 6, 96], [cx + 6, 96], [cx + 4, 52 + dy], [cx - 4, 52 + dy]], cilindro(cx - 6, cx + 6, [104, 114, 136]));
  // celdas de energía
  for (const s of [-1, 1]) {
    const x = cx + s * 14 - 1;
    r.rect(x, 62 + dy, 3, 24, OSC);
    for (let i = 0; i < 5; i++) r.rect(x, 63 + dy + i * 5, 3, 3, ENERGIA);
  }
  // cañón
  r.poligono([[cx - 9, 52 + dy], [cx + 9, 52 + dy], [cx + 6, 28 + dy], [cx - 6, 28 + dy]], cilindro(cx - 9, cx + 9, [54, 60, 76]));
  for (const y of [34, 42]) {
    const w = Math.round(6 + ((y - 28) / 24) * 3) + 1;
    r.rect(cx - w, y + dy, w * 2, 2, CLARO);
    r.rect(cx - w, y + dy + 2, w * 2, 1, OSC);
  }
  // mira
  r.rect(cx - 2, 47 + dy, 4, 5, OSC);
  r.rect(cx - 1, 48 + dy, 2, 1, [255, 60, 60]);
  // emisor
  r.elipse(cx, 28 + dy, 7, 3, CLARO);
  r.elipse(cx, 28 + dy, 4.5, 2, ENERGIA);

  r.contorno([8, 10, 14], zona);

  if (disparo) {
    const fy = 22;
    for (let a = 0; a < 8; a++) {
      const ang = (a * Math.PI) / 4 + 0.2;
      const l = a % 2 ? 14 : 22;
      r.linea(cx, fy, cx + Math.cos(ang) * l, fy + Math.sin(ang) * l * 0.7, [140, 230, 255, 200]);
    }
    r.disco(cx, fy, 13, [90, 200, 255, 110]);
    r.disco(cx, fy, 9, [150, 235, 255, 220]);
    r.disco(cx, fy, 5, [255, 255, 255]);
  }
}

function plasma(centro, borde) {
  const r = new Raster(16, 16);
  r.filtrar((_, x, y) => {
    const d = Math.hypot(x + 0.5 - 8, y + 0.5 - 8) / 8;
    if (d >= 1) return null;
    const c = mezclar(centro, borde, clamp(d * 1.8));
    return [c[0], c[1], c[2], Math.pow(1 - d, 1.4) * 255];
  });
  return r;
}

// =====================================================================
console.log('Generando assets en', RAIZ);
guardar('texturas/pared.png', texturaPared());
const panel = texturaPanel();
guardar('texturas/pared_panel.png', panel.color);
guardar('texturas/pared_panel_emisivo.png', panel.emisivo);
guardar('texturas/piso.png', texturaPiso());
const techo = texturaTecho();
guardar('texturas/techo.png', techo.color);
guardar('texturas/techo_emisivo.png', techo.emisivo);
guardar('texturas/ventana.png', texturaVentana());

guardar('cielo/nebulosa.png', texturaNebulosa());
guardar('cielo/planeta.png', texturaPlaneta());

guardar('sprites/centinela.png', hoja(5, centinela));
guardar('sprites/bruto.png', hoja(5, bruto));
guardar('sprites/plasma_azul.png', plasma([255, 255, 255], [60, 190, 255]));
guardar('sprites/plasma_rojo.png', plasma([255, 250, 200], [255, 60, 40]));

const arma = new Raster(256, 96);
blaster(arma, 0, false);
blaster(arma, 128, true);
guardar('armas/blaster.png', arma);
console.log('Listo.');
