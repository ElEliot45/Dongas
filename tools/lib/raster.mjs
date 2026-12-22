// Mini librería de dibujo pixel-art + codificador PNG, sin dependencias.
// Solo la usan los scripts de /tools (Node), no el juego.
import { deflateSync } from 'node:zlib';

// ---------- PNG ----------
const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(tipo, datos) {
  const largo = Buffer.alloc(4);
  largo.writeUInt32BE(datos.length);
  const td = Buffer.concat([Buffer.from(tipo, 'ascii'), datos]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([largo, td, crc]);
}

export function codificarPNG(w, h, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bits por canal
  ihdr[9] = 6; // RGBA
  const fila = w * 4 + 1;
  const crudo = Buffer.alloc(fila * h);
  for (let y = 0; y < h; y++) {
    crudo[y * fila] = 0; // filtro "none"
    Buffer.from(rgba.buffer, rgba.byteOffset + y * w * 4, w * 4).copy(crudo, y * fila + 1);
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(crudo, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---------- Aleatoriedad y ruido (deterministas) ----------
export function rng(semilla = 1) {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash(x, y, s) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const suave = (t) => t * t * (3 - 2 * t);
const mod = (a, n) => ((a % n) + n) % n;

/** Ruido de valor 2D que se repite cada `periodo` celdas (para texturas que encajan). */
export function ruido(x, y, periodoX = 1e9, periodoY = periodoX, semilla = 0) {
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const fx = suave(x - x0), fy = suave(y - y0);
  const v = (i, j) => hash(mod(x0 + i, periodoX), mod(y0 + j, periodoY), semilla);
  const a = v(0, 0) + (v(1, 0) - v(0, 0)) * fx;
  const b = v(0, 1) + (v(1, 1) - v(0, 1)) * fx;
  return a + (b - a) * fy;
}

/** Ruido fractal (fBm) repetible. `escala` = celdas de ruido por textura. */
export function fbm(x, y, { escala = 8, octavas = 4, periodoX, periodoY, semilla = 0 } = {}) {
  let suma = 0, amp = 0.5, norm = 0, f = 1;
  for (let o = 0; o < octavas; o++) {
    const px = (periodoX ?? escala) * f, py = (periodoY ?? escala) * f;
    suma += amp * ruido(x * f, y * f, px, py, semilla + o * 17);
    norm += amp;
    amp *= 0.5;
    f *= 2;
  }
  return suma / norm;
}

// ---------- Colores ----------
export const mezclar = (a, b, t) => a.map((v, i) => v + ((b[i] ?? 255) - v) * t);
export const escalar = (c, k) => [c[0] * k, c[1] * k, c[2] * k, c[3] ?? 255];
export const conAlfa = (c, a) => [c[0], c[1], c[2], a];
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

// ---------- Lienzo ----------
export class Raster {
  constructor(w, h, relleno = [0, 0, 0, 0]) {
    this.w = w;
    this.h = h;
    this.envolver = false; // true => las coordenadas fuera se repiten (texturas tileables)
    this.datos = new Uint8ClampedArray(w * h * 4);
    if (relleno[3] !== 0) this.rect(0, 0, w, h, relleno);
  }

  indice(x, y) {
    x = Math.floor(x);
    y = Math.floor(y);
    if (this.envolver) {
      x = mod(x, this.w);
      y = mod(y, this.h);
    } else if (x < 0 || y < 0 || x >= this.w || y >= this.h) return -1;
    return (y * this.w + x) * 4;
  }

  get(x, y) {
    const i = this.indice(x, y);
    if (i < 0) return [0, 0, 0, 0];
    const d = this.datos;
    return [d[i], d[i + 1], d[i + 2], d[i + 3]];
  }

  /** Escribe sin mezclar. */
  set(x, y, c) {
    const i = this.indice(x, y);
    if (i < 0) return;
    this.datos.set([c[0], c[1], c[2], c[3] ?? 255], i);
  }

  /** Pinta mezclando con lo que ya hay (alpha "over"). */
  punto(x, y, c) {
    const i = this.indice(x, y);
    if (i < 0) return;
    const a = (c[3] ?? 255) / 255;
    if (a >= 1) return this.set(x, y, c);
    const d = this.datos;
    const ad = d[i + 3] / 255;
    const ao = a + ad * (1 - a);
    if (ao <= 0) return;
    for (let k = 0; k < 3; k++) d[i + k] = (c[k] * a + d[i + k] * ad * (1 - a)) / ao;
    d[i + 3] = ao * 255;
  }

  rect(x, y, w, h, c) {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.punto(i, j, c);
  }

  marco(x, y, w, h, c) {
    this.rect(x, y, w, 1, c);
    this.rect(x, y + h - 1, w, 1, c);
    this.rect(x, y, 1, h, c);
    this.rect(x + w - 1, y, 1, h, c);
  }

  /** Bisel: borde claro arriba/izquierda, oscuro abajo/derecha (o al revés si hundido). */
  bisel(x, y, w, h, claro, oscuro, hundido = false) {
    const [a, b] = hundido ? [oscuro, claro] : [claro, oscuro];
    this.rect(x, y, w, 1, a);
    this.rect(x, y, 1, h, a);
    this.rect(x, y + h - 1, w, 1, b);
    this.rect(x + w - 1, y, 1, h, b);
  }

  linea(x0, y0, x1, y1, c) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      this.punto(x0, y0, c);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }

  elipse(cx, cy, rx, ry, c) {
    this.sombrear(Math.floor(cx - rx - 1), Math.floor(cy - ry - 1), Math.ceil(rx * 2 + 3), Math.ceil(ry * 2 + 3), (x, y) => {
      const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry;
      return nx * nx + ny * ny <= 1 ? (typeof c === 'function' ? c(nx, ny, x, y) : c) : null;
    });
  }

  disco(cx, cy, r, c) {
    this.elipse(cx, cy, r, r, c);
  }

  /** Polígono relleno (regla par-impar, muestreando centros de píxel). */
  poligono(pts, c) {
    const ys = pts.map((p) => p[1]);
    const y0 = Math.floor(Math.min(...ys)), y1 = Math.ceil(Math.max(...ys));
    for (let y = y0; y <= y1; y++) {
      const yc = y + 0.5;
      const cortes = [];
      for (let i = 0; i < pts.length; i++) {
        const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length];
        if ((ay <= yc && by > yc) || (by <= yc && ay > yc)) cortes.push(ax + ((yc - ay) / (by - ay)) * (bx - ax));
      }
      cortes.sort((a, b) => a - b);
      for (let k = 0; k + 1 < cortes.length; k += 2) {
        for (let x = Math.round(cortes[k]); x < Math.round(cortes[k + 1]); x++) {
          this.punto(x, y, typeof c === 'function' ? c(x, y) : c);
        }
      }
    }
  }

  /** Ejecuta fn(x, y, colorActual) en una región; si devuelve un color, se pinta. */
  sombrear(x, y, w, h, fn) {
    for (let j = y; j < y + h; j++) {
      for (let i = x; i < x + w; i++) {
        const c = fn(i, j, this.get(i, j));
        if (c) this.punto(i, j, c);
      }
    }
  }

  /** Recorre todo el lienzo reemplazando colores (sin mezclar). */
  filtrar(fn) {
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      const c = fn(this.get(x, y), x, y);
      if (c) this.set(x, y, c);
    }
  }

  /** Contorno de 1 px alrededor de todo lo opaco (estilo sprite clásico). */
  contorno(c, region = [0, 0, this.w, this.h]) {
    const [rx, ry, rw, rh] = region;
    const opaco = (x, y) => x >= rx && y >= ry && x < rx + rw && y < ry + rh && this.get(x, y)[3] > 128;
    const marcar = [];
    for (let y = ry; y < ry + rh; y++) for (let x = rx; x < rx + rw; x++) {
      if (opaco(x, y)) continue;
      if (opaco(x + 1, y) || opaco(x - 1, y) || opaco(x, y + 1) || opaco(x, y - 1)) marcar.push([x, y]);
    }
    for (const [x, y] of marcar) this.set(x, y, c);
  }

  /** Mezcla toda una región hacia un color (p. ej. destello de daño). */
  tenir(region, c, t) {
    const [rx, ry, rw, rh] = region;
    for (let y = ry; y < ry + rh; y++) for (let x = rx; x < rx + rw; x++) {
      const p = this.get(x, y);
      if (p[3] === 0) continue;
      this.set(x, y, [...mezclar(p.slice(0, 3), c, t), p[3]]);
    }
  }

  copiarDe(otro, dx = 0, dy = 0) {
    for (let y = 0; y < otro.h; y++) for (let x = 0; x < otro.w; x++) {
      const c = otro.get(x, y);
      if (c[3]) this.punto(x + dx, y + dy, c);
    }
  }

  png() {
    return codificarPNG(this.w, this.h, this.datos);
  }
}
