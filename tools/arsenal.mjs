// Assets de las armas: vistas en primera persona (HUD), objetos para recoger
// (que también sirven de iconos del inventario) y efectos.
//
// Hojas del HUD: cuadros de 240x144 en horizontal. Cada arma es un modelo 3D
// sencillo que se proyecta con una cámara común (ver lib/escena3d.mjs): entra
// por la esquina inferior derecha, apunta hacia el fondo y se le ven el costado
// IZQUIERDO y la parte de arriba. La boca mira lejos de ti: su agujero no se ve.
// Todas ponen la boca en el mismo píxel (PUNTA); el juego la usa para saber de
// dónde salen los rayos (ver src/ui/hud.js → puntaArma).
//   blaster.png       2 cuadros: reposo, disparo
//   escopeta.png      3 cuadros: reposo, disparo, recarga (abierta)
//   laser.png         2 cuadros: reposo, disparando
//   lanzacohetes.png  2 cuadros: reposo, disparo
//   espada.png        8 cuadros de 400x256: reposo, golpe (4), sacarla (3)
//   mano_libre.png    1 cuadro de 150x150: el otro tentáculo, para la espada
import { Raster, rng, fbm, mezclar, escalar, clamp } from './lib/raster.mjs';
import { barra, fogonazo } from './lib/sombreado.mjs';
import { Escena3D, circulo, chaflan } from './lib/escena3d.mjs';

const CONTORNO = [8, 10, 14];
// piel del extraterrestre (los tentáculos que sostienen las armas)
const PIEL = [104, 176, 64];
const VENTOSA = [206, 236, 160];
const W = 240, H = 144; // tamaño de un cuadro
const S = 1.5;          // escala de los fogonazos

// Cámara común. A 1080p el HUD escala x4 y el cuadro empieza en el píxel
// (244, 113) de una pantalla de 480x270: el centro de la pantalla (240, 135),
// que es el punto de fuga, cae en (-4, 22) del cuadro.
const CAMARA = { foco: 240, centro: [-4, 22] };
/** Píxel del cuadro donde cae la boca. Si lo cambias, cambia PUNTA_ARMA en src/ui/hud.js. */
const PUNTA = [70, 62];
/** Pose de todas las armas de fuego: se ve el costado izquierdo y la parte de arriba. */
const POSE = { guinada: 21, cabeceo: 8, pixel: PUNTA, prof: 46 };

/** Retroceso del cuadro de disparo: el arma se acerca y la boca sube. */
const retroceso = (px, grados) => ({
  ...POSE, cabeceo: POSE.cabeceo + grados, prof: POSE.prof - 2, pixel: [PUNTA[0] + px, PUNTA[1] + px * 0.4],
});

const nuevaEscena = (pose) => new Escena3D(W, H, CAMARA).colocar(pose);

/** Une los cuadros (Raster de w x h) en una hoja horizontal. */
function hojaArma(cuadros, dibujar, w = W, h = H) {
  const hoja = new Raster(w * cuadros, h);
  for (let f = 0; f < cuadros; f++) hoja.copiarDe(dibujar(f), f * w, 0);
  return hoja;
}

/** El fogonazo va DETRÁS del arma: la boca apunta lejos de ti y tapa parte de la luz. */
function conFondo(escena, pintarFondo) {
  const r = new Raster(escena.w, escena.h);
  pintarFondo(r);
  r.copiarDe(escena.raster(CONTORNO));
  return r;
}

// ---------------------------------------------------------------------------
//  Tentáculos (las "manos")
// ---------------------------------------------------------------------------
/** Punto de una curva de Bézier cúbica en 3D. */
function bezier([p0, p1, p2, p3], t) {
  const a = 1 - t;
  return [0, 1, 2].map((i) => a * a * a * p0[i] + 3 * a * a * t * p1[i] + 3 * a * t * t * p2[i] + t * t * t * p3[i]);
}

const enTramo = (tramo, t) => (typeof tramo === 'function' ? tramo(t) : bezier(tramo, t));

