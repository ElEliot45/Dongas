// Proyectiles de plasma (del jugador y de los enemigos) y sus impactos.
import * as THREE from 'three/webgpu';
import { CONFIG } from '../config.js';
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

export class Proyectiles {
  constructor(escena, assets) {
    this.escena = escena;
    this.activos = [];
    this.impactos = [];
    this.material = {
      jugador: materialBrillo(assets.sprites.plasmaAzul),
      enemigo: materialBrillo(assets.sprites.plasmaRojo),
    };
  }

  disparar({ desde, direccion, velocidad, danio, delJugador }) {
    const material = delJugador ? this.material.jugador : this.material.enemigo;
    const tam = delJugador ? 0.28 : 0.4;
    const sprite = new Billboard(null, { ancho: tam, alto: tam, centrado: true, material });
    sprite.mesh.position.copy(desde);
    this.escena.add(sprite.mesh);
    this.activos.push({
      sprite,
      pos: sprite.mesh.position,
      vel: direccion.clone().multiplyScalar(velocidad),
      danio,
      delJugador,
      edad: 0,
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
        if (nivel.esSolido(x, z) || y < nivel.altura(x, z, y) || y > CONFIG.alturaPared) {
          return this.terminar(p, ctx);
        }

        if (p.delJugador) {
          const victima = enemigos.find((e) => e.vivo && e.contiene(p.pos));
          if (victima) {
            victima.herir(p.danio, ctx);
            return this.terminar(p, ctx);
          }
        } else if (jugador.contiene(p.pos)) {
          jugador.herir(p.danio, ctx);
          return this.terminar(p, ctx);
        }
      }
      if (p.edad > VIDA_MAX) return this.terminar(p, ctx, false);
      p.sprite.mesh.quaternion.copy(camara.quaternion);
      return true;
    });

    // destellos de impacto: crecen y se encogen
    this.impactos = this.impactos.filter((imp) => {
      imp.edad += dt;
      const t = imp.edad / DURACION_IMPACTO;
      if (t >= 1) {
        imp.sprite.destruir();
        return false;
      }
      imp.sprite.mesh.scale.setScalar(1 + Math.sin(t * Math.PI) * 1.5);
      imp.sprite.mesh.quaternion.copy(camara.quaternion);
      return true;
    });
  }

  /** Quita el proyectil (y opcionalmente deja un destello). Devuelve false para filter(). */
  terminar(p, ctx, conImpacto = true) {
    p.sprite.destruir();
    if (conImpacto) {
      // retrocede un poco para que el destello no quede dentro de la pared
      const pos = p.pos.clone().addScaledVector(p.vel, -0.02);
      const sprite = new Billboard(null, { ancho: 0.3, alto: 0.3, centrado: true, material: p.sprite.material });
      sprite.mesh.position.copy(pos);
      this.escena.add(sprite.mesh);
      this.impactos.push({ sprite, edad: 0 });
      ctx.sfx.impacto(atenuar(Math.hypot(pos.x - ctx.jugador.pos.x, pos.z - ctx.jugador.pos.z), 15));
    }
    return false;
  }
}
