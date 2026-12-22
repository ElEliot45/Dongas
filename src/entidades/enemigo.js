// IA de enemigo con una máquina de estados simple:
//   dormido → persiguiendo ⇄ atacando
//                 ↑   ↓
//                 dolor        → muerto
import * as THREE from 'three/webgpu';
import { CONFIG } from '../config.js';
import { atenuar } from '../nucleo/audio.js';
import { Billboard } from './sprite.js';
import { TIPOS } from './tiposEnemigo.js';

const CUADRO = { moverA: 0, moverB: 1, ataque: 2, dolor: 3, muerto: 4 };
const azarEntre = ([a, b]) => a + Math.random() * (b - a);

export class Enemigo {
  constructor(tipo, x, z, assets, escena) {
    this.id = tipo;
    this.tipo = TIPOS[tipo];
    this.vida = this.tipo.vida;
    this.pos = new THREE.Vector3(x, 0, z);
    this.suelo = 0;   // altura lógica del suelo bajo sus pies
    this.vy = 0;
    this.estado = 'dormido';
    this.temporizador = 0;
    this.recarga = 0;
    this.yaAtaco = false;
    this.ve = false;
    this.proximaVista = Math.random() * 0.2;
    this.anim = Math.random() * 10;
    this.destello = 0;
    this.lado = Math.random() < 0.5 ? 1 : -1; // hacia dónde esquiva (centinela)

    const t = this.tipo;
    this.sprite = new Billboard(assets.sprites[t.textura], { cuadros: 5, ancho: t.tamano, alto: t.tamano });
    escena.add(this.sprite.mesh);
    if (!t.vuela) this.suelo = this.pos.y = 0;
    this.sincronizar();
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
    ctx.sfx.alerta(this.id, atenuar(this.distanciaA(ctx.jugador)));
  }

  distanciaA(jugador) {
    return Math.hypot(jugador.pos.x - this.pos.x, jugador.pos.z - this.pos.z);
  }

  herir(danio, ctx) {
    if (!this.vivo) return;
    this.vida -= danio;
    this.destello = 0.1;
    this.despertar(ctx);
    if (this.vida <= 0) {
      this.estado = 'muerto';
      this.sprite.cuadro(CUADRO.muerto);
      this.sprite.material.color.setRGB(1, 1, 1);
      ctx.sfx.muerte(this.id, atenuar(this.distanciaA(ctx.jugador)));
      ctx.alMorirEnemigo(this);
      return;
    }
    if (this.estado !== 'atacando' && Math.random() < this.tipo.probDolor) {
      this.estado = 'dolor';
      this.temporizador = 0.25;
    }
  }

  actualizar(dt, ctx) {
    const { jugador, nivel } = ctx;
    const t = this.tipo;
    this.anim += dt;

    // destello rojo al recibir daño
    this.destello = Math.max(0, this.destello - dt);
    this.sprite.material.color.setRGB(1, this.destello > 0 ? 0.35 : 1, this.destello > 0 ? 0.35 : 1);

    if (!this.vivo) {
      // el dron cae al suelo; el bruto ya está en él
      if (this.pos.y > this.suelo) this.pos.y = Math.max(this.suelo, this.pos.y - dt * 3);
      this.sincronizar();
      return;
    }

    const dist = this.distanciaA(jugador);
    this.proximaVista -= dt;
    if (this.proximaVista <= 0) {
      this.proximaVista = 0.15;
      this.ve = dist < 22 && nivel.lineaDeVision(this.pos.x, this.pos.z, jugador.pos.x, jugador.pos.z);
    }
    this.recarga -= dt;

    switch (this.estado) {
      case 'dormido':
        if (this.ve && dist < 16) this.despertar(ctx);
        this.sprite.cuadro(t.vuela && Math.floor(this.anim * 6) % 2 ? CUADRO.moverB : CUADRO.moverA);
        break;

      case 'dolor':
        this.sprite.cuadro(CUADRO.dolor);
        this.temporizador -= dt;
        if (this.temporizador <= 0) this.estado = 'persiguiendo';
        break;

      case 'atacando':
        this.sprite.cuadro(CUADRO.ataque);
        this.temporizador -= dt;
        if (!this.yaAtaco && this.temporizador <= 0.2) {
          this.yaAtaco = true;
          this.ejecutarAtaque(ctx, dist);
        }
        if (this.temporizador <= 0) this.estado = 'persiguiendo';
        break;

      case 'persiguiendo':
        if (this.puedeAtacar(jugador, dist)) {
          this.estado = 'atacando';
          this.temporizador = t.ataque.preparacion + 0.2;
          this.yaAtaco = false;
          this.recarga = azarEntre(t.ataque.recarga);
        } else {
          this.moverse(dt, ctx, dist);
        }
        break;
    }

    this.fisicaVertical(dt, nivel);
    this.sincronizar();
  }