/**
 * Un tentáculo: tramos de Bézier encadenados, dibujados como esferas que se
 * solapan (un tramo también puede ser una función t → punto). El radio baja de r0 a r1. Las ventosas miran hacia `ventosas` [a, h, l].
 */
function tentaculo(e, tramos, r0, r1, ventosas = [-0.6, 0.3, 0.74]) {
  const PASOS = 120, total = tramos.length * PASOS;
  e.id++;
  for (let i = 0; i <= total; i++) {
    const tramo = Math.min(tramos.length - 1, Math.floor(i / PASOS));
    const p = enTramo(tramos[tramo], i / PASOS - tramo);
    e.esfera(p, r0 + ((r1 - r0) * i) / total, PIEL, { mismaPieza: true, metal: 40, desgaste: 0.25 });
  }
  for (let i = 24; i < total - 16; i += 30) {
    const tramo = Math.min(tramos.length - 1, Math.floor(i / PASOS));
    const p = enTramo(tramos[tramo], i / PASOS - tramo), rad = r0 + ((r1 - r0) * i) / total;
    e.esfera(p.map((v, k) => v + ventosas[k] * rad * 0.72), rad * 0.5, VENTOSA, { mismaPieza: true });
  }
}

/** Tentáculo que sube desde abajo y da una vuelta a lo que haya en (a, h), de medio ancho l. */
function manoDelantera(e, a, h, l) {
  tentaculo(e, [
    [[a - 10, h - 24, l + 5], [a - 7, h - 14, l + 7], [a - 4, h - 7, l + 4], [a - 1, h - 3, l + 1]],
    [[a - 1, h - 3, l + 1], [a + 1, h, l + 0.5], [a + 1.5, h + 3, l + 2], [a - 1.5, h + 3.6, l + 1.2]],
    [[a - 1.5, h + 3.6, l + 1.2], [a - 4.5, h + 4, l + 1], [a - 4.5, h + 0.6, l + 1.4], [a - 2.6, h + 1.4, l + 1.6]],
  ], 3.3, 0.7);
}

// ---------------------------------------------------------------------------
//  BLASTER (energía propia)
// ---------------------------------------------------------------------------
function blaster(f) {
  const disparo = f === 1;
  const e = nuevaEscena(disparo ? retroceso(4, 2) : POSE);
  const METAL = [96, 106, 132], OSC = [44, 49, 62], CLARO = [168, 178, 200];
  const ENERGIA = disparo ? [210, 252, 255] : [70, 210, 255];
  if (disparo) e.destello = { pos: [2, 0, 0], color: [90, 210, 255], radio: 16 };

  // cañón con anillos de energía
  e.tubo(-11, 0, circulo(2.1), OSC, { suave: true });
  e.tubo(-1.8, 0, circulo(2.8), CLARO, { suave: true });
  for (const a of [-4, -6.4]) e.tubo(a, a + 0.9, circulo(2.5), ENERGIA, { suave: true, luz: true });
  // cuerpo: bloque con chaflán y hocico que se estrecha
  e.tubo(-12, -8, chaflan(-4.2, 3.4, -3.2, 3.2, 1), OSC, { k1: 0.78 });
  e.tubo(-40, -12, chaflan(-4.6, 4, -3.6, 3.6, 1.2), METAL);
  // costado: panel hundido con celdas de energía
  e.caja(-29, -13.5, -2.4, 1.6, 3.5, 3.8, OSC);
  for (let i = 0; i < 5; i++) e.caja(-28.2 + i * 3, -26.2 + i * 3, -1.6, 0.8, 3.7, 4.1, ENERGIA, { luz: true });
  e.caja(-40, -30.5, -2.6, 2, 3.5, 4.1, CLARO);
  // riel superior y mira
  e.caja(-36, -13, 4, 4.9, -1.3, 1.3, OSC);
  for (let i = 0; i < 7; i++) e.caja(-34 + i * 3, -32.6 + i * 3, 4.9, 5.4, -1.3, 1.3, CLARO);
  e.placa([[-15.5, 4.4], [-11.5, 4], [-12.8, 7.6], [-14.6, 7.6]], -0.7, 0.7, CLARO);
  e.caja(-14.9, -14.4, 6.2, 7.2, -0.4, 0.4, [255, 60, 60], { luz: true });
  // guardamanos
  e.tubo(-22, -12, chaflan(-7, -4.4, -2.3, 2.3, 0.8), OSC);
  manoDelantera(e, -15, -6.4, 2.4);

  return conFondo(e, (r) => {
    if (disparo) fogonazo(r, ...e.pixel([3, 0, 0]), 14 * S, [[90, 200, 255], [150, 235, 255], [255, 255, 255]]);
  });
}

