// Un enemigo en pantalla (un jugador): su cerebro más su sprite.
// En cooperativo el cerebro corre en el servidor: ver red/enemigosRemotos.js.
import * as THREE from 'three/webgpu';
import { Cerebro } from './cerebro.js';
import { Billboard } from './sprite.js';

export function spriteDeEnemigo(tipo, assets, escena) {
  const sprite = new Billboard(assets.sprites[tipo.textura], { cuadros: 5, ancho: tipo.tamano, alto: tipo.tamano });
  escena.add(sprite.mesh);
  return sprite;
}

/** Tono rojo mientras dura el destello de un golpe. */
export const tenir = (sprite, destello) => sprite.material.color.setRGB(1, destello > 0 ? 0.35 : 1, destello > 0 ? 0.35 : 1);

export class Enemigo extends Cerebro {
  constructor(tipo, x, z, assets, escena) {
    super(tipo, new THREE.Vector3(x, 0, z));
    this.sprite = spriteDeEnemigo(this.tipo, assets, escena);
    this.sincronizar();
  }

  actualizar(dt, ctx) {
    super.actualizar(dt, ctx);
    this.sincronizar();
  }

  sincronizar() {
    this.sprite.cuadro(this.cuadro);
    tenir(this.sprite, this.vivo ? this.destello : 0);
    this.sprite.mesh.position.copy(this.pos);
  }
}
