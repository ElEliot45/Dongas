// Enemigos: Centinela, Bruto, Legionario y Trasgo.
// Hojas de 5 cuadros de 128x128: 0-1 movimiento, 2 ataque, 3 dolor, 4 muerto.
//
// Igual que las armas, cada uno es un modelo 3D (ver lib/escena3d.mjs): blindaje
// con chaflán, luces encendidas y partes vivas hechas con tentáculos.
// Coordenadas [a, h, l], en "unidades de diseño" (el cuadro mide 64x64):
//   a = hacia el jugador · h = altura desde el suelo · l = hacia la derecha de la imagen
import { Raster, escalar, mezclar } from './lib/raster.mjs';
import { fogonazo } from './lib/sombreado.mjs';
import { Escena3D, circulo, chaflan } from './lib/escena3d.mjs';
import { con, giro, columna, miembro } from './lib/modelado.mjs';
import { tentaculo } from './lib/tentaculo.mjs';

const LADO = 128;
const CONTORNO = [8, 10, 14];
const LUZ_ON = { luz: true };
const oscuro = (c, k = 0.55) => escalar(c, k).slice(0, 3);

// ---------------------------------------------------------------------------
//  Herramientas de modelado
// ---------------------------------------------------------------------------
/** Tres garras que salen de P hacia la dirección d. */
function garras(e, P, d, sep, largo, grosor, color) {
  for (const k of [-1, 0, 1]) {
    const B = [P[0], P[1], P[2] + k * sep];
    miembro(e, B, [B[0] + d[0] * largo, B[1] + d[1] * largo, B[2] + d[2] * largo], grosor, 0.1, color, { lados: 6 });
  }
}

/**
 * Escena de un enemigo. `yaw` lo gira un poco para que se vea el volumen; la
 * cámara mira algo desde arriba. Muerto: tumbado de espaldas, cabeza a la izquierda.
 */
function modelo(f, { yaw = 16, altura = 30, grueso = 8 } = {}) {
  const muerto = f === 4;
  const e = new Escena3D(LADO, LADO, { foco: 405, centro: [LADO / 2, LADO / 2] });
  e.grano = 0.45; // el desgaste, a la escala de estos dibujos
  e.salto = 1.2;
  e.colocar({ guinada: 180 + (muerto ? 8 : yaw), cabeceo: muerto ? -24 : -9, pixel: [LADO / 2, LADO - 6], prof: 220 });
  if (muerto) e.previo = ([a, h, l]) => [l * 0.75 - 6, a + grueso, (altura - h) * 0.92];
  if (f === 3) e.previo = giro(1, 2, -9, [0, 0, 0]);
  return e;
}

/** Une todo: lo de detrás, el modelo con contorno y lo de delante. */
function componer(e, f, { detras, delante, charco } = {}) {
  const r = new Raster(LADO, LADO);
  if (f === 4 && charco) r.elipse(LADO / 2, LADO - 9, 54, 7, charco);
  detras?.(r);
  const m = e.raster(CONTORNO);
  if (f === 3) m.tenir([0, 0, LADO, LADO], [255, 255, 255], 0.4);
  r.copiarDe(m);
  delante?.(r);
  return r;
}

function hoja(dibujar) {
  const r = new Raster(LADO * 5, LADO);
  for (let f = 0; f < 5; f++) r.copiarDe(dibujar(f), f * LADO, 0);
  return r;
}

