// Llaves de la campaña: un aro de metal con un cristal encendido, vástago y dientes.
// llaves.png: 3 cuadros de 64x64 (roja, azul, amarilla), modelados en 3D como las curas.
import { Raster, mezclar } from './lib/raster.mjs';
import { Escena3D } from './lib/escena3d.mjs';
import { miembro } from './lib/modelado.mjs';

const LADO = 64, CONTORNO = [8, 10, 14];
const COLORES = [[255, 64, 48], [60, 140, 255], [255, 200, 40]]; // mismo orden que src/entidades/llaves.js

function llave(color) {
  const e = new Escena3D(LADO, LADO, { foco: 420, centro: [LADO / 2, LADO / 2] });
  e.grano = 0.4;
  e.salto = 1;
  e.colocar({ guinada: 200, cabeceo: -10, pixel: [LADO / 2, LADO - 5], prof: 220 });
  const metal = mezclar(color, [90, 94, 110], 0.35), op = { metal: 100, desgaste: 0.2 };
  e.id++;
  for (let i = 0; i < 60; i++) { // aro
    const q = (i / 60) * Math.PI * 2;
    e.esfera([0, 21 + Math.sin(q) * 6.6, Math.cos(q) * 6.6], 1.9, metal, { ...op, mismaPieza: true });
  }
  e.esfera([0, 21, 0], 3.9, mezclar(color, [255, 255, 255], 0.45), { luz: true });
  miembro(e, [0, 14, 0], [0, 1.5, 0], 1.9, 1.7, metal, { lados: 12, ...op });
  e.caja(-1.2, 1.2, 10.6, 12.4, -3.4, 3.4, mezclar(metal, [255, 255, 255], 0.25)); // collarín
  e.caja(-1, 1, 1.4, 4, 1, 6.6, metal);
  e.caja(-1, 1, 5.4, 7.6, 1, 5, metal);
  return e.raster(CONTORNO);
}

export function generarLlaves(guardar) {
  const hoja = new Raster(LADO * COLORES.length, LADO);
  COLORES.forEach((color, i) => hoja.copiarDe(llave(color), i * LADO, 0));
  guardar('sprites/llaves.png', hoja);
}
