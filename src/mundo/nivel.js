// Datos lógicos del nivel: qué es sólido, alturas del suelo (escaleras/puentes),
// colisiones y línea de visión. No crea nada visual (eso está en construir.js).
import { CONFIG } from '../config.js';

export const GROSOR_PUENTE = 0.12;
export const ALTO_PUERTA = 2.2; // del hueco; lo que falta hasta el techo es dintel
export const SOLIDOS = new Set(['#', 'P', 'W']);
const ENEMIGOS = { d: 'centinela', b: 'bruto', m: 'legionario', g: 'trasgo' };
// Objetos para recoger: armas (mayúsculas), munición (minúsculas) y curas (h/H salud, a/A escudo)
const OBJETOS = {
  E: ['arma', 'escopeta'], L: ['arma', 'laser'], R: ['arma', 'lanzacohetes'], X: ['arma', 'espada'],
  c: ['municion', 'cartuchos'], p: ['municion', 'celdas'], k: ['municion', 'cohetes'],
  h: ['cura', 'saludPequena'], H: ['cura', 'saludGrande'], a: ['cura', 'escudoPequeno'], A: ['cura', 'escudoGrande'],
};
const DIRECCIONES = { '+x': [1, 0], '-x': [-1, 0], '+z': [0, 1], '-z': [0, -1] };

export class Nivel {
  constructor(datos) {
    this.datos = datos;
    this.alto = datos.mapa.length;
    this.ancho = datos.mapa[0].length;
    this.inicio = null;
    this.spawns = [];
    this.objetos = [];
    this.celdas = [];
    this.alturaPared = datos.techo ?? CONFIG.alturaPared;

    datos.mapa.forEach((fila, z) => {
      if (fila.length !== this.ancho) {
        throw new Error(`Mapa: la fila ${z} mide ${fila.length}, se esperaba ${this.ancho}`);
      }
      this.celdas.push([...fila].map((c, x) => {
        if (c === 'S') this.inicio = { x, z, angulo: datos.anguloInicial ?? 0 };
        else if (ENEMIGOS[c]) this.spawns.push({ tipo: ENEMIGOS[c], x, z });
        else if (OBJETOS[c]) this.objetos.push({ tipo: OBJETOS[c][0], id: OBJETOS[c][1], x, z });
        else if (!SOLIDOS.has(c) && c !== '.') throw new Error(`Mapa: carácter desconocido '${c}' en (${x}, ${z})`);
        return SOLIDOS.has(c) ? c : '.';
      }));
    });
    if (!this.inicio) throw new Error("Mapa: falta el inicio del jugador ('S')");

    this.escaleras = (datos.escaleras ?? []).map((e) => ({
      ancho: 1, pasos: 6, base: 0, descanso: 0, tipo: 'escalera', ...e, d: DIRECCIONES[e.dir],
    }));
    this.puentes = datos.puentes ?? [];
    // bloques macizos desde el suelo (cajas, balcones): se suben por escalera o saltando
    this.plataformas = datos.plataformas ?? [];

    // ---------- Campaña: llaves, puertas y salida (los demás mapas no llevan) ----------
    this.salida = datos.salida ?? null;
    for (const { x, z, id } of datos.llaves ?? []) this.objetos.push({ tipo: 'llave', id, x, z });
    this.cerradas = new Set(); // casillas tapadas por una puerta
    this.dinteles = new Map(); // casilla → altura del dintel
    this.puertas = (datos.puertas ?? []).map((p) => {
      const celdas = [];
      for (let z = Math.ceil(p.z0); z < p.z1; z++) for (let x = Math.ceil(p.x0); x < p.x1; x++) celdas.push([x, z]);
      const [x, z] = celdas[0];
      const base = this.altura((p.x0 + p.x1) / 2, (p.z0 + p.z1) / 2, 99);
      for (const [cx, cz] of celdas) {
        this.cerradas.add(cz * this.ancho + cx);
        this.dinteles.set(cz * this.ancho + cx, base + ALTO_PUERTA);
      }
      // cruzaX = se pasa a lo largo de x: hay pared en los costados z
      return { ...p, celdas, base, cruzaX: SOLIDOS.has(this.celda(x, z - 1)), abierta: false };
    });
  }

  abrirPuerta(p) {
    p.abierta = true;
    for (const [x, z] of p.celdas) this.cerradas.delete(z * this.ancho + x);
  }

  /** Altura del techo en un punto: el del mapa, o el dintel si es una puerta. */
  tope(x, z) {
    return this.dinteles.get(Math.round(z) * this.ancho + Math.round(x)) ?? this.alturaPared;
  }

  celda(x, z) {
    return this.celdas[Math.round(z)]?.[Math.round(x)] ?? '#';
  }

  esSolido(x, z) {
    return SOLIDOS.has(this.celda(x, z)) || this.cerradas.has(Math.round(z) * this.ancho + Math.round(x));
  }

  /** Altura del suelo de una escalera en (px, pz), o 0 si no estás sobre ella. */
  alturaEscalera(e, px, pz) {
    const [dx, dz] = e.d;
    const avance = (px - e.x) * dx + (pz - e.z) * dz;
    const lado = (pz - e.z) * dx - (px - e.x) * dz;
    if (lado < -0.5 || lado >= e.ancho - 0.5 || avance < 0 || avance > e.largo + e.descanso) return 0;
    if (avance >= e.largo) return e.alto;
    const t = avance / e.largo;
    return e.base + (e.alto - e.base) * (e.tipo === 'rampa' ? t : Math.ceil(t * e.pasos) / e.pasos);
  }

