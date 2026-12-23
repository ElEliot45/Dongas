// Una partida: sus jugadores y las reglas que el servidor hace cumplir.
import { ARMAS } from '../src/armas/definiciones.js';
import { CONFIG } from '../src/config.js';
import { COLORES } from '../src/red/colores.js';
import { Coop } from './coop.js';
import { Duelo } from './duelo.js';
import { codificar, MAX_JUGADORES } from '../src/red/protocolo.js';

const TOLERANCIA = 1.1;  // 10 % de margen
const RESERVA_S = 1;     // máximo de segundos de movimiento acumulables
// correr + lo que añade en promedio la embestida de la espada
const { distancia, cadencia } = ARMAS.espada.especial;
const VEL = (CONFIG.jugador.velocidadCorrer + distancia / cadencia) * TOLERANCIA;

export class Sala {
  /** @param nivel  el Nivel del mapa elegido (solo se lee) */
  constructor(codigo, modo, nivel) {
    this.codigo = codigo;
    this.modo = modo;
    this.nivel = nivel;
    this.jugadores = new Map(); // id → jugador
    this.siguienteId = 1;
    this.vaciaDesde = performance.now();
    this.partida = modo === 'duelo' ? new Duelo(this) : new Coop(this); // las reglas del modo
    this.ultimo = performance.now();
  }

  get llena() { return this.jugadores.size >= MAX_JUGADORES; }

  /** @param pedido  índice del color que quiere; si está ocupado o no existe, le toca el primero libre */
  entrar(ws, nombre, pedido) {
    const usados = new Set([...this.jugadores.values()].map((o) => o.color));
    const libre = Number.isInteger(pedido) && COLORES[pedido] && !usados.has(pedido);
    const color = libre ? pedido : COLORES.findIndex((_, i) => !usados.has(i)); // siempre hay: caben tantos como colores
    const j = {
      id: this.siguienteId++, ws, nombre, color,
      x: 0, y: 0, z: 0, a: 0, p: 0, // los pone partida.preparar()
      enJuego: false, // hasta que manda su primera posición sigue en el menú: ni se le ve ni se le hiere
      reserva: VEL * RESERVA_S, ultimo: performance.now(),
    };
    this.partida.preparar(j, j.ultimo);
    this.jugadores.set(j.id, j);
    ws.send(codificar('bienvenida', {
      id: j.id, sala: this.codigo, modo: this.modo, mapa: this.nivel.datos.id,
      jugadores: [...this.jugadores.values()].map(({ id, nombre, color, muerto }) => ({ id, nombre, color, muerto })),
      ...this.partida.bienvenida(j),
    }));
    this.difundir(codificar('entra', { id: j.id, nombre, color }), j.id);
    this.partida.avisarPuntos();
    return j;
  }

  salir(j) {
    this.jugadores.delete(j.id);
    if (this.jugadores.size === 0) this.vaciaDesde = performance.now();
    this.difundir(codificar('sale', { id: j.id }));
  }

  /** El cliente propone una posición; el servidor la acepta o lo corrige. */
  mover(j, { x, y, z, a, p = 0 }, ahora = performance.now()) {
    if (j.muerto || ![x, y, z, a, p].every(Number.isFinite)) return;
    if (!j.enJuego) {
      j.enJuego = true;
      this.partida.proteger(j, ahora);
    }
    j.reserva = Math.min(VEL * RESERVA_S, j.reserva + VEL * (ahora - j.ultimo) / 1000);
    j.ultimo = ahora;

    const d = Math.hypot(x - j.x, z - j.z);
    const valido = d <= j.reserva
      && y >= 0 && y <= CONFIG.alturaPared
      && !this.nivel.esSolido(x, z)
      && this.nivel.lineaDeVision(j.x, j.z, x, z);
    if (!valido) {
      j.ws.send(codificar('corregir', { x: j.x, y: j.y, z: j.z }));
      return;
    }
    j.reserva -= d;
    Object.assign(j, { x, y, z, a, p });
  }

  /** Alguien disparó: se lo cuenta a los demás para que lo vean (no hace daño). */
  disparo(j, { arma, o, d, e, activo }) {
    const vector = (v) => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite);
    if (j.muerto || !Object.hasOwn(ARMAS, arma) || !vector(o) || !vector(d)) return;
    if (Math.hypot(o[0] - j.x, o[2] - j.z) > 4) return; // no sale de él
    const def = ARMAS[arma];
    if (activo !== false) this.partida.alDisparar(j, (e && def.especial.ruido) || def.ruido);
    this.difundir(codificar('disparo', {
      id: j.id, arma, o, d, ...(e && { e: 1 }), ...(typeof activo === 'boolean' && { activo }),
    }), j.id);
  }

  /** Mensajes de un jugador que ya está dentro. */
  recibir(j, m, ahora = performance.now()) {
    if (m.t === 'estado') this.mover(j, m, ahora);
    else if (m.t === 'disparo') this.disparo(j, m);
    else if (m.t === 'golpe') {
      if (m.g) this.partida.golpear(j, m.g, ahora);
      if (m.e) this.partida.golpearEnemigos(j, m.e, ahora);
    } else if (m.t === 'recoger') this.partida.recoger(j, m.i, ahora);
  }

  /** Avanza los relojes de la partida y manda la foto. Se llama HZ veces por segundo. */
  avanzar(ahora = performance.now()) {
    if (this.jugadores.size === 0) {
      this.ultimo = ahora;
      return;
    }
    const dt = Math.min(0.1, (ahora - this.ultimo) / 1000);
    this.ultimo = ahora;
    this.partida.avanzar(ahora, dt);
    this.enviarFoto();
  }

  /** Foto del mundo para todos. */
  enviarFoto() {
    const extra = this.partida.foto();
    if (this.jugadores.size < 2 && !extra.e) return; // solo en un duelo: no hay nada que contar
    const r = (n) => Math.round(n * 1000) / 1000;
    const j = [...this.jugadores.values()].filter((p) => p.enJuego).map((p) => [p.id, r(p.x), r(p.y), r(p.z), r(p.a), r(p.p)]);
    this.difundir(codificar('foto', { ms: performance.now(), j, ...extra }));
  }

  difundir(texto, excepto = null) {
    for (const j of this.jugadores.values()) {
      if (j.id !== excepto && j.ws.readyState === 1) j.ws.send(texto); // 1 = OPEN
    }
  }
}
