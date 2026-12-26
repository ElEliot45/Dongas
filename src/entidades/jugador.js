// Jugador: cámara en primera persona, movimiento con colisiones, escaleras,
// saltos, caídas y vida.
import * as THREE from 'three/webgpu';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { CONFIG } from '../config.js';

const J = CONFIG.jugador;
// Velocidad inicial para llegar justo a la altura pedida: h = v² / 2g  →  v = √(2gh)
const IMPULSO = Math.sqrt(2 * CONFIG.gravedad * J.alturaSalto);
const adelante = new THREE.Vector3();

export class Jugador {
  constructor(camara, elemento, nivel) {
    this.camara = camara;
    this.controles = new PointerLockControls(camara, elemento);
    this.vida = J.vida;
    this.escudo = 0;
    this.arbitro = null; // en todos contra todos, la vida la lleva el servidor: recibe (danio)
    this.suelo = 0;     // altura lógica del suelo (decide qué puedes pisar)
    this.pies = 0;      // altura visual de los pies (suavizada)
    this.vy = 0;
    this.enSuelo = true;
    this.sinSuelo = 0;            // segundos desde que dejó de pisar
    this.sinPedirSalto = Infinity; // segundos desde que pulsó saltar
    this.embestida = null;        // { x, z, velocidad, queda }
    this.fase = 0;      // para el balanceo al caminar
    this.balanceo = 0;  // 0..1, cuánto se está moviendo

    this.colocar(nivel.inicio);
  }

  /** Lo pone en el inicio de un mapa. */
  colocar({ x, y = 0, z, angulo }) {
    this.pies = this.suelo = y;
    this.vy = 0;
    this.enSuelo = true;
    this.embestida = null;
    this.camara.position.set(x, y + J.alturaOjos, z);
    this.camara.rotation.set(0, angulo, 0);
  }

  get pos() { return this.camara.position; }
  get vivo() { return this.vida > 0; }

  /** ¿El punto p está dentro del cuerpo del jugador? */
  contiene(p) {
    return Math.hypot(p.x - this.pos.x, p.z - this.pos.z) < J.radio + 0.12
      && p.y >= this.pies && p.y <= this.pies + J.alturaCuerpo;
  }

  /** Impulso horizontal en la dirección `dir` (lo usa la espada). */
  embestir(dir, distancia, duracion) {
    const l = Math.hypot(dir.x, dir.z) || 1;
    this.embestida = { x: dir.x / l, z: dir.z / l, velocidad: distancia / duracion, queda: duracion };
  }

  /** ¿Le falta salud (o escudo)? */
  leSirve(que) { return this.vivo && this[que] < (que === 'vida' ? J.vida : J.escudoMaximo); }

  /** Suma salud o escudo sin pasarse del máximo. Devuelve false si ya estaba lleno. */
  recuperar(que, puntos) {
    const maximo = que === 'vida' ? J.vida : J.escudoMaximo;
    if (!this.vivo || this[que] >= maximo) return false;
    this[que] = Math.min(maximo, this[que] + puntos);
    return true;
  }

  herir(danio, ctx) {
    if (!this.vivo || danio <= 0) return;
    if (this.arbitro) return this.arbitro(danio);
    // el escudo se gasta primero; solo lo que sobra llega a la salud
    const parado = Math.min(this.escudo, danio);
    this.escudo -= parado;
    this.vida = Math.max(0, this.vida - (danio - parado));
    ctx.hud.recibirDanio(parado === danio);
    ctx.sfx.dolorJugador();
    if (!this.vivo) ctx.alMorirJugador();
  }

  /** Muerto en espera de reaparecer: la cámara cae al suelo. */
  caer(dt) {
    this.pos.y += (this.pies + 0.16 - this.pos.y) * Math.min(1, dt * 7);
    this.balanceo = 0;
  }

