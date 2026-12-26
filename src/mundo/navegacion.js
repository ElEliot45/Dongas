// Campo de flujo: las distancias hasta el jugador, calculadas desde donde está. Cada
// enemigo solo tiene que ir al vecino con menor distancia. Se recalcula cuando el
// jugador cambia de sitio (el mapa es pequeño, es muy barato).
// Hay dos: uno plano para quien vuela y otro para quien anda. Este último no va por
// casillas sino por "pisos": una casilla con puente tiene dos (debajo y encima).
// Tirarse por un borde cuesta tanto que solo se elige si no hay otro camino.
import { CONFIG } from '../config.js';

const LADOS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const VECINOS = [...LADOS, [1, 1], [1, -1], [-1, 1], [-1, -1]];

const CUERPO = 0.36;     // medio ancho del más grande (el Bruto), con un poco de holgura
const CAIDA = 1000;      // coste de tirarse, frente a 1 de un paso

export class CampoDeFlujo {
  /** @param otro  un campo del mismo nivel: comparte su mapa de pisos, que cuesta de calcular */
  constructor(nivel, otro = null) {
    this.nivel = nivel;
    const { ancho, alto } = nivel;
    this.volando = new Int32Array(ancho * alto).fill(-1);
    this.objetivo = '';
    this.grafo = otro?.grafo ?? {};
    if (!otro) this.medir();
  }

  /** Los pisos de cada casilla y a cuáles se puede pasar desde cada uno (solo cambia al abrir puertas). */
  medir() {
    const { ancho, alto } = this.nivel;
    const casillas = [], pisos = [];
    for (let z = 0; z < alto; z++) for (let x = 0; x < ancho; x++) {
      if (!this.libre(x, z)) continue;
      const bajo = this.nivel.altura(x, z, 0), arriba = this.nivel.altura(x, z, 99);
      const alturas = arriba - bajo > CONFIG.alturaPaso ? [bajo, arriba] : [bajo];
      casillas[z * ancho + x] = alturas.map((h) => pisos.push({ x, z, h, salidas: [], entradas: [] }) - 1);
    }
    Object.assign(this.grafo, { casillas, pisos });
    pisos.forEach((p, n) => LADOS.forEach(([dx, dz]) => {
      const paso = this.cabe(p.x, p.z, p.x + dx, p.z + dz, p.h);
      if (!paso) return;
      const m = this.piso(p.x + dx, p.z + dz, paso.h);
      if (m === -1) return;
      const salida = { dx, dz, m, cae: paso.cae };
      p.salidas.push(salida);
      pisos[m].entradas.push({ n, coste: paso.cae ? CAIDA : 1 });
    }));
  }

  /** El piso de la casilla más parecido a la altura `h`, o -1 si es pared. */
  piso(x, z, h) {
    let mejor = -1;
    for (const n of this.grafo.casillas[z * this.nivel.ancho + x] ?? []) {
      if (mejor === -1 || Math.abs(this.grafo.pisos[n].h - h) < Math.abs(this.grafo.pisos[mejor].h - h)) mejor = n;
    }
    return mejor;
  }

  /** Se abrió una puerta: vuelve a medir. */
  refrescar() {
    this.medir();
    this.objetivo = ''; // que el próximo actualizar() busque otra vez los caminos
  }

  libre(x, z) {
    return x >= 0 && z >= 0 && x < this.nivel.ancho && z < this.nivel.alto && !this.nivel.esSolido(x, z);
  }

  /** Paso andando entre dos casillas contando el ancho del cuerpo: el centro y los dos costados. */
  cabe(ax, az, bx, bz, h) {
    if (!this.libre(bx, bz)) return null;
    const l = Math.hypot(bx - ax, bz - az), ox = (-(bz - az) / l) * CUERPO, oz = ((bx - ax) / l) * CUERPO;
    let centro = null;
    for (const k of [0, -1, 1]) {
      const x = ax + ox * k, z = az + oz * k;
      const r = this.nivel.recorrer(x, z, bx + ox * k, bz + oz * k, this.nivel.altura(x, z, h));
      if (!r) return null;
      centro ??= r;
    }
    return centro;
  }

