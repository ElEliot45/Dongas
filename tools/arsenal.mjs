// Assets de las armas: vistas en primera persona (HUD), objetos para recoger
// (que también sirven de iconos del inventario) y efectos.
//
// Hojas del HUD: cuadros de 240x144 en horizontal. Las armas se ven desde la
// DERECHA, como en un shooter moderno: entran por la esquina inferior derecha
// (el cuadro va pegado al borde derecho de la pantalla) y apuntan hacia la mira.
// Como miras a lo largo del cañón desde atrás, la boca NO se ve de frente: el
// cañón termina en un corte, sin agujero.
//
// Las medidas se escriben en "unidades de diseño" (el cuadro mide 160x96) y se
// multiplican por S: así se puede agrandar todo cambiando un solo número.
// Todas las armas apuntan a la misma PUNTA del cuadro; el juego la lee para
// saber de dónde salen los rayos (ver src/ui/hud.js → puntaArma).
//   blaster.png       2 cuadros: reposo, disparo
//   escopeta.png      3 cuadros: reposo, disparo, recarga (abierta)
//   laser.png         2 cuadros: reposo, disparando
//   lanzacohetes.png  2 cuadros: reposo, disparo
//   espada.png        3 cuadros: reposo, golpe A (barrido), golpe B (final)
import { Raster, fbm, mezclar, escalar, clamp } from './lib/raster.mjs';
import { esfera, barra, fogonazo } from './lib/sombreado.mjs';

const CONTORNO = [8, 10, 14];
// piel del extraterrestre (los tentáculos que sostienen las armas)
const PIEL = [112, 184, 70];
const PIEL_OSC = [26, 64, 28];
const PIEL_ESF = esfera(PIEL_OSC, PIEL, 50);
const VENTOSA = [214, 244, 170];
const VENTOSA_CENTRO = [82, 136, 54];
const S = 1.5;                 // escala: unidades de diseño → píxeles
const W = 160 * S, H = 96 * S; // 240 x 144

/**
 * Cada cuadro se dibuja en su propio lienzo (así lo que sale por la esquina se
 * recorta y no invade al vecino) y luego se copia a la hoja.
 */
function hojaArma(cuadros, dibujar) {
  const hoja = new Raster(W * cuadros, H);
  for (let f = 0; f < cuadros; f++) {
    const r = new Raster(W, H);
    dibujar(r, 0, f);
    hoja.copiarDe(r, f * W, 0);
  }
  return hoja;
}

// ---------------------------------------------------------------------------
//  Geometría de "arma en diagonal"
// ---------------------------------------------------------------------------
/**
 * Eje de un arma: de la culata A (cerca de la cámara, abajo a la derecha) a la
 * boca B. Las piezas se describen en coordenadas (t, s):
 *   t = 0..1 a lo largo del eje (0 = culata, 1 = boca)
 *   s = -1..1 a lo ancho (s > 0 es el lado de arriba)
 * El ancho pasa de anchoA a anchoB: eso da la perspectiva (lo cercano es grande).
 */
function eje(A, B, anchoA, anchoB) {
  // A, B y los anchos vienen en unidades de diseño; de aquí salen píxeles
  A = [A[0] * S, A[1] * S];
  B = [B[0] * S, B[1] * S];
  anchoA *= S;
  anchoB *= S;
  const dx = B[0] - A[0], dy = B[1] - A[1], L = Math.hypot(dx, dy);
  const ux = dx / L, uy = dy / L;
  const nx = -uy, ny = ux; // perpendicular: con la boca arriba a la izquierda, apunta arriba a la derecha
  const medio = (t) => (anchoA + (anchoB - anchoA) * t) / 2;
  return {
    u: [ux, uy], n: [nx, ny], medio,
    angulo: Math.atan2(ny, nx),
    p(t, s = 0) {
      const w = medio(t);
      return [A[0] + dx * t + nx * s * w, A[1] + dy * t + ny * s * w];
    },
    /** Inversa de p(): de un píxel a (t, s). */
    ts(x, y) {
      const rx = x + 0.5 - A[0], ry = y + 0.5 - A[1];
      const t = (rx * ux + ry * uy) / L;
      return [t, (rx * nx + ry * ny) / medio(t)];
    },
  };
}

/** Pieza con volumen entre (t0..t1, s0..s1): se aclara hacia `brillo` (0 = abajo, 1 = arriba). */
function pieza(r, e, t0, t1, s0, s1, base, { brillo = 0.72, min = 0.45, max = 1.25 } = {}) {
  r.poligono([e.p(t0, s0), e.p(t1, s0), e.p(t1, s1), e.p(t0, s1)], (x, y) => {
    const k = (e.ts(x, y)[1] - s0) / (s1 - s0);
    const luz = clamp(1 - Math.abs(k - brillo) * 1.6);
    return escalar(base, min + luz * (max - min));
  });
}