// ---------------------------------------------------------------------------
//  CENTINELA: dron acorazado con un ojo rojo y tentáculos de cable colgando
// ---------------------------------------------------------------------------
function centinela(f) {
  const CASCO = [112, 120, 144], OSC = [44, 48, 62], CLARO = [170, 178, 198], NARANJA = [255, 140, 50];
  const ataque = f === 2, muerto = f === 4;
  const OJO = muerto ? [46, 22, 24] : ataque ? [255, 226, 140] : [255, 52, 44];
  const e = modelo(muerto ? 0 : f, { yaw: 18 });
  const H = muerto ? 15 : 37 + (f === 1 ? 1.5 : 0);
  if (muerto) e.previo = giro(1, 2, 24, [0, 15, 0]);

  // cables: cuelgan y se mecen; muertos, quedan tirados
  for (const [l, k] of [[-7, -1], [0, 0.4], [7, 1]]) {
    const m = f === 1 ? 2.5 : -1.5;
    const fin = muerto ? [10, H - 13, l * 2.4] : [2, H - 27 + Math.abs(l) * 0.5, l * 0.9 + m];
    tentaculo(e, [[[0, H - 9, l], [2, H - 15, l + k * 3], [0, H - 20, l + k * 3 - m], fin]], 1.7, 0.5,
      { piel: [66, 72, 90], ventosa: NARANJA, radioVentosa: 0.45, ventosas: [0.95, 0, 0] });
  }
  // cuerpo: tres anillos facetados que se cierran hacia atrás y hacia delante
  const anillo = (radio) => circulo(radio, H, 0, 8);
  e.tubo(-13, -5, anillo(14.5), OSC, { k0: 0.55 });
  e.tubo(-5, 4, anillo(14.5), CASCO);
  e.tubo(4, 10, anillo(14.5), CASCO, { k1: 0.68 });
  e.tubo(-1.6, 0.6, anillo(15.1), OSC);
  // ojo: aro oscuro, iris encendido y pupila
  e.tubo(9, 12.5, circulo(8.4, H, 0, 16), OSC, { suave: true });
  e.tubo(12, 13.4, circulo(6.8, H, 0, 16), muerto ? OSC : oscuro(OJO, 0.6), muerto ? { suave: true } : LUZ_ON);
  if (!muerto) {
    e.esfera([10.5, H, 0], 5.4, OJO, LUZ_ON);
    e.esfera([14.6, H + 1.8, -1.6], 1.5, [255, 236, 226], LUZ_ON);
  }
  // cejas blindadas arriba y abajo del ojo
  e.placa([[2, H + 13], [14, H + 7.4], [14.6, H + 9.6], [4, H + 15.4]], -7, 7, CLARO);
  e.placa([[4, H - 12.6], [13, H - 7.6], [13, H - 9.6], [4, H - 14.4]], -5, 5, OSC);
  // cañones laterales
  for (const s of [-1, 1]) {
    e.caja(-5, 5, H - 3, H + 3, s > 0 ? 13 : -17, s > 0 ? 17 : -13, OSC);
    e.tubo(-7, 8, chaflan(H - 5, H + 5, s * 19.5 - 3, s * 19.5 + 3, 1.6), CASCO);
    e.tubo(8, 12, circulo(1.9, H, s * 19.5, 10), OSC, { suave: true });
    e.tubo(12, 12.6, circulo(1.3, H, s * 19.5, 10), muerto ? OSC : NARANJA, muerto ? {} : LUZ_ON);
    e.caja(-4, 5, H + 4.8, H + 5.4, s * 19.5 - 1, s * 19.5 + 1, muerto ? OSC : NARANJA, muerto ? {} : LUZ_ON);
  }
  // antena
  miembro(e, [-3, H + 13, 6], [-4, H + 22, 9], 0.8, 0.5, CLARO);
  e.esfera([-4, H + 23, 9.3], 1.7, muerto ? [90, 30, 30] : [255, 60, 60], muerto ? {} : LUZ_ON);
  // propulsor
  columna(e, H - 17, H - 13, circulo(4.4, 0, 0, 8), OSC, { k0: 0.8 });

  return componer(e, f, {
    detras: (r) => {
      if (muerto) return;
      const [x, y] = e.pixel([0, H - 17, 0]);
      const L = f === 1 ? 26 : 17;
      r.poligono([[x - 7, y], [x + 7, y], [x, y + L]], [70, 170, 255, 190]);
      r.poligono([[x - 3.5, y], [x + 3.5, y], [x, y + L * 0.6]], [214, 244, 255]);
    },
    delante: (r) => {
      if (ataque) {
        const [x, y] = e.pixel([15, H, 0]);
        fogonazo(r, x, y, 15, [[255, 120, 40], [255, 200, 90], [255, 255, 235]]);
      }
      if (muerto) for (const [x, y] of [[40, 66], [92, 74], [70, 58]]) { // chispas
        r.linea(x - 4, y, x + 4, y, [255, 214, 90]);
        r.linea(x, y - 4, x, y + 4, [255, 214, 90]);
      }
    },
  });
}

