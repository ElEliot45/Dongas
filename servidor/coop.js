// Cooperativo: los enemigos piensan aquí (con el mismo Cerebro que en solitario) y todos
// los clientes ven a los mismos. Al limpiar el mapa empieza otra ronda.
import { Cerebro, separarEnemigos } from '../src/entidades/cerebro.js';
import { CampoDeFlujo } from '../src/mundo/navegacion.js';
import { codificar, NUEVA_RONDA_S } from '../src/red/protocolo.js';
import { Partida } from './partida.js';

const PASO_S = 0.025; // la foto sale cada 50 ms, pero los enemigos se mueven en trozos más finos
const INICIO_LIBRE = 8; // metros sin enemigos despiertos para reaparecer en el inicio
const cent = (n) => Math.round(n * 100) / 100;

export class Coop extends Partida {
  constructor(sala) {
    super(sala);
    this.ahora = 0;
    this.otraRonda = null; // cuándo empieza, si el mapa está limpio
    this.campo = null;     // el primer CampoDeFlujo: los demás comparten sus pasos
    this.ctx = {
      nivel: this.nivel,
      objetivos: [],
      flujoDe: (cuerpo) => cuerpo.flujo,
      // los sonidos de disparo los pone el cliente al recibir el tiro
      sonido: (e, s) => (s === 'alerta' || s === 'garra') && this.sala.difundir(codificar('enemigo', { i: e.i, s })),
      lanzar: (e, { desde: o, direccion: d }) => this.sala.difundir(codificar('tiro', {
        i: e.i, o: [o.x, o.y, o.z].map(cent), d: [d.x, d.y, d.z].map((n) => Math.round(n * 1e4) / 1e4),
      })),
      alMorirEnemigo: (e, autor) => this.alMorirEnemigo(e, autor),
    };
    this.poblar();
  }

  poblar() {
    this.enemigos = this.nivel.spawns.map(({ tipo, x, z }, i) => Object.assign(new Cerebro(tipo, { x, y: 0, z }), { i }));
    for (const e of this.enemigos) e.fisicaVertical(0, this.nivel); // sobre su plataforma
    this.enviados = []; // lo último que se mandó de cada uno
  }

  /** En el inicio del mapa; si te esperan ahí, en el punto más lejano de los enemigos. */
  elegirPunto() {
    const cerca = (p) => Math.min(Infinity, ...this.enemigos.filter((e) => e.vivo && e.estado !== 'dormido')
      .map((e) => Math.hypot(e.pos.x - p.x, e.pos.z - p.z)));
    const [inicio] = this.puntos;
    if (cerca(inicio) > INICIO_LIBRE) return { ...inicio, a: this.nivel.inicio.angulo };
    return this.mirandoAlCentro(this.puntos.reduce((a, b) => (cerca(b) > cerca(a) ? b : a)));
  }

  preparar(j, ahora) {
    super.preparar(j, ahora);
    j.armas = new Set(); // las del mapa que ya recogió
    const { jugadores } = this.sala;
    // el jugador, con la forma que espera el Cerebro
    j.cuerpo = {
      pos: { get x() { return j.x; }, get y() { return j.y; }, get z() { return j.z; } },
      get pies() { return j.y; },
      suelo: 0,
      get vivo() { return j.enJuego && !j.muerto && jugadores.has(j.id); },
      herir: (danio) => this.ahora >= j.protegidoHasta && this.herir(j, danio, null, this.ahora),
      flujo: null,
    };
  }

  /** Sin fuego amigo: cada quien solo avisa del daño que le hacen a él (proyectiles y sus propios cohetes). */
  puedeHerir(autor, victima, ahora) {
    return victima === autor && ahora >= victima.protegidoHasta;
  }

  golpearEnemigos(j, golpes, ahora) {
    if (!this.puedeGolpear(j, golpes, ahora)) return;
    for (const g of golpes.slice(0, 40)) {
      const e = Array.isArray(g) && this.enemigos[g[0]];
      if (!e?.vivo) continue;
      const danio = this.permitido(j, `e${e.i}`, g[1], ahora);
      if (danio > 0) e.herir(danio, this.ctx, { continuo: !!g[2], autor: j });
    }
  }

  alMorirEnemigo(e, autor) {
    if (autor) autor.bajas++;
    this.sala.difundir(codificar('baja', { i: e.i }));
    this.avisarPuntos();
    if (this.enemigos.some((x) => x.vivo)) return;
    this.otraRonda = this.ahora + NUEVA_RONDA_S * 1000;
    this.sala.difundir(codificar('victoria'));
  }

  ruido({ x, z }, radio) {
    for (const e of this.enemigos) if (e.vivo && Math.hypot(e.pos.x - x, e.pos.z - z) < radio) e.despertar(this.ctx);
  }

  /** Las armas no se agotan: cada quien puede tomar cada una una vez por ronda. */
  recoger(j, i, ahora) {
    const o = this.nivel.objetos[i];
    if (o?.tipo !== 'arma') return super.recoger(j, i, ahora);
    if (j.muerto || j.armas.has(i) || !this.cerca(j, o)) return;
    j.armas.add(i);
    j.ws.send(codificar('recogido', { i, id: j.id }));
  }

  avanzar(ahora, dt) {
    this.ahora = ahora;
    super.avanzar(ahora);
    if (this.otraRonda !== null && ahora >= this.otraRonda) this.nuevaRonda(ahora);

    const cuerpos = this.jugadores.map((j) => j.cuerpo).filter((c) => c.vivo);
    this.ctx.objetivos = cuerpos;
    if (!cuerpos.length) return; // nadie jugando: el mundo espera
    for (const c of cuerpos) {
      c.suelo = this.nivel.altura(c.pos.x, c.pos.z, c.pos.y);
      c.flujo ??= new CampoDeFlujo(this.nivel, this.campo);
      this.campo ??= c.flujo;
      c.flujo.actualizar(c.pos.x, c.pos.z);
    }
    const pasos = Math.max(1, Math.round(dt / PASO_S));
    for (let n = 0; n < pasos; n++) {
      for (const e of this.enemigos) e.actualizar(dt / pasos, this.ctx);
      separarEnemigos(this.enemigos, this.nivel);
    }
  }

  nuevaRonda(ahora) {
    this.otraRonda = null;
    this.poblar();
    this.vuelve.clear();
    for (const j of this.jugadores) {
      j.bajas = j.muertes = 0;
      j.armas.clear();
    }
    this.sala.difundir(codificar('ronda', { enemigos: this.enemigos.map((e) => this.fila(e)) }));
    for (const j of this.jugadores) this.reaparecer(j, ahora);
    this.avisarPuntos();
  }

  fila(e) { return [e.i, cent(e.pos.x), cent(e.pos.y), cent(e.pos.z), e.cuadro]; }

  bienvenida(j) {
    return { ...super.bienvenida(j), enemigos: this.enemigos.map((e) => this.fila(e)) };
  }

  /** Solo los enemigos que cambiaron desde la foto anterior. */
  foto() {
    const e = [];
    for (const x of this.enemigos) {
      const fila = this.fila(x), clave = fila.join();
      if (this.enviados[x.i] === clave) continue;
      this.enviados[x.i] = clave;
      e.push(fila);
    }
    return { e };
  }
}
