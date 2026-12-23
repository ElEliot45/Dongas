// Todos contra todos: los jugadores se hieren entre sí y reaparecen repartidos por el mapa.
// Gana quien llega a BAJAS_PARA_GANAR o quien va primero al acabarse el tiempo; si hay
// empate, sigue en muerte súbita hasta que alguien quede solo en cabeza.
import { BAJAS_PARA_GANAR, codificar, DURACION_RONDA_S } from '../src/red/protocolo.js';
import { Partida } from './partida.js';

export class Duelo extends Partida {
  constructor(sala) {
    super(sala);
    this.tope = { maximo: 150, porSegundo: 150 }; // ver DUELO en src/armas/definiciones.js
    this.resta = DURACION_RONDA_S; // segundos que quedan
    this.corre = false;            // el reloj solo avanza con dos o más jugando
  }

  preparar(j, ahora) {
    if (this.jugadores.length === 0) { // sala vacía: quien llega empieza de cero
      this.resta = DURACION_RONDA_S;
      this.corre = false;
      this.otraRonda = null;
      this.vuelve.clear();
    }
    super.preparar(j, ahora);
  }

  get reloj() { return { s: Math.max(0, Math.round(this.resta * 10) / 10), corre: this.corre }; }

  bienvenida(j) { return { ...super.bienvenida(j), reloj: this.reloj }; }

  /** Atacar te quita la protección de recién aparecido. */
  alDisparar(j) { j.protegidoHasta = 0; }

  avanzar(ahora, dt = 0) {
    super.avanzar(ahora);
    if (this.otraRonda !== null) return;
    const activos = this.jugadores.filter((j) => j.enJuego);
    const corre = activos.length >= 2;
    if (this.corre) this.resta -= dt;
    if (corre !== this.corre) {
      this.corre = corre;
      this.sala.difundir(codificar('reloj', this.reloj));
    }
    if (!corre) return;
    const mejor = Math.max(...activos.map((j) => j.bajas));
    const lideres = activos.filter((j) => j.bajas === mejor);
    if (lideres.length > 1 || (mejor < BAJAS_PARA_GANAR && this.resta > 0)) return;
    this.terminarRonda(ahora, 'fin', { ganador: lideres[0].id, bajas: mejor });
  }

  alEmpezarRonda() {
    this.resta = DURACION_RONDA_S;
    return { reloj: this.reloj };
  }

  /** Recién aparecido solo te puedes herir tú; entre rondas, nadie. */
  puedeHerir(autor, victima, ahora) {
    if (this.otraRonda !== null) return false;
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
