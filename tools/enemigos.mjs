// Enemigos nuevos: Legionario (soldado con rifle de ráfagas) y Trasgo
// (criatura pequeña con lanzacohetes al hombro).
// Hojas de 5 cuadros de 64x64: 0-1 movimiento, 2 ataque, 3 dolor, 4 muerto.
import { Raster, mezclar } from './lib/raster.mjs';
import { esfera, cilindro, barra } from './lib/sombreado.mjs';

const CONTORNO = [10, 10, 16];

function hoja(dibujar) {
  const r = new Raster(64 * 5, 64);
  for (let f = 0; f < 5; f++) dibujar(r, f * 64, f);
  return r;
}

/** Destello de disparo (va encima del contorno). */
function fogonazo(r, x, y, tam, color = [255, 200, 90]) {
  for (let a = 0; a < 8; a++) {
    const ang = (a * Math.PI) / 4 + 0.3;
    const l = (a % 2 ? 0.7 : 1.2) * tam;
    r.linea(x, y, x + Math.cos(ang) * l, y + Math.sin(ang) * l, [...color, 220]);
  }
  r.disco(x, y, tam * 0.75, [...color, 150]);
  r.disco(x, y, tam * 0.4, [255, 255, 230]);
}

// ---------------------------------------------------------------------------
//  LEGIONARIO: armadura pesada verde azulado, visor naranja y rifle de ráfagas
// ---------------------------------------------------------------------------
const ARM = [86, 122, 134], ARM_CL = [176, 210, 214], ARM_OSC = [26, 42, 50];
const TRAJE = [40, 42, 52], ACENTO = [255, 150, 50], VISOR = [255, 112, 40];
const RIFLE = [52, 56, 66];

function legionario(r, ox, f) {
  const cx = ox + 32;
  const zona = [ox, 0, 64, 64];
  const metal = (x0, x1, base = ARM) => cilindro(x0, x1, base, 0.5, 1.35);

  if (f === 4) {
    // muerto: tendido boca arriba, el rifle a un lado
    r.elipse(cx + 2, 60, 27, 3.5, [110, 24, 24]);
    r.rect(cx + 6, 54, 18, 4, TRAJE);                          // piernas
    r.elipse(cx + 22, 56, 4, 3, esfera(ARM_OSC, ARM_CL, 40));  // bota
    r.elipse(cx - 2, 54, 13, 6, esfera(ARM_OSC, ARM_CL, 60));  // peto
    r.rect(cx - 4, 52, 4, 2, ACENTO);
    r.disco(cx - 18, 53, 6.5, esfera(ARM_OSC, ARM_CL, 70));    // casco
    r.rect(cx - 21, 52, 6, 2, [60, 30, 20]);                    // visor apagado
    barra(r, cx - 14, 61, cx + 14, 59, 3, RIFLE);
    r.contorno(CONTORNO, zona);
    return;
  }

  const ataque = f === 2;
  const zancada = f === 1 ? -1 : 1;

  // piernas: muslo del traje, rodillera, espinillera y bota
  for (const s of [-1, 1]) {
    const lx = cx + (s < 0 ? -11 : 2);
    const lev = s * zancada > 0 && !ataque ? 3 : 0;
    r.sombrear(lx, 39 - lev, 9, 10, metal(lx, lx + 9, TRAJE));
    r.sombrear(lx, 49 - lev, 9, 9, metal(lx, lx + 9));
    r.elipse(lx + 4.5, 48 - lev, 4.5, 3, esfera(ARM_OSC, ARM_CL, 60));
    r.rect(lx - 1, 58 - lev, 11, 4, ARM_OSC);
    r.rect(lx - 1, 58 - lev, 11, 1, ARM);
  }

  // torso: peto con nervio central y luz naranja
  r.poligono([[cx - 14, 19], [cx + 14, 19], [cx + 10, 38], [cx - 10, 38]], metal(cx - 14, cx + 14));
  r.rect(cx - 1, 20, 2, 15, ARM_CL);
  r.rect(cx - 4, 25, 3, 2, ACENTO);
  r.rect(cx + 1, 25, 3, 2, ACENTO);
  for (const y of [32, 35]) r.rect(cx - 9, y, 18, 1, ARM_OSC);
  r.rect(cx - 11, 38, 22, 3, ARM_OSC);   // cinturón
  r.rect(cx - 2, 38, 4, 3, ACENTO);

  // hombreras redondas con franja
  for (const s of [-1, 1]) {
    r.elipse(cx + s * 16, 21, 7, 5.5, esfera(ARM_OSC, ARM_CL, 70));
    r.rect(cx + s * 16 - 3, 19, 6, 1, ACENTO);
  }

  // casco con visor horizontal luminoso y antena
  r.linea(cx + 6, 7, cx + 9, 0, [130, 140, 150]);
  r.set(cx + 9, 0, [255, 80, 60]);
  r.disco(cx, 11, 7.5, esfera(ARM_OSC, ARM_CL, 80));
  r.rect(cx - 6, 10, 12, 3, VISOR);
  r.rect(cx - 5, 11, 10, 1, [255, 220, 160]);
  r.rect(cx - 4, 15, 8, 3, ARM_OSC);    // protector de la barbilla

  if (ataque) {
    // apunta al jugador: el rifle se ve de frente, en escorzo
    barra(r, cx - 16, 24, cx - 6, 31, 5, ARM);
    barra(r, cx + 16, 24, cx + 6, 33, 5, ARM);
    r.rect(cx - 5, 25, 10, 12, RIFLE);
    r.rect(cx - 5, 25, 10, 1, [110, 116, 130]);
    r.disco(cx, 27, 3.5, [90, 96, 110]);
    r.disco(cx, 27, 2, [14, 14, 18]);
    r.disco(cx - 6, 32, 3, esfera(ARM_OSC, ARM, 30));
    r.disco(cx + 6, 34, 3, esfera(ARM_OSC, ARM, 30));
  } else {
    // rifle cruzado sobre el pecho, cañón arriba a la izquierda
    barra(r, cx - 20, 22, cx + 16, 40, 4, RIFLE);
    r.rect(cx + 2, 33, 4, 6, RIFLE);                     // cargador
    barra(r, cx - 20, 22, cx - 13, 25.5, 4, [96, 102, 116]);
    // brazos: hombro → codo → mano
    barra(r, cx - 16, 23, cx - 18, 31, 5, ARM);
    barra(r, cx - 18, 31, cx - 11, 28, 4.5, ARM);
    barra(r, cx + 16, 23, cx + 16, 33, 5, ARM);
    barra(r, cx + 16, 33, cx + 10, 37, 4.5, ARM);
    r.disco(cx - 11, 28, 3, esfera(ARM_OSC, ARM, 30));
    r.disco(cx + 10, 37, 3, esfera(ARM_OSC, ARM, 30));
  }

  if (f === 3) r.tenir(zona, [255, 236, 236], 0.45);
  r.contorno(CONTORNO, zona);
  if (ataque) fogonazo(r, cx, 26, 9);
}

