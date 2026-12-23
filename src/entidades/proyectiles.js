// Proyectiles (plasma del jugador y de los enemigos, cohetes) y sus impactos.
import * as THREE from 'three/webgpu';
import { atenuar } from '../nucleo/audio.js';
import { Billboard } from './sprite.js';

const VIDA_MAX = 3;      // segundos antes de desaparecer
const SUBPASO = 0.15;    // evita que atraviesen paredes a alta velocidad
const DURACION_IMPACTO = 0.18;

function materialBrillo(textura) {
  return new THREE.MeshBasicMaterial({
    map: textura,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
}

// tamaño del sprite de cada tipo de proyectil
const TAMANO = { jugador: 0.28, enemigo: 0.4, cohete: 0.34, bala: 0.16 };

export class Proyectiles {
  constructor(escena, assets) {
    this.escena = escena;
    this.activos = [];
    this.impactos = [];
    this.material = {
      jugador: materialBrillo(assets.sprites.plasmaAzul),
      enemigo: materialBrillo(assets.sprites.plasmaRojo),
      cohete: materialBrillo(assets.sprites.cohete),
      chispa: materialBrillo(assets.sprites.chispa),
      laser: materialBrillo(assets.sprites.plasmaRojo),
      bala: materialBrillo(assets.sprites.chispa),
    };
    this.material.laser.color.set(0xff70c0);
  }

  /**
   * @param op.tipo       'plasma' (por defecto), 'cohete' o 'bala' (rifle del legionario)
   * @param op.ajeno      lo disparó otro jugador: solo se ve, el daño lo cuenta quien disparó
   * @param op.explosion  { radio, danio, autodanio, soloJugador? }: al chocar crea una explosión
   */
  disparar({ desde, direccion, velocidad, danio, delJugador, tipo = 'plasma', explosion = null, ajeno = false }) {
    const clave = tipo === 'cohete' || tipo === 'bala' ? tipo : delJugador ? 'jugador' : 'enemigo';
    const tam = TAMANO[clave];
    const sprite = new Billboard(null, { ancho: tam, alto: tam, centrado: true, material: this.material[clave] });
    sprite.mesh.position.copy(desde);
    this.escena.add(sprite.mesh);
    this.activos.push({
      sprite,
      pos: sprite.mesh.position,
      vel: new THREE.Vector3().copy(direccion).multiplyScalar(velocidad),
      danio,
      delJugador,
      tipo,
      explosion,
      ajeno,
      edad: 0,
      humo: 0,
    });
  }

  actualizar(dt, ctx) {
    const { nivel, enemigos, jugador, camara } = ctx;

    this.activos = this.activos.filter((p) => {
      p.edad += dt;
      const total = p.vel.length() * dt;
      const pasos = Math.max(1, Math.ceil(total / SUBPASO));
      for (let i = 0; i < pasos; i++) {
        p.pos.addScaledVector(p.vel, dt / pasos);
        const { x, y, z } = p.pos;

        // paredes, piso/escaleras/puentes y techo
        if (nivel.esSolido(x, z) || y < nivel.altura(x, z, y) || y > nivel.tope(x, z)) {
          return this.terminar(p, ctx);
        }

        if (p.ajeno) {
          // en cooperativo atraviesa a los compañeros, incluido tú
          if ((!ctx.companeros.length && jugador.contiene(p.pos))
            || ctx.enemigos.some((e) => e.vivo && e.id !== p.ajeno && e.contiene(p.pos))) return this.terminar(p, ctx);
        } else if (p.delJugador) {
          const victima = enemigos.find((e) => e.vivo && e.contiene(p.pos));
          if (victima) {
            // el cohete no hiere al tocar: todo el daño lo hace su explosión
            if (!p.explosion) victima.herir(p.danio, ctx);
            return this.terminar(p, ctx);
          }
        } else if (jugador.contiene(p.pos)) {
          if (!p.explosion) jugador.herir(p.danio, ctx);
          return this.terminar(p, ctx);
        } else if (ctx.companeros.some((c) => c.vivo && c.contiene(p.pos))) {
          return this.terminar(p, ctx); // su propio juego le cuenta el daño
        }
      }
      if (p.edad > VIDA_MAX) return this.terminar(p, ctx, false);

      // estela de chispas del cohete
      if (p.tipo === 'cohete') {
        p.humo -= dt;
        if (p.humo <= 0) {
          p.humo = 0.03;
          this.chispa(p.pos.clone().addScaledVector(p.vel, -0.02), 0.2);
        }
      }
      p.sprite.mesh.quaternion.copy(camara.quaternion);
      return true;
    });

    // destellos de impacto: crecen y se encogen
    this.impactos = this.impactos.filter((imp) => {
      imp.edad += dt;
      const t = imp.edad / imp.duracion;
      if (t >= 1) {
        imp.sprite.destruir();
        return false;
      }
      imp.sprite.mesh.scale.setScalar(1 + Math.sin(t * Math.PI) * 1.5);
      imp.sprite.mesh.quaternion.copy(camara.quaternion);
      return true;
    });
  }

  /** Quita todos de golpe (al cambiar de nivel). */
  vaciar() {
    for (const p of [...this.activos, ...this.impactos]) p.sprite.destruir();
    this.activos = [];
    this.impactos = [];
  }

  /** Destello breve en `pos` (impactos de perdigones, del láser, estela del cohete). */
  chispa(pos, tam = 0.15, material = 'chispa') {
    const sprite = new Billboard(null, { ancho: tam, alto: tam, centrado: true, material: this.material[material] });
    sprite.mesh.position.copy(pos);
    this.escena.add(sprite.mesh);
    this.impactos.push({ sprite, edad: 0, duracion: 0.12 });
  }

  /**
   * Devuelve al remitente el plasma enemigo que esté en un cono frente a `origen`
   * (lo usa la espada). Devuelve cuántos desvió.
   */
  desviarEnCono(origen, adelante, alcance, cosLimite) {
    let n = 0;
    for (const p of this.activos) {
      if (p.delJugador || p.ajeno) continue;
      const vx = p.pos.x - origen.x, vz = p.pos.z - origen.z;
      const d = Math.hypot(vx, vz);
      if (d > alcance || (d > 0.1 && (adelante.x * vx + adelante.z * vz) / d < cosLimite)) continue;
      p.vel.multiplyScalar(-1.5);
      p.delJugador = true;
      if (p.explosion) p.explosion = { ...p.explosion, soloJugador: false };
      p.edad = 0;
      if (p.tipo === 'plasma') p.sprite.mesh.material = this.material.jugador;
      n++;
    }
    return n;
  }

  /** Quita el proyectil (y opcionalmente deja un destello). Devuelve false para filter(). */
  terminar(p, ctx, conImpacto = true) {
    p.sprite.destruir();
    // retrocede un poco para que el impacto no quede dentro de la pared
    const pos = p.pos.clone().addScaledVector(p.vel, -0.02);
    if (p.explosion) {
      ctx.explosiones.crear(pos, p.explosion, ctx, { soloVer: !!p.ajeno });
      return false;
    }
    if (conImpacto) {
      const sprite = new Billboard(null, { ancho: 0.3, alto: 0.3, centrado: true, material: p.sprite.mesh.material });
      sprite.mesh.position.copy(pos);
      this.escena.add(sprite.mesh);
      this.impactos.push({ sprite, edad: 0, duracion: DURACION_IMPACTO });
      ctx.sfx.impacto(atenuar(Math.hypot(pos.x - ctx.jugador.pos.x, pos.z - ctx.jugador.pos.z), 15));
    }
    return false;
  }
}