// ---------------------------------------------------------------------------
//  ESCOPETA DE DOBLE CAÑÓN (cartuchos). Se abre para recargar.
// ---------------------------------------------------------------------------
const MADERA = [118, 74, 44];
const ACERO = [104, 108, 120];
const LATON = [214, 170, 70];

function escopeta(f) {
  const disparo = f === 1, abierta = f === 2;
  // al recargar se aleja un poco, para que quepan los cañones abiertos
  const e = nuevaEscena(disparo ? retroceso(7, 4) : abierta ? { ...POSE, prof: 54, pixel: [58, 34] } : POSE);
  const PLATA = [168, 170, 182], NOGAL = [168, 100, 56];
  const R = 2.15; // radio de cada cañón
  const BISAGRA = [-23, -4]; // [a, h]
  if (disparo) e.destello = { pos: [2, 0, 0], color: [255, 150, 60], radio: 18 };

  if (abierta) {
    // los cañones giran alrededor de la bisagra: rotación 2D en el plano (a, h)
    const g = (-34 * Math.PI) / 180, c = Math.cos(g), s = Math.sin(g);
    e.previo = ([a, h, l]) => {
      const x = a - BISAGRA[0], y = h - BISAGRA[1];
      return [BISAGRA[0] + x * c - y * s, BISAGRA[1] + x * s + y * c, l];
    };
  }
  for (const l of [-R, R]) {
    e.tubo(-23, 0, circulo(R, 0, l), ACERO, { suave: true, metal: 60 });
    e.tubo(-1.2, 0, circulo(R + 0.3, 0, l), [70, 72, 80], { suave: true });
    if (abierta) { // recámaras a la vista, con las bases de los cartuchos
      e.tubo(-23.3, -22.9, circulo(R * 0.86, 0, l), LATON);
      e.tubo(-23.5, -23.2, circulo(R * 0.4, 0, l), [200, 48, 38]);
    }
  }
  e.caja(-23, -0.5, 1.2, 2.3, -0.5, 0.5, [60, 62, 70]);         // costilla entre cañones
  e.esfera([-1.4, 3, 0], 0.65, LATON, { metal: 80 });           // punto de mira
  e.tubo(-13, -11.6, chaflan(-2.6, 2.6, -4.7, 4.7, 1.6), PLATA); // abrazadera
  // guardamanos de madera con estrías
  e.tubo(-22, -9, chaflan(-5.6, -0.9, -3.9, 3.9, 1.5), NOGAL, { k1: 0.86, desgaste: 0.35 });
  for (let i = 0; i < 5; i++) e.caja(-20.5 + i * 2, -19.9 + i * 2, -4, -1.8, 3.6, 4, escalar(MADERA, 0.6).slice(0, 3));
  manoDelantera(e, -13.5, -5, 3.6);
  e.previo = null;

  // cajón de mecanismos (baja un poco al abrirse, para que se vean las recámaras)
  const alto = abierta ? 0.6 : 2.9;
  e.tubo(-34, -23, chaflan(-6.4, alto, -4.6, 4.6, 1.2), PLATA);
  if (abierta) e.tubo(-34, -27.5, chaflan(-3, 2.9, -4.6, 4.6, 1.2), PLATA);
  e.caja(-32.5, -25, -4.4, -1, 4.5, 4.8, [118, 120, 132]);      // placa grabada
  for (let i = 0; i < 3; i++) e.caja(-31.5 + i * 2.2, -30.7 + i * 2.2, -3.8, -1.6, 4.7, 5, LATON);
  e.tubo(-23.6, -22.4, circulo(1.1, -4, 0).map(([h, l]) => [h, l + 4.4]), LATON, { suave: true }); // perno
  e.placa([[-34, 3], [-29, 2.9], [-30, 4.2], [-34, 4.6]], -0.9, 0.9, ACERO); // palanca de apertura
  // culata
  e.placa([[-46, -10], [-34, -6], [-34, 2.8], [-46, 0]], -3.4, 3.4, NOGAL, { desgaste: 0.35 });
  return conFondo(e, (r) => {
    if (!disparo) return;
    for (const l of [-R, R]) r.disco(...e.pixel([3, 0, l]), 17 * S, [255, 150, 40, 110]);
    fogonazo(r, ...e.pixel([4, 0, 0]), 19 * S, [[255, 120, 30], [255, 200, 90], [255, 255, 230]]);
  });
}

