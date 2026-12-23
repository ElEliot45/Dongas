// Mini renderizador 3D por software para dibujar las armas en primera persona.
// Cada arma se modela con prismas y esferas, y se proyecta con la MISMA cámara,
// así todas comparten ángulo y perspectiva. El resultado es un Raster pixel-art.
//
// Coordenadas de un arma, en centímetros: [a, h, l]
//   a = a lo largo del cañón (0 = boca, negativo = hacia la culata)
//   h = altura (0 = eje del cañón)
//   l = hacia la IZQUIERDA del arma (el costado que ve el jugador)
// Cámara: x a la derecha, y arriba, z hacia el fondo.
import { Raster, ruido, mezclar, clamp } from './raster.mjs';
import { normalizar } from './sombreado.mjs';

const sub = (p, q) => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
const punto = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
const cruz = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
const lerp3 = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
const media = (pts) => [0, 1, 2].map((i) => pts.reduce((s, p) => s + p[i], 0) / pts.length);

const LUZ = normalizar([-0.45, 0.8, -0.5]); // hacia la luz: arriba, a la izquierda y detrás de ti
const CERCA = 2;       // plano de recorte (cm)
const NIVELES = 9;     // tonos por color: pocos = aspecto pixel-art

/** Perfil circular de n lados [h, l], para tubos. */
export const circulo = (radio, h = 0, l = 0, n = 16) =>
  Array.from({ length: n }, (_, i) => {
    const q = ((i + 0.5) / n) * Math.PI * 2;
    return [h + Math.sin(q) * radio, l + Math.cos(q) * radio];
  });

/** Perfil rectangular con las esquinas cortadas (chaflán c). */
export const chaflan = (h0, h1, l0, l1, c = 0) => (c
  ? [[h0, l0 + c], [h0, l1 - c], [h0 + c, l1], [h1 - c, l1], [h1, l1 - c], [h1, l0 + c], [h1 - c, l0], [h0 + c, l0]]
  : [[h0, l0], [h0, l1], [h1, l1], [h1, l0]]);

export class Escena3D {
  /**
   * @param op.foco    distancia focal en píxeles
   * @param op.centro  píxel del cuadro donde cae el centro de la pantalla (punto de fuga)
   */
  constructor(w, h, { foco, centro }) {
    Object.assign(this, { w, h, foco, centro });
    this.z = new Float32Array(w * h).fill(Infinity);
    this.pieza = new Int32Array(w * h);
    this.normal = new Array(w * h);
    this.color = new Array(w * h);
    this.brilla = new Uint8Array(w * h);
    this.id = 0;
    this.previo = null;   // transformación local extra (p. ej. cañones abiertos)
    this.grano = 1.6;     // tamaño del desgaste (más = manchas más finas)
    this.salto = 0.45;    // diferencia de profundidad que marca una línea entre piezas
    this.destello = null; // { pos: [a,h,l], color, radio }: luz del fogonazo
  }

  /**
   * Coloca el arma: guiñada (boca hacia la izquierda), cabeceo (boca hacia
   * arriba) y alabeo, en grados. `pixel` es dónde cae el punto `ancla` del arma
   * (por defecto la boca) y `prof` su distancia: es la proyección al revés.
   */
  colocar({ guinada, cabeceo, alabeo = 0, pixel, prof, ancla = [0, 0, 0] }) {
    const [q, f, o] = [guinada, cabeceo, alabeo].map((g) => (g * Math.PI) / 180);
    const A = [-Math.sin(q) * Math.cos(f), Math.sin(f), Math.cos(q) * Math.cos(f)];
    const H = [Math.sin(q) * Math.sin(f), Math.cos(f), -Math.cos(q) * Math.sin(f)];
    const L = [-Math.cos(q), 0, -Math.sin(q)];
    const c = Math.cos(o), s = Math.sin(o);
    this.ejes = [A, H.map((v, i) => v * c + L[i] * s), L.map((v, i) => v * c - H[i] * s)];
    this.pos = [
      ((pixel[0] - this.centro[0]) * prof) / this.foco,
      (-(pixel[1] - this.centro[1]) * prof) / this.foco,
      prof,
    ];
    this.pos = sub(this.pos, this.girar(ancla));
    return this;
  }

  /** Inversa de aCamara (sin `previo`): los ejes son perpendiculares, basta proyectar sobre ellos. */
  aLocal(c) {
    const d = sub(c, this.pos);
    return this.ejes.map((eje) => punto(d, eje));
  }