/** Pieza plana de un color (franjas, luces, detalles). */
function plano(r, e, t0, t1, s0, s1, color) {
  r.poligono([e.p(t0, s0), e.p(t1, s0), e.p(t1, s1), e.p(t0, s1)], color);
}

function elipseRot(r, cx, cy, a, b, ang, color, lados = 28) {
  const ca = Math.cos(ang), sa = Math.sin(ang), pts = [];
  for (let i = 0; i < lados; i++) {
    const q = (i / lados) * Math.PI * 2;
    const x = Math.cos(q) * a, y = Math.sin(q) * b;
    pts.push([cx + x * ca - y * sa, cy + x * sa + y * ca]);
  }
  r.poligono(pts, color);
}

/** Cara de un tubo en t (boca o recámara): elipse perpendicular al eje. */
function cara(r, e, t, s0, s1, color, k = 1, prof = 0.42) {
  const [cx, cy] = e.p(t, (s0 + s1) / 2);
  const a = ((e.medio(t) * (s1 - s0)) / 2) * k;
  elipseRot(r, cx, cy, a, a * prof, e.angulo, color);
}

/** Punto y tangente de una curva de Bézier cúbica en t. */
function bezier(p0, p1, p2, p3, t) {
  const a = 1 - t;
  const punto = [0, 1].map((i) => a * a * a * p0[i] + 3 * a * a * t * p1[i] + 3 * a * t * t * p2[i] + t * t * t * p3[i]);
  const tang = [0, 1].map((i) => 3 * a * a * (p1[i] - p0[i]) + 6 * a * t * (p2[i] - p1[i]) + 3 * t * t * (p3[i] - p2[i]));
  return [punto, tang];
}

/**
 * Tentáculo: una curva de Bézier de p0 (base gruesa, radio r0) a p3 (punta,
 * radio r1), dibujada como discos sombreados que se solapan (parece segmentado).
 * Las ventosas van en el lado `lado` (+1 / -1) de la curva.
 */
function tentaculo(r, p0, p1, p2, p3, r0, r1, lado = 1) {
  const largo = Math.hypot(p3[0] - p0[0], p3[1] - p0[1]) + Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
  const pasos = Math.ceil(largo * 1.2) + 8;
  for (let i = 0; i <= pasos; i++) {
    const t = i / pasos;
    const [[x, y]] = bezier(p0, p1, p2, p3, t);
    r.disco(x, y, r0 + (r1 - r0) * t, PIEL_ESF);
  }
  for (let t = 0.2; t < 0.9; t += 0.16) {
    const [[x, y], [tx, ty]] = bezier(p0, p1, p2, p3, t);
    const l = Math.hypot(tx, ty) || 1;
    const rad = r0 + (r1 - r0) * t;
    const vx = x + (-ty / l) * rad * 0.55 * lado, vy = y + (tx / l) * rad * 0.55 * lado;
    r.disco(vx, vy, Math.max(0.9, rad * 0.34), VENTOSA);
    if (rad > 3) r.disco(vx, vy, rad * 0.14, VENTOSA_CENTRO);
  }
}

/**
 * Un solo tentáculo dibujado en tramos de Bézier encadenados. `puntos` son
 * grupos de 4 (el último punto de un tramo es el primero del siguiente); el
 * grosor baja de r0 a r1 a lo largo de todo el tentáculo.
 */
function tentaculoLargo(r, tramos, r0, r1, lado = 1) {
  tramos.forEach((t, i) => {
    const a = r0 + ((r1 - r0) * i) / tramos.length;
    const b = r0 + ((r1 - r0) * (i + 1)) / tramos.length;
    tentaculo(r, t[0], t[1], t[2], t[3], a, b, lado);
  });
}

/**
 * "Mano" del extraterrestre: un solo tentáculo que sube desde abajo a la
 * derecha, da una vuelta a la empuñadura en (x, y) y enrosca la punta.
 */
function mano(r, x, y, k = S) {
  x -= 6 * k; // se enrosca un poco más arriba que la empuñadura, para que se vea
  y -= 14 * k;
  const P = (dx, dy) => [x + dx * k, y + dy * k];
  tentaculoLargo(r, [
    [P(30, 54), P(26, 34), P(14, 18), P(5, 7)],      // sube desde abajo
    [P(5, 7), P(-3, -4), P(-18, -3), P(-15, 9)],     // rodea la empuñadura
    [P(-15, 9), P(-12, 19), P(-1, 18), P(-3, 11)],   // la punta se enrosca
  ], 11 * k, 1.5 * k);
}