// ---------------------------------------------------------------------------
//  RAYO LÁSER continuo (celdas)
// ---------------------------------------------------------------------------
function laser(f) {
  const activo = f === 1;
  const e = nuevaEscena(activo ? retroceso(2, 0.5) : POSE);
  const BLANCO = [204, 208, 220], GRIS = [104, 110, 128], OSC = [52, 55, 70];
  const MAGENTA = activo ? [255, 180, 215] : [255, 60, 140];
  if (activo) e.destello = { pos: [1, 0, 0], color: [255, 70, 150], radio: 18 };

  // cañón fino con bobinas y tres púas que enfocan el rayo
  e.tubo(-15, -3, circulo(1.3), OSC, { suave: true });
  for (let i = 0; i < 4; i++) {
    e.tubo(-13.6 + i * 2.7, -12.4 + i * 2.7, circulo(2.5 - i * 0.2), GRIS, { suave: true });
    e.tubo(-12.4 + i * 2.7, -11.8 + i * 2.7, circulo(2.2 - i * 0.2), MAGENTA, { suave: true, luz: true });
  }
  e.placa([[-5, 1.4], [-3, 3], [0.6, 1.5], [0.6, 0.9]], -0.5, 0.5, BLANCO);
  e.placa([[-5, -1.4], [-3, -3], [0.6, -1.5], [0.6, -0.9]], -0.5, 0.5, BLANCO);
  e.esfera([-1.6, 0, 0], 1.05, MAGENTA, { luz: true });
  // cuerpo blanco, más alto hacia atrás
  e.tubo(-19, -14, chaflan(-4, 3.6, -3.2, 3.2, 1.3), GRIS, { k1: 0.7 });
  e.tubo(-42, -19, chaflan(-5, 4.4, -3.8, 3.8, 1.6), BLANCO);
  // tubo de plasma en el costado, sujeto con abrazaderas
  e.caja(-33, -20, -2.2, 1.8, 3.7, 3.9, OSC);
  e.tubo(-32.5, -20.5, circulo(1.2, -0.2, 4), MAGENTA, { suave: true, luz: true });
  for (const a of [-32.8, -27, -21.2]) e.tubo(a, a + 1.1, circulo(1.7, -0.2, 4), GRIS, { suave: true });
  // aletas de disipación
  for (let i = 0; i < 5; i++) e.placa([[-34 + i * 3, 4.2], [-32.6 + i * 3, 4.2], [-33.4 + i * 3, 7], [-34.8 + i * 3, 7]], -2.2, 2.2, GRIS);
  e.tubo(-27, -17, chaflan(-7.4, -4.6, -2.3, 2.3, 0.8), OSC);
  manoDelantera(e, -17.5, -4.6, 3);

  return conFondo(e, (r) => {
    if (!activo) return;
    const [x, y] = e.pixel([1.5, 0, 0]);
    r.disco(x, y, 13 * S, [255, 60, 140, 90]);
    r.disco(x, y, 8 * S, [255, 150, 200, 210]);
    r.disco(x, y, 4 * S, [255, 255, 255]);
  });
}

