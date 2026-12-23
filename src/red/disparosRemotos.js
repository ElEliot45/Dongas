// Los disparos de los demás, solo para verlos y oírlos: el daño lo cuenta quien dispara.
import * as THREE from 'three/webgpu';
import { ARMAS } from '../armas/definiciones.js';
import { Haz, texturaRayo } from '../armas/haz.js';
import { lanzarRayo, lanzarRayoPerforante } from '../armas/rayo.js';
import { CONFIG } from '../config.js';
import { aDistancia, atenuar } from '../nucleo/audio.js';

const PERDIGONES = 8;
const ARRIBA = new THREE.Vector3(0, 1, 0);

/** Dirección de la mirada a partir de giro (a) e inclinación (p). */
const mirada = (a, p) => new THREE.Vector3(-Math.sin(a) * Math.cos(p), Math.sin(p), -Math.cos(a) * Math.cos(p));

export class DisparosRemotos {
  constructor(escena, camara, assets) {
    Object.assign(this, { escena, camara, assets });
    this.haces = new Map(); // `${id} ${tipo}` → Haz
    this.texturas = {};
  }

  /** Mensaje 'disparo' del jugador remoto `r`. */
  recibir(r, { arma, o, d, e, activo }, ctx) {
    if (arma === 'laser' && activo !== undefined) {
      r.laser = activo;
      return;
    }
    r.disparando = 0.14;
    const def = ARMAS[arma], origen = new THREE.Vector3(...o), dir = new THREE.Vector3(...d).normalize();
    this[arma]?.(r, { def, origen, dir, especial: !!e, ctx, boca: this.boca(r) });
  }

  /** Boca de su arma, donde se le ve ahora mismo. */
  boca(r) {
    return mirada(r.a, 0).multiplyScalar(0.24).add(r.pos).setY(r.pos.y + 0.42);
  }

  /** Con qué choca su disparo: todos menos él, y tú también cuentas (salvo en cooperativo). */
  contra(r, ctx) {
    if (ctx.companeros.length) return ctx;
    const { jugador } = ctx;
    const yo = {
      vivo: jugador.vivo, pos: { x: jugador.pos.x, y: jugador.pies, z: jugador.pos.z },
      tipo: { radio: CONFIG.jugador.radio, golpe: [0, CONFIG.jugador.alturaCuerpo] },
    };
    return { nivel: ctx.nivel, enemigos: [...ctx.enemigos.filter((x) => x !== r), yo] };
  }

  sonar(r, ctx, fn) {
    aDistancia(0.8 * atenuar(r.distanciaA(ctx.jugador), 30), fn);
  }

  blaster(r, { def, origen, dir, especial, ctx, boca }) {
    if (especial) {
      r.rayo = { queda: def.especial.duracion, desde: boca, hasta: lanzarRayoPerforante(this.contra(r, ctx), origen, dir, def.especial.alcance, def.especial.radio).punto };
      return this.sonar(r, ctx, () => ctx.sfx.rayoGrande());
    }
    this.proyectil(r, { origen, dir, ctx, boca, velocidad: def.velocidad });
    this.sonar(r, ctx, () => ctx.sfx.disparo());
  }

  /** Sale de la boca que se ve, hacia el mismo punto al que apuntó. */
  proyectil(r, { origen, dir, ctx, boca, ...op }) {
    const { punto } = lanzarRayo(this.contra(r, ctx), origen, dir, 40);
    const direccion = punto.sub(boca);
    // pegado a una pared la boca puede quedar más allá del impacto: usa la dirección original
    ctx.proyectiles.disparar({
      desde: boca, direccion: direccion.dot(dir) > 0.3 ? direccion.normalize() : dir, danio: 0, delJugador: true, ajeno: r.id, ...op,
    });
  }

  lanzacohetes(r, { def, origen, dir, especial, ctx, boca }) {
    const derecha = new THREE.Vector3().crossVectors(dir, ARRIBA).normalize(), n = especial ? def.especial.cohetes : 1;
    const cohete = { velocidad: def.velocidad, tipo: 'cohete', explosion: { radio: def.radioExplosion, danio: 0 } };
    for (let i = 0; i < n; i++) {
      const giro = (i / n) * Math.PI * 2, abre = especial ? Math.tan(def.especial.apertura) : 0;
      const hacia = dir.clone().addScaledVector(derecha, Math.cos(giro) * abre).addScaledVector(ARRIBA, Math.sin(giro) * abre).normalize();
      const desde = especial ? boca.clone().addScaledVector(derecha, Math.cos(giro) * 0.1).addScaledVector(ARRIBA, Math.sin(giro) * 0.1) : boca;
      this.proyectil(r, { origen, dir: hacia, ctx, boca: desde, ...cohete });
    }
    this.sonar(r, ctx, () => (especial ? ctx.sfx.salvaCohetes() : ctx.sfx.cohete()));
  }

