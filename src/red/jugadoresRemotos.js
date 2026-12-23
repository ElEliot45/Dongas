// Dibuja a los demás jugadores de la sala: sprites con 8 vistas, uno por color.
import * as THREE from 'three/webgpu';
import { Billboard } from '../entidades/sprite.js';
import { textura } from '../nucleo/assets.js';
import { COLORES } from './colores.js';
import { muestrear, vistaDesde } from './interpolacion.js';
import { RETRASO_MS } from './protocolo.js';

const TAMANO = 0.92;            // lado del cuadro: el muñeco llega a los 0.85 de alturaCuerpo
const CUADROS = 6, VISTAS = 8;  // ver tools/jugadores.mjs
const QUIETO = 0, PASOS = [1, 2];
const ZANCADA = 0.55;           // metros que avanza con cada paso
const VELOCIDAD_MINIMA = 0.3;   // m/s: por debajo se le ve quieto

/** Hojas de sprites: cada color se descarga solo si alguien lo lleva. */
const materiales = new Map();
function materialDe(color) {
  const { id } = COLORES[color];
  if (!materiales.has(id)) {
    const material = new THREE.MeshBasicMaterial({ alphaTest: 0.5, visible: false });
    textura(`sprites/jugadores/${id}.png`, { mipmaps: false }).then((mapa) => {
      Object.assign(material, { map: mapa, visible: true, needsUpdate: true });
    }).catch((error) => console.error(`No se pudo cargar el jugador ${id}`, error));
    materiales.set(id, material);
  }
  return materiales.get(id);
}

export class JugadoresRemotos {
  constructor(escena, camara) {
    this.escena = escena;
    this.camara = camara;
    this.lista = new Map(); // id → { nombre, sprite, historial, recorrido, velocidad }
    this.desfase = Infinity; // reloj local - reloj del servidor
  }

  agregar({ id, nombre, color }) {
    if (this.lista.has(id)) return;
    const sprite = new Billboard(null, {
      cuadros: CUADROS, filas: VISTAS, ancho: TAMANO, alto: TAMANO, material: materialDe(color),
    });
    sprite.mesh.visible = false; // hasta recibir su primera posición
    this.escena.add(sprite.mesh);
    this.lista.set(id, { nombre, sprite, historial: [], recorrido: 0, velocidad: 0 });
  }

  quitar(id) {
    this.lista.get(id)?.sprite.destruir(); // el material se queda: lo puede usar otro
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

  actualizar(dt) {
    const ms = performance.now() - this.desfase - RETRASO_MS;
    for (const r of this.lista.values()) {
      const p = muestrear(r.historial, ms);
      if (!p) continue;
      const { mesh } = r.sprite, { position } = this.camara;
      // los pasos siguen a la distancia recorrida; la velocidad se suaviza para que no parpadee
      const avance = mesh.visible ? Math.hypot(p.x - mesh.position.x, p.z - mesh.position.z) : 0;
      r.recorrido += avance;
      if (dt > 0) r.velocidad += (avance / dt - r.velocidad) * Math.min(1, dt * 12);
      mesh.visible = true;
      mesh.position.set(p.x, p.y, p.z);

      const cuadro = r.velocidad < VELOCIDAD_MINIMA ? QUIETO : PASOS[Math.floor(r.recorrido / ZANCADA) % 2];
      r.sprite.cuadro(cuadro, vistaDesde(position.x - p.x, position.z - p.z, p.a));
      r.sprite.mirarA(this.camara);
    }
  }
}