  girar(v) {
    const [A, H, L] = this.ejes;
    return [0, 1, 2].map((i) => A[i] * v[0] + H[i] * v[1] + L[i] * v[2]);
  }

  aCamara(p) {
    const g = this.girar(this.previo ? this.previo(p) : p);
    return [g[0] + this.pos[0], g[1] + this.pos[1], g[2] + this.pos[2]];
  }

  aPixel([x, y, z]) {
    return [this.centro[0] + (this.foco * x) / z, this.centro[1] - (this.foco * y) / z];
  }

  /** Píxel donde cae un punto del arma. */
  pixel(p) {
    return this.aPixel(this.aCamara(p));
  }

  /** Color final de un punto: luz difusa por escalones, brillo metálico y desgaste. */
  sombra(n, cam, local, color, op) {
    if (op.luz) return color;
    const vista = normalizar(cam);
    const d = punto(n, LUZ);
    const refl = punto(vista, n.map((v, i) => 2 * d * v - LUZ[i])) * -1;
    let k = 0.42 + 0.72 * Math.max(0, d) + 0.1 * Math.min(0, d);
    k += (ruido(local[0] * this.grano + 50, (local[1] + local[2] * 0.8125) * this.grano + 50, 1e9, 1e9, 7) - 0.5) * (op.desgaste ?? 0.07);
    k = Math.round(k * NIVELES) / NIVELES;
    let c = color.map((v) => v * k);
    if (refl > 0.86) c = c.map((v) => v + (op.metal ?? 30));
    if (this.destello) {
      const { pos, color: cd, radio } = this.destello;
      const t = clamp(1 - Math.hypot(...sub(local, pos)) / radio);
      c = c.map((v, i) => v + cd[i] * t * t * 0.7);
    }
    return c;
  }

  poner(i, z, n, color, op) {
    this.z[i] = z;
    this.normal[i] = n;
    this.color[i] = color;
    this.pieza[i] = this.id;
    this.brilla[i] = op.luz ? 1 : 0;
  }

  /** Cara convexa. `locales` = puntos del arma; `ns` = normales locales por vértice (caras suaves). */
  cara(locales, color, op, dentro, ns) {
    let v = locales.map((p, i) => ({ c: this.aCamara(p), p, n: ns?.[i] }));
    let n = normalizar(cruz(sub(v[1].c, v[0].c), sub(v[2].c, v[0].c)));
    if (punto(n, sub(v[0].c, dentro)) < 0) n = n.map((x) => -x);
    if (punto(n, v[0].c) >= 0) return; // de espaldas a la cámara

    const recorte = []; // recorta lo que queda detrás del plano cercano
    v.forEach((a, i) => {
      const b = v[(i + 1) % v.length];
      if (a.c[2] >= CERCA) recorte.push(a);
      if ((a.c[2] >= CERCA) !== (b.c[2] >= CERCA)) {
        const t = (CERCA - a.c[2]) / (b.c[2] - a.c[2]);
        recorte.push({ c: lerp3(a.c, b.c, t), p: lerp3(a.p, b.p, t), n: a.n && lerp3(a.n, b.n, t) });
      }
    });
    v = recorte;
    for (let i = 1; i + 1 < v.length; i++) this.triangulo(v[0], v[i], v[i + 1], n, color, op);
  }

