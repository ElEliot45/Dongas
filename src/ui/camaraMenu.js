// Cámara del fondo del menú: mira al planeta por las ventanas del hangar y se
// balancea despacio. Es independiente de la del jugador.
import * as THREE from 'three/webgpu';
import { CONFIG } from '../config.js';

export function crearCamaraMenu({ posicion, mira }) {
  const camara = new THREE.PerspectiveCamera(60, 1, CONFIG.cerca, CONFIG.lejos);
  return {
    camara,
    /** t en segundos. Dos senos de distinto periodo para que no parezca un bucle. */
    actualizar(t) {
      camara.position.set(posicion.x, posicion.y + Math.sin(t * 0.4) * 0.03, posicion.z + Math.sin(t * 0.15) * 0.3);
      camara.lookAt(mira.x, mira.y, mira.z + Math.sin(t * 0.11) * 0.4);
    },
  };
}
