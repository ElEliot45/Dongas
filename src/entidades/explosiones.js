// Explosiones: daño por área con caída lineal y animación de 5 cuadros.
//   daño(d) = D · (1 − d/R)  si d < R,  si no 0
import * as THREE from 'three/webgpu';
import { atenuar } from '../nucleo/audio.js';
import { Billboard } from './sprite.js';

const DURACION = 0.45; // segundos para recorrer los 5 cuadros
const CUADROS = 5;

export class Explosiones {
  constructor(escena, textura) {
    this.escena = escena;
    this.activas = [];
    // un solo material para todas: el cuadro de cada una vive en SU geometría (UV)
    this.material = new THREE.MeshBasicMaterial({ map: textura, transparent: true, depthWrite: false, fog: false });
    // las llamaradas van pegadas a la cámara: se dibujan encima de todo
    this.materialLlamarada = this.material.clone();
    this.materialLlamarada.depthTest = false;
  }

  /** Solo el daño por área (sin animación ni sonido). */
  daniar(centro, { radio, danio, autodanio = 0.5 }, ctx) {
    // 1) daño a enemigos (distancia 3D al centro de su cuerpo; no atraviesa paredes)
    for (const e of ctx.enemigos) {
      if (!e.vivo) continue;
      const d = Math.hypot(e.pos.x - centro.x, e.centroY - centro.y, e.pos.z - centro.z);
      if (d >= radio || !ctx.nivel.lineaDeVision(centro.x, centro.z, e.pos.x, e.pos.z)) continue;
      e.herir(Math.round(danio * (1 - d / radio)), ctx);
    }

    // 2) autodaño, medido desde el pecho del jugador
    const j = ctx.jugador;
    const dj = Math.hypot(j.pos.x - centro.x, j.pies + 0.45 - centro.y, j.pos.z - centro.z);
    if (dj < radio && ctx.nivel.lineaDeVision(centro.x, centro.z, j.pos.x, j.pos.z)) {
      j.herir(Math.round(danio * (1 - dj / radio) * autodanio), ctx);
    }
    return dj;
  }

  animar(tamano, material, ancla = null) {
    const sprite = new Billboard(null, { cuadros: CUADROS, ancho: tamano, alto: tamano, centrado: true, material });
    this.escena.add(sprite.mesh);
    this.activas.push({ sprite, edad: 0, ancla });
    return sprite.mesh;
  }

  /** Estallido junto al arma: `ancla` es su posición respecto a la cámara y la sigue. */
  llamarada(ancla, tamano) {
    const mesh = this.animar(tamano, this.materialLlamarada, ancla);
    mesh.renderOrder = 10;
    mesh.visible = false; // hasta que actualizar() la coloque
  }

  crear(centro, opciones, ctx) {
    const dj = this.daniar(centro, opciones, ctx);
    this.animar(opciones.radio, this.material).position.copy(centro);

    const j = ctx.jugador;
    ctx.hacerRuido(centro, 20);
    ctx.sfx.explosion(atenuar(Math.hypot(centro.x - j.pos.x, centro.z - j.pos.z), 30));
    ctx.luzArma.color.set(0xff8830);
    ctx.luzArma.intensity = Math.max(ctx.luzArma.intensity, 8 * (1 - Math.min(dj / 12, 1)));
  }

  actualizar(dt, camara) {
    this.activas = this.activas.filter((x) => {
      x.edad += dt;
      const cuadro = Math.floor((x.edad / DURACION) * CUADROS);
      if (cuadro >= CUADROS) {
        x.sprite.destruir(); // libera su geometría; el material es compartido
        return false;
      }
      x.sprite.cuadro(cuadro);
      if (x.ancla) {
        camara.localToWorld(x.sprite.mesh.position.copy(x.ancla));
        x.sprite.mesh.visible = true;
      }
      x.sprite.mesh.quaternion.copy(camara.quaternion);
      return true;
    });
  }
}
