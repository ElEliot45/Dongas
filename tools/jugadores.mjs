// Jugadores: calamares astronautas, uno por color (ver src/red/colores.js).
// Cada hoja tiene 6 columnas de 128x128 (0 quieto, 1-2 pasos, 3 disparo, 4 dolor,
// 5 muerto) y 8 filas: la vista desde cada ángulo, de 45 en 45 grados. Fila 0 = de
// frente, 2 = se le ve su costado izquierdo, 4 = de espaldas, 6 = su costado derecho.
//
// Coordenadas [a, h, l], como los enemigos: a = hacia donde mira, h = altura,
// l = hacia SU izquierda. El muñeco mide unas 61 unidades.
import { Raster, escalar, mezclar } from './lib/raster.mjs';
import { fogonazo } from './lib/sombreado.mjs';
import { Escena3D, circulo, chaflan } from './lib/escena3d.mjs';
import { con, giro, columna, miembro } from './lib/modelado.mjs';
import { tentaculo } from './lib/tentaculo.mjs';
import { COLORES, SANGRE } from '../src/red/colores.js';

const LADO = 128, CUADROS = 6, VISTAS = 8;
const LUZ_ON = { luz: true };
const TRAJE = [122, 134, 160], CLARO = [186, 196, 214], OSC = [42, 48, 64], ARMA = [66, 72, 90];
const CASCO = { h: 49, radio: 12.4 }; // burbuja de cristal