  puedeAtacar(jugador, dist) {
    const a = this.tipo.ataque;
    if (this.recarga > 0 || !this.ve || dist > a.alcance) return false;
    if (a.tipo === 'cuerpo') return Math.abs(jugador.suelo - this.suelo) < 0.6;
    return true;
  }

  ejecutarAtaque(ctx, dist) {
    const { jugador } = ctx;
    const a = this.tipo.ataque;
    if (a.tipo === 'cuerpo') {
      ctx.sfx.garra(atenuar(dist));
      if (dist < a.alcance + 0.35 && Math.abs(jugador.suelo - this.suelo) < 0.6) jugador.herir(a.danio, ctx);
      return;
    }
    // disparo: hacia el pecho del jugador, con algo de imprecisión
    const desde = new THREE.Vector3(this.pos.x, this.centroY, this.pos.z);
    const hacia = new THREE.Vector3(
      jugador.pos.x + (Math.random() - 0.5) * 0.4,
      jugador.pies + 0.45,
      jugador.pos.z + (Math.random() - 0.5) * 0.4,
    );
    ctx.proyectiles.disparar({
      desde,
      direccion: hacia.sub(desde).normalize(),
      velocidad: a.velocidadProyectil,
      danio: a.danio,
      delJugador: false,
    });
    ctx.sfx.disparoEnemigo(atenuar(dist));
  }

  moverse(dt, ctx, dist) {
    const { jugador, nivel, flujo } = ctx;
    const t = this.tipo;
    const mismaAltura = t.vuela || Math.abs(jugador.suelo - this.suelo) < 0.3;

    // ¿hacia dónde? directo si lo ve, si no siguiendo el campo de flujo
    let ox, oz;
    if (this.ve && mismaAltura) {
      ox = jugador.pos.x;
      oz = jugador.pos.z;
    } else {
      const sig = flujo.siguiente(this.pos.x, this.pos.z);
      if (!sig) return;
      ox = sig.x;
      oz = sig.z;
    }
    let dx = ox - this.pos.x, dz = oz - this.pos.z;
    const l = Math.hypot(dx, dz) || 1;
    dx /= l;
    dz /= l;

    // el centinela mantiene la distancia y se mueve de lado
    if (t.distanciaPreferida && this.ve) {
      if (dist < t.distanciaPreferida - 1.5) {
        dx = -dx;
        dz = -dz;
      } else if (dist < t.distanciaPreferida + 1) {
        [dx, dz] = [-dz * this.lado * 0.6, dx * this.lado * 0.6];
      }
    }

    // no pegarse al jugador
    if (dist < t.radio + CONFIG.jugador.radio + 0.1 && this.ve) return;

    const antes = this.pos.clone();
    const paso = t.velocidad * dt;
    nivel.mover(this.pos, dx * paso, dz * paso, t.radio, this.suelo, t.vuela);
    const movido = this.pos.distanceTo(antes);
    if (movido < paso * 0.2) this.lado *= -1; // atascado: cambia de lado

    if (!t.vuela) this.sprite.cuadro(Math.floor(this.anim * 5) % 2 ? CUADRO.moverB : CUADRO.moverA);
    else this.sprite.cuadro(Math.floor(this.anim * 6) % 2 ? CUADRO.moverB : CUADRO.moverA);
  }

  fisicaVertical(dt, nivel) {
    const t = this.tipo;
    if (t.vuela) {
      this.suelo = nivel.altura(this.pos.x, this.pos.z, 99);
      this.pos.y = Math.max(this.suelo, 0) + t.alturaVuelo + Math.sin(this.anim * 2.5) * 0.06;
      return;
    }
    this.suelo = nivel.altura(this.pos.x, this.pos.z, this.suelo);
    if (this.pos.y > this.suelo) {
      this.vy -= CONFIG.gravedad * dt;
      this.pos.y = Math.max(this.suelo, this.pos.y + this.vy * dt);
    } else {
      this.vy = 0;
      this.pos.y += (this.suelo - this.pos.y) * Math.min(1, dt * 14);
    }
  }

  sincronizar() {
    this.sprite.mesh.position.copy(this.pos);
  }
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
      nivel.mover(a.pos, -dx * empuje, -dz * empuje, a.tipo.radio, a.suelo, a.tipo.vuela);
      nivel.mover(b.pos, dx * empuje, dz * empuje, b.tipo.radio, b.suelo, b.tipo.vuela);
    }
  }
}