// ---------------------------------------------------------------------------
//  LANZACOHETES (cohetes): futurista, con un bloque de 4 cañones (2x2)
// ---------------------------------------------------------------------------
function lanzacohetes(f) {
  const disparo = f === 1;
  const e = nuevaEscena(disparo ? retroceso(7, 3) : POSE);
  const CASCO = [194, 200, 214], OSC = [54, 58, 72], TUBO = [104, 110, 126];
  const CIAN = disparo ? [200, 255, 255] : [60, 230, 255];
  if (disparo) e.destello = { pos: [2, 0, 0], color: [120, 200, 255], radio: 18 };

  // 4 tubos con refuerzo en la boca
  for (const h of [-2.75, 2.75]) for (const l of [-2.75, 2.75]) {
    e.tubo(-16, 0, circulo(2.6, h, l), TUBO, { suave: true });
    e.tubo(-1.6, 0, circulo(2.95, h, l), OSC, { suave: true });
  }
  e.tubo(-7.4, -5.6, chaflan(-6, 6, -6, 6, 2), OSC);            // abrazadera con aro de luz
  e.tubo(-6.8, -6.2, chaflan(-6.2, 6.2, -6.2, 6.2, 2), CIAN, { luz: true });
  // carcasa
  e.tubo(-17, -13, chaflan(-6.6, 6.6, -6.2, 6.2, 2), OSC);
  e.tubo(-42, -17, chaflan(-7, 7, -6.4, 6.4, 2), CASCO);
  e.caja(-36, -18.5, -3, 2.6, 6.3, 6.6, OSC);
  for (let i = 0; i < 4; i++) e.caja(-34 + i * 3.8, -31.6 + i * 3.8, -1.8, 1.4, 6.5, 6.9, CIAN, { luz: true });
  e.caja(-42, -17.5, 3.6, 4.2, 6.3, 6.6, CIAN, { luz: true });
  // mira sobre el casco
  e.caja(-27, -20, 7, 8, -1.4, 1.4, OSC);
  e.placa([[-22.4, 8], [-21, 8], [-21, 11], [-22.4, 11]], -1.8, 1.8, OSC);
  e.caja(-22.7, -22.3, 8.8, 10.4, -1.1, 1.1, CIAN, { luz: true });
  // guardamanos
  e.tubo(-21, -10, chaflan(-9, -6, -2.6, 2.6, 0.8), OSC);
  manoDelantera(e, -12, -7.6, 4);

  return conFondo(e, (r) => {
    if (!disparo) return;
    const [x, y] = e.pixel([4, 0, 0]);
    for (const [dx, dy, rad] of [[-20, 4, 10], [12, -26, 10], [-12, -22, 12], [-24, -10, 8]]) {
      r.disco(x + dx * S, y + dy * S, rad * S, [150, 170, 190, 130]); // humo
    }
    fogonazo(r, x, y, 21 * S, [[60, 200, 255], [255, 190, 90], [255, 250, 230]]);
  });
}

// ---------------------------------------------------------------------------
//  HOJA GEMELA: espada de energía (sin munición).
//  Dos hojas planas y anchas, con bisel, separadas por una ranura. Por detrás se
//  abren en dos cuernos que abrazan un agarre corto y atravesado. Rasgos propios:
//  energía verde, un diente en el borde y la hoja de arriba más larga.
//  En 3D el origen es la PUNTA; el ancho de la espada va en h.
// ---------------------------------------------------------------------------
const HOJA = {
  halo: [60, 255, 150, 70], bisel: [222, 255, 236], cara: [104, 240, 172], canto: [44, 176, 112], ranura: [18, 84, 58],
};
/** Silueta de una hoja: [a, borde de fuera, borde de dentro], del cuerno a la punta. */
const SILUETA = [
  [-36.5, 4.4, 4.2], [-32, 7, 5], [-27.5, 8.4, 4.4], [-23.5, 7, 2.1], [-18, 5.6, 1.6], [-17, 4.7, 1.4], [0, 1.7, 1.5],
];
const AGARRE = -31.5;     // dónde está el agarre
const HOJA_CORTA = 0.86;  // largo de la hoja de abajo respecto a la de arriba

