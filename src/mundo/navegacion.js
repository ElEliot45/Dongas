// Campo de flujo: un BFS desde la casilla del jugador. Cada enemigo solo tiene
// que moverse hacia la casilla vecina con menor distancia. Se recalcula cuando
// el jugador cambia de casilla (el mapa es pequeño, es muy barato).
const VECINOS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

export class CampoDeFlujo {
  constructor(nivel) {
    this.nivel = nivel;
    this.distancia = new Int32Array(nivel.ancho * nivel.alto).fill(-1);
    this.objetivo = -1;
  }

  libre(x, z) {
    return x >= 0 && z >= 0 && x < this.nivel.ancho && z < this.nivel.alto && !this.nivel.esSolido(x, z);
  }

  actualizar(px, pz) {
    const { ancho } = this.nivel;
    const ox = Math.round(px), oz = Math.round(pz);
    const indice = oz * ancho + ox;
    if (indice === this.objetivo) return;
    this.objetivo = indice;

    const dist = this.distancia.fill(-1);
    const cola = [indice];
    dist[indice] = 0;
    for (let i = 0; i < cola.length; i++) {
      const actual = cola[i];
      const x = actual % ancho, z = Math.floor(actual / ancho);
      for (const [dx, dz] of VECINOS.slice(0, 4)) {
        const nx = x + dx, nz = z + dz, ni = nz * ancho + nx;
        if (!this.libre(nx, nz) || dist[ni] !== -1) continue;
        dist[ni] = dist[actual] + 1;
        cola.push(ni);
      }
    }
  }

  /** Centro de la siguiente casilla hacia el jugador, o null si no hay camino. */
  siguiente(x, z) {
    const { ancho } = this.nivel;
    const cx = Math.round(x), cz = Math.round(z);
    let mejor = this.distancia[cz * ancho + cx];
    if (mejor === -1) return null;
    let res = null;
    for (const [dx, dz] of VECINOS) {
      const nx = cx + dx, nz = cz + dz;
      if (!this.libre(nx, nz)) continue;
      // en diagonal, no cortar esquinas
      if (dx && dz && (!this.libre(cx + dx, cz) || !this.libre(cx, cz + dz))) continue;
      const d = this.distancia[nz * ancho + nx];
      if (d !== -1 && d < mejor) {
        mejor = d;
        res = { x: nx, z: nz };
      }
    }
    return res;
  }
}
