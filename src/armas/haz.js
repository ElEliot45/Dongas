// Haz de luz entre dos puntos: una cinta que gira sobre su eje para mirar
// siempre a la cámara. Lo usan el láser y los rayos grandes de los especiales.
import * as THREE from 'three/webgpu';

const HALOS = 9;
const COLUMNAS = 8;   // con pocas, la textura se tuerce donde el rayo se ensancha
const ENSANCHE = 0.7; // distancia desde el arma en la que alcanza su grosor completo
const matriz = new THREE.Matrix4();
const eje = new THREE.Vector3(), x = new THREE.Vector3(), z = new THREE.Vector3(), haciaCamara = new THREE.Vector3();

/** Textura de rayo: centro blanco, bordes del color pedido y vetas a lo largo. */
export function texturaRayo(color) {
  const lienzo = document.createElement('canvas');
  lienzo.width = 32;
  lienzo.height = 64;
  const g = lienzo.getContext('2d');
  const c = new THREE.Color(color);
  const [r0, g0, b0] = [c.r, c.g, c.b].map((v) => v * 255);
  for (let y = 0; y < 64; y++) {
    const onda = 0.85 + 0.15 * Math.sin((y / 64) * Math.PI * 4); // periódica: se repite sin costura
    for (let i = 0; i < 32; i++) {
      const d = Math.abs(i - 15.5) / 15.5;               // 0 en el centro, 1 en el borde
      const nucleo = Math.max(0, 1 - d / (0.45 * onda)); // blanco
      const halo = (1 - d) ** 1.5 * onda;                // color
      const canal = (v) => Math.min(255, v * halo + 255 * nucleo);
      g.fillStyle = `rgb(${canal(r0)}, ${canal(g0)}, ${canal(b0)})`;
      g.fillRect(i, y, 1, 1);
    }
  }
  const t = new THREE.CanvasTexture(lienzo);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Halo redondo: blanco en el centro, del color pedido alrededor. */
function texturaHalo(color) {
  const lienzo = document.createElement('canvas');
  lienzo.width = lienzo.height = 64;
  const g = lienzo.getContext('2d');
  const d = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  const c = new THREE.Color(color).getStyle();
  d.addColorStop(0, '#fff');
  d.addColorStop(0.35, c);
  d.addColorStop(1, '#000'); // negro = nada, porque se suma a lo que hay detrás
  g.fillStyle = d;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(lienzo);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Haz {
  /**
   * @param op.ancho      grosor en unidades del mundo
   * @param op.punta      grosor junto al arma, como fracción de `ancho`
   * @param op.repeticion veces que se repite la textura por unidad
   * @param op.volumen    color de los halos que lo hacen ver redondo de frente (null = sin halos)
   */
  constructor(textura, { ancho, punta = 1, repeticion = 2, volumen = null }) {
    // 3 filas de vértices: impacto, fin del ensanche y arma
    const geo = new THREE.PlaneGeometry(ancho, 1, COLUMNAS, 2);
    const pos = geo.attributes.position;
    const fila = COLUMNAS + 1;
    for (let i = 2 * fila; i < 3 * fila; i++) pos.setX(i, pos.getX(i) * punta);
    this.repeticion = repeticion;
    this.mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
      map: textura, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    }));
    this.mesh.frustumCulled = false;

    this.objeto = new THREE.Group(); // lo que se añade a la escena
    this.objeto.visible = false;
    this.objeto.add(this.mesh);
    this.halos = [];
    if (volumen !== null) {
      const geoHalo = new THREE.PlaneGeometry(ancho, ancho);
      const matHalo = new THREE.MeshBasicMaterial({
        map: texturaHalo(volumen), color: 0x707070, transparent: true, depthWrite: false,
        blending: THREE.AdditiveBlending, fog: false,
      });
      for (let i = 0; i < HALOS; i++) this.halos.push(new THREE.Mesh(geoHalo, matHalo));
      this.objeto.add(...this.halos);
    }
  }

  set visible(v) { this.objeto.visible = v; }

  /** El eje Y del plano sigue el rayo y su cara mira a la cámara todo lo posible. */
  colocar(camara, A, B, grosor = 1) {
    eje.subVectors(B, A);
    const largo = Math.max(eje.length(), 0.001);
    eje.divideScalar(largo);
    this.mesh.position.copy(A).addScaledVector(eje, largo / 2);
    this.mesh.scale.set(grosor, largo, 1);

    // la fila del medio va a ENSANCHE del arma, sea cual sea el largo
    const v = Math.min(0.9, ENSANCHE / largo);
    const { position, uv } = this.mesh.geometry.attributes;
    for (let i = COLUMNAS + 1; i < 2 * (COLUMNAS + 1); i++) {
      position.setY(i, v - 0.5);
      uv.setY(i, v);
    }
    position.needsUpdate = uv.needsUpdate = true;

    haciaCamara.copy(camara.position).sub(this.mesh.position);
    x.crossVectors(eje, haciaCamara).normalize(); // de lado respecto a la vista
    z.crossVectors(x, eje);                       // normal: hacia la cámara
    this.mesh.quaternion.setFromRotationMatrix(matriz.makeBasis(x, eje, z));
    this.mesh.material.map.repeat.set(1, largo * this.repeticion);

    // Separación geométrica (0.5, 0.75, 1.1…): en perspectiva se ven a pasos parecidos
    this.halos.forEach((h, i) => {
      const d = 0.5 * 1.5 ** i;
      h.visible = d < largo;
      h.position.copy(A).addScaledVector(eje, d);
      h.quaternion.copy(camara.quaternion);
      h.scale.setScalar(grosor * Math.min(1, 0.4 + d * 0.6));
    });
  }

  /** Desplaza la textura: da sensación de energía que fluye. */
  fluir(desplazamiento) {
    this.mesh.material.map.offset.y = -desplazamiento;
  }
}
