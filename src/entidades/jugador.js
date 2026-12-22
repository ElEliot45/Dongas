// Jugador: cámara en primera persona, movimiento con colisiones, escaleras,
// caídas y vida.
import * as THREE from 'three/webgpu';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { CONFIG } from '../config.js';

const J = CONFIG.jugador;
const adelante = new THREE.Vector3();

export class Jugador {
  constructor(camara, elemento, nivel) {
    this.camara = camara;
    this.controles = new PointerLockControls(camara, elemento);
    this.vida = J.vida;
    this.suelo = 0;     // altura lógica del suelo (decide qué puedes pisar)
    this.pies = 0;      // altura visual de los pies (suavizada)
    this.vy = 0;
    this.fase = 0;      // para el balanceo al caminar
    this.balanceo = 0;  // 0..1, cuánto se está moviendo

    const { x, z, angulo } = nivel.inicio;
    camara.position.set(x, J.alturaOjos, z);
    camara.rotation.set(0, angulo, 0);
  }

  get pos() { return this.camara.position; }
  get vivo() { return this.vida > 0; }

  /** ¿El punto p está dentro del cuerpo del jugador? */
  contiene(p) {
    return Math.hypot(p.x - this.pos.x, p.z - this.pos.z) < J.radio + 0.12
      && p.y >= this.pies && p.y <= this.pies + J.alturaOjos + 0.25;
  }

  herir(danio, ctx) {
    if (!this.vivo) return;
    this.vida = Math.max(0, this.vida - danio);
    ctx.hud.recibirDanio();
    ctx.sfx.dolorJugador();
    if (!this.vivo) ctx.alMorirJugador();
  }

  actualizar(dt, entrada, nivel) {
    // dirección horizontal de la cámara
    this.camara.getWorldDirection(adelante);
    adelante.y = 0;
    adelante.normalize();
    const derecha = { x: -adelante.z, z: adelante.x };

    let f = entrada.adelante - entrada.atras;
    let s = entrada.derecha - entrada.izquierda;
    const l = Math.hypot(f, s);
    if (l > 0) {
      f /= l;
      s /= l;
    }
    const velocidad = entrada.corriendo ? J.velocidadCorrer : J.velocidad;
    const dx = (adelante.x * f + derecha.x * s) * velocidad * dt;
    const dz = (adelante.z * f + derecha.z * s) * velocidad * dt;

    const antes = this.pos.clone();
    nivel.mover(this.pos, dx, dz, J.radio, this.suelo);
    const movido = Math.hypot(this.pos.x - antes.x, this.pos.z - antes.z) / Math.max(dt, 1e-4);

    // suelo: subir escalones suave, bajar con gravedad
    this.suelo = nivel.altura(this.pos.x, this.pos.z, this.suelo);
    if (this.pies > this.suelo + 0.001) {
      this.vy -= CONFIG.gravedad * dt;
      this.pies = Math.max(this.suelo, this.pies + this.vy * dt);
    } else {
      this.vy = 0;
      this.pies += (this.suelo - this.pies) * Math.min(1, dt * 14);
    }

    // balanceo de cámara/arma al caminar
    const objetivo = Math.min(1, movido / J.velocidad);
    this.balanceo += (objetivo - this.balanceo) * Math.min(1, dt * 10);
    this.fase += dt * (4 + movido * 1.6);
    const bob = Math.abs(Math.sin(this.fase)) * 0.035 * this.balanceo;
    this.pos.y = this.pies + J.alturaOjos + bob;
  }
}
