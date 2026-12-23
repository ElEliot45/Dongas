// Objetos que curan: carne verde y mocosa (salud) y frascos azules (escudo).
// curas.png: 4 cuadros de 64x64, modelados en 3D como las armas y los enemigos.
//   0 pierna (salud pequeña) · 1 carne (salud grande)
//   2 frasco (escudo pequeño) · 3 jarra (escudo grande)
// Coordenadas [a, h, l]: hacia el jugador, altura, hacia la derecha (cuadro de 32x32 unidades).
import { Raster, escalar, mezclar } from './lib/raster.mjs';
import { Escena3D, circulo } from './lib/escena3d.mjs';
import { columna, miembro } from './lib/modelado.mjs';

const LADO = 64;
const CONTORNO = [8, 10, 14];
const CARNE = [92, 158, 48], CARNE_OSC = [52, 98, 34], CORTE = [150, 214, 70], VETA = [214, 250, 140];
const MOCO = [176, 246, 84], HUESO = [226, 232, 196];
const LIQUIDO = [44, 128, 255], LIQUIDO_CLARO = [120, 200, 255], VIDRIO = [186, 220, 240], CORCHO = [164, 112, 66];
const LUZ_ON = { luz: true };

function escena(cabeceo = -14, zoom = 1) {
  const e = new Escena3D(LADO, LADO, { foco: 420 * zoom, centro: [LADO / 2, LADO / 2] });
  e.grano = 0.7;
  e.salto = 1;
  return e.colocar({ guinada: 180, cabeceo, pixel: [LADO / 2, LADO - 5], prof: 220 });
}

/** Hueso de P a Q con los dos bultos de cada extremo. */
function hueso(e, P, Q, grosor, extremos = [P, Q]) {
  miembro(e, P, Q, grosor, grosor, HUESO, { lados: 12 });
  for (const [a, h, l] of extremos) {
    e.esfera([a, h + grosor * 0.95, l], grosor * 1.25, HUESO);
    e.esfera([a, h - grosor * 0.95, l], grosor * 1.25, HUESO, { mismaPieza: true });
  }
}

/** Gota de moco que cuelga de P. */
function gota(e, [a, h, l], largo, grosor) {
  const op = { metal: 90, desgaste: 0 };
  e.esfera([a, h, l], grosor * 1.5, MOCO, op);
  for (let i = 1; i <= 24; i++) {
    const t = i / 24; // se adelgaza y acaba en una bolita
    e.esfera([a, h - largo * t, l], grosor * (t > 0.86 ? 0.8 : 1.4 - t * 1.05), MOCO, { ...op, mismaPieza: true });
  }
}

/** Brillos húmedos: manchas claras encima de la carne. */
function brillos(r, puntos) {
  for (const [x, y, w] of puntos) {
    r.rect(x, y, w, 1, [236, 255, 190]);
    r.rect(x, y + 1, Math.max(1, w - 2), 1, [206, 250, 140]);
  }
}

/** Salud pequeña: pierna de pollo verde. */
function pierna() {
  const e = escena();
  hueso(e, [0, 5, -11], [0, 13, -3], 1.4, [[0, 5, -11]]);
  e.id++;
  const op = { mismaPieza: true, metal: 70, desgaste: 0.3 };
  for (let i = 0; i <= 40; i++) { // de la muñeca del hueso al muslo gordo
    const t = i / 40, radio = 2.2 + 6.2 * Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.5) ** 1.6;
    e.esfera([0, 11 + t * 9, -5 + t * 10], radio, CARNE, op);
  }
  for (const [a, h, l, r] of [[5, 25, 3, 3], [6, 23.5, 7, 2.6], [6.5, 24, 0, 2]]) e.esfera([a, h, l], r, MOCO, { metal: 90, desgaste: 0, mismaPieza: l !== 3 });
  gota(e, [6, 15, 8], 8, 1.4);
  gota(e, [6, 13, 1], 6, 1.2);
  const r = e.raster(CONTORNO);
  brillos(r, [[34, 14, 6], [44, 19, 4]]);
  return r;
}

/** Salud grande: trozo de carne con el corte a la vista y el hueso atravesado. */
function carne() {
  const e = escena(-14, 0.86);
  const P = (t) => [5 - t * 10, 15.5 + t * 1.6, -8.5 + t * 17]; // eje: el corte (t = 0) queda más cerca
  hueso(e, P(-0.42), P(1.36), 1.6);
  const cortes = [[0, 8.8], [0.12, 9.8], [0.45, 9.4], [0.7, 9.9], [0.9, 8.8], [1, 6.4]];
  for (let i = 0; i + 1 < cortes.length; i++) {
    const [t0, r0] = cortes[i], [t1, r1] = cortes[i + 1];
    miembro(e, P(t0), P(t1), r0, r1, CARNE, { lados: 20, metal: 70, desgaste: 0.35 });
  }
  // corte: piel, carne clara y vetas en anillos
  [[8.8, CARNE_OSC], [7.8, CORTE], [5.9, escalar(CORTE, 0.72).slice(0, 3)], [5.1, VETA], [4.2, CORTE], [2.7, CARNE_OSC]]
    .forEach(([radio, color], i) => miembro(e, P(0.02), P(-0.008 * (i + 1)), radio, radio, color, { lados: 20, desgaste: 0.25 }));
  // moco: charcos arriba y goterones abajo
  for (const [a, h, l, r] of [[4, 24, -2, 3], [3, 25, 2, 3.4], [1, 24.6, 6, 2.6]]) e.esfera([a, h, l], r, MOCO, { metal: 90, desgaste: 0, mismaPieza: l !== -2 });
  gota(e, [10, 19, 1], 9, 1.4);
  gota(e, [7, 16, 6], 11, 1.6);
  gota(e, [10, 8.5, -6.5], 5, 1.2);
  const r = e.raster(CONTORNO);
  brillos(r, [[32, 18, 5], [43, 23, 4]]);
  return r;
}

