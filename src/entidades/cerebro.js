// Lógica de los enemigos, sin dibujo: la usan el juego (enemigo.js) y el servidor
// (cooperativo), así que no puede importar Three.js ni tocar el DOM.
// Una máquina de estados simple:
//   dormido → persiguiendo ⇄ atacando
//                 ↑   ↓
//                 dolor        → muerto
//
// Lo que necesita de fuera llega en `ctx`:
//   nivel, objetivos: [{ pos, pies, suelo, vivo, herir(danio, ctx) }]  a quién puede atacar
//   flujoDe(objetivo)       su CampoDeFlujo, para llegar hasta él
//   sonido(enemigo, nombre) 'alerta' | 'garra' | 'muerte' | 'disparoEnemigo' | 'coheteEnemigo' | 'rafaga'
//   lanzar(enemigo, opciones de Proyectiles.disparar)
//   alMorirEnemigo(enemigo, autor)
import { CONFIG } from '../config.js';
import { TIPOS } from './tiposEnemigo.js';
import { flotar, perseguirFlotando } from './flotante.js';

export const CUADRO = { moverA: 0, moverB: 1, ataque: 2, dolor: 3, muerto: 4 };
const azarEntre = ([a, b]) => a + Math.random() * (b - a);
const SONIDO_ATAQUE = { disparo: 'disparoEnemigo', cohete: 'coheteEnemigo', rafaga: 'rafaga' };
const PROYECTIL = { disparo: 'plasma', cohete: 'cohete', rafaga: 'bala' };

/** Lo que dispara un tipo de enemigo: opciones para Proyectiles.disparar() y su sonido. */
export function proyectilDe({ ataque: a }) {
  // con `dado`, el daño es danio × (1..dado), tirado en cada disparo
  const danio = a.danio * (a.dado ? 1 + Math.floor(Math.random() * a.dado) : 1);
  return {
    sonido: SONIDO_ATAQUE[a.tipo],
    opciones: {
      tipo: PROYECTIL[a.tipo], velocidad: a.velocidadProyectil, danio, delJugador: false,
      explosion: a.tipo === 'cohete' ? { radio: a.radioExplosion, danio: a.danio, autodanio: 1 } : null,
    },
  };
}

export class Cerebro {
  /** @param pos  posición inicial; cualquier objeto { x, y, z } (se modifica) */
  constructor(tipo, pos) {
    this.id = tipo;
    this.tipo = TIPOS[tipo];
    this.vida = this.tipo.vida;
    this.pos = pos;
    this.objetivo = null;     // a quién persigue
    this.cuadro = CUADRO.moverA; // cuál de los 5 dibujos toca
    this.suelo = 0;   // altura lógica del suelo bajo sus pies
    this.vy = 0;
    // solo voladores (ver flotante.js)
    this.vueloY = null;          // altura sin el balanceo (null = todavía sin colocar)
    this.subir = null;           // altura del desnivel que está remontando
    this.dir = null;             // una de 8 direcciones
    this.pasosRectos = 0;
    this.relojPaso = 0;
    this.reaccion = 8;           // pasos antes de poder disparar al despertar
    this.devolver = false;       // le acaban de dar
    this.acaboDeAtacar = false;
    this.estado = 'dormido';
    this.temporizador = 0;
    this.recarga = 0;
    this.yaAtaco = false;
    this.ve = false;
    this.proximaVista = Math.random() * 0.2;
    this.anim = Math.random() * 10;
    this.destello = 0;
    this.lado = Math.random() < 0.5 ? 1 : -1; // hacia dónde esquiva (apostados)
    this.rafaga = null;      // { quedan, t }: tiros pendientes de una ráfaga
    this.colocado = false;   // la primera vez se pone a la altura de su plataforma
  }

  get vivo() { return this.estado !== 'muerto'; }

  /** Altura del centro del cuerpo (para apuntar). */
  get centroY() { return this.pos.y + (this.tipo.golpe[0] + this.tipo.golpe[1]) / 2; }

  /** ¿El punto p está dentro del cuerpo? (cilindro vertical) */
  contiene(p, margen = 0.08) {
    const t = this.tipo;
    return Math.hypot(p.x - this.pos.x, p.z - this.pos.z) < t.radio + margen
      && p.y >= this.pos.y + t.golpe[0] && p.y <= this.pos.y + t.golpe[1];
  }

  despertar(ctx) {
    if (this.estado !== 'dormido') return;
    this.estado = 'persiguiendo';
    this.recarga = 0.4 + Math.random() * 0.6;
    ctx.sonido(this, 'alerta');
  }