// ---------------------------------------------------------------------------
//  BRUTO: mole morada de brazos tentaculares, con placas y un núcleo verde
// ---------------------------------------------------------------------------
function bruto(f) {
  const PIEL = [146, 78, 172], PLACA = [128, 134, 154], OSC = [50, 52, 66], HUESO = [232, 222, 192];
  const ataque = f === 2, muerto = f === 4;
  const VERDE = muerto ? [40, 74, 40] : [130, 255, 100], luz = muerto ? {} : LUZ_ON;
  const carne = { piel: PIEL, ventosa: [214, 160, 226], radioVentosa: 0.34, ventosas: [0.9, 0, 0] };
  const e = modelo(f, { yaw: 14, altura: 32, grueso: 11 });

  // piernas: muslo vivo y bota blindada; al andar se adelanta una
  for (const s of [-1, 1]) {
    const paso = f > 1 ? 0 : (f === 0 ? s : -s), a = paso * 6, h = paso > 0 ? 5 : 0;
    miembro(e, [0, 23, s * 6.5], [a, 11 + h, s * 8.5], 5.6, 4.6, PIEL, { lados: 12 });
    columna(e, 3 + h, 13 + h, chaflan(a - 4.5, a + 4.5, s * 8.8 - 4.4, s * 8.8 + 4.4, 1.6), PLACA, { k1: 0.86 });
    e.caja(a + 4, a + 5.4, 7 + h, 12 + h, s * 8.8 - 2, s * 8.8 + 2, OSC);
    columna(e, h, 3.6 + h, chaflan(a - 5, a + 8, s * 8.8 - 5, s * 8.8 + 5, 1.6), OSC);
  }
  // tronco: cintura estrecha, pecho enorme
  columna(e, 20, 25, chaflan(-6, 6, -9, 9, 2.5), OSC);
  columna(e, 25, 44, chaflan(-8.5, 8.5, -15.5, 15.5, 4), PIEL, { k0: 0.64 });
  columna(e, 44, 48, chaflan(-8.5, 8.5, -15.5, 15.5, 4), PIEL, { k1: 0.6 });
  // peto con el núcleo encendido
  e.placa([[6, 29], [8.8, 29], [11, 43], [7, 45]], -9, 9, PLACA);
  con(e, giro(0, 1, 6, [10, 37, 0]), () => {
    e.tubo(9, 11.6, circulo(5, 37, 0, 8), OSC);
    e.tubo(11, 12.4, circulo(3.6, 37, 0, 8), VERDE, luz);
  });
  for (const s of [-1, 1]) e.caja(8.6, 10.6, 30.5, 31.6, s * 5.5 - 2, s * 5.5 + 2, OSC);
  e.caja(5.5, 7, 21, 24, -2.4, 2.4, VERDE, luz); // hebilla

  // brazos: tentáculos gruesos con guantelete y garras
  for (const s of [-1, 1]) {
    const m = f === 0 ? s * 2 : f === 1 ? -s * 2 : 0;
    const hombro = [0, 42, s * 17];
    const codo = ataque ? [5, 46, s * 25] : [2 + m, 31, s * 24];
    const puno = ataque ? [9, 53, s * 22] : [7 + m, 18, s * 22.5];
    tentaculo(e, [[hombro, codo, codo, puno]], 5.4, 4, carne);
    const d = ataque ? [0.75, 0.55, -s * 0.36] : [0.35, -0.94, 0];
    const muneca = puno.map((v, i) => v - d[i] * 5), mano = puno.map((v, i) => v + d[i] * 3);
    miembro(e, muneca, mano, 4.8, 5.8, PLACA);
    miembro(e, puno.map((v, i) => v - d[i] * 1.6), puno.map((v, i) => v - d[i] * 0.4), 5.7, 5.8, VERDE, luz);
    garras(e, mano, d, 3.4, 7.5, 1.6, HUESO);
    // hombrera con pincho
    con(e, giro(1, 2, s * 16, [0, 44, s * 17]), () => {
      columna(e, 40, 47, chaflan(-7.5, 7.5, s * 18 - 6.5, s * 18 + 6.5, 2.4), PLACA);
      columna(e, 47, 50, chaflan(-7.5, 7.5, s * 18 - 6.5, s * 18 + 6.5, 2.4), PLACA, { k1: 0.55 });
      miembro(e, [0, 49, s * 18], [0, 58, s * 20], 2.4, 0.1, HUESO);
    });
  }
  // cabeza hundida entre los hombros, con mandíbula blindada
  e.esfera([4, 50, 0], 6.8, PIEL, { metal: 40 });
  e.esfera([6, 48, 0], 6, PIEL, { metal: 40, mismaPieza: true });
  e.placa([[-2, 54], [9, 53.5], [6, 58], [-3, 62]], -1.4, 1.4, PLACA); // cresta
  e.placa([[8, 53.4], [11.6, 52], [11.6, 53.6], [8, 55.4]], -5.4, 5.4, PLACA); // ceño
  for (const s of [-1, 1]) e.placa([[9, 50], [11.4, 50], [11.4, 51.8], [9, 51.8]], s * 3 - 1.5, s * 3 + 1.5, VERDE, luz);
  const boca = ataque ? 3.4 : 1.4;
  e.caja(9, 11.8, 46.6 - boca, 47.2, -3.8, 3.8, [70, 14, 24]);
  e.placa([[6, 41.5 - boca * 0.4], [12.4, 42.4 - boca * 0.4], [12.8, 45.4 - boca], [6, 46 - boca]], -4.6, 4.6, PLACA);
  for (const l of [-3, -1, 1, 3]) {
    miembro(e, [12, 47.4, l], [12.2, 45.2, l], 0.8, 0.1, HUESO, { lados: 6 });
    miembro(e, [12.4, 45 - boca, l * 0.9], [12.6, 47 - boca, l * 0.9], 0.8, 0.1, HUESO, { lados: 6 });
  }
  return componer(e, f, { charco: [52, 128, 40] });
}

