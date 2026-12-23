// Reglas comunes a los dos modos: vida, muertes, reaparición, objetos y puntos.
// Quien dispara avisa a quién le dio (así cuenta lo que vio en su pantalla, aunque
// haya latencia) y el servidor lo revisa, lleva la vida de todos y decide quién muere.
import { CURAS } from '../src/entidades/curas.js';
import { CONFIG } from '../src/config.js';
import { codificar, NUEVA_RONDA_S, REAPARICION_S } from '../src/red/protocolo.js';

const J = CONFIG.jugador;
const PROTECCION_S = 1.5;      // recién aparecido no recibe daño
const OBJETO_VUELVE_S = 20;
const TRAS_MORIR_S = 4;        // tus cohetes en vuelo siguen contando un momento
const DISTANCIA_RECOGER = 1.5; // más que en el cliente: su posición llega con retraso

export class Partida {
  /** @param sala  usa sala.jugadores, sala.nivel y sala.difundir() */
  constructor(sala) {
    this.sala = sala;
    this.nivel = sala.nivel;
    // Donde el mapa pone enemigos (están repartidos) y en el inicio, que es el primero
    this.puntos = [this.nivel.inicio, ...this.nivel.spawns].map(({ x, z }) => ({ x, y: this.nivel.altura(x, z, 99), z }));
    // Tope de daño de un jugador a un mismo blanco: una ráfaga máxima (la salva de 4 cohetes) y lo que se recupera por segundo
    this.tope = { maximo: 450, porSegundo: 350 };
    this.otraRonda = null;   // cuándo empieza la siguiente, si esta ya acabó
    this.vuelve = new Map(); // índice del objeto recogido → cuándo reaparece
  }

  get jugadores() { return [...this.sala.jugadores.values()]; }

  mirandoAlCentro(p) {
    const { ancho, alto } = this.nivel;
    return { ...p, a: Math.atan2(-(ancho / 2 - p.x), -(alto / 2 - p.z)) };
  }

  // ---------- Lo que cambia cada modo ----------
  /** Dónde (re)aparece: { x, y, z, a }. */
  elegirPunto() { throw new Error('falta elegirPunto'); }
  /** ¿`autor` puede herir a `victima`? */
  puedeHerir() { return true; }
  /** Golpes a enemigos (solo cooperativo): [[índice, daño, continuo], ...] */
  golpearEnemigos() {}
  /** Alguien disparó con un arma que se oye a `radio` metros. */
  alDisparar() {}
  /** Prepara lo propio del modo para otra ronda y devuelve lo que hay que contar a los clientes. */
  alEmpezarRonda() { return {}; }
  /** Lo que hay que añadir a cada foto. */
  foto() { return {}; }
  /** Lo que debe saber quien acaba de entrar. */
  bienvenida(j) {
    return { pos: { x: j.x, y: j.y, z: j.z, a: j.a }, recogidos: [...this.vuelve.keys()] };
  }

  // ---------- Jugadores ----------
  /** Datos que añade a un jugador nuevo. */
  preparar(j, ahora) {
    Object.assign(j, { bajas: 0, muertes: 0, cupo: new Map() });
    this.revivir(j, ahora);
  }

  revivir(j, ahora) {
    Object.assign(j, this.elegirPunto(j), { vida: J.vida, escudo: 0, muerto: false });
    this.proteger(j, ahora);
  }

  proteger(j, ahora) { j.protegidoHasta = ahora + PROTECCION_S * 1000; }

  /** `golpes` = [[id de la víctima, daño], ...] */
  golpear(j, golpes, ahora) {
    if (!this.puedeGolpear(j, golpes, ahora)) return;
    for (const g of golpes.slice(0, 12)) {
      const victima = Array.isArray(g) && this.sala.jugadores.get(g[0]);
      if (!victima || victima.muerto || !victima.enJuego || !this.puedeHerir(j, victima, ahora)) continue;
      const danio = this.permitido(j, victima.id, g[1], ahora);
      if (danio > 0) this.herir(victima, danio, j, ahora);
    }
  }

  puedeGolpear(j, golpes, ahora) {
    return Array.isArray(golpes) && !(j.muerto && ahora - j.murio > TRAS_MORIR_S * 1000);
  }