  distanciaA({ pos }) {
    return Math.hypot(pos.x - this.pos.x, pos.z - this.pos.z);
  }

  /** El más cercano; quien está a la vista pasa antes que quien no. */
  elegirObjetivo({ objetivos, nivel }) {
    this.objetivo = null;
    this.ve = false;
    let mejor = Infinity;
    for (const o of objetivos) {
      if (!o.vivo) continue;
      const d = this.distanciaA(o);
      const ve = d < 22 && nivel.lineaDeVision(this.pos.x, this.pos.z, o.pos.x, o.pos.z);
      const costo = d + (ve ? 0 : 1000);
      if (costo >= mejor) continue;
      mejor = costo;
      this.objetivo = o;
      this.ve = ve;
    }
  }

  /**
   * @param op.continuo  daño que llega cada frame (láser): no reinicia el
   *   destello ni tira el dado de dolor en cada llamada, si no el enemigo
   *   quedaría aturdido para siempre.
   * @param op.autor  quién lo hirió (cooperativo)
   */
  herir(danio, ctx, { continuo = false, autor = null } = {}) {
    if (!this.vivo) return;
    this.vida -= danio;
    if (!continuo || this.destello <= 0) this.destello = 0.1;
    this.despertar(ctx);
    this.reaccion = 0;
    if (this.vida <= 0) {
      this.estado = 'muerto';
      this.cuadro = CUADRO.muerto;
      ctx.sonido(this, 'muerte');
      ctx.alMorirEnemigo(this, autor);
      return;
    }
    // con daño continuo, la probabilidad se reparte en el tiempo (≈ una tirada por cada 10 de daño)
    const prob = continuo ? this.tipo.probDolor * Math.min(1, danio / 10) : this.tipo.probDolor;
    if (this.estado !== 'atacando' && this.estado !== 'dolor' && Math.random() < prob) {
      this.estado = 'dolor';
      this.temporizador = this.tipo.duracionDolor ?? 0.25;
      this.devolver = true;
      this.rafaga = null; // el dolor interrumpe la ráfaga
    }
  }

  actualizar(dt, ctx) {
    const { nivel } = ctx;
    const t = this.tipo;
    this.anim += dt;
    this.destello = Math.max(0, this.destello - dt);

    if (!this.vivo) {
      // el dron cae al suelo; el bruto ya está en él
      if (this.pos.y > this.suelo) {
        this.vy -= CONFIG.gravedad * dt;
        this.pos.y = Math.max(this.suelo, this.pos.y + this.vy * dt);
      }
      return;
    }

    this.proximaVista -= dt;
    if (this.proximaVista <= 0) {
      this.proximaVista = 0.15;
      this.elegirObjetivo(ctx);
    }
    if (!this.objetivo?.vivo) { // murió o se fue: hasta la próxima vista, nadie
      this.objetivo = null;
      this.ve = false;
    }
    const dist = this.objetivo ? this.distanciaA(this.objetivo) : Infinity;
    this.recarga -= dt;
    this.seguirRafaga(dt, ctx);

    switch (this.estado) {
      case 'dormido':
        if (this.ve && dist < 16) this.despertar(ctx);
        this.cuadro = t.vuela && Math.floor(this.anim * 6) % 2 ? CUADRO.moverB : CUADRO.moverA;
        break;

      case 'dolor':
        this.cuadro = CUADRO.dolor;
        this.temporizador -= dt;
        if (this.temporizador <= 0) this.estado = 'persiguiendo';
        break;

      case 'atacando':
        this.cuadro = CUADRO.ataque;
        this.temporizador -= dt;
        if (!this.yaAtaco && this.temporizador <= 0.2) {
          this.yaAtaco = true;
          this.ejecutarAtaque(ctx, dist);
        }
        if (this.temporizador <= 0) this.estado = 'persiguiendo';
        break;

      case 'persiguiendo':
        if (t.vuela) {
          perseguirFlotando(this, dt, ctx);
          this.cuadro = this.estado === 'atacando' ? CUADRO.ataque : Math.floor(this.anim * 6) % 2 ? CUADRO.moverB : CUADRO.moverA;
        } else if (this.puedeAtacar(dist)) {
          this.empezarAtaque();
          this.recarga = azarEntre(t.ataque.recarga);
        } else {
          this.moverse(dt, ctx, dist);
        }
        break;
    }

    this.fisicaVertical(dt, nivel);
  }

