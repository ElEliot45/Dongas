// Sprite estilo Doom: un plano que siempre mira a la cámara (girando solo en Y)
// y que muestra un cuadro de una hoja de sprites (cuadros en columnas; vistas en filas).
import * as THREE from 'three/webgpu';

export class Billboard {
  /**
   * @param {THREE.Texture} textura  hoja de sprites (cuadros en horizontal)
   * @param {object} op
   * @param {number} op.cuadros   cuántos cuadros tiene la hoja
   * @param {number} op.filas     cuántas filas tiene (1 = hoja horizontal)
   * @param {number} op.ancho/alto tamaño en unidades del mundo
   * @param {boolean} op.centrado  origen en el centro (si no, en los pies)
   * @param {THREE.Material} op.material  para compartir material (proyectiles)
   */
  constructor(textura, { cuadros = 1, filas = 1, ancho = 1, alto = 1, centrado = false, material = null } = {}) {
    this.cuadros = cuadros;
    this.filas = filas;
    this.geometria = new THREE.PlaneGeometry(ancho, alto);
    if (!centrado) this.geometria.translate(0, alto / 2, 0);
    this.material = material ?? new THREE.MeshBasicMaterial({ map: textura, alphaTest: 0.5 });
    this.mesh = new THREE.Mesh(this.geometria, this.material);
    this.cuadroActual = -1;
    this.cuadro(0);
  }

  cuadro(i, fila = 0) {
    const n = fila * this.cuadros + i;
    if (n === this.cuadroActual) return;
    this.cuadroActual = n;
    const u0 = i / this.cuadros, u1 = (i + 1) / this.cuadros;
    const v1 = 1 - fila / this.filas, v0 = v1 - 1 / this.filas; // en UV, v = 1 es arriba
    // Orden de vértices de PlaneGeometry: arriba-izq, arriba-der, abajo-izq, abajo-der
    this.geometria.attributes.uv.array.set([u0, v1, u1, v1, u0, v0, u1, v0]);
    this.geometria.attributes.uv.needsUpdate = true;
  }

  /** Gira en Y hacia la cámara (como los sprites de Doom). */
  mirarA(camara) {
    const p = this.mesh.position;
    this.mesh.rotation.y = Math.atan2(camara.position.x - p.x, camara.position.z - p.z);
  }

  destruir() {
    this.mesh.removeFromParent();
    this.geometria.dispose();
  }
}