  /** Recorta el daño al que un arma de verdad puede hacer: un depósito por blanco que se rellena con el tiempo. */
  permitido(j, blanco, danio, ahora) {
    if (!Number.isFinite(danio) || danio <= 0) return 0;
    const c = j.cupo.get(blanco) ?? { queda: this.tope.maximo, ultimo: ahora };
    c.queda = Math.min(this.tope.maximo, c.queda + (this.tope.porSegundo * (ahora - c.ultimo)) / 1000);
    c.ultimo = ahora;
    const d = Math.min(danio, c.queda);
    c.queda -= d;
    j.cupo.set(blanco, c);
    return d;
  }

  /** @param autor  el jugador que lo hirió, o null si fue un enemigo */
  herir(v, danio, autor, ahora) {
    const parado = Math.min(v.escudo, danio); // el escudo se gasta primero
    v.escudo -= parado;
    v.vida = Math.max(0, v.vida - (danio - parado));
    this.avisarVida(v, { d: danio, por: autor?.id ?? null });
    if (v.vida > 0) return;
    v.muerto = true;
    v.murio = ahora;
    v.muertes++;
    if (autor && autor !== v) autor.bajas++;
    this.sala.difundir(codificar('muerte', { id: v.id, por: autor?.id ?? null }));
    this.avisarPuntos();
  }

  avisarVida(j, extra) {
    this.sala.difundir(codificar('vida', { id: j.id, v: j.vida, e: j.escudo, ...extra }));
  }

  /** La tabla entera: son pocos jugadores y así nunca se desincroniza. */
  avisarPuntos() {
    this.sala.difundir(codificar('puntos', { p: this.jugadores.map((j) => [j.id, j.bajas, j.muertes]) }));
  }

  // ---------- Objetos ----------
  cerca(j, { x, z }) { return Math.hypot(x - j.x, z - j.z) <= DISTANCIA_RECOGER; }

  /** Pide el objeto número `i` del mapa: lo recibe el primero que llega. */
  recoger(j, i, ahora) {
    const o = this.nivel.objetos[i];
    if (!o || j.muerto || this.vuelve.has(i) || !this.cerca(j, o)) return;
    if (o.tipo === 'cura') {
      const { da, puntos } = CURAS[o.id], maximo = da === 'vida' ? J.vida : J.escudoMaximo;
      if (j[da] >= maximo) return;
      j[da] = Math.min(maximo, j[da] + puntos);
      this.avisarVida(j);
    }
    this.vuelve.set(i, ahora + OBJETO_VUELVE_S * 1000);
    this.sala.difundir(codificar('recogido', { i, id: j.id }));
  }

  // ---------- Relojes ----------
  /** Reapariciones de jugadores y de objetos, y la ronda siguiente. */
  avanzar(ahora) {
    if (this.otraRonda !== null && ahora >= this.otraRonda) this.nuevaRonda(ahora);
    for (const j of this.jugadores) {
      if (j.muerto && ahora - j.murio >= REAPARICION_S * 1000) this.reaparecer(j, ahora);
    }
    for (const [i, cuando] of this.vuelve) {
      if (ahora < cuando) continue;
      this.vuelve.delete(i);
      this.sala.difundir(codificar('aparece', { i }));
    }
  }

  /** Se acabó la ronda: `tipo` es el mensaje que lo cuenta. */
  terminarRonda(ahora, tipo, datos) {
    this.otraRonda = ahora + NUEVA_RONDA_S * 1000;
    this.sala.difundir(codificar(tipo, datos));
  }

  /** Todo desde cero: puntos, objetos y jugadores. */
  nuevaRonda(ahora) {
    this.otraRonda = null;
    this.vuelve.clear();
    for (const j of this.jugadores) {
      j.bajas = j.muertes = 0;
      j.cupo.clear();
    }
    this.sala.difundir(codificar('ronda', this.alEmpezarRonda()));
    for (const j of this.jugadores) this.reaparecer(j, ahora);
    this.avisarPuntos();
  }

  reaparecer(j, ahora) {
    this.revivir(j, ahora);
    const { id, x, y, z, a, vida: v, escudo: e } = j;
    this.sala.difundir(codificar('reaparece', { id, x, y, z, a, v, e }));
  }
}