  empezarAtaque() {
    const a = this.tipo.ataque;
    this.estado = 'atacando';
    // la ráfaga necesita más tiempo en la pose de ataque
    this.temporizador = a.preparacion + 0.2 + (a.disparos ?? 1) * (a.intervalo ?? 0);
    this.yaAtaco = false;
  }

  puedeAtacar(dist) {
    const a = this.tipo.ataque;
    if (this.recarga > 0 || !this.ve || dist > a.alcance) return false;
    if (a.tipo === 'cuerpo') return Math.abs(this.objetivo.suelo - this.suelo) < 0.6;
    return true;
  }

  ejecutarAtaque(ctx, dist) {
    const { objetivo } = this;
    const a = this.tipo.ataque;
    if (!objetivo) return;
    // el volador muerde en vez de disparar si lo tienes encima (y a su altura)
    const m = this.tipo.mordida;
    if (m && dist < m.alcance && Math.abs(objetivo.pies + 0.45 - this.pos.y) < 0.8) {
      ctx.sonido(this, 'garra');
      objetivo.herir(m.danio, ctx);
      return;
    }
    if (a.tipo === 'cuerpo') {
      ctx.sonido(this, 'garra');
      if (dist < a.alcance + 0.35 && Math.abs(objetivo.suelo - this.suelo) < 0.6) objetivo.herir(a.danio, ctx);
      return;
    }
    if (a.tipo === 'rafaga') {
      this.rafaga = { quedan: a.disparos, t: 0 }; // los tiros salen en seguirRafaga()
      return;
    }
    // el cohete apunta a los pies: aunque falle por poco, la explosión alcanza;
    // el disparo, hacia el pecho. Los dos con algo de imprecisión
    if (a.tipo === 'cohete') this.dispararA(ctx, 0.25, 0.3);
    else this.dispararA(ctx, 0.45, this.tipo.vuela ? 0 : 0.4);
  }

  /** Lanza un proyectil hacia su objetivo (a `alturaObjetivo` sobre sus pies). */
  dispararA(ctx, alturaObjetivo, imprecision) {
    const { objetivo: o, pos, tipo } = this;
    const { sonido, opciones } = proyectilDe(tipo);
    const desde = { x: pos.x, y: pos.y + (tipo.alturaArma ?? this.centroY - pos.y), z: pos.z };
    const dx = o.pos.x + (Math.random() - 0.5) * imprecision - desde.x;
    const dy = o.pies + alturaObjetivo + (Math.random() - 0.5) * imprecision * 0.5 - desde.y;
    const dz = o.pos.z + (Math.random() - 0.5) * imprecision - desde.z;
    const l = Math.hypot(dx, dy, dz) || 1;
    const direccion = { x: dx / l, y: dy / l, z: dz / l };
    for (const eje of ['x', 'y', 'z']) desde[eje] += direccion[eje] * (tipo.radio + 0.1); // que no nazca dentro de él
    ctx.lanzar(this, { desde, direccion, ...opciones });
    ctx.sonido(this, sonido);
  }

  /** Dispara los tiros pendientes de una ráfaga, separados por `intervalo`. */
  seguirRafaga(dt, ctx) {
    if (!this.rafaga) return;
    if (!this.objetivo) {
      this.rafaga = null;
      return;
    }
    this.rafaga.t -= dt;
    if (this.rafaga.t > 0) return;
    const a = this.tipo.ataque;
    this.dispararA(ctx, 0.45, a.dispersion);
    this.rafaga.quedan--;
    this.rafaga.t = a.intervalo;
    if (this.rafaga.quedan <= 0) this.rafaga = null;
  }

