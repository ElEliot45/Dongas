// Salpicaduras de sangre púrpura: gotas que saltan, caen y se quedan un instante en el suelo.
import * as THREE from 'three/webgpu';
import { SANGRE } from '../red/colores.js';

const GRAVEDAD = 9, DURACION = 0.7, MAXIMO = 160;
const geometria = new THREE.CircleGeometry(0.03, 6);

export class Sangre {
  constructor(escena) {
    this.escena = escena;
    this.gotas = [];
    this.material = new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(...SANGRE.map((v) => v / 255), THREE.SRGBColorSpace) });
  }

  /** `cantidad` gotas desde (x, y, z). */
  salpicar({ x, y, z }, cantidad = 8) {
    for (let i = 0; i < cantidad && this.gotas.length < MAXIMO; i++) {
      const mesh = new THREE.Mesh(geometria, this.material);
      const giro = Math.random() * Math.PI * 2, fuerza = 0.4 + Math.random() * 1.3;
      mesh.position.set(x + Math.cos(giro) * 0.15, y + (Math.random() - 0.5) * 0.3, z + Math.sin(giro) * 0.15);
      mesh.scale.setScalar(0.5 + Math.random());
      this.escena.add(mesh);
      this.gotas.push({ mesh, vx: Math.cos(giro) * fuerza, vy: 0.6 + Math.random() * 1.8, vz: Math.sin(giro) * fuerza, edad: 0 });
    }
  }

  actualizar(dt, { nivel, camara }) {
    this.gotas = this.gotas.filter((g) => {
      const p = g.mesh.position;
      g.edad += dt;
      if (g.edad > DURACION) {
        g.mesh.removeFromParent(); // geometría y material son compartidos
        return false;
      }
      const suelo = nivel.altura(p.x, p.z, p.y) + 0.02;
      if (p.y > suelo) {
        g.vy -= GRAVEDAD * dt;
        p.set(p.x + g.vx * dt, Math.max(suelo, p.y + g.vy * dt), p.z + g.vz * dt);
      }
      g.mesh.quaternion.copy(camara.quaternion);
      return true;
    });
  }
}