  /**
   * Altura del suelo en (px, pz) para alguien que ahora está a la altura `nivel`.
   * Los puentes solo cuentan si vienes desde arriba (así puedes pasar por debajo);
   * las plataformas son macizas y cuentan siempre.
   */
  altura(px, pz, nivel = 0) {
    let h = 0;
    for (const e of this.escaleras) h = Math.max(h, this.alturaEscalera(e, px, pz));
    for (const p of this.plataformas) {
      if (px >= p.x0 && px < p.x1 && pz >= p.z0 && pz < p.z1) h = Math.max(h, p.alto);
    }
    for (const p of this.puentes) {
      const dentro = px >= p.x0 && px < p.x1 && pz >= p.z0 && pz < p.z1;
      if (dentro && nivel >= p.alto - CONFIG.alturaPaso) h = Math.max(h, p.alto);
    }
    return h;
  }

  /**
   * Altura del techo sobre un cuerpo de radio `r` que tiene los pies en `nivel`.
   * Un puente es techo justo cuando no cuenta como suelo (ver `altura`).
   */
  techo(px, pz, nivel, r = 0) {
    let h = this.tope(px, pz);
    for (const p of this.puentes) {
      const toca = px + r > p.x0 && px - r < p.x1 && pz + r > p.z0 && pz - r < p.z1;
      if (toca && nivel < p.alto - CONFIG.alturaPaso) h = Math.min(h, p.alto - GROSOR_PUENTE);
    }
    return h;
  }

  /**
   * Revisa las 4 esquinas de un círculo de radio `r` en (x, z).
   * Devuelve -1 si alguna toca pared; si no, una máscara de bits con las
   * esquinas que quedan sobre un desnivel demasiado alto (0 = todo bien).
   */
  esquinas(x, z, nivel, r, vuela = false) {
    let altas = 0, bit = 1;
    for (const ox of [-r, r]) for (const oz of [-r, r]) {
      const px = x + ox, pz = z + oz;
      if (this.esSolido(px, pz)) return -1;
      if (!vuela && this.altura(px, pz, nivel) - nivel > CONFIG.alturaPaso) altas |= bit;
      bit <<= 1;
    }
    return altas;
  }

  /** ¿Cabe un círculo de radio `r` en (x, z)? `vuela` ignora los desniveles. */
  puedeOcupar(x, z, nivel, r, vuela = false) {
    return this.esquinas(x, z, nivel, r, vuela) === 0;
  }

  /**
   * Mueve `pos` (Vector3) por eje para poder deslizarse contra las paredes.
   * Un desnivel solo bloquea esquinas que antes no lo tocaban: así, si caes
   * por el borde de una plataforma, puedes alejarte de ella.
   * Con `cuerpo` (alto de quien se mueve) también choca de cabeza con los puentes.
   */
  mover(pos, dx, dz, r, nivel, vuela = false, cuerpo = 0) {
    const puede = (x, z) => {
      if (cuerpo && nivel + cuerpo > this.techo(x, z, nivel, r) + 1e-6) return false;
      const nuevas = this.esquinas(x, z, nivel, r, vuela);
      if (nuevas === -1) return false;
      const actuales = Math.max(0, this.esquinas(pos.x, pos.z, nivel, r, vuela));
      return (nuevas & ~actuales) === 0;
    };
    if (puede(pos.x + dx, pos.z)) pos.x += dx;
    if (puede(pos.x, pos.z + dz)) pos.z += dz;
  }

  /**
   * Recorre a pie la recta de a a b empezando a la altura `h`. Devuelve null si hay
   * una pared o un desnivel que no se sube sin saltar (tarimas, cajas); si no,
   * { h: altura al llegar, cae: si por el camino hay que tirarse por un borde }.
   */
  recorrer(ax, az, bx, bz, h = this.altura(ax, az)) {
    const pasos = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.12));
    let cae = false;
    for (let i = 1; i <= pasos; i++) {
      // el pelo de más evita caer justo en el borde de una pieza, donde la altura es ambigua
      const t = i / pasos, x = ax + (bx - ax) * t + 0.001, z = az + (bz - az) * t + 0.001;
      if (this.esSolido(x, z)) return null;
      const nueva = this.altura(x, z, h);
      if (nueva - h > CONFIG.alturaPaso + 1e-6) return null;
      if (h - nueva > CONFIG.alturaPaso + 1e-6) cae = true;
      h = nueva;
    }
    return { h, cae };
  }

  /**
   * Como `mover`, para quien anda y no quiere tirarse: se desliza junto al borde.
   * Va en trocitos, subiendo `h` en cada uno: si no, quien es ancho se atasca en una
   * escalera empinada (sus esquinas tocan dos escalones antes de que su centro suba).
   */
  moverSinCaer(pos, dx, dz, r, h) {
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.01));
    for (let i = 0; i < n; i++) {
      // en la dirección pedida y, si ahí se caería, solo en x o solo en z
      for (const [ex, ez] of [[dx, dz], [dx, 0], [0, dz]]) {
        const { x, z } = pos;
        this.mover(pos, ex / n, ez / n, r, h);
        const nueva = this.altura(pos.x, pos.z, h);
        if (h - nueva <= CONFIG.alturaPaso + 1e-6) {
          h = nueva;
          break;
        }
        pos.x = x;
        pos.z = z;
      }
    }
  }

  /** Línea de visión entre dos puntos del plano (solo paredes). */
  lineaDeVision(ax, az, bx, bz) {
    const d = Math.hypot(bx - ax, bz - az);
    const pasos = Math.ceil(d / 0.2);
    for (let i = 1; i < pasos; i++) {
      const t = i / pasos;
      if (this.esSolido(ax + (bx - ax) * t, az + (bz - az) * t)) return false;
    }
    return true;
  }
}
