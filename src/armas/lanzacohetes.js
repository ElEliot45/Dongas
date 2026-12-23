// Lanzacohetes: un proyectil lento que explota y daña en un área.
// El daño lo hace la explosión (entidades/explosiones.js), no el impacto.
// Especial: dispara los 4 cañones a la vez.
import * as THREE from 'three/webgpu';
import { Arma } from './arma.js';

const derecha = new THREE.Vector3();
const arriba = new THREE.Vector3();

export class Lanzacohetes extends Arma {
  disparar(ctx) {
    const d = this.def;
    const origen = this.camara.position.clone();
    origen.y -= 0.1;
    const dir = this.direccionApuntada(ctx, origen);
    origen.addScaledVector(dir, 0.35);

    ctx.proyectiles.disparar({
      desde: origen,
      direccion: dir,
      velocidad: d.velocidad,
      danio: d.danio,
      delJugador: true,
      tipo: 'cohete',
      explosion: { radio: d.radioExplosion, danio: d.danio, autodanio: d.autodanio },
    });

    this.destello(ctx, 0xff8830, 6);
    ctx.sfx.cohete();
    ctx.hacerRuido(this.camara.position, d.ruido);
    this.avisar(ctx, { origen, direccion: dir });
  }

  especial(ctx) {
    const d = this.def, e = d.especial, danio = e.danio ?? d.danio;
    const origen = this.camara.position.clone();
    origen.y -= 0.1;
    const dir = this.direccionApuntada(ctx, origen);
    derecha.set(1, 0, 0).applyQuaternion(this.camara.quaternion);
    arriba.set(0, 1, 0).applyQuaternion(this.camara.quaternion);

    for (let i = 0; i < e.cohetes; i++) {
      // en cruz: cada cohete sale por su cañón y se abre un poco hacia ese lado
      const giro = (i / e.cohetes) * Math.PI * 2;
      const lado = Math.cos(giro), alto = Math.sin(giro);
      const direccion = dir.clone()
        .addScaledVector(derecha, Math.tan(e.apertura) * lado)
        .addScaledVector(arriba, Math.tan(e.apertura) * alto)
        .normalize();
      ctx.proyectiles.disparar({
        desde: origen.clone().addScaledVector(dir, 0.35).addScaledVector(derecha, 0.1 * lado).addScaledVector(arriba, 0.1 * alto),
        direccion,
        velocidad: d.velocidad,
        danio,
        delJugador: true,
        tipo: 'cohete',
        explosion: { radio: d.radioExplosion, danio, autodanio: e.autodanio },
      });
    }

    this.destello(ctx, 0xff8830, 12);
    ctx.sfx.salvaCohetes();
    ctx.hacerRuido(this.camara.position, d.ruido);
    this.avisar(ctx, { origen, direccion: dir, especial: true });
  }

  get cuadro() { return this.desdeDisparo < 0.12 ? 1 : 0; }

  get retroceso() {
    if (this.desdeEspecial < 0.5) return 48 * (1 - this.desdeEspecial / 0.5);
    const t = this.desdeDisparo;
    return t < 0.3 ? 18 * (1 - t / 0.3) : 0; // vuelve poco a poco
  }
}