// ---------------------------------------------------------------------------
//  TRASGO: piel ocre, gafas cian, chaleco rojo y lanzacohetes al hombro
// ---------------------------------------------------------------------------
const PIEL = [206, 158, 98], PIEL_OSC = [96, 56, 30];
const CHALECO = [150, 52, 44], METAL = [92, 98, 112];
const GAFAS = [70, 230, 255], DIENTE = [250, 246, 220];

function trasgo(r, ox, f) {
  const cx = ox + 32;
  const zona = [ox, 0, 64, 64];
  const piel = esfera(PIEL_OSC, PIEL, 40);

  if (f === 4) {
    // muerto: boca arriba, con el lanzacohetes tirado
    r.elipse(cx, 60, 24, 3.5, [40, 90, 40]);
    r.elipse(cx + 2, 55, 12, 6, piel);
    r.poligono([[cx - 6, 50], [cx + 9, 50], [cx + 11, 58], [cx - 8, 58]], CHALECO);
    r.disco(cx - 15, 53, 8, piel);
    r.disco(cx - 18, 51, 3, [40, 44, 52]);
    r.disco(cx - 12, 51, 3, [40, 44, 52]);
    r.linea(cx - 13, 50, cx - 11, 52, GAFAS);                    // cristal roto
    barra(r, cx + 10, 59, cx + 28, 54, 7, METAL);
    r.disco(cx + 28, 54, 4, [20, 22, 26]);
    r.contorno(CONTORNO, zona);
    return;
  }

  const ataque = f === 2;
  const paso = f === 1 ? -1 : 1;
  const sube = ataque ? -2 : 0; // retroceso del disparo

  // cola enroscada por detrás
  barra(r, cx + 6, 50, cx + 20, 54, 4, PIEL_OSC);
  barra(r, cx + 20, 54, cx + 25, 47, 3, PIEL_OSC);
  r.poligono([[cx + 23, 47], [cx + 28, 46], [cx + 25, 42]], PIEL_OSC);

  // piernas cortas y flexionadas, pies con garras
  for (const s of [-1, 1]) {
    const lev = s * paso > 0 && !ataque ? 3 : 0;
    r.elipse(cx + s * 7, 51 - lev, 5, 6, piel);
    r.elipse(cx + s * 9, 59 - lev, 6.5, 3, piel);
    for (let i = 0; i < 3; i++) r.set(cx + s * 9 - 4 + i * 3, 62 - lev, DIENTE);
  }

  // cuerpo encorvado con chaleco y correas
  r.elipse(cx, 40 + sube, 13, 11, piel);
  r.poligono([[cx - 11, 33 + sube], [cx + 11, 33 + sube], [cx + 9, 47 + sube], [cx - 9, 47 + sube]], cilindro(cx - 11, cx + 11, CHALECO));
  barra(r, cx - 9, 33 + sube, cx + 8, 46 + sube, 2, [60, 40, 30]);
  r.rect(cx - 3, 39 + sube, 5, 3, METAL);

  // brazo izquierdo colgando, con garras
  const balanceo = ataque ? 0 : paso * 2;
  barra(r, cx - 11, 35 + sube, cx - 17, 46 + balanceo, 4, PIEL_OSC);
  barra(r, cx - 17, 46 + balanceo, cx - 15, 52 + balanceo, 3.5, PIEL);
  for (let i = 0; i < 3; i++) r.linea(cx - 17 + i * 2, 52 + balanceo, cx - 18 + i * 2, 55 + balanceo, DIENTE);

  // cabeza grande con orejas cortas hacia atrás y placa metálica
  const hy = 21 + sube;
  for (const s of [-1, 1]) {
    r.poligono([[cx - 3 + s * 9, hy - 4], [cx - 3 + s * 10, hy + 3], [cx - 3 + s * 18, hy - 7]], PIEL_OSC);
    r.set(cx - 3 + s * 13, hy - 3, [200, 200, 210]); // arete
  }
  r.disco(cx - 3, hy, 11, piel);
  r.rect(cx - 7, hy - 11, 8, 3, METAL);
  r.rect(cx - 6, hy - 11, 2, 1, [255, 80, 60]);
  // gafas con correa
  r.rect(cx - 14, hy - 3, 22, 2, [40, 30, 26]);
  for (const gx of [-8, 2]) {
    r.disco(cx + gx, hy - 2, 4.5, [40, 44, 52]);
    r.disco(cx + gx, hy - 2, 3.2, (nx, ny) => [...mezclar([220, 255, 255], GAFAS, Math.hypot(nx + 0.4, ny + 0.4) / 1.4), 255]);
  }
  // sonrisa ancha con dientes
  const boca = ataque ? 4 : 3;
  r.rect(cx - 11, hy + 5, 15, boca, [120, 24, 34]);
  for (let x = -10; x < 4; x += 2) {
    r.set(cx + x, hy + 5, DIENTE);
    r.set(cx + x + 1, hy + 4 + boca, DIENTE);
  }

  // lanzacohetes al hombro derecho, apuntando al jugador (se ve la boca)
  const lx = cx + 15, ly = 20 + sube * 2;
  barra(r, cx + 11, 35 + sube, lx + 1, ly + 10, 4, PIEL_OSC);   // brazo que lo sujeta
  r.rect(lx + 6, ly - 4, 6, 9, METAL);                           // caja lateral
  r.rect(lx + 8, ly - 2, 2, 2, [255, 80, 60]);
  r.disco(lx, ly, 9.5, esfera([40, 44, 52], [150, 156, 170], 60));
  r.disco(lx, ly, 7.5, [255, 140, 40]);
  r.disco(lx, ly, 6, [20, 22, 26]);
  if (!ataque) {
    r.disco(lx, ly, 3.5, esfera([120, 20, 20], [255, 110, 90], 60)); // punta del cohete
  }
  r.disco(lx - 1, ly + 10, 3, piel); // mano

  if (f === 3) r.tenir(zona, [255, 236, 236], 0.45);
  r.contorno(CONTORNO, zona);
  if (ataque) fogonazo(r, lx, ly, 10, [255, 160, 50]);
}

export function generarEnemigos(guardar) {
  guardar('sprites/legionario.png', hoja(legionario));
  guardar('sprites/trasgo.png', hoja(trasgo));
}
