// Campo de flujo: un BFS desde la casilla del jugador. Cada enemigo solo tiene
// que moverse hacia la casilla vecina con menor distancia. Se recalcula cuando
// el jugador cambia de casilla (el mapa es pequeño, es muy barato).
// Hay dos: uno para quien vuela y otro para quien anda, que rodea las tarimas y
// las cajas y sube por las escaleras.
const LADOS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const VECINOS = [...LADOS, [1, 1], [1, -1], [-1, 1], [-1, -1]];
const OPUESTO = [1, 0, 3, 2]; // índice en LADOS del sentido contrario

const CUERPO = 0.36; // medio ancho del más grande (el Bruto), con un poco de holgura

export class CampoDeFlujo {
  /** @param otro  un campo del mismo nivel: comparte sus pasos, que cuestan de calcular */
  constructor(nivel, otro = null) {
    this.nivel = nivel;
    const { ancho, alto } = nivel;
    this.volando = new Int32Array(ancho * alto).fill(-1);
    this.andando = new Int32Array(ancho * alto).fill(-1);
    this.objetivo = -1;
    // pasos[casilla]: un bit por lado al que se puede pasar andando (solo cambia al abrir puertas)
    this.pasos = otro?.pasos ?? new Uint8Array(ancho * alto);
    if (otro) return;
    for (let z = 0; z < alto; z++) for (let x = 0; x < ancho; x++) this.medirPasos(x, z);
  }

  medirPasos(x, z) {
    if (!this.libre(x, z)) return;
    let bits = 0;
    LADOS.forEach(([dx, dz], i) => {
      if (this.libre(x + dx, z + dz) && this.cabe(x, z, x + dx, z + dz)) bits |= 1 << i;
    });
    this.pasos[z * this.nivel.ancho + x] = bits;
  }

  /** Se abrió una puerta: vuelve a medir sus casillas [x, z] y las de alrededor. */
  refrescar(celdas) {
    for (const [x, z] of celdas) for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) this.medirPasos(x + dx, z + dz);
    this.objetivo = -1; // que el próximo actualizar() busque otra vez los caminos
  }

  libre(x, z) {
    return x >= 0 && z >= 0 && x < this.nivel.ancho && z < this.nivel.alto && !this.nivel.esSolido(x, z);
  }

  /** Paso andando entre dos casillas contando el ancho del cuerpo: el centro y los dos costados. */
  cabe(ax, az, bx, bz) {
    const l = Math.hypot(bx - ax, bz - az), ox = (-(bz - az) / l) * CUERPO, oz = ((bx - ax) / l) * CUERPO;
    return [-1, 0, 1].every((k) => this.nivel.pasoLibre(ax + ox * k, az + oz * k, bx + ox * k, bz + oz * k));
  }

  /** ¿Se puede ir andando de (x, z) a la casilla del lado i? */
  sePasa(x, z, i) {
    return (this.pasos[z * this.nivel.ancho + x] >> i) & 1;
  }

  actualizar(px, pz) {
    const ox = Math.round(px), oz = Math.round(pz);
    const indice = oz * this.nivel.ancho + ox;
    if (indice === this.objetivo) return;
    this.objetivo = indice;
    this.expandir(this.volando, indice, () => true);
    // se expande desde el jugador, así que el paso que importa es el de vuelta: vecina → actual
    this.expandir(this.andando, indice, (nx, nz, i) => this.sePasa(nx, nz, OPUESTO[i]));
  }

  expandir(campo, indice, puede) {
    const { ancho } = this.nivel;
    const dist = campo.fill(-1);
    const cola = [indice];
    dist[indice] = 0;
    for (let c = 0; c < cola.length; c++) {
      const actual = cola[c];
      const x = actual % ancho, z = Math.floor(actual / ancho);
      LADOS.forEach(([dx, dz], i) => {
        const nx = x + dx, nz = z + dz, ni = nz * ancho + nx;
        if (!this.libre(nx, nz) || dist[ni] !== -1 || !puede(nx, nz, i)) return;
        dist[ni] = dist[actual] + 1;
        cola.push(ni);
      });
    }
  }

  /** Centro de la siguiente casilla hacia el jugador, o null si no hay camino. */
  siguiente(x, z, vuela = false) {
    const { ancho } = this.nivel;
    const cx = Math.round(x), cz = Math.round(z), aqui = cz * ancho + cx;
    // si andando no se llega (estás subido a una caja), al menos se acerca
    const anda = !vuela && this.andando[aqui] !== -1;
    const campo = anda ? this.andando : this.volando;
    const pasa = (dx, dz) => (anda
      ? this.sePasa(cx, cz, LADOS.findIndex(([lx, lz]) => lx === dx && lz === dz))
      : this.libre(cx + dx, cz + dz));
    let mejor = campo[aqui];
    if (mejor === -1) return null;
    let res = null;
    for (const [dx, dz] of VECINOS) {
      const nx = cx + dx, nz = cz + dz;
      if (!this.libre(nx, nz)) continue;
      if (dx && dz) { // en diagonal, no cortar esquinas
        if (!pasa(dx, 0) || !pasa(0, dz)) continue;
        if (anda && !this.cabe(cx, cz, nx, nz)) continue;
      } else if (!pasa(dx, dz)) continue;
      const d = campo[nz * ancho + nx];
      if (d !== -1 && d < mejor) {
        mejor = d;
        res = { x: nx, z: nz };
      }
    }
    return res;
  }
}
