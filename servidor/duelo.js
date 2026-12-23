// Todos contra todos: los jugadores se hieren entre sí y reaparecen repartidos por el mapa.
import { Partida } from './partida.js';

export class Duelo extends Partida {
  /** Recién aparecido solo te puedes herir tú. */
  puedeHerir(autor, victima, ahora) {
    return victima === autor || ahora >= victima.protegidoHasta;
  }

  /** Al azar entre los 3 puntos más lejanos del rival más cercano. */
  elegirPunto(j) {
    const rivales = this.jugadores.filter((o) => o !== j && !o.muerto);
    const lejania = (p) => Math.min(...rivales.map((o) => Math.hypot(o.x - p.x, o.z - p.z)));
    const candidatos = rivales.length
      ? this.puntos.map((p) => [lejania(p), p]).sort((a, b) => b[0] - a[0]).slice(0, 3).map(([, p]) => p)
      : this.puntos;
    const p = candidatos[Math.floor(Math.random() * candidatos.length)];
    return this.mirandoAlCentro(p);
  }
}