  escopeta(r, { def, origen, dir, especial, ctx }) {
    const contra = this.contra(r, ctx);
    if (especial) {
      const { t } = lanzarRayo(contra, origen, dir, def.especial.distancia);
      ctx.explosiones.animar(def.especial.radioExplosion * 0.8, ctx.explosiones.material)
        .position.copy(origen).addScaledVector(dir, Math.max(0, t - 0.15));
      return this.sonar(r, ctx, () => ctx.sfx.explosionGrande());
    }
    for (let i = 0; i < PERDIGONES; i++) {
      const azar = () => (Math.random() - 0.5) * 2 * Math.tan(def.apertura) * 0.8;
      const hacia = new THREE.Vector3(dir.x + azar(), dir.y + azar() * 0.7, dir.z + azar()).normalize();
      ctx.proyectiles.chispa(lanzarRayo(contra, origen, hacia, def.alcance).punto.addScaledVector(hacia, -0.05), 0.15);
    }
    this.sonar(r, ctx, () => ctx.sfx.escopeta());
  }

  laser(r, { def, ctx }) { // el normal llega como activo: true / false
    r.gigante = def.especial.duracion;
    this.sonar(r, ctx, () => ctx.sfx.rayoGrande());
  }

  espada(r, { especial, ctx }) {
    this.sonar(r, ctx, () => (especial ? ctx.sfx.embestida() : ctx.sfx.espada()));
  }

  haz(r, tipo) {
    const clave = `${r.id} ${tipo}`;
    if (!this.haces.has(clave)) {
      // cada haz desplaza su textura, así que lleva la suya
      const haz = {
        laser: () => new Haz(this.assets.sprites.rayoLaser.clone(), { ancho: 0.07 }),
        gigante: () => new Haz(texturaRayo(0xff2070), { ancho: 1, punta: 0.15, repeticion: 0.5, volumen: 0xff2070 }),
        rayo: () => new Haz(texturaRayo(0x2090ff), { ancho: 0.6, punta: 0.2, repeticion: 0.5, volumen: 0x2090ff }),
      }[tipo]();
      this.escena.add(haz.objeto);
      this.haces.set(clave, haz);
    }
    return this.haces.get(clave);
  }

  /** Rayos que duran varios cuadros: siguen la mirada de quien dispara. */
  actualizar(dt, remotos, ctx) {
    for (const haz of this.haces.values()) haz.visible = false;
    for (const r of remotos) {
      if (!r.vivo) continue;
      const def = ARMAS.laser;
      if (r.rayo) {
        const { rayo } = r, total = ARMAS.blaster.especial.duracion;
        this.pintar(r, 'rayo', rayo.desde, rayo.hasta, rayo.queda / total, (total - rayo.queda) * 5);
        rayo.queda -= dt;
        if (rayo.queda <= 0) r.rayo = null;
      }
      if (!r.laser && !(r.gigante > 0)) continue;
      r.disparando = 0.1;
      r.zumbido = (r.zumbido ?? 0) - dt;
      const origen = new THREE.Vector3(r.pos.x, r.pos.y + CONFIG.jugador.alturaOjos, r.pos.z), dir = mirada(r.a, r.p);
      const suena = r.zumbido <= 0;
      if (suena) r.zumbido = 0.11;
      if (r.gigante > 0) {
        const e = def.especial, { punto } = lanzarRayoPerforante(this.contra(r, ctx), origen, dir, e.alcance, e.radio);
        this.pintar(r, 'gigante', this.boca(r), punto, Math.min(1, r.gigante / 0.15) * (0.9 + Math.random() * 0.2), (e.duracion - r.gigante) * 5);
        r.gigante -= dt;
        if (suena) this.sonar(r, ctx, () => ctx.sfx.rayoGigante());
      } else {
        const { punto } = lanzarRayo(this.contra(r, ctx), origen, dir, def.alcance);
        this.pintar(r, 'laser', this.boca(r), punto, 1, performance.now() * 0.006);
        if (suena) {
          this.sonar(r, ctx, () => ctx.sfx.laser());
          ctx.proyectiles.chispa(punto.addScaledVector(dir, -0.05), 0.18, 'laser');
        }
      }
    }
  }

  pintar(r, tipo, desde, hasta, grosor, flujo) {
    const haz = this.haz(r, tipo);
    haz.visible = true;
    haz.colocar(this.camara, desde, hasta, grosor);
    haz.fluir(flujo);
  }

  /** Quita los rayos de quien se fue. */
  quitar(id) {
    for (const [clave, haz] of this.haces) {
      if (!clave.startsWith(`${id} `)) continue;
      haz.objeto.removeFromParent();
      this.haces.delete(clave);
    }
  }
}