/**
 * Silueta de la hoja s (+1 arriba, -1 abajo); la de abajo es más corta por delante.
 * `crecida` (0..1) la encoge hacia el agarre: así brota al encenderse.
 */
const siluetaHoja = (s, crecida = 1) => SILUETA.map(([a, fuera, dentro]) => {
  const x = s < 0 && a > -17 ? -17 + (a + 17) * HOJA_CORTA : a;
  return [AGARRE + (x - AGARRE) * crecida, fuera * s, dentro * s];
});

// El corte cruza media pantalla, así que sus cuadros son más grandes que los de
// las otras armas. Comparten la esquina inferior derecha: por eso el punto de
// fuga se corre lo mismo que crece el lienzo.
const WE = 400, HE = 256;
const CAMARA_ESPADA = { foco: CAMARA.foco, centro: [CAMARA.centro[0] + WE - W, CAMARA.centro[1] + HE - H] };
const PUNO = [AGARRE, 0, 0];

// Cada pose dice dónde cae el puño (píxel y distancia) y hacia dónde apunta.
// `hoja` = cuánto han crecido las hojas (0 = apagada) · `blanco` = destello ·
// `estela` = deja rastro desde la pose anterior
// La espada apunta casi al fondo: las puntas quedan junto a la mira, sin taparla.
const POSES_ESPADA = [
  { guinada: 14, cabeceo: 8, alabeo: -4, pixel: [362, 240], prof: 16 },                    // 0 reposo
  // golpe: se arma arriba a la derecha y corta en diagonal hacia abajo a la izquierda
  { guinada: 14, cabeceo: 26, alabeo: -2, pixel: [372, 176], prof: 17 },                   // 1 se alza
  { guinada: 24, cabeceo: 8, alabeo: 0, pixel: [330, 104], prof: 17, estela: true },       // 2 corte alto
  { guinada: 34, cabeceo: 0, alabeo: -10, pixel: [264, 156], prof: 17, estela: true },     // 3 corte medio
  { guinada: 42, cabeceo: -4, alabeo: -42, pixel: [196, 216], prof: 17, estela: true },    // 4 corte bajo, tumbada
  // sacarla: empuñadura apagada, encendido y a la mano
  { guinada: 16, cabeceo: 20, alabeo: -4, pixel: [340, 214], prof: 17, hoja: 0 },          // 5 apagada
  { guinada: 16, cabeceo: 20, alabeo: -4, pixel: [336, 206], prof: 17, hoja: 0.35, blanco: 0.75 }, // 6 chispazo
  { guinada: 15, cabeceo: 14, alabeo: -4, pixel: [350, 226], prof: 16.5, hoja: 0.68, blanco: 0.5 }, // 7 crece
];

const escenaEspada = (f) => new Escena3D(WE, HE, CAMARA_ESPADA).colocar({ ancla: PUNO, ...POSES_ESPADA[f] });

/** Rastro del corte: la zona que barren las dos puntas entre una pose y la siguiente. */
function estela(r, antes, ahora) {
  for (const [a, alfa] of [[-20, 40], [-10, 60]]) { // más intensa cerca de la punta
    r.poligono([antes.pixel([a, 0, 0]), antes.pixel([0, 0, 0]), ahora.pixel([0, 0, 0]), ahora.pixel([a, 0, 0])], [110, 255, 185, alfa]);
  }
}

/** Rayos quebrados que saltan del agarre al encenderse. */
function descarga(r, [x, y], largo, semilla) {
  const azar = rng(semilla);
  for (let i = 0; i < 7; i++) {
    let ang = (i / 7) * Math.PI * 2 + azar(), px = x, py = y;
    for (let j = 0; j < 4; j++) {
      ang += (azar() - 0.5) * 1.5;
      const nx = px + (Math.cos(ang) * largo) / 4, ny = py + (Math.sin(ang) * largo) / 4;
      barra(r, px, py, nx, ny, 2.6 - j * 0.5, j < 2 ? [235, 255, 244] : [120, 255, 190]);
      [px, py] = [nx, ny];
    }
  }
}