/** Emblema de escudo pintado sobre el vidrio. */
function emblema(r, x, y, k) {
  const forma = (m) => [[-4, -4], [0, -5.4], [4, -4], [4, 0.5], [0, 5.4], [-4, 0.5]].map(([dx, dy]) => [x + dx * k * m, y + dy * k * m]);
  r.poligono(forma(1.3), [16, 62, 150]);
  r.poligono(forma(1), [232, 246, 255]);
  r.poligono(forma(0.55), LIQUIDO);
}

function burbujas(e, lista) {
  for (const [a, h, l, r] of lista) e.esfera([a, h, l], r, [206, 238, 255], LUZ_ON);
}

const VASO = { suave: true, metal: 110, desgaste: 0 };
const redondo = (radio) => circulo(radio, 0, 0, 20);

/** Escudo pequeño: frasquito panzón con corcho. */
function frasco() {
  const e = escena();
  // panza llena de líquido: dos conos que se juntan en lo más ancho
  columna(e, 1, 2.4, redondo(5.4), VIDRIO, VASO);
  columna(e, 2.4, 6.5, redondo(7), LIQUIDO, { ...VASO, k0: 0.8 });
  columna(e, 6.5, 11, redondo(7), LIQUIDO, { ...VASO, k1: 0.88 });
  columna(e, 11, 12, redondo(6.2), LIQUIDO_CLARO, { ...VASO, luz: true }); // superficie
  columna(e, 12, 15.5, redondo(6.1), VIDRIO, { ...VASO, k1: 0.46 });
  columna(e, 15.5, 19, redondo(2.7), VIDRIO, VASO);
  columna(e, 18.6, 20.2, redondo(3.7), [214, 236, 248], VASO);
  columna(e, 20.2, 23.4, redondo(2.5), CORCHO, { suave: true, desgaste: 0.5 });
  burbujas(e, [[7, 9.6, 3.4, 0.7], [7, 4.6, 4, 0.6]]);
  const r = e.raster(CONTORNO);
  emblema(r, 32, 46, 0.95);
  for (let i = 0; i < 9; i++) r.set(22, 40 + i, mezclar(LIQUIDO_CLARO, [255, 255, 255], 0.7)); // reflejo
  return r;
}

/** Escudo grande: jarra con asa, pico y aros de metal. */
function jarra() {
  const e = escena(-14, 0.93);
  const AZUL_METAL = [120, 134, 168];
  // asa a la derecha: medio aro
  e.id++;
  for (let i = 0; i <= 50; i++) {
    const q = (i / 50 - 0.5) * Math.PI;
    e.esfera([0, 13 + Math.sin(q) * 7.4, 8 + Math.cos(q) * 6.4], 1.5, VIDRIO, { mismaPieza: true, metal: 110, desgaste: 0 });
  }
  columna(e, 0.6, 3, redondo(8.8), AZUL_METAL, { suave: true, metal: 60 });
  columna(e, 3, 9, redondo(9.8), LIQUIDO, { ...VASO, k0: 0.9 });
  columna(e, 9, 17, redondo(9.8), LIQUIDO, { ...VASO, k1: 0.86 });
  columna(e, 17, 18.2, redondo(8.5), LIQUIDO_CLARO, { ...VASO, luz: true });
  columna(e, 18.2, 22, redondo(8.4), VIDRIO, { ...VASO, k1: 0.8 });
  columna(e, 21.8, 23.6, redondo(7.2), AZUL_METAL, { suave: true, metal: 60 });
  columna(e, 23.6, 26.4, redondo(6.6), VIDRIO, { ...VASO, k1: 1.16 });
  miembro(e, [2, 24.4, -5.5], [3, 27, -10], 2.6, 1.5, VIDRIO, { lados: 12, metal: 110, desgaste: 0 }); // pico
  burbujas(e, [[9.6, 15, 4, 0.9], [9.6, 12.4, 6, 0.6], [9.6, 5, 5, 0.7], [9.4, 15.6, -5, 0.6]]);
  const r = e.raster(CONTORNO);
  emblema(r, 32, 42, 1.35);
  for (let i = 0; i < 16; i++) r.rect(17, 30 + i, 2, 1, mezclar(LIQUIDO_CLARO, [255, 255, 255], 0.7));
  return r;
}

export function generarCuras(guardar) {
  const hoja = new Raster(LADO * 4, LADO);
  [pierna, carne, frasco, jarra].forEach((dibujar, i) => hoja.copiarDe(dibujar(), i * LADO, 0));
  guardar('sprites/curas.png', hoja);
}
