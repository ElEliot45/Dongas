// Ambiente espacial: fondo de nebulosa, estrellas, planeta, niebla y luz base.
// Todo lo que está "fuera" de la estación solo se ve a través de las ventanas.
import * as THREE from 'three/webgpu';
import { CONFIG } from '../config.js';

/** Devuelve el cielo: un grupo que hay que centrar en el mapa que se juegue. */
export function crearAmbiente(escena, assets) {
  const cielo = new THREE.Group();
  escena.add(cielo);

  // Fondo: panorama equirectangular de nebulosa
  const nebulosa = assets.cielo.nebulosa;
  nebulosa.mapping = THREE.EquirectangularReflectionMapping;
  escena.background = nebulosa;

  // Estrellas nítidas (1 píxel) en una esfera lejana
  const n = 3000;
  const pos = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  const v = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    v.randomDirection().multiplyScalar(450);
    pos.set([v.x, v.y, v.z], i * 3);
    const b = 0.4 + Math.random() * 0.6;
    const tinte = Math.random();
    col.set([b * (tinte > 0.8 ? 1 : 0.85), b * 0.9, b * (tinte < 0.3 ? 1 : 0.8)], i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const estrellas = new THREE.Points(geo, new THREE.PointsMaterial({ vertexColors: true, fog: false }));
  cielo.add(estrellas);

  // Planeta gigante (visible por las ventanas del oeste y del sur)
  const planeta = new THREE.Mesh(
    new THREE.PlaneGeometry(220, 220),
    new THREE.MeshBasicMaterial({ map: assets.cielo.planeta, transparent: true, fog: false, depthWrite: false }),
  );
  planeta.position.set(-300, 40, 160);
  planeta.lookAt(0, 0, 0);
  cielo.add(planeta);

  // Niebla oscura: da profundidad y esconde lo lejano
  const { color, cerca, lejos } = CONFIG.niebla;
  escena.fog = new THREE.Fog(color, cerca, lejos);

  // Luz base fría para que nada quede negro del todo
  escena.add(new THREE.HemisphereLight(0x9fb4ff, 0x1a1c24, 1.1));
  return cielo;
}