/** Empuñadura que baja desde el arma (en t, del lado de abajo). Devuelve dónde va la mano. */
function empunadura(r, e, t, largo, ancho, color) {
  largo *= S;
  ancho *= S;
  const [x, y] = e.p(t, -0.85);
  r.poligono([[x - ancho / 2, y - 2 * S], [x + ancho / 2, y - 2 * S], [x + ancho / 2 + largo * 0.35, y + largo], [x - ancho / 2 + largo * 0.35, y + largo]], color);
  return [x + largo * 0.08 + 2 * S, y + largo * 0.18];
}

// ---------------------------------------------------------------------------
//  BLASTER (energía propia)
// ---------------------------------------------------------------------------
function blaster(r, ox, f) {
  const disparo = f === 1, k = disparo ? 5 : 0;
  const e = eje([ox + 178 + k, 116 + k], [ox + 38 + k, 40 + k], 58, 18);
  const METAL = [70, 78, 96], OSC = [28, 32, 42], CLARO = [150, 160, 182];
  const ENERGIA = disparo ? [200, 252, 255] : [70, 210, 255];

  const agarre = empunadura(r, e, 0.42, 30, 14, [44, 48, 60]);
  pieza(r, e, 0, 0.64, -1, 1, METAL);
  plano(r, e, 0.02, 0.6, 0.55, 0.7, CLARO);                  // canto superior
  for (let i = 0; i < 5; i++) plano(r, e, 0.1 + i * 0.09, 0.15 + i * 0.09, -0.6, -0.15, ENERGIA); // celdas
  plano(r, e, 0.08, 0.56, -0.66, -0.6, OSC);
  pieza(r, e, 0.58, 1, -0.6, 0.5, [54, 60, 76]);              // cañón
  for (const t of [0.72, 0.84]) plano(r, e, t, t + 0.03, -0.62, 0.52, CLARO);
  plano(r, e, 0.42, 0.5, 1, 1.5, OSC);                        // mira
  plano(r, e, 0.44, 0.48, 1.2, 1.4, [255, 60, 60]);
  // punta del cañón: un emisor que brilla por el costado (la boca mira lejos de ti)
  pieza(r, e, 0.93, 1, -0.68, 0.58, CLARO);
  plano(r, e, 0.95, 0.98, -0.3, 0.2, ENERGIA);
  mano(r, agarre[0], agarre[1]);

  r.contorno(CONTORNO, [ox * S, 0, W, H]);
  if (disparo) {
    const [x, y] = e.p(1.07, -0.05);
    fogonazo(r, x, y, 12 * S, [[90, 200, 255], [150, 235, 255], [255, 255, 255]]);
  }
}

// ---------------------------------------------------------------------------
//  ESCOPETA DE DOBLE CAÑÓN (cartuchos). Se abre para recargar.
// ---------------------------------------------------------------------------
const MADERA = [118, 74, 44];
const ACERO = [84, 86, 92];