  triangulo(A, B, C, n, color, op) {
    const [a, b, c] = [A, B, C].map((v) => this.aPixel(v.c));
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (Math.abs(area) < 1e-6) return;
    const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))), x1 = Math.min(this.w - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
    const y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))), y1 = Math.min(this.h - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = x + 0.5, py = y + 0.5;
      const u = ((b[0] - px) * (c[1] - py) - (b[1] - py) * (c[0] - px)) / area;
      const w = ((c[0] - px) * (a[1] - py) - (c[1] - py) * (a[0] - px)) / area;
      const t = 1 - u - w;
      if (u < -1e-6 || w < -1e-6 || t < -1e-6) continue;
      // 1/z sí es lineal en pantalla: de ahí sale la profundidad con perspectiva
      const z = 1 / (u / A.c[2] + w / B.c[2] + t / C.c[2]);
      const i = y * this.w + x;
      if (z >= this.z[i]) continue;
      const k = [(u * z) / A.c[2], (w * z) / B.c[2], (t * z) / C.c[2]];
      const interp = (q) => [0, 1, 2].map((j) => k[0] * A[q][j] + k[1] * B[q][j] + k[2] * C[q][j]);
      let nn = n;
      if (A.n) {
        const m = interp('n');
        const o = this.previo ? sub(this.previo(m), this.previo([0, 0, 0])) : m;
        nn = normalizar(this.girar(o));
      }
      this.poner(i, z, nn, this.sombra(nn, interp('c'), interp('p'), color, op), op);
    }
  }

  solido(caras, color, op) {
    this.id++;
    const dentro = this.aCamara(media(caras.flatMap((c) => c.pts)));
    for (const c of caras) this.cara(c.pts, c.color ?? color, op, dentro, c.ns);
  }

  /**
   * Prisma a lo largo del cañón, de a0 a a1, con un perfil convexo [[h, l], ...].
   * op: k0/k1 = escala del perfil en cada extremo · suave = tubo · luz = se ve
   * sin sombra · tapa = color de los extremos · desgaste, metal
   */
  tubo(a0, a1, perfil, color, op = {}) {
    const { k0 = 1, k1 = 1 } = op;
    const ch = perfil.reduce((s, p) => s + p[0], 0) / perfil.length;
    const cl = perfil.reduce((s, p) => s + p[1], 0) / perfil.length;
    const anillo = (a, k) => perfil.map(([h, l]) => [a, ch + (h - ch) * k, cl + (l - cl) * k]);
    const P = anillo(a0, k0), Q = anillo(a1, k1);
    const radial = perfil.map(([h, l]) => [0, h - ch, l - cl]);
    const caras = P.map((_, i) => {
      const j = (i + 1) % P.length;
      return { pts: [P[i], P[j], Q[j], Q[i]], ns: op.suave ? [radial[i], radial[j], radial[j], radial[i]] : undefined };
    });
    caras.push({ pts: P, color: op.tapa }, { pts: Q, color: op.tapa });
    this.solido(caras, color, op);
  }

  caja(a0, a1, h0, h1, l0, l1, color, op) {
    this.tubo(a0, a1, chaflan(h0, h1, l0, l1), color, op);
  }

  /** Silueta lateral convexa [[a, h], ...] con grosor de l0 a l1 (culatas, empuñaduras, aletas). */
  placa(silueta, l0, l1, color, op = {}) {
    const P = silueta.map(([a, h]) => [a, h, l0]), Q = silueta.map(([a, h]) => [a, h, l1]);
    const caras = P.map((_, i) => {
      const j = (i + 1) % P.length;
      return { pts: [P[i], P[j], Q[j], Q[i]] };
    });
    this.solido([...caras, { pts: P }, { pts: Q }], color, op);
  }

  /** Esfera. Con `mismaPieza` se funde con la anterior (sin línea entre las dos). */
  esfera(p, radio, color, op = {}) {
    if (!op.mismaPieza) this.id++;
    const c = this.aCamara(p);
    if (c[2] < CERCA + radio) return;
    const [x, y] = this.aPixel(c), R = (radio * this.foco) / c[2];
    for (let j = Math.max(0, Math.floor(y - R)); j <= Math.min(this.h - 1, y + R); j++) {
      for (let i = Math.max(0, Math.floor(x - R)); i <= Math.min(this.w - 1, x + R); i++) {
        const nx = (i + 0.5 - x) / R, ny = (y - j - 0.5) / R, q = nx * nx + ny * ny;
        if (q > 1) continue;
        const n = [nx, ny, -Math.sqrt(1 - q)], z = c[2] + n[2] * radio, k = j * this.w + i;
        if (z >= this.z[k]) continue;
        this.poner(k, z, n, this.sombra(n, c, p, color, op), op);
      }
    }
  }

  /** Pasa a Raster: resalta las aristas de arriba y oscurece donde una pieza tapa a otra. */
  raster(contorno) {
    const r = new Raster(this.w, this.h);
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      const i = y * this.w + x;
      if (this.z[i] === Infinity) continue;
      let c = this.color[i];
      if (!this.brilla[i]) {
        const vecinos = [x > 0 && i - 1, x < this.w - 1 && i + 1, y > 0 && i - this.w, y < this.h - 1 && i + this.w];
        const tapado = vecinos.some((v) => v !== false && !this.brilla[v]
          && this.pieza[v] !== this.pieza[i] && this.z[v] < this.z[i] - this.salto);
        const abajo = vecinos[3];
        if (tapado) c = c.map((v) => v * 0.5);
        else if (abajo !== false && this.pieza[abajo] === this.pieza[i]
          && this.normal[i][1] > this.normal[abajo][1] + 0.25) c = mezclar(c, [255, 255, 255], 0.28);
      }
      r.set(x, y, c);
    }
    if (contorno) r.contorno(contorno);
    return r;
  }
}
