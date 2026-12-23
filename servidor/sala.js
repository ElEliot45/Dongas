// Una partida: sus jugadores y las reglas que el servidor hace cumplir.
import { ARMAS } from '../src/armas/definiciones.js';
import { CONFIG } from '../src/config.js';
import { COLORES } from '../src/red/colores.js';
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
  }

  get llena() { return this.jugadores.size >= MAX_JUGADORES; }

  entrar(ws, nombre) {
    const { x, z, angulo } = this.nivel.inicio;
    const usados = new Set([...this.jugadores.values()].map((o) => o.color));
    const color = COLORES.findIndex((_, i) => !usados.has(i)); // siempre hay: caben tantos como colores
    const j = {
      id: this.siguienteId++, ws, nombre, color,
      x, y: 0, z, a: angulo,
      reserva: VEL * RESERVA_S, ultimo: performance.now(),
    };
    this.jugadores.set(j.id, j);
    ws.send(codificar('bienvenida', {
      id: j.id, sala: this.codigo, modo: this.modo, mapa: this.nivel.datos.id,
      jugadores: [...this.jugadores.values()].map(({ id, nombre, color }) => ({ id, nombre, color })),
    }));
    this.difundir(codificar('entra', { id: j.id, nombre, color }), j.id);
    return j;
  }

  salir(j) {
    this.jugadores.delete(j.id);
    if (this.jugadores.size === 0) this.vaciaDesde = performance.now();
    this.difundir(codificar('sale', { id: j.id }));
  }

  /** El cliente propone una posición; el servidor la acepta o lo corrige. */
  mover(j, { x, y, z, a }, ahora = performance.now()) {
    if (![x, y, z, a].every(Number.isFinite)) return;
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
    Object.assign(j, { x, y, z, a });
  }

  /** Foto del mundo para todos. Se llama HZ veces por segundo. */
  enviarFoto() {
    if (this.jugadores.size < 2) return;
    const r = (n) => Math.round(n * 1000) / 1000;
    const j = [...this.jugadores.values()].map((p) => [p.id, r(p.x), r(p.y), r(p.z), r(p.a)]);
    this.difundir(codificar('foto', { ms: performance.now(), j }));
  }

  difundir(texto, excepto = null) {
    for (const j of this.jugadores.values()) {
      if (j.id !== excepto && j.ws.readyState === 1) j.ws.send(texto); // 1 = OPEN
    }
  }
}