function escopeta(r, ox, f) {
  if (f === 2) return escopetaAbierta(r, ox);
  const k = f === 1 ? 1 : 0;
  // al disparar, el arma retrocede (abajo a la derecha) y la boca sube
  const e = eje([ox + 180 + k * 5, 118 + k * 6], [ox + 34 + k * 6, 40 + k * 2], 54, 22);

  // culata y empuñadura de madera (salen por abajo)
  const agarre = empunadura(r, e, 0.3, 26, 16, escalar(MADERA, 0.8));
  pieza(r, e, -0.1, 0.2, -1.05, 0.9, MADERA);
  // cajón de mecanismos con grabado
  pieza(r, e, 0.17, 0.33, -1.1, 1.05, [150, 150, 158]);
  for (let i = 0; i < 3; i++) plano(r, e, 0.2 + i * 0.04, 0.215 + i * 0.04, -0.6, 0.6, [110, 110, 118]);
  plano(r, e, 0.17, 0.33, 0.85, 1.05, [196, 198, 206]);
  // guardamanos de madera bajo los cañones
  pieza(r, e, 0.33, 0.6, -1.25, -0.35, MADERA, { brillo: 0.4 });
  for (let i = 0; i < 5; i++) plano(r, e, 0.36 + i * 0.045, 0.375 + i * 0.045, -1.2, -0.85, escalar(MADERA, 0.6));
  // dos cañones lado a lado (desde la derecha se ven uno sobre otro)
  pieza(r, e, 0.32, 1, -0.95, 0.02, ACERO);
  pieza(r, e, 0.32, 1, 0.02, 0.98, ACERO);
  plano(r, e, 0.32, 1, -0.03, 0.06, [40, 40, 44]);           // unión entre cañones
  plano(r, e, 0.32, 1, 0.72, 0.86, [150, 152, 160]);         // brillo del cañón de arriba
  plano(r, e, 0.94, 0.965, 0.75, 1.12, [210, 210, 200]);     // punto de mira
  plano(r, e, 0.975, 1, -0.95, 0.98, [62, 64, 70]);            // canto de las bocas (se ven de lado)
  // el tentáculo de la otra "mano", enroscado en el guardamanos desde abajo
  const [lx, ly] = e.p(0.6, -1.45);
  const L = (dx, dy) => [lx + dx * S, ly + dy * S];
  tentaculoLargo(r, [
    [L(14, 30), L(-4, 16), L(-10, -2), L(2, -10)], // sube y rodea el guardamanos
    [L(2, -10), L(10, -14), L(14, -4), L(8, -3)],   // punta enroscada
  ], 7 * S, 1.5 * S);
  mano(r, agarre[0], agarre[1]);

  r.contorno(CONTORNO, [ox * S, 0, W, H]);
  if (f === 1) {
    for (const s of [-0.5, 0.5]) {
      const [fx, fy] = e.p(1.06, s);
      r.disco(fx, fy, 10 * S, [255, 150, 40, 120]);
    }
    const [x, y] = e.p(1.1, 0);
    fogonazo(r, x, y, 17 * S, [[255, 120, 30], [255, 200, 90], [255, 255, 230]]);
  }
}

/** Cuadro de recarga: la escopeta abierta por la bisagra, con dos cartuchos en la recámara. */
function escopetaAbierta(r, ox) {
  // cuerpo bajado y girado hacia la izquierda
  const e = eje([ox + 176, 108], [ox + 64, 40], 54, 22);
  const agarre = empunadura(r, e, 0.3, 24, 16, escalar(MADERA, 0.8));
  pieza(r, e, -0.1, 0.22, -1.05, 0.9, MADERA);
  pieza(r, e, 0.2, 0.42, -1.1, 1.05, [150, 150, 158]);
  plano(r, e, 0.2, 0.42, 0.85, 1.05, [196, 198, 206]);

  // los cañones giran sobre la bisagra y apuntan al suelo, a la izquierda
  const [hx, hy] = e.p(0.42, -0.9);
  const c = eje([hx / S + 2, hy / S - 10], [ox + 18, 100], 26, 18);
  pieza(r, c, 0, 1, -1, 0.02, ACERO);
  pieza(r, c, 0, 1, 0.02, 1, ACERO);
  pieza(r, c, 0.12, 0.6, -1.4, -0.5, MADERA, { brillo: 0.4 });
  plano(r, c, 0, 1, 0.7, 0.85, [150, 152, 160]);
  // recámaras a la vista con las bases de los cartuchos
  for (const [s0, s1] of [[-1, 0.02], [0.02, 1]]) {
    cara(r, c, 0, s0, s1, [170, 172, 180], 1, 0.75);
    cara(r, c, 0, s0, s1, [214, 170, 70], 0.78, 0.75);   // latón
    cara(r, c, 0, s0, s1, [190, 40, 34], 0.48, 0.75);    // cartucho rojo
  }
  mano(r, agarre[0], agarre[1]);
  r.contorno(CONTORNO, [ox * S, 0, W, H]);
}