  moverse(dt, ctx, dist) {
    const { nivel } = ctx, { objetivo } = this;
    const t = this.tipo;
    if (!objetivo) return;
    if (t.apostado) return this.moverApostado(dt, ctx);
    // en línea recta solo si no hay una tarima en medio
    const recta = this.ve && Math.abs(objetivo.suelo - this.suelo) < 0.3
      && nivel.recorrer(this.pos.x, this.pos.z, objetivo.pos.x, objetivo.pos.z, this.suelo);
    const directo = recta && !recta.cae;

    // ¿hacia dónde? directo si lo ve, si no siguiendo el campo de flujo
    let ox, oz, tirarse = false;
    if (directo) {
      ox = objetivo.pos.x;
      oz = objetivo.pos.z;
    } else {
      const sig = ctx.flujoDe(objetivo).siguiente(this.pos.x, this.pos.z, false, this.suelo);
      if (!sig) return;
      ox = sig.x;
      oz = sig.z;
      tirarse = !!sig.cae;
    }
    let dx = ox - this.pos.x, dz = oz - this.pos.z;
    const l = Math.hypot(dx, dz) || 1;
    dx /= l;
    dz /= l;

    // no pegarse al jugador
    if (dist < t.radio + CONFIG.jugador.radio + 0.1 && this.ve) return;

    const { x: ax, z: az } = this.pos;
    const paso = t.velocidad * dt;
    if (tirarse) nivel.mover(this.pos, dx * paso, dz * paso, t.radio, this.suelo);
    else nivel.moverSinCaer(this.pos, dx * paso, dz * paso, t.radio, this.suelo);
    const movido = Math.hypot(this.pos.x - ax, this.pos.z - az);
    if (movido < paso * 0.2) this.lado *= -1; // atascado: cambia de lado

    this.cuadro = Math.floor(this.anim * 5) % 2 ? CUADRO.moverB : CUADRO.moverA;
  }

  /**
   * Enemigo apostado (legionario, trasgo): no persigue. Si te ve, se mueve de
   * lado para esquivar, pero nunca baja de su plataforma.
   */
  moverApostado(dt, ctx) {
    const { nivel } = ctx, { objetivo } = this;
    const t = this.tipo;
    if (!this.ve) {
      this.cuadro = CUADRO.moverA;
      return;
    }
    let dx = objetivo.pos.x - this.pos.x, dz = objetivo.pos.z - this.pos.z;
    const l = Math.hypot(dx, dz) || 1;
    [dx, dz] = [(-dz / l) * this.lado, (dx / l) * this.lado]; // perpendicular: de lado
    const paso = t.velocidad * 0.5 * dt;
    const { x: ax, z: az } = this.pos;
    nivel.mover(this.pos, dx * paso, dz * paso, t.radio, this.suelo);
    // ¿quedaría alguna esquina sobre un desnivel hacia abajo? entonces no se mueve
    const r = t.radio;
    const borde = [[-r, -r], [r, -r], [-r, r], [r, r]].some(([ox, oz]) =>
      nivel.altura(this.pos.x + ox, this.pos.z + oz, this.suelo) < this.suelo - 0.05);
    if (borde || Math.hypot(this.pos.x - ax, this.pos.z - az) < paso * 0.2) {
      Object.assign(this.pos, { x: ax, z: az });
      this.lado *= -1;
    }
    this.cuadro = Math.floor(this.anim * 4) % 2 ? CUADRO.moverB : CUADRO.moverA;
  }

  fisicaVertical(dt, nivel) {
    const t = this.tipo;
    if (!this.colocado) {
      // nace a la altura de lo que tenga debajo (plataforma, escalera...)
      this.colocado = true;
      if (!t.vuela) this.suelo = this.pos.y = nivel.altura(this.pos.x, this.pos.z, 99);
    }
    if (t.vuela) return flotar(this, dt, nivel);
    this.suelo = nivel.altura(this.pos.x, this.pos.z, this.suelo);
    if (this.pos.y > this.suelo) {
      this.vy -= CONFIG.gravedad * dt;
      this.pos.y = Math.max(this.suelo, this.pos.y + this.vy * dt);
    } else {
      this.vy = 0;
      this.pos.y += (this.suelo - this.pos.y) * Math.min(1, dt * 14);
    }
  }
}

// los empujones tampoco tiran a nadie por un borde
function apartar(nivel, { pos, tipo, suelo }, dx, dz) {
  if (tipo.vuela) nivel.mover(pos, dx, dz, tipo.radio, suelo, true);
  else nivel.moverSinCaer(pos, dx, dz, tipo.radio, suelo);
}

/** Empuja a los enemigos para que no se amontonen en el mismo punto. */
export function separarEnemigos(enemigos, nivel) {
  for (let i = 0; i < enemigos.length; i++) {
    const a = enemigos[i];
    if (!a.vivo) continue;
    for (let j = i + 1; j < enemigos.length; j++) {
      const b = enemigos[j];
      if (!b.vivo) continue;
      const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
      const d = Math.hypot(dx, dz);
      const min = a.tipo.radio + b.tipo.radio;
      if (d >= min || d === 0) continue;
      const empuje = (min - d) / 2 / d;
      apartar(nivel, a, -dx * empuje, -dz * empuje);
      apartar(nivel, b, dx * empuje, dz * empuje);
    }
  }
}