function jugador({ piel, luz: neon = piel, contorno = [8, 10, 14], sangre = SANGRE }, f, vista) {
  const ataque = f === 3, dolor = f === 4, muerto = f === 5;
  const e = new Escena3D(LADO, LADO, { foco: 405, centro: [LADO / 2, LADO / 2] });
  e.grano = 0.45;
  e.salto = 1.2;
  // muerto: tumbado de espaldas, siempre desde el mismo lado
  e.colocar({ guinada: muerto ? 188 : 180 - vista * 45, cabeceo: muerto ? -24 : -9, pixel: [LADO / 2, LADO - 6], prof: 220 });
  if (muerto) e.previo = ([a, h, l]) => [l * 0.75 - 6, a + 9, (31 - h) * 0.92];
  if (dolor) e.previo = giro(0, 1, 9); // se echa hacia atrás

  const LUZ = muerto ? escalar(neon, 0.3).slice(0, 3) : neon, luz = muerto ? {} : LUZ_ON;
  const mancha = mezclar(piel, [0, 0, 0], 0.32), clara = mezclar(piel, [255, 255, 255], 0.5);
  const carne = { metal: 40, desgaste: 0.12 };

  // piernas flacas con botas magnéticas
  for (const s of [-1, 1]) {
    const paso = f === 1 ? s : f === 2 ? -s : 0, a = paso * 7, h = paso > 0 ? 4 : 0;
    miembro(e, [0, 23, s * 3.8], [a * 0.5 + 1, 13 + h, s * 4.8], 3.3, 2.8, TRAJE, { lados: 10 });
    miembro(e, [a * 0.5 + 1, 13 + h, s * 4.8], [a, 4 + h, s * 5], 2.9, 2.7, TRAJE, { lados: 10 });
    e.esfera([a * 0.5 + 2.2, 13 + h, s * 4.8], 2.7, CLARO);
    columna(e, 5 + h, 6.2 + h, circulo(3.5, a, s * 5, 8), LUZ, luz);
    columna(e, h, 5 + h, chaflan(a - 3.6, a + 6, s * 5 - 3.4, s * 5 + 3.4, 1.3), OSC);
  }
  // mochila de oxígeno: dos tanques y una luz para reconocerlo de espaldas
  e.caja(-9, -5, 25, 37, -5, 5, OSC);
  for (const s of [-1, 1]) {
    columna(e, 24, 36, circulo(2.8, -9, s * 3.2, 10), CLARO, { suave: true });
    e.esfera([-9, 36, s * 3.2], 2.8, CLARO);
  }
  e.caja(-12.6, -11.6, 27, 34, -1, 1, LUZ, luz);
  // tronco
  columna(e, 21, 25, chaflan(-4.4, 4.4, -6, 6, 1.6), OSC);
  columna(e, 25, 37, chaflan(-5.4, 5.4, -8.2, 8.2, 2.4), TRAJE, { k0: 0.78 });
  e.placa([[4, 27], [6, 27], [6.8, 35], [4, 36]], -4.4, 4.4, CLARO); // panel del pecho
  e.caja(6.2, 7.4, 31.5, 33.6, -3.4, 0.4, LUZ, luz);
  for (const l of [1.6, 3.2]) e.caja(6.2, 7.4, 31.7, 33.2, l - 0.5, l + 0.5, muerto ? OSC : [255, 236, 170], luz);
  e.caja(6, 7, 28.4, 29.4, -3.2, 3.2, OSC);
  tentaculo(e, [[[5, 29, -4], [9, 27, -9], [-2, 27, -11], [-7, 30, -5]]], 0.9, 0.9, // manguera
    { piel: OSC, ventosa: OSC, radioVentosa: 0.01 });

  // cabeza: manto echado hacia atrás, aletas y manchas
  const H = CASCO.h;
  e.esfera([1.5, H - 1.5, 0], 6.8, piel, carne);
  e.esfera([-1.5, H + 3, 0], 7.2, piel, { ...carne, mismaPieza: true });
  e.esfera([-4, H + 5.4, 0], 4.6, piel, { ...carne, mismaPieza: true });
  for (const [a, h, l, r] of [[1.6, 8.2, 2.6, 2], [-3.4, 8.4, -2.4, 2.3], [-7.4, 3.6, 2.4, 2.2], [-6.4, 0, -3.2, 1.9], [-1.4, 5, 6, 2], [-2, 4, -6.2, 1.8]]) {
    e.esfera([a, H + h, l], r, mancha, { mismaPieza: true, ...carne });
  }
  for (const s of [-1, 1]) { // aletas
    miembro(e, [-1, H + 3.4, s * 5], [-2.5, H + 5.4, s * 11], 3, 0.5, piel, { lados: 12, ...carne });
  }
  // ojos saltones de párpado caído, con la pupila horizontal de los cefalópodos
  for (const s of [-1, 1]) {
    const O = [6, H + 1.6, s * 4.1];
    if (muerto) {
      e.esfera(O, 3.7, piel, carne);
      e.caja(O[0] + 3, O[0] + 3.9, O[1] - 0.4, O[1] + 0.4, O[2] - 2.4, O[2] + 2.4, OSC);
      continue;
    }
    e.esfera(O, 3.7, [250, 250, 244], { desgaste: 0 });
    if (!dolor) e.esfera([O[0] - 0.7, O[1] + 1.5, O[2]], ataque ? 3.9 : 3.6, piel, carne);
    e.caja(O[0] + 2.6, O[0] + 4, O[1] - 1.5, O[1] + 0.3, O[2] - 1.9, O[2] + 1.9, [14, 14, 22], LUZ_ON);
  }
  // barba de tentáculos
  [-5, -2.6, 0, 2.6, 5].forEach((l, i) => {
    const m = f === 1 ? 0.7 : f === 2 ? -0.7 : 0, k = Math.abs(l) * 0.35;
    tentaculo(e, [[[5.6 - k, H - 4, l * 0.9], [9.4 - k, H - 6, l], [8 - k, H - 8, l * 1.15 + m], [9 - k, H - 10.2 + (i % 2), l * 1.3 + m]]],
      1.75, 0.8, { piel, ventosa: clara, radioVentosa: 0.01 });
  });
  // aro del casco
  columna(e, 36.6, 39.4, circulo(8.6, 0, 0, 14), CLARO, { suave: true });
  columna(e, 37.6, 38.4, circulo(8.9, 0, 0, 14), LUZ, luz);

  // arma corta apuntando al frente y brazos que acaban en tentáculo
  const G = ataque ? [13, 33.5, -2.5] : [11, 28.5, -2.5];
  if (!muerto) {
    con(e, (p) => p.map((v, i) => v + G[i]), () => {
      e.tubo(-5, 6, chaflan(-1.8, 2, -1.6, 1.6, 0.6), ARMA);
      e.tubo(6, 11, circulo(1.2, 0.4, 0, 8), OSC);
      e.tubo(10, 12, circulo(1.8, 0.4, 0, 8), CLARO);
      e.placa([[-4, -5.6], [-1.4, -5.6], [-0.6, -1.6], [-3.4, -1.6]], -1, 1, OSC);
      for (const s of [-1, 1]) e.caja(-3, 5, 0, 1, s * 1.7 - 0.25, s * 1.7 + 0.25, LUZ, luz);
    });
  }
  const manos = muerto ? [[2, 22, -17], [2, 24, 17]] : [[G[0] - 3, G[1] - 3, G[2] - 0.6], [G[0] + 4, G[1] - 1.6, G[2] + 1.6]];
  [-1, 1].forEach((s, i) => {
    const hombro = [0, 34, s * 9], M = manos[i];
    const codo = [M[0] * 0.35 - 1, Math.min(27, M[1] - 3), s * 13];
    const muneca = codo.map((v, k) => v + (M[k] - v) * 0.55);
    miembro(e, hombro, codo, 2.9, 2.6, TRAJE, { lados: 10 });
    e.esfera(codo, 2.7, TRAJE);
    miembro(e, codo, muneca, 2.7, 2.6, TRAJE, { lados: 10 });
    miembro(e, muneca.map((v, k) => v - (M[k] - codo[k]) * 0.06), muneca, 3.1, 3.1, LUZ, { lados: 10, ...luz });
    const punta = muerto ? [M[0] + 1, M[1] - 7, M[2] + s * 3] : [M[0] + 1.5, M[1] + 2.6, M[2] - s * 2.4];
    tentaculo(e, [[muneca, M, [M[0] + 2, M[1] - 0.5, M[2] + s * 1.5], punta]], 2.1, 0.9,
      { piel, ventosa: clara, ventosas: [0.5, -0.7, 0], radioVentosa: 0.4 });
    e.esfera(hombro, 3.9, CLARO);
  });

  // ---------- composición ----------
  const r = new Raster(LADO, LADO);
  if (muerto) r.elipse(LADO / 2, LADO - 9, 52, 6, mezclar(sangre, [0, 0, 0], 0.3)); // charco
  const m = e.raster(contorno);
  if (contorno[0] + contorno[1] + contorno[2] > 200) m.contorno(contorno); // de neón: doble de grueso
  if (dolor) m.tenir([0, 0, LADO, LADO], [255, 255, 255], 0.4);
  r.copiarDe(m);
  // cristal del casco: solo el borde y los reflejos (lo demás se ve a través)
  const [cx, cy] = e.pixel([0, H, 0]), R = (CASCO.radio * 405) / 220;
  const arco = (radio, desde, hasta, color) => {
    for (let g = desde; g <= hasta; g += 1) {
      const q = (g * Math.PI) / 180;
      r.set(Math.round(cx + Math.cos(q) * radio), Math.round(cy - Math.sin(q) * radio), color);
    }
  };
  if (muerto) arco(R, 0, 359, [120, 150, 176]);
  else {
    arco(R, -48, 228, [150, 206, 236]);
    arco(R - 3, 118, 158, [236, 250, 255]);
    arco(R - 4, 122, 150, [236, 250, 255]);
    arco(R - 3, 20, 34, [200, 236, 250]);
  }
  // el fogonazo queda tapado por el cuerpo cuando se le ve de espaldas
  if (ataque && ![3, 4, 5].includes(vista)) {
    fogonazo(r, ...e.pixel([G[0] + 14, G[1] + 0.4, G[2]]), 11, [[60, 170, 255], [150, 225, 255], [255, 255, 255]]);
  }
  return r;
}

export function generarJugadores(guardar) {
  for (const color of COLORES) {
    const r = new Raster(LADO * CUADROS, LADO * VISTAS);
    for (let v = 0; v < VISTAS; v++) for (let f = 0; f < CUADROS; f++) r.copiarDe(jugador(color, f, v), f * LADO, v * LADO);
    guardar(`sprites/jugadores/${color.id}.png`, r);
  }
}
