// Los enemigos del cooperativo: piensan en el servidor (servidor/coop.js) y aquí solo se
// dibujan, 100 ms en el pasado como los demás jugadores. Tienen la forma de un Enemigo
// (pos, tipo, vivo, contiene, herir...), así que las armas los tratan igual.
import { CUADRO, Cerebro, proyectilDe } from '../entidades/cerebro.js';
import { spriteDeEnemigo, tenir } from '../entidades/enemigo.js';
import { atenuar } from '../nucleo/audio.js';
import { muestrear } from './interpolacion.js';

const VIEJAS = 20; // fotos que se guardan: 1 segundo

class EnemigoRemoto {
  constructor({ tipo, x, z }, assets, grupo) {
    // del Cerebro solo se usan los datos y las cuentas del cuerpo, nunca actualizar()
    this.cuerpo = new Cerebro(tipo, { x, y: 0, z });
    this.id = tipo;
    this.tipo = this.cuerpo.tipo;
    this.sprite = spriteDeEnemigo(this.tipo, assets, grupo);
    this.cuerpo.pos = this.sprite.mesh.position.set(x, 0, z);
    this.poner([x, 0, z, CUADRO.moverA], 0);
  }

  get pos() { return this.cuerpo.pos; }
  get centroY() { return this.cuerpo.centroY; }
  contiene(p, margen) { return this.cuerpo.contiene(p, margen); }
  distanciaA(jugador) { return this.cuerpo.distanciaA(jugador); }

  /** Estado completo, sin deslizarse desde donde estaba. */
  poner([x, y, z, cuadro], ms) {
    this.historial = [{ ms, x, y, z, a: 0 }];
    this.cuadro = cuadro;
    this.vivo = cuadro !== CUADRO.muerto;
    this.destello = 0;
    this.danio = 0;       // el que le hiciste y falta avisar
    this.continuo = true; // ¿todo ese daño es de láser?
    this.pos.set(x, y, z);
  }

  /** Le diste: el destello es inmediato; la vida la lleva el servidor. */
  herir(danio, _ctx, { continuo = false } = {}) {
    if (!this.vivo || danio <= 0) return;
    this.danio += danio;
    this.continuo &&= continuo;
    if (!continuo || this.destello <= 0) this.destello = 0.1;
  }

  /** @param nuevo  [x, y, z, cuadro], o undefined si no cambió desde la foto anterior */
  recibir(ms, nuevo) {
    const h = this.historial, u = h[h.length - 1];
    if (nuevo) {
      const [x, y, z, cuadro] = nuevo;
      h.push({ ms, x, y, z, a: 0 });
      this.cuadro = cuadro;
      if (h.length > VIEJAS) h.shift();
      return;
    }
    // sigue quieto: hay que anotarlo, o al volver a moverse se deslizaría desde hace rato
    const p = h[h.length - 2];
    if (p && p.x === u.x && p.y === u.y && p.z === u.z) u.ms = ms;
    else h.push({ ...u, ms });
  }

  actualizar(dt, ms, camara) {
    const m = muestrear(this.historial, ms);
    this.pos.set(m.x, m.y, m.z);
    this.destello = Math.max(0, this.destello - dt);
    this.sprite.cuadro(this.vivo ? this.cuadro : CUADRO.muerto);
    tenir(this.sprite, this.vivo ? this.destello : 0);
    this.sprite.mirarA(camara);
  }
}

export class EnemigosRemotos {
  constructor(assets) {
    this.assets = assets;
    this.lista = []; // en el orden de nivel.spawns: el índice es su número en los mensajes
  }

  /** Uno por cada spawn del mapa, dentro de `grupo` (que se libera al cambiar de mapa). */
  crear(spawns, grupo) {
    this.lista = spawns.map((s) => new EnemigoRemoto(s, this.assets, grupo));
  }

  /** Estado completo de todos: al entrar y en cada ronda. */
  ponerTodos(filas) {
    for (const [i, ...fila] of filas) this.lista[i]?.poner(fila, 0);
  }

  recibirFoto({ ms, e }) {
    if (!e) return;
    const cambios = new Map(e.map(([i, ...fila]) => [i, fila]));
    this.lista.forEach((enemigo, i) => enemigo.recibir(ms, cambios.get(i)));
  }

  /** Disparó: el proyectil vuela en cada cliente, y cada quien cuenta si le dio a él. */
  tiro({ i, o, d }, ctx) {
    const e = this.lista[i];
    if (!e) return;
    const { sonido, opciones } = proyectilDe(e.tipo), vector = ([x, y, z]) => ({ x, y, z });
    ctx.proyectiles.disparar({
      ...opciones, desde: vector(o), direccion: vector(d),
      explosion: opciones.explosion && { ...opciones.explosion, soloJugador: true },
    });
    ctx.sfx[sonido](atenuar(e.distanciaA(ctx.jugador)));
  }

  sonar({ i, s }, ctx) {
    const e = this.lista[i], v = e && atenuar(e.distanciaA(ctx.jugador));
    if (s === 'alerta') ctx.sfx.alerta(e?.id, v);
    else if (s === 'garra') ctx.sfx.garra(v);
  }

  morir({ i }, ctx) {
    const e = this.lista[i];
    if (!e?.vivo) return;
    e.vivo = false;
    e.danio = 0;
    ctx.sfx.muerte(e.id, atenuar(e.distanciaA(ctx.jugador)));
  }

  /** Daño por avisar: [[índice, daño, 1 si es continuo], ...]. Lo deja a cero. */
  sacarGolpes() {
    const g = [];
    this.lista.forEach((e, i) => {
      if (e.danio <= 0) return;
      g.push([i, Math.round(e.danio * 100) / 100, ...(e.continuo ? [1] : [])]);
      e.danio = 0;
      e.continuo = true;
    });
    return g;
  }

  actualizar(dt, ms, camara) {
    for (const e of this.lista) e.actualizar(dt, ms, camara);
  }
}
