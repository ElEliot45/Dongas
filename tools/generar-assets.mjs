// Genera los assets base del juego (texturas, sprites, arma, cielo) como PNG.
// Uso:  npm run assets      (escribe en public/assets/)
//
// Todo es procedural y determinista: puedes reemplazar cualquier PNG por arte
// propio con el mismo tamaño/estructura y el juego lo usará sin tocar código.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Raster, fbm, rng, mezclar, escalar, clamp } from './lib/raster.mjs';
import { normalizar } from './lib/sombreado.mjs';
import { generarArsenal } from './arsenal.mjs';
import { generarEnemigos } from './enemigos.mjs';
import { generarCuras } from './curas.mjs';
import { generarLlaves } from './llaves.mjs';
import { generarJugadores } from './jugadores.mjs';
import { generarCaras } from './caras.mjs';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'assets');

function guardar(ruta, raster) {
  const destino = join(RAIZ, ruta);
  mkdirSync(dirname(destino), { recursive: true });
  writeFileSync(destino, raster.png());
  console.log(`  ✓ ${ruta}  (${raster.w}x${raster.h})`);
}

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

/** Hoja de puerta + su mapa emisivo en blanco: el juego lo tiñe con el color de la llave. */
function texturaPuerta() {
  const r = new Raster(64, 64);
  const em = new Raster(64, 64, [0, 0, 0, 255]);
  r.sombrear(0, 0, 64, 64, (x, y) => escalar([84, 90, 106], 0.8 + fbm(x / 8, y / 8, { escala: 8, semilla: 23 }) * 0.35));
  r.bisel(0, 0, 64, 64, [150, 158, 176], [24, 27, 34]);
  for (const [y, h] of [[4, 17], [43, 17]]) { // paneles hundidos arriba y abajo
    r.rect(6, y, 52, h, [58, 63, 76]);
    r.bisel(6, y, 52, h, [130, 138, 156], [22, 24, 30], true);
    for (let i = 0; i < 4; i++) r.rect(12, y + 4 + i * 3, 40, 1, [34, 37, 46]);
  }
  for (const y of [23, 40]) r.rect(2, y, 60, 1, JUNTA);
  for (const x of [3, 59]) for (const y of [25, 37]) remache(r, x, y);
  const brilla = (dibujar) => {
    dibujar(r, [0, 0, 0]); // negro: que solo se vea la luz teñida
    dibujar(em, [255, 255, 255]);
  };
  r.rect(8, 27, 48, 10, [16, 18, 24]);
  // dos franjas y, en medio, una cerradura
  for (const x of [10, 40]) brilla((q, c) => q.rect(x, 30, 14, 4, c));
  brilla((q, c) => {
    q.disco(32, 30.5, 2.6, c);
    q.poligono([[31, 31], [33, 31], [34.4, 36], [29.6, 36]], c);
  });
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
//  PROYECTILES
// =====================================================================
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
const puerta = texturaPuerta();
guardar('texturas/puerta.png', puerta.color);
guardar('texturas/puerta_emisivo.png', puerta.emisivo);

guardar('cielo/nebulosa.png', texturaNebulosa());
guardar('cielo/planeta.png', texturaPlaneta());

// Centinela, Bruto, Legionario y Trasgo: tools/enemigos.mjs
generarEnemigos(guardar);
generarJugadores(guardar); // calamares astronautas, uno por color: tools/jugadores.mjs
generarCaras(guardar); // retrato del HUD, de sano a muerto: tools/caras.mjs
generarCuras(guardar); // salud y escudo: tools/curas.mjs
generarLlaves(guardar); // llaves de la campaña: tools/llaves.mjs
guardar('sprites/plasma_azul.png', plasma([255, 255, 255], [60, 190, 255]));
guardar('sprites/plasma_rojo.png', plasma([255, 250, 200], [255, 60, 40]));

// Armas (blaster, escopeta, láser, lanzacohetes, espada), objetos y efectos: tools/arsenal.mjs
generarArsenal(guardar, { plasma });
console.log('Listo.');