/** Hoja plana: cada tramo tiene un bisel claro por fuera, una cara lisa y el canto de la ranura. */
function hojaPlana(e, s, crecida, blanco) {
  const p = siluetaHoja(s, crecida);
  for (let i = 0; i + 1 < p.length; i++) {
    const t = i / (p.length - 2); // la energía es más intensa hacia la punta
    const brillo = (c) => mezclar(escalar(c, 0.8 + 0.2 * t).slice(0, 3), [255, 255, 255], blanco);
    // cuatro líneas a lo largo: filo, arista del bisel, borde interior y su espalda
    const [filo, arista, borde, espalda, atras] = [[0, 0], [0.42, 0.75], [1, 0.6], [1, -0.6], [0.42, -0.75]]
      .map(([k, l]) => [p[i], p[i + 1]].map(([a, fuera, dentro]) => [a, fuera + (dentro - fuera) * k, l]));
    const cara = (A, B, color) => ({ pts: [A[0], A[1], B[1], B[0]], color: brillo(color) });
    e.solido([
      cara(filo, arista, HOJA.bisel), cara(arista, borde, HOJA.cara), cara(borde, espalda, HOJA.canto),
      cara(espalda, atras, HOJA.cara), cara(atras, filo, HOJA.canto),
      { pts: [filo[0], arista[0], borde[0], espalda[0], atras[0]], color: HOJA.canto },
    ], HOJA.cara, { luz: true });
  }
  // rendija junto a la base
  if (crecida === 1) e.placa([[-23.5, 3.6 * s], [-19, 2.9 * s], [-18.5, 3.4 * s], [-23, 4.3 * s]], 0.6, 0.85, HOJA.ranura, { luz: true });
}

function espada(f) {
  const { hoja = 1, blanco = 0, estela: conEstela } = POSES_ESPADA[f];
  const e = escenaEspada(f);
  const PLACA = [160, 166, 184], OSC = [62, 66, 80], G = AGARRE;
  if (blanco) e.destello = { pos: [G + 4, 0, 0], color: [120, 255, 190], radio: 16 };
  for (const s of [1, -1]) {
    if (hoja) hojaPlana(e, s, hoja, blanco);
    // remates del agarre, facetados, que sujetan los cuernos
    e.placa([[G - 1.9, 3.5 * s], [G + 1.9, 3.5 * s], [G + 1.5, 5.2 * s], [G - 1.5, 5.2 * s]], -1.6, 1.6, PLACA);
  }
  e.placa([[G - 1, -3.6], [G + 1, -3.6], [G + 1, 3.6], [G - 1, 3.6]], -1, 1, OSC);        // agarre
  e.placa([[G, -0.9], [G + 4.6, -0.4], [G + 4.6, 0.4], [G, 0.9]], -0.5, 0.5, PLACA);      // espolón

  // el tentáculo da tres vueltas cortas al agarre, como un puño cerrado. El brazo
  // llega siempre desde la esquina inferior derecha de la pantalla.
  const vuelta = (t) => {
    const q = Math.PI * (1 - 5.2 * t);
    return [G + Math.cos(q) * 1.5, -2.4 + 4.8 * t, Math.sin(q) * 1.5];
  };
  const puno = e.aCamara(PUNO);
  const hombro = e.aLocal([puno[0] + 9, puno[1] - 12, puno[2] - 4]), muneca = vuelta(0);
  const codo = muneca.map((v, i) => v + (hombro[i] - v) * 0.5);
  tentaculo(e, [[hombro, codo, [G - 6, -4, 0.5], muneca], vuelta], 2.3, 0.6);

  return conFondo(e, (r) => {
    if (conEstela) estela(r, escenaEspada(f - 1), e);
    if (!hoja) return;
    if (blanco > 0.4) {
      const c = e.pixel([G + 5, 0, 0]);
      r.disco(...c, 62 * blanco, [120, 255, 190, 70]);
      r.disco(...c, 40 * blanco, [210, 255, 232, 130]);
      descarga(r, c, 130 * blanco, 11 + f);
    }
    for (const s of [1, -1]) { // resplandor: la silueta un poco agrandada, detrás de la hoja
      const p = siluetaHoja(s, hoja);
      r.poligono([
        ...p.map(([a, fuera], i) => e.pixel([a + (i === p.length - 1 ? 1.5 : 0), fuera + (0.9 + blanco) * s, 0])),
        ...p.map(([a, , dentro]) => e.pixel([a, dentro, 0])).reverse(),
      ], HOJA.halo);
    }
  });
}

