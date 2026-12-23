// Retrato del protagonista para el HUD: el mismo calamar de tools/jugadores.mjs,
// de cerca y cada vez más demacrado. Una hoja por color con 6 cuadros de 96x96:
// 0 sano ... 4 a punto de caer, 5 muerto (el HUD elige según la vida).
import { Raster, mezclar } from './lib/raster.mjs';
import { Escena3D, circulo } from './lib/escena3d.mjs';
import { columna, miembro } from './lib/modelado.mjs';
import { tentaculo } from './lib/tentaculo.mjs';
import { COLORES, SANGRE } from '../src/red/colores.js';

const LADO = 96, CUADROS = 6;
const LUZ_ON = { luz: true };
const CLARO = [186, 196, 214], OSC = [42, 48, 64], NEGRO = [14, 14, 22];
const H = 49, RADIO = 12.4;    // centro y radio del casco, como en jugadores.mjs
const FOCO = 740, PROF = 220;

// esferas de la cabeza: [a, h (desde H), l, radio]
const CABEZA = [[1.5, -1.5, 0, 6.8], [-1.5, 3, 0, 7.2], [-4, 5.4, 0, 4.6]];

function cara({ piel: base, luz: neon = base, contorno = [8, 10, 14], sangre = SANGRE }, n) {
  const muerto = n === 5;
  const e = new Escena3D(LADO, LADO, { foco: FOCO, centro: [LADO / 2, LADO / 2] });
  e.grano = 0.45;
  e.salto = 0.8;
  // cada vez más ladeado y caído
  e.colocar({ guinada: 180 + 12, cabeceo: -4 - n * 2, alabeo: [0, 0, -3, 5, -9, 16][n], pixel: [LADO / 2, LADO / 2 + 1], prof: PROF, ancla: [0, H - 0.6, 0] });

  const piel = mezclar(base, [120, 124, 130], [0, 0.04, 0.12, 0.22, 0.36, 0.5][n]); // palidece
  const mancha = mezclar(piel, [0, 0, 0], 0.32), clara = mezclar(piel, [255, 255, 255], 0.5);
  const morete = mezclar(piel, mezclar(sangre, [0, 0, 0], 0.45), 0.6);
  const carne = { metal: 40, desgaste: 0.12 }, junto = { ...carne, mismaPieza: true };
  const LUZ = muerto ? mezclar(neon, [0, 0, 0], 0.7) : neon;

  /** Punto de la piel visto de frente en (h, l): el más adelantado de las esferas. */
  const enPiel = (h, l) => {
    let a = -Infinity;
    for (const [ea, eh, el, r] of CABEZA) {
      const q = r * r - (h - eh) ** 2 - (l - el) ** 2;
      if (q > 0) a = Math.max(a, ea + Math.sqrt(q));
    }
    return a === -Infinity ? null : [a, H + h, l];
  };

  CABEZA.forEach(([a, h, l, r], i) => e.esfera([a, H + h, l], r, piel, i ? junto : carne));
  for (const [a, h, l, r] of [[1.6, 8.2, 2.6, 2], [-1.4, 5, 6, 2], [-2, 4, -6.2, 1.8], [2.4, 7, -3.4, 1.3]]) {
    e.esfera([a, H + h, l], r, mancha, junto);
  }
  for (const s of [-1, 1]) { // aletas: se van cayendo
    miembro(e, [-1, H + 3.4, s * 5], [-2.5, H + 5.4 - n * 1.1, s * 11], 3, 0.5, piel, { lados: 12, ...carne });
  }

  // ojos: s = -1 es el que más sufre
  for (const s of [-1, 1]) {
    const O = [6, H + 1.6, s * 4.1], malo = s < 0;
    if (malo && n >= 2) e.esfera([O[0] - 1, O[1] - 1, O[2]], 4.3, morete, carne); // hinchado
    if (muerto || (malo && n === 4)) { // cerrado (o en cruz)
      e.esfera(O, 3.8, malo ? morete : piel, carne);
      if (muerto) {
        for (const k of [-1, 1]) miembro(e, [O[0] + 3.6, O[1] - 1.7, O[2] - k * 1.7], [O[0] + 3.6, O[1] + 1.7, O[2] + k * 1.7], 0.5, 0.5, NEGRO, LUZ_ON);
      } else miembro(e, [O[0] + 3.4, O[1] - 1, O[2] - 2.4], [O[0] + 3.4, O[1] - 0.4, O[2] + 2.4], 0.45, 0.45, NEGRO, LUZ_ON);
      continue;
    }
    const blanco = mezclar([250, 250, 244], [226, 120, 150], n * 0.12); // enrojece
    e.esfera(O, 3.7, blanco, { desgaste: 0 });
    // el párpado es otra esfera: cuanto más adelantada, más tapa el ojo
    const cansado = malo && n >= 2 ? n + 1 : Math.min(n, 3);
    e.esfera([O[0] - 0.6 + cansado * 0.28, O[1] + 1.5, O[2]], 3.65, malo && n >= 2 ? morete : piel, carne);
    const p = O[1] - 0.6 - cansado * 0.32, medio = 0.9 - cansado * 0.08;
    e.caja(O[0] + 2.4, O[0] + 4, p - medio, p + medio, O[2] - 1.9, O[2] + 1.9, NEGRO, LUZ_ON);
  }

  // barba: se queda sin fuerza y pierde un tentáculo
  [-5, -2.6, 0, 2.6, 5].forEach((l, i) => {
    const k = Math.abs(l) * 0.35, roto = i === 1 && n >= 3;
    if (roto) {
      miembro(e, [6, H - 4, l * 0.9], [8, H - 5.6, l], 1.8, 1.5, piel, { lados: 10, ...carne });
      e.esfera([8.2, H - 5.9, l], 1.4, sangre, { metal: 60 });
      return;
    }
    const m = (i % 2 ? 1 : -1) * n * 0.25;
    tentaculo(e, [[[5.6 - k, H - 4, l * 0.9], [9.4 - k, H - 6, l], [8 - k, H - 8, l * 1.15 + m], [9 - k, H - 10.2 + (i % 2), l * 1.3 + m]]],
      1.75, 0.8, { piel, ventosa: clara, radioVentosa: 0.01 });
  });

  // aro del casco y hombros
  columna(e, 35.4, 39.4, circulo(8.8, 0, 0, 14), CLARO, { suave: true });
  columna(e, 37.4, 38.4, circulo(9.1, 0, 0, 14), LUZ, LUZ_ON);
  columna(e, 30, 35.4, circulo(11, 0, 0, 14), OSC, { suave: true });

  // ---------- cristal ----------
  const r = new Raster(LADO, LADO);
  const m = e.raster(contorno);
  if (contorno[0] + contorno[1] + contorno[2] > 200) m.contorno(contorno);
  // Sangre, pintada encima: [desde qué nivel, h, l, radio, cuánto escurre] (en píxeles)
  const oscura = mezclar(sangre, [0, 0, 0], 0.4), brillo = mezclar(sangre, [255, 255, 255], 0.55);
  const pintar = (x, y, c) => m.get(x, y)[3] > 128 && m.set(x, y, c);
  const mancharDisco = (x, y, rad, c) => {
    for (let v = -4; v <= 4; v++) for (let u = -4; u <= 4; u++) if (u * u + v * v <= rad * rad) pintar(Math.round(x + u), Math.round(y + v), c);
  };
  for (const [desde, h, l, rad, cae] of [
    [1, 6.8, -2.6, 2.2, 9], [1, -2.4, 5.2, 1.5, 4],
    [2, 7.6, 1, 2.6, 15], [2, -2.2, -5, 1.8, 9],
    [3, 5.6, 5, 2.8, 17], [3, -2.6, 0.2, 2.2, 12], [3, 8.4, -1.6, 3, 8],
    [4, 4.8, -0.6, 3, 24], [4, 7, -4.4, 2.8, 20], [4, -2.4, 3, 2.4, 14],
  ]) {
    const p = n >= desde && enPiel(h, l);
    if (!p) continue;
    const [x, y] = e.pixel(p).map(Math.round), largo = Math.round(cae * (1 + (n - desde) * 0.25));
    // mancha irregular y un hilo principal con otro más corto al lado
    for (const [c, d] of [[oscura, 1], [sangre, 0]]) {
      mancharDisco(x, y + d, rad, c);
      mancharDisco(x - rad * 0.8, y + d + 0.6, rad * 0.7, c);
      mancharDisco(x + rad * 0.9, y + d - 0.4, rad * 0.6, c);
      for (let q = 0; q < largo; q++) {
        pintar(x, y + q + d, c);
        if (q < largo * 0.7) pintar(x + 1, y + q + d, q % 5 === 4 ? oscura : c);
        if (q < largo * 0.45) pintar(x - Math.round(rad), y + q + d, c);
      }
      mancharDisco(x + 0.4, y + largo + d, 1.5, c);
    }
    pintar(x - 1, y - 1, brillo);
    pintar(x, y - 1, brillo);
    pintar(x, y + largo - 1, brillo);
  }
  const [cx, cy] = e.pixel([0, H, 0]), R = (RADIO * FOCO) / PROF;
  const en = (g, k = 1) => [cx + Math.cos((g * Math.PI) / 180) * R * k, cy - Math.sin((g * Math.PI) / 180) * R * k];
  const arco = (k, desde, hasta, color) => {
    for (let g = desde; g <= hasta; g += 0.6) r.set(...en(g, k).map(Math.round), color);
  };
  r.disco(cx, cy, R, [70, 120, 160, 60]); // el cristal tiñe el fondo del panel
  r.copiarDe(m);
  const roto = n >= 3; // falta un trozo arriba a la derecha
  const BORDE = [150, 206, 236];
  for (const k of [1, 0.985]) {
    arco(k, -46, roto ? 28 : 226, BORDE);
    if (roto) arco(k, n >= 4 ? 84 : 66, 226, BORDE);
  }
  for (const k of [0.92, 0.9, 0.88]) arco(k, 122, 158, [236, 250, 255]);
  const GRIETA = [226, 244, 255];
  const grieta = (puntos) => puntos.slice(1).forEach((p, i) => r.linea(...puntos[i], ...p, GRIETA));
  if (n >= 2) {
    grieta([en(66), en(60, 0.82), en(70, 0.7), en(58, 0.54)]);
    grieta([en(60, 0.82), en(46, 0.72)]);
  }
  if (roto) {
    grieta([en(28), en(34, 0.84), en(24, 0.7), en(34, 0.56)]);
    grieta([en(28), en(40, 0.9), en(52, 0.84), en(66)]);
  }
  if (n >= 4) {
    grieta([en(196), en(190, 0.8), en(202, 0.62)]);
    grieta([en(190, 0.8), en(176, 0.68)]);
    for (const [g, k, t] of [[-20, 0.84, 3], [-28, 0.72, 1.6], [-8, 0.9, 1.4], [206, 0.86, 2.2], [150, 0.7, 1.5]]) r.disco(...en(g, k), t, sangre);
  }
  return r;
}

export function generarCaras(guardar) {
  for (const color of COLORES) {
    const r = new Raster(LADO * CUADROS, LADO);
    for (let n = 0; n < CUADROS; n++) r.copiarDe(cara(color, n), n * LADO, 0);
    guardar(`sprites/caras/${color.id}.png`, r);
  }
}
