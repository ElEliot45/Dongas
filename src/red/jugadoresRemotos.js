// Dibuja a los demás jugadores de la sala.
import * as THREE from 'three/webgpu';
import { muestrear } from './interpolacion.js';
import { RETRASO_MS } from './protocolo.js';

const COLORES = [0x55ff88, 0xffb040, 0x66aaff, 0xff66cc];

export class JugadoresRemotos {
  constructor(escena) {
    this.escena = escena;
    this.lista = new Map(); // id → { nombre, mesh, historial }
    this.desfase = Infinity; // reloj local - reloj del servidor
  }

  agregar({ id, nombre }) {
    if (this.lista.has(id)) return;
    // Provisional: cápsula de 0.8 de alto con un visor que indica hacia dónde mira
    const cuerpo = new THREE.CapsuleGeometry(0.2, 0.4).translate(0, 0.4, 0);
    const mesh = new THREE.Mesh(cuerpo, new THREE.MeshBasicMaterial({ color: COLORES[id % COLORES.length] }));
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.1, 0.1), new THREE.MeshBasicMaterial({ color: 0x101820 }));
    visor.position.set(0, 0.62, -0.17); // -z es "adelante"
    mesh.add(visor);
    mesh.visible = false; // hasta recibir su primera posición
    this.escena.add(mesh);
    this.lista.set(id, { nombre, mesh, historial: [] });
  }

  quitar(id) {
    const r = this.lista.get(id);
    if (!r) return;
    r.mesh.removeFromParent();
    r.mesh.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
    this.lista.delete(id);
  }

  vaciar() {
    for (const id of [...this.lista.keys()]) this.quitar(id);
  }

  recibirFoto({ ms, j }) {
    this.desfase = Math.min(this.desfase, performance.now() - ms);
    for (const [id, x, y, z, a] of j) {
      const r = this.lista.get(id); // el jugador local no está en la lista
      if (!r) continue;
      r.historial.push({ ms, x, y, z, a });
      if (r.historial.length > 20) r.historial.shift(); // 1 segundo
    }
  }

  actualizar() {
    const ms = performance.now() - this.desfase - RETRASO_MS;
    for (const r of this.lista.values()) {
      const p = muestrear(r.historial, ms);
      if (!p) continue;
      r.mesh.visible = true;
      r.mesh.position.set(p.x, p.y, p.z);
      r.mesh.rotation.y = p.a;
    }
  }
}