// ---------------------------------------------------------------------------
//  RAYO LÁSER continuo (celdas)
// ---------------------------------------------------------------------------
function laser(r, ox, f) {
  const activo = f === 1, k = activo ? 2 : 0;
  const e = eje([ox + 178 + k, 114 + k], [ox + 38 + k, 40 + k], 64, 14);
  const BLANCO = [200, 205, 216];
  const MAGENTA = activo ? [255, 170, 210] : [255, 60, 140];

  const agarre = empunadura(r, e, 0.42, 28, 14, [150, 156, 170]);
  pieza(r, e, 0, 0.62, -1, 1, BLANCO);
  // aletas de disipación sobre el cuerpo
  for (let i = 0; i < 4; i++) {
    const t = 0.12 + i * 0.1;
    r.poligono([e.p(t, 0.95), e.p(t + 0.05, 0.95), e.p(t + 0.02, 1.45)], [120, 124, 136]);
  }
  plano(r, e, 0.05, 0.58, -0.2, -0.05, [74, 78, 92]);          // ranura
  plano(r, e, 0.1, 0.55, -0.7, -0.55, MAGENTA);                // bobinas
  plano(r, e, 0.1, 0.55, 0.28, 0.4, MAGENTA);
  pieza(r, e, 0.58, 1, -0.5, 0.5, [96, 102, 118]);             // cañón fino
  for (const t of [0.7, 0.8, 0.9]) plano(r, e, t, t + 0.02, -0.55, 0.55, MAGENTA);
  // dos puntas de enfoque al final del cañón (el emisor mira lejos de ti)
  r.poligono([e.p(0.92, 0.5), e.p(1.06, 0.3), e.p(1.06, 0.1), e.p(0.92, 0.1)], [170, 176, 190]);
  r.poligono([e.p(0.92, -0.5), e.p(1.06, -0.3), e.p(1.06, -0.1), e.p(0.92, -0.1)], [130, 136, 150]);
  plano(r, e, 0.95, 1.04, -0.08, 0.08, MAGENTA);
  mano(r, agarre[0], agarre[1]);

  r.contorno(CONTORNO, [ox * S, 0, W, H]);
  if (activo) {
    const [x, y] = e.p(1.08, 0);
    r.disco(x, y, 11 * S, [255, 60, 140, 90]);
    r.disco(x, y, 7 * S, [255, 150, 200, 210]);
    r.disco(x, y, 3.5 * S, [255, 255, 255]);
  }
}

// ---------------------------------------------------------------------------
//  LANZACOHETES (cohetes): futurista, con un bloque de 4 cañones (2x2)
// ---------------------------------------------------------------------------
function lanzacohetes(r, ox, f) {
  const disparo = f === 1, k = disparo ? 7 : 0;
  const e = eje([ox + 176 + k, 124 + k], [ox + 44 + k, 46 + k], 80, 48);
  const CASCO = [190, 196, 210], OSC = [48, 52, 64], TUBO = [92, 98, 112];
  const CIAN = disparo ? [200, 255, 255] : [60, 230, 255];

  const agarre = empunadura(r, e, 0.5, 26, 14, OSC);
  // carcasa blanca con panel oscuro, luces de carga y franja luminosa
  pieza(r, e, 0, 0.7, -1, 1, CASCO);
  plano(r, e, 0.05, 0.66, -0.5, 0.15, OSC);
  for (let i = 0; i < 4; i++) plano(r, e, 0.1 + i * 0.13, 0.17 + i * 0.13, -0.36, 0.02, CIAN);
  plano(r, e, 0.02, 0.68, 0.74, 0.84, CIAN);
  // aletas de ventilación abajo
  for (let i = 0; i < 3; i++) {
    r.poligono([e.p(0.14 + i * 0.14, -1), e.p(0.24 + i * 0.14, -1), e.p(0.2 + i * 0.14, -1.35)], OSC);
  }
  // mira holográfica
  pieza(r, e, 0.42, 0.58, 1, 1.3, OSC);
  r.poligono([e.p(0.47, 1.3), e.p(0.56, 1.3), e.p(0.56, 1.85), e.p(0.47, 1.85)], [60, 230, 255, 90]);
  plano(r, e, 0.5, 0.53, 1.45, 1.7, [200, 255, 255]);
  // bloque de 4 tubos (2x2). Desde atrás a la derecha se ven los dos del lado
  // cercano, uno sobre otro, y por encima asoma la fila de arriba del lado lejano.
  pieza(r, e, 0.68, 1, 0.98, 1.42, escalar(TUBO, 0.8));      // tubo de arriba, lado lejano
  plano(r, e, 0.68, 1, 0.96, 1.02, OSC);
  pieza(r, e, 0.66, 1, -0.98, -0.03, TUBO);
  pieza(r, e, 0.66, 1, 0.03, 0.98, TUBO);
  plano(r, e, 0.66, 1, -0.05, 0.05, OSC);                    // ranura entre tubos
  plano(r, e, 0.66, 0.73, -1.06, 1.48, OSC);                 // abrazadera trasera
  plano(r, e, 0.86, 0.9, -1.02, 1.46, CIAN);                 // anillo luminoso
  plano(r, e, 0.97, 1, -0.98, 1.42, escalar(TUBO, 0.6));     // canto de las bocas
  const [cx, cy] = e.p(1, 0);
  const [ux, uy] = e.u;
  mano(r, agarre[0], agarre[1]);

  r.contorno(CONTORNO, [ox * S, 0, W, H]);
  if (disparo) {
    const x = cx + ux * 8 * S, y = cy + uy * 8 * S; // delante de los tubos
    for (const [dx, dy, rad] of [[-14, -4, 8], [10, -14, 7], [-4, -18, 9], [8, 4, 6]]) {
      r.disco(x + dx * S, y + dy * S, rad * S, [150, 170, 190, 130]); // humo
    }
    fogonazo(r, x, y, 15 * S, [[60, 200, 255], [255, 190, 90], [255, 250, 230]]);
  }
}