/**
 * La otra mano, libre: un tentáculo que sube desde la esquina inferior izquierda
 * y se abre en pinza hacia el centro. Un solo cuadro de 150x150, pegado al borde
 * izquierdo de la pantalla; el balanceo y los gestos los hace el HUD al moverlo.
 */
function manoLibre() {
  const centro = [244, 28]; // el punto de fuga, visto desde este cuadro
  const e = new Escena3D(150, 150, { foco: CAMARA.foco, centro })
    .colocar({ guinada: 0, cabeceo: 0, pixel: centro, prof: 20 });
  // punto del dibujo (en píxeles del cuadro) a la distancia z de la cámara
  const P = (x, y, z) => e.aLocal([((x - centro[0]) * z) / e.foco, (-(y - centro[1]) * z) / e.foco, z]);
  const palma = P(50, 84, 19);
  // pulgar: corto, cierra la pinza por abajo
  tentaculo(e, [[palma, P(68, 104, 19), P(94, 108, 20), P(104, 84, 21)]], 1.4, 0.5, [-0.95, 0.65, -0.3]);
  // brazo y dedo largo: sube, se arquea y baja la punta
  tentaculo(e, [
    [P(-6, 176, 14), P(14, 140, 15), P(34, 116, 17), palma],
    [palma, P(62, 58, 20), P(66, 30, 21), P(92, 28, 22)],
    [P(92, 28, 22), P(112, 27, 22.5), P(124, 40, 23), P(116, 56, 23)],
  ], 2.2, 0.5, [-0.95, -0.25, -0.75]);
  return e.raster(CONTORNO);
}

/** La misma espada en 2D, para el icono: del agarre M a la punta T (en píxeles). */
function iconoEspada(r, M, T) {
  const l = Math.hypot(T[0] - M[0], T[1] - M[1]), k = l / -AGARRE;
  const u = [(T[0] - M[0]) / l, (T[1] - M[1]) / l], n = [u[1], -u[0]];
  const P = (a, h) => [T[0] + (u[0] * a + n[0] * h) * k, T[1] + (u[1] * a + n[1] * h) * k];
  barra(r, ...P(AGARRE, -4.5), ...P(AGARRE, 4.5), 2.6, [150, 156, 172]);
  for (const s of [1, -1]) {
    const p = siluetaHoja(s);
    const franja = (k0, k1, color) => r.poligono([
      ...p.map(([a, f, d]) => P(a, f + (d - f) * k0)), ...p.map(([a, f, d]) => P(a, f + (d - f) * k1)).reverse(),
    ], color);
    franja(-0.1, 1, HOJA.cara);
    franja(-0.1, 0.45, HOJA.bisel);
  }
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
  (r, o) => { // hoja gemela
    iconoEspada(r, [o + 7, 25], [o + 30, 2]);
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
    r.contorno(CONTORNO, [i * 32, 0, 32, 32]);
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
  guardar('armas/espada.png', hojaArma(POSES_ESPADA.length, espada, WE, HE));
  guardar('armas/mano_libre.png', manoLibre());
  guardar('sprites/objetos.png', objetos());
  guardar('sprites/explosion.png', explosion());
  guardar('sprites/cohete.png', plasma([255, 255, 220], [255, 120, 30]));
  guardar('sprites/chispa.png', plasma([255, 255, 200], [255, 170, 40]));
  guardar('sprites/rayo_laser.png', rayoLaser());
}