  actualizar(dt, entrada, nivel, sfx) {
    // dirección horizontal de la cámara
    this.camara.getWorldDirection(adelante);
    adelante.y = 0;
    adelante.normalize();
    const derecha = { x: -adelante.z, z: adelante.x };

    let f = entrada.adelante - entrada.atras;
    let s = entrada.derecha - entrada.izquierda;
    const l = Math.hypot(f, s);
    if (l > 1) { // en diagonal no va más rápido; con la palanca a medias, va más despacio
      f /= l;
      s /= l;
    }
    const velocidad = entrada.corriendo ? J.velocidadCorrer : J.velocidad;
    let dx = (adelante.x * f + derecha.x * s) * velocidad * dt;
    let dz = (adelante.z * f + derecha.z * s) * velocidad * dt;
    const emb = this.embestida;
    if (emb) {
      const avance = emb.velocidad * Math.min(dt, emb.queda);
      dx = emb.x * avance;
      dz = emb.z * avance;
      emb.queda -= dt;
      if (emb.queda <= 0) this.embestida = null;
    }

    const antes = this.pos.clone();
    // en el aire lo que puedes pisar depende de la altura real de los pies
    // en trozos cortos: a mucha velocidad también sube escalones y llega hasta la pared
    const trozos = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.1));
    for (let i = 0; i < trozos; i++) {
      nivel.mover(this.pos, dx / trozos, dz / trozos, J.radio, this.enSuelo ? this.suelo : this.pies, false, J.alturaCuerpo);
      if (this.enSuelo) this.suelo = nivel.altura(this.pos.x, this.pos.z, this.suelo);
    }
    const movido = Math.hypot(this.pos.x - antes.x, this.pos.z - antes.z) / Math.max(dt, 1e-4);

    this.moverVertical(dt, entrada, nivel, sfx);

    // balanceo de cámara/arma al caminar
    const objetivo = this.enSuelo ? Math.min(1, movido / J.velocidad) : 0;
    this.balanceo += (objetivo - this.balanceo) * Math.min(1, dt * 10);
    this.fase += dt * (4 + movido * 1.6);
    const bob = Math.abs(Math.sin(this.fase)) * 0.035 * this.balanceo;
    this.pos.y = this.pies + J.alturaOjos + bob;
  }

  /** Salto, gravedad, techo y escalones. */
  moverVertical(dt, entrada, nivel, sfx) {
    const { x, z } = this.pos;
    this.suelo = nivel.altura(x, z, this.enSuelo ? this.suelo : this.pies);
    if (this.enSuelo && this.pies > this.suelo + 0.001) this.enSuelo = false; // pasó un borde

    // Saltar: vale pulsar un instante antes de caer o justo después de un borde
    this.sinSuelo = this.enSuelo ? 0 : this.sinSuelo + dt;
    this.sinPedirSalto = entrada.fuePulsada('Space') ? 0 : this.sinPedirSalto + dt;
    if (this.sinPedirSalto <= J.margenSalto && this.sinSuelo <= J.margenSalto) {
      this.vy = IMPULSO;
      this.enSuelo = false;
      this.sinSuelo = this.sinPedirSalto = Infinity; // un salto por pulsación
      sfx.salto();
    }

    if (this.enSuelo) {
      this.pies += (this.suelo - this.pies) * Math.min(1, dt * 14); // sube escalones suave
      return;
    }

    // y += v·t − ½·g·t²: exacto, salta igual de alto a 30 que a 144 fps
    const antes = this.pies;
    this.pies += this.vy * dt - (CONFIG.gravedad * dt * dt) / 2;
    this.vy -= CONFIG.gravedad * dt;

    const tope = nivel.techo(x, z, antes, J.radio) - J.alturaCuerpo;
    if (this.vy > 0 && this.pies > tope) {
      this.pies = Math.max(antes, tope);
      this.vy = 0;
    }

    if (this.vy <= 0 && this.pies <= this.suelo) {
      if (this.vy < -3) sfx.aterrizar(); // los escalones no suenan
      this.pies = Math.min(this.suelo, antes); // si se enganchó a un borde, sube suave
      this.vy = 0;
      this.enSuelo = true;
    }
  }
}