// ---------------------------------------------------------------------------
//  HOJA GEMELA: espada de energía estilo katar (sin munición).
//  Se agarra por una barra transversal en el centro de un marco ancho; del
//  frente del marco salen dos filos de energía que se juntan en una sola punta.
// ---------------------------------------------------------------------------
const HOJA = { halo: [60, 255, 150, 80], relleno: [70, 255, 160, 70], filo: [150, 255, 205], nucleo: [240, 255, 245] };
const MARCO = [70, 76, 90];

/** Cuña: triángulo desde la base G (entre los desplazamientos s0..s1) hasta la punta T (+sT). */
function cuna(r, G, T, n, s0, s1, sT, color) {
  r.poligono([[G[0] + n[0] * s0, G[1] + n[1] * s0], [G[0] + n[0] * s1, G[1] + n[1] * s1], [T[0] + n[0] * sT, T[1] + n[1] * sT]], color);
}

/** Estela del barrido: abanico verde entre dos posiciones de la punta. */
function estela(r, gx, gy, desde, hasta) {
  const pts = [[gx, gy]];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    pts.push([desde[0] + (hasta[0] - desde[0]) * t, desde[1] + (hasta[1] - desde[1]) * t - Math.sin(t * Math.PI) * 14 * S]);
  }
  r.poligono(pts, [80, 255, 170, 55]);
}

/**
 * Katar de energía. M = centro del agarre (donde va el puño), T = punta.
 * u = eje hacia la punta, n = perpendicular (el ancho del marco).
 */
function katar(r, M, T, { k = 1, conMano = true, zona } = {}) {
  const l = Math.hypot(T[0] - M[0], T[1] - M[1]);
  const u = [(T[0] - M[0]) / l, (T[1] - M[1]) / l];
  const n = [-u[1], u[0]];
  const P = (a, b) => [M[0] + u[0] * a + n[0] * b, M[1] + u[1] * a + n[1] * b]; // a lo largo, a lo ancho
  const Wm = 13 * k; // medio ancho del marco: la parte más ancha del arma

  // dos largueros laterales que rodean la mano, con una franja verde
  for (const s of [-1, 1]) {
    const [x0, y0] = P(-15 * k, s * Wm), [x1, y1] = P(8 * k, s * Wm);
    barra(r, x0, y0, x1, y1, 5 * k, MARCO);
    const [g0x, g0y] = P(-10 * k, s * Wm), [g1x, g1y] = P(2 * k, s * Wm);
    barra(r, g0x, g0y, g1x, g1y, 1.5 * k, [60, 220, 140]);
  }
  // barra transversal del agarre (el puño la rodea)
  const [ax, ay] = P(0, -Wm), [bx, by] = P(0, Wm);
  barra(r, ax, ay, bx, by, 5 * k, [40, 44, 52]);
  if (conMano) {
    // un solo tentáculo: llega desde abajo, rodea la barra y enrosca la punta
    tentaculoLargo(r, [
      [[M[0] + 26 * k, M[1] + 46 * k], [M[0] + 20 * k, M[1] + 28 * k], [M[0] + 10 * k, M[1] + 14 * k], P(-8 * k, 2 * k)],
      [P(-8 * k, 2 * k), P(-3 * k, -9 * k), P(7 * k, -5 * k), P(4 * k, 5 * k)],
      [P(4 * k, 5 * k), P(1 * k, 11 * k), P(-4 * k, 8 * k), P(-2 * k, 4 * k)],
    ], 11 * k, 1.5 * k);
  }
  // placa frontal: la parte ancha de donde nacen los filos, con dos emisores
  r.poligono([P(6 * k, -Wm - 3 * k), P(6 * k, Wm + 3 * k), P(12 * k, Wm + 1 * k), P(12 * k, -Wm - 1 * k)], [150, 156, 172]);
  for (const s of [-1, 1]) {
    const [x, y] = P(10 * k, s * (Wm - 2 * k));
    r.disco(x, y, 2.5 * k, [40, 44, 52]);
  }
  if (zona) r.contorno(CONTORNO, zona);

  // hoja: dos filos que salen de los extremos de la placa y se juntan en la punta
  const B = P(12 * k, 0);
  const Tf = [T[0] + u[0] * 2 * k, T[1] + u[1] * 2 * k];
  for (const lado of [1, -1]) cuna(r, B, Tf, n, 0, lado * (Wm + 4 * k), 0, HOJA.halo);
  for (const lado of [1, -1]) cuna(r, B, T, n, 0, lado * (Wm - 3 * k), 0, HOJA.relleno);
  for (const lado of [1, -1]) {
    cuna(r, B, T, n, lado * (Wm - 4 * k), lado * (Wm + 1 * k), 0, HOJA.filo);
    cuna(r, B, T, n, lado * (Wm - 2.5 * k), lado * (Wm - 0.5 * k), 0, HOJA.nucleo);
  }
}