  /** @param h  altura del suelo que pisa el jugador: decide si está sobre el puente o debajo */
  actualizar(px, pz, h = 0) {
    const x = Math.round(px), z = Math.round(pz);
    const destino = this.piso(x, z, h);
    const clave = `${x},${z},${destino}`;
    if (clave === this.objetivo) return;
    this.objetivo = clave;
    this.expandirVolando(x, z);
    this.expandirAndando(destino);
  }

  expandirVolando(x, z) {
    const { ancho } = this.nivel;
    const dist = this.volando.fill(-1);
    const cola = [z * ancho + x];
    dist[cola[0]] = 0;
    for (let c = 0; c < cola.length; c++) {
      const actual = cola[c];
      for (const [dx, dz] of LADOS) {
        const nx = actual % ancho + dx, nz = Math.floor(actual / ancho) + dz, ni = nz * ancho + nx;
        if (!this.libre(nx, nz) || dist[ni] !== -1) continue;
        dist[ni] = dist[actual] + 1;
        cola.push(ni);
      }
    }
  }

  /** Desde el destino hacia atrás. Con costes distintos, un piso se revisa si aparece algo mejor. */
  expandirAndando(destino) {
    const { pisos } = this.grafo;
    const dist = this.andando = new Array(pisos.length).fill(Infinity);
    if (destino === -1) return;
    dist[destino] = 0;
    const cola = [destino];
    for (let c = 0; c < cola.length; c++) {
      for (const { n, coste } of pisos[cola[c]].entradas) {
        if (dist[cola[c]] + coste >= dist[n]) continue;
        dist[n] = dist[cola[c]] + coste;
        cola.push(n);
      }
    }
  }

  /**
   * Siguiente punto hacia el jugador, o null si no hay camino. `h` es el suelo que
   * pisa quien pregunta; `cae` avisa de que para seguir hay que tirarse.
   */
  siguiente(x, z, vuela = false, h = 0) {
    const cx = Math.round(x), cz = Math.round(z);
    if (!vuela) {
      const n = this.piso(cx, cz, h);
      // si andando no se llega (estás subido a una caja), al menos se acerca
      if (n !== -1 && this.andando[n] !== Infinity) return this.siguienteAndando(x, z, n, h);
    }
    const { ancho } = this.nivel;
    let mejor = this.volando[cz * ancho + cx], res = null;
    if (mejor === -1) return null;
    for (const [dx, dz] of VECINOS) {
      const nx = cx + dx, nz = cz + dz;
      if (!this.libre(nx, nz)) continue;
      if (dx && dz && !(this.libre(cx + dx, cz) && this.libre(cx, cz + dz))) continue; // no cortar esquinas
      const d = this.volando[nz * ancho + nx];
      if (d !== -1 && d < mejor) {
        mejor = d;
        res = { x: nx, z: nz };
      }
    }
    return res;
  }

  siguienteAndando(x, z, n, h) {
    const { pisos } = this.grafo, dist = this.andando;
    const p = pisos[n];
    // paso llano desde el piso m hacia un lado
    const llano = (m, dx, dz) => pisos[m]?.salidas.find((s) => s.dx === dx && s.dz === dz && !s.cae);
    let res = null;
    for (const [dx, dz] of VECINOS) {
      let m, cae = false;
      if (dx && dz) { // en diagonal: solo si se llega igual por los dos rodeos y sin caerse
        const a = llano(n, dx, 0), b = llano(n, 0, dz);
        const porA = a && llano(a.m, 0, dz), porB = b && llano(b.m, dx, 0);
        if (!porA || porB?.m !== porA.m || !this.cabe(p.x, p.z, p.x + dx, p.z + dz, p.h)) continue;
        m = porA.m;
      } else {
        const s = p.salidas.find((o) => o.dx === dx && o.dz === dz);
        if (!s) continue;
        ({ m, cae } = s);
      }
      // contando lo que cuesta el paso: así no se tira donde hay una escalera
      const total = dist[m] + (cae ? CAIDA : dx && dz ? 2 : 1);
      if (total > dist[n] || (res && total - (dx && dz ? 0.5 : 0) >= res.total)) continue;
      res = { x: pisos[m].x, z: pisos[m].z, cae, total: total - (dx && dz ? 0.5 : 0) };
    }
    if (!res) return null;
    // si desde donde está la recta asoma por un borde, primero vuelve al centro de su casilla
    if (!res.cae && this.nivel.recorrer(x, z, res.x, res.z, h)?.cae) return { x: p.x, z: p.z, cae: false };
    return res;
  }
}