// ---------------------------------------------------------------------------
//  LEGIONARIO: armadura verde azulada, visor naranja y rifle de ráfagas
// ---------------------------------------------------------------------------
function legionario(f) {
  const ARM = [92, 142, 156], CLARO = [168, 206, 212], OSC = [40, 52, 62], TRAJE = [46, 48, 60];
  const ataque = f === 2, muerto = f === 4;
  const NARANJA = muerto ? [84, 48, 28] : [255, 140, 46], luz = muerto ? {} : LUZ_ON;
  const e = modelo(f, { yaw: ataque ? 8 : 20, altura: 31, grueso: 9 });

  for (const s of [-1, 1]) {
    const paso = f > 1 ? 0 : (f === 0 ? s : -s), a = paso * 6, h = paso > 0 ? 5 : 0;
    miembro(e, [0, 24, s * 4.6], [a, 13 + h, s * 6], 4, 3.4, TRAJE);
    e.placa([[2 + a * 0.5, 15 + h], [5 + a * 0.6, 15 + h], [4.6, 23], [1.6, 23]], s * 5.4 - 3, s * 5.4 + 3, ARM);
    columna(e, 3 + h, 12.5 + h, chaflan(a - 3.6, a + 3.6, s * 6.4 - 3.4, s * 6.4 + 3.4, 1.2), ARM, { k0: 0.86 });
    e.tubo(a + 2.6, a + 4.8, circulo(2.7, 13.6 + h, s * 6.2, 6), CLARO);  // rodillera
    columna(e, h, 3.4 + h, chaflan(a - 4, a + 6.4, s * 6.4 - 3.8, s * 6.4 + 3.8, 1.2), OSC);
  }
  // mochila y antena
  e.tubo(-11, -5, chaflan(28, 45, -7, 7, 2), OSC);
  miembro(e, [-8, 45, 5], [-9, 59, 7], 0.7, 0.4, CLARO);
  e.esfera([-9, 59.6, 7], 1.2, NARANJA, luz);
  // tronco
  columna(e, 21, 26, chaflan(-4.8, 4.8, -7, 7, 1.8), TRAJE);
  e.caja(4, 5.8, 22, 25, -2, 2, NARANJA, luz);
  columna(e, 26, 43, chaflan(-6, 6, -10.5, 10.5, 3), ARM, { k0: 0.72 });
  e.placa([[4.6, 30], [6.6, 30], [8.4, 41], [5, 43]], -7.6, -0.7, CLARO);
  e.placa([[4.6, 30], [6.6, 30], [8.4, 41], [5, 43]], 0.7, 7.6, CLARO);
  e.caja(7.2, 8.8, 38, 39.4, -5.6, -2.4, NARANJA, luz);
  // casco facetado con visor en T
  columna(e, 42, 45, circulo(3.6, 0, 0, 8), TRAJE);
  columna(e, 44, 53, chaflan(-6, 6.4, -5.8, 5.8, 2.4), ARM, { k0: 0.86 });
  columna(e, 53, 57, chaflan(-6, 6.4, -5.8, 5.8, 2.4), ARM, { k1: 0.55 });
  e.caja(5.6, 7, 48.2, 51.6, -5, 5, OSC);
  e.caja(6.2, 7.5, 49, 50.8, -4.4, 4.4, NARANJA, luz);
  e.placa([[5.8, 44.4], [8, 44.8], [7.6, 48], [5.6, 48.2]], -2.2, 2.2, CLARO);
  e.placa([[-5, 56.4], [5.4, 55], [3, 58.4], [-5, 59.6]], -1, 1, CLARO); // cresta
  for (const s of [-1, 1]) e.caja(-2, 2.4, 47, 52, s * 6.2 - 0.9, s * 6.2 + 0.9, OSC);

  // rifle: al pecho, o apuntando al jugador
  const rifle = () => {
    e.tubo(-7, 7, chaflan(-2.2, 2.2, -1.7, 1.7, 0.6), OSC);
    e.tubo(7, 15, circulo(1.1, 0.3, 0, 8), [84, 90, 104]);
    e.tubo(13, 16, circulo(1.7, 0.3, 0, 8), TRAJE);
    e.placa([[-14, -3.4], [-7, -1.6], [-7, 1.8], [-14, 1.2]], -1.2, 1.2, ARM);
    e.placa([[-1, -7], [2, -7], [3, -2], [0, -2]], -1.1, 1.1, OSC);
    e.caja(-4, 5, 2.2, 3.6, -0.7, 0.7, CLARO);
    e.caja(-4, 4, -0.8, 0.6, 1.6, 2, NARANJA, luz);
    e.caja(-4, 4, -0.8, 0.6, -2, -1.6, NARANJA, luz);
  };
  const G = ataque ? [12, 38, 1] : [11, 30, 0];
  const enMano = (p) => p.map((v, i) => v + G[i]);
  if (ataque) con(e, enMano, rifle);
  else con(e, enMano, () => con(e, giro(1, 2, -24), () => con(e, giro(0, 2, -74), rifle)));

  const manos = ataque ? [[8, 36, -1.6], [17, 36, 2.4]] : [[12, 32, -5.5], [12.4, 28, 6.5]];
  [-1, 1].forEach((s, i) => {
    const hombro = [0, 39, s * 12], codo = ataque ? [5, 31, s * 14] : [4, 29, s * 15.5];
    miembro(e, hombro, codo, 3.3, 3, TRAJE);
    miembro(e, codo, manos[i], 3.5, 2.6, ARM);
    e.esfera(manos[i], 2.7, OSC);
    con(e, giro(1, 2, s * 14, [0, 41, s * 12]), () => { // hombrera
      columna(e, 37, 43, chaflan(-5.6, 5.6, s * 13 - 4.6, s * 13 + 4.6, 1.8), ARM);
      columna(e, 43, 45.6, chaflan(-5.6, 5.6, s * 13 - 4.6, s * 13 + 4.6, 1.8), CLARO, { k1: 0.6 });
      e.caja(5.2, 6.2, 39, 40.6, s * 13 - 3, s * 13 + 3, NARANJA, luz);
    });
  });
  return componer(e, f, {
    charco: [120, 26, 26],
    delante: (r) => {
      if (ataque) fogonazo(r, ...e.pixel([29, 38.4, 1]), 13, [[255, 130, 40], [255, 205, 100], [255, 255, 232]]);
    },
  });
}