function espada(r, ox, f) {
  // [centro del agarre, punta] en unidades de diseño → píxeles
  const px = ([x, y]) => [x * S, y * S];
  const poses = [
    [[ox + 128, 82], [ox + 66, 4]],   // reposo: en alto, en la esquina derecha
    [[ox + 140, 64], [ox + 24, 38]],  // golpe A: barrido horizontal
    [[ox + 96, 86], [ox + 22, 96]],   // golpe B: termina abajo a la izquierda
  ].map(([a, b]) => [px(a), px(b)]);
  const [agarre, punta] = poses[f];
  if (f === 1) estela(r, agarre[0], agarre[1], poses[0][1], punta);
  if (f === 2) estela(r, agarre[0], agarre[1], poses[1][1], punta);
  katar(r, agarre, punta, { k: S, zona: [ox * S, 0, W, H] });
}

// ---------------------------------------------------------------------------
//  OBJETOS para recoger / iconos del inventario: 8 cuadros de 32x32
//  0 blaster · 1 escopeta · 2 láser · 3 lanzacohetes · 4 hoja gemela
//  5 caja de cartuchos · 6 celda de energía · 7 caja de cohetes
// ---------------------------------------------------------------------------
const ICONOS = [
  (r, o) => { // blaster
    r.rect(o + 6, 12, 16, 7, [80, 88, 108]);
    r.rect(o + 22, 13, 7, 4, [54, 60, 76]);
    r.poligono([[o + 8, 19], [o + 14, 19], [o + 12, 27], [o + 6, 27]], [60, 66, 80]);
    r.rect(o + 9, 14, 10, 2, [70, 210, 255]);
  },
  (r, o) => { // escopeta de doble cañón
    r.rect(o + 12, 10, 18, 2, [110, 112, 120]);
    r.rect(o + 12, 12, 18, 2, [70, 72, 78]);
    r.rect(o + 15, 14, 9, 2, MADERA);
    r.rect(o + 8, 10, 5, 5, [150, 150, 158]);
    r.poligono([[o + 9, 13], [o + 1, 17], [o + 1, 23], [o + 5, 23], [o + 11, 15]], MADERA);
    r.rect(o + 9, 15, 2, 3, [60, 60, 66]);
  },
  (r, o) => { // láser
    r.rect(o + 5, 12, 18, 6, [200, 205, 216]);
    r.rect(o + 23, 13, 7, 3, [96, 102, 118]);
    r.rect(o + 7, 14, 14, 1, [255, 60, 140]);
    r.poligono([[o + 10, 18], [o + 15, 18], [o + 13, 25], [o + 8, 25]], [150, 156, 170]);
    for (let i = 0; i < 3; i++) r.rect(o + 8 + i * 4, 10, 2, 2, [120, 124, 136]);
  },
  (r, o) => { // lanzacohetes de 4 cañones
    r.rect(o + 2, 11, 17, 10, [190, 196, 210]);
    r.rect(o + 2, 15, 17, 3, [48, 52, 64]);
    r.rect(o + 4, 12, 13, 1, [60, 230, 255]);
    r.rect(o + 18, 9, 12, 6, [92, 98, 112]);
    r.rect(o + 18, 16, 12, 6, [92, 98, 112]);
    r.rect(o + 28, 10, 2, 4, [14, 16, 20]);
    r.rect(o + 28, 17, 2, 4, [14, 16, 20]);
    r.rect(o + 22, 9, 2, 13, [60, 230, 255]);
    r.rect(o + 8, 21, 4, 6, [48, 52, 64]);
    r.rect(o + 8, 7, 6, 4, [48, 52, 64]);
    r.rect(o + 9, 8, 4, 2, [60, 230, 255]);
  },
  (r, o) => { // hoja gemela (katar)
    katar(r, [o + 8, 25], [o + 30, 2], { k: 0.42, conMano: false, zona: [o, 0, 32, 32] });
  },
  (r, o) => { // cartuchos
    for (let i = 0; i < 4; i++) {
      r.rect(o + 7 + i * 5, 8, 4, 8, [200, 50, 40]);
      r.rect(o + 7 + i * 5, 14, 4, 2, [220, 180, 80]);
    }
    r.rect(o + 5, 15, 22, 12, [110, 70, 50]);
    r.rect(o + 5, 15, 22, 2, [150, 100, 70]);
    r.rect(o + 12, 19, 8, 4, [255, 140, 40]);
  },
  (r, o) => { // celda de energía
    r.rect(o + 10, 7, 12, 21, [120, 124, 136]);
    r.rect(o + 13, 4, 6, 3, [90, 94, 106]);
    r.rect(o + 12, 10, 8, 15, [255, 60, 140]);
    r.rect(o + 13, 11, 2, 13, [255, 170, 210]);
  },
  (r, o) => { // cohetes
    for (const x of [8, 18]) {
      r.rect(o + x, 7, 5, 12, [150, 156, 160]);
      r.poligono([[o + x, 7], [o + x + 5, 7], [o + x + 2.5, 2]], [220, 50, 40]);
    }
    r.rect(o + 4, 16, 24, 12, [84, 100, 72]);
    r.rect(o + 4, 16, 24, 2, [120, 140, 104]);
    r.rect(o + 6, 20, 20, 3, [236, 194, 40]);
  },
];

function objetos() {
  const r = new Raster(32 * ICONOS.length, 32);
  ICONOS.forEach((dibujar, i) => {
    dibujar(r, i * 32);
    if (i !== 4) r.contorno(CONTORNO, [i * 32, 0, 32, 32]); // la espada pone su contorno antes de las hojas
  });
  return r;
}

// ---------------------------------------------------------------------------
//  EFECTOS
// ---------------------------------------------------------------------------
/** Explosión: 5 cuadros de 64x64 (bola de fuego → humo). */
function explosion() {
  const r = new Raster(64 * 5, 64);
  const radios = [10, 18, 24, 28, 30];
  for (let f = 0; f < 5; f++) {
    const R = radios[f], temperatura = 1 - f / 4;
    r.sombrear(f * 64, 0, 64, 64, (x, y) => {
      const dx = x + 0.5 - (f * 64 + 32), dy = y + 0.5 - 32;
      const n = fbm(x / 6, y / 6, { escala: 1e6, octavas: 3, semilla: 40 + f });
      const borde = Math.hypot(dx, dy) / R + (n - 0.5) * 0.7;
      if (borde > 1) return null;
      const calor = clamp(1 - borde) * (1.3 * temperatura + 0.15);
      const c = calor > 0.75 ? mezclar([255, 220, 120], [255, 255, 235], (calor - 0.75) * 4)
        : calor > 0.45 ? mezclar([255, 120, 30], [255, 220, 120], (calor - 0.45) / 0.3)
        : calor > 0.2 ? mezclar([150, 50, 30], [255, 120, 30], (calor - 0.2) / 0.25)
        : [72, 66, 62];
      return [c[0], c[1], c[2], 255 * clamp((1 - borde) * 3) * (f === 4 ? 0.7 : 1)];
    });
  }
  return r;
}

/**
 * Textura del rayo láser (16x64). A lo ancho (u) va del núcleo blanco al borde
 * magenta; a lo largo (v) tiene un pulso que se puede repetir.
 */
function rayoLaser() {
  const r = new Raster(16, 64);
  r.filtrar((_, x, y) => {
    const t = Math.abs(x + 0.5 - 8) / 8;
    const c = mezclar([255, 255, 255], [255, 50, 140], clamp(t * 1.8));
    const pulso = 0.8 + 0.2 * Math.sin((y / 64) * Math.PI * 8);
    return [c[0] * pulso, c[1] * pulso, c[2] * pulso, Math.pow(1 - t, 1.5) * 255];
  });
  return r;
}

export function generarArsenal(guardar, { plasma }) {
  guardar('armas/blaster.png', hojaArma(2, blaster));
  guardar('armas/escopeta.png', hojaArma(3, escopeta));
  guardar('armas/laser.png', hojaArma(2, laser));
  guardar('armas/lanzacohetes.png', hojaArma(2, lanzacohetes));
  guardar('armas/espada.png', hojaArma(3, espada));
  guardar('sprites/objetos.png', objetos());
  guardar('sprites/explosion.png', explosion());
  guardar('sprites/cohete.png', plasma([255, 255, 220], [255, 120, 30]));
  guardar('sprites/chispa.png', plasma([255, 255, 200], [255, 170, 40]));
  guardar('sprites/rayo_laser.png', rayoLaser());
}