// ---------------------------------------------------------------------------
//  TRASGO: bicho encorvado con gafas, cola de tentáculo y lanzacohetes al hombro
// ---------------------------------------------------------------------------
function trasgo(f) {
  const PIEL = [186, 122, 62], CLARA = [226, 178, 112], CHALECO = [178, 54, 44], OSC = [50, 48, 58];
  const TUBO = [120, 126, 146], HUESO = [238, 230, 204];
  const ataque = f === 2, muerto = f === 4;
  const CIAN = muerto ? [36, 66, 76] : [96, 232, 255], NARANJA = muerto ? [96, 54, 26] : [255, 146, 40];
  const luz = muerto ? {} : LUZ_ON, piel = { metal: 40, desgaste: 0.2 };
  const e = modelo(f, { yaw: 14, altura: 27, grueso: 11 });
  const m = f === 1 ? 1 : f === 0 ? -1 : 0;

  // cola: un tentáculo que se enrosca
  tentaculo(e, [
    [[-6, 13, 4], [-10, 4, 14], [-8, 5, 25], [-6, 14 + m, 26]],
    [[-6, 14 + m, 26], [-5, 21 + m, 27], [-4, 23, 20 + m], [-4, 18, 21 + m]],
  ], 3.4, 0.8, { piel: PIEL, ventosa: CLARA, ventosas: [0.95, 0.1, 0.2] });
  // patas cortas con garras
  for (const s of [-1, 1]) {
    const paso = m * s, a = paso * 4, h = paso > 0 ? 3.5 : 0;
    miembro(e, [0, 13, s * 6], [a + 1, 5 + h, s * 9], 5, 3.4, PIEL, { lados: 12, ...piel });
    e.esfera([a + 3, 3 + h, s * 9], 3.6, PIEL, piel);
    garras(e, [a + 5, 2 + h, s * 9], [0.95, -0.25, 0], 2.2, 4, 1.1, HUESO);
  }
  // barriga y chaleco
  e.esfera([0, 18, 0], 10, PIEL, piel);
  columna(e, 14, 29, chaflan(-8, 9.4, -10.6, 10.6, 4), CHALECO, { k1: 0.8 });
  e.placa([[8.4, 15], [10, 15], [8.8, 28], [7, 28]], -2.6, 2.6, CLARA); // pecho al aire
  con(e, giro(1, 2, 38, [0, 21, 0]), () => e.caja(8, 10.6, 20, 22.6, -11, 11, OSC)); // correa
  e.caja(9.8, 11.8, 19, 23.4, -2, 2, TUBO);

  // cabeza grande, orejas de punta
  e.esfera([2, 38, -3], 10.6, PIEL, piel);
  e.esfera([5, 34.5, -3], 9, PIEL, { ...piel, mismaPieza: true });
  for (const s of [-1, 1]) {
    miembro(e, [0, 40, -3 + s * 8], [-3, 47, -3 + s * 21], 3.8, 0.2, PIEL, { lados: 8 });
    miembro(e, [2, 40.4, -3 + s * 9], [-0.8, 46, -3 + s * 18], 2.2, 0.1, CLARA, { lados: 8 });
  }
  // gafas encendidas
  e.caja(9, 12, 38.6, 41, -12, 6, OSC);
  for (const s of [-1, 1]) {
    e.tubo(9, 14.2, circulo(4.6, 40, -3 + s * 4.7, 10), OSC);
    e.tubo(14, 14.8, circulo(3.5, 40, -3 + s * 4.7, 10), CIAN, luz);
    if (!muerto) e.caja(14.8, 15, 41, 42.4, -3 + s * 4.7 - 2, -3 + s * 4.7 - 0.6, [240, 255, 255], LUZ_ON);
  }
  // sonrisa de dientes
  const boca = ataque ? 4.6 : 2.8;
  e.caja(9, 14, 33.6 - boca, 34, -9, 3, [82, 16, 24]);
  for (let i = 0; i < 6; i++) {
    const l = -8 + i * 2;
    miembro(e, [14, 34.2, l], [14.3, 32.2, l], 1, 0.15, HUESO, { lados: 6 });
    miembro(e, [14, 33.2 - boca, l], [14.3, 35 - boca, l], 1, 0.15, HUESO, { lados: 6 });
  }
  // brazo libre
  tentaculo(e, [[[2, 26, -10], [2, 22, -18], [5, 16, -19], [8, 11 + m, -16.5]]], 3, 2.3,
    { piel: PIEL, ventosa: CLARA, radioVentosa: 0.01 });
  garras(e, [9, 10 + m, -16.5], [0.45, -0.88, 0], 2, 4.6, 1.1, HUESO);

  // lanzacohetes al hombro, apuntando al jugador; al morir cae tumbado junto a los pies
  const T = [41, 17.5];
  const caido = (q) => {
    const [a, h, l] = giro(0, 1, 90, [0, T[0], 0])(q);
    return [a - 4, h - 27, l + 2];
  };
  con(e, muerto ? caido : (q) => q, () => {
    e.tubo(-14, 9, circulo(6.4, T[0], T[1], 8), TUBO);
    e.tubo(-4, -1.6, circulo(7, T[0], T[1], 8), OSC);
    e.tubo(9, 13, circulo(7.6, T[0], T[1], 8), OSC);
    e.tubo(12.6, 13.6, circulo(6.6, T[0], T[1], 8), NARANJA, luz);
    e.tubo(13.2, 13.9, circulo(5.2, T[0], T[1], 8), [26, 22, 28], LUZ_ON); // hueco del tubo
    if (!ataque) e.tubo(13.4, 17, circulo(3.6, T[0], T[1], 8), [214, 56, 46], { k1: 0.25 }); // punta del cohete
    e.caja(-2, 6, T[0] + 6, T[0] + 9, T[1] - 1.4, T[1] + 1.4, OSC);
    e.caja(5.8, 6.4, T[0] + 6.8, T[0] + 8.4, T[1] - 0.8, T[1] + 0.8, CIAN, luz);
  });
  // brazo que lo sujeta
  tentaculo(e, [[[2, 26, 10], [4, 22, 17], [9, 24, 21], [10, 33, 18]]], 3, 2.4,
    { piel: PIEL, ventosa: CLARA, radioVentosa: 0.01 });
  garras(e, [11, 34, 17.5], [0.3, 0.95, 0], 2, 3.4, 1.2, HUESO);

  return componer(e, f, {
    charco: [52, 116, 48],
    delante: (r) => {
      if (ataque) fogonazo(r, ...e.pixel([16, T[0], T[1]]), 17, [[255, 120, 30], [255, 190, 80], [255, 255, 232]]);
    },
  });
}

export function generarEnemigos(guardar) {
  guardar('sprites/centinela.png', hoja(centinela));
  guardar('sprites/bruto.png', hoja(bruto));
  guardar('sprites/legionario.png', hoja(legionario));
  guardar('sprites/trasgo.png', hoja(trasgo));
}
