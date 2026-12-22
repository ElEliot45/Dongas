// Blaster de plasma: dispara proyectiles, gasta energía que se recarga sola,
// fogonazo de luz y autoapuntado vertical (como el Doom original: solo corrige
// la altura, la puntería horizontal es tuya).
import * as THREE from 'three/webgpu';

const AJUSTES = {
  energiaMax: 100,
  costo: 5,
  cadencia: 0.2,         // segundos entre disparos
  recargaPorSegundo: 14,
  retrasoRecarga: 0.6,   // segundos sin disparar antes de recargar
  danio: [9, 14],
  velocidad: 24,
  autoapuntado: 0.08,    // radianes de tolerancia horizontal
  ruido: 14,             // radio en el que despierta enemigos
};

const dir = new THREE.Vector3();

export class Blaster {
  constructor(camara) {
    this.camara = camara;
    this.energia = AJUSTES.energiaMax;
    this.enfriamiento = 0;
    this.sinDisparar = 0;
    this.fogonazo = 0;

    // una luz fija en la cámara: solo cambia su intensidad (no recompila shaders)
    this.luz = new THREE.PointLight(0x66ccff, 0, 7, 1.5);
    this.luz.position.set(0, -0.1, -0.6);
    camara.add(this.luz);
  }

  get porcentaje() { return this.energia / AJUSTES.energiaMax; }

  actualizar(dt, entrada, ctx) {
    this.enfriamiento -= dt;
    this.sinDisparar += dt;
    this.fogonazo = Math.max(0, this.fogonazo - dt);
    this.luz.intensity = Math.max(0, this.luz.intensity - dt * 40);
    if (this.sinDisparar > AJUSTES.retrasoRecarga) {
      this.energia = Math.min(AJUSTES.energiaMax, this.energia + AJUSTES.recargaPorSegundo * dt);
    }

    if (entrada.disparando && this.enfriamiento <= 0) {
      if (this.energia >= AJUSTES.costo) this.disparar(ctx);
      else {
        ctx.sfx.sinEnergia();
        this.enfriamiento = 0.3;
      }
    }
  }

  disparar(ctx) {
    const { camara } = this;
    const origen = camara.position.clone();
    origen.y -= 0.08;
    camara.getWorldDirection(dir);

    const objetivo = this.autoapuntar(ctx, origen);
    if (objetivo) {
      // conserva la dirección horizontal y corrige solo la inclinación
      const h = Math.hypot(dir.x, dir.z);
      const dh = Math.hypot(objetivo.pos.x - origen.x, objetivo.pos.z - origen.z);
      dir.y = ((objetivo.centroY - origen.y) / dh) * h;
      dir.normalize();
    }
    origen.addScaledVector(dir, 0.3);

    const [min, max] = AJUSTES.danio;
    ctx.proyectiles.disparar({
      desde: origen,
      direccion: dir,
      velocidad: AJUSTES.velocidad,
      danio: Math.round(min + Math.random() * (max - min)),
      delJugador: true,
    });

    this.energia -= AJUSTES.costo;
    this.enfriamiento = AJUSTES.cadencia;
    this.sinDisparar = 0;
    this.fogonazo = 0.08;
    this.luz.intensity = 4;
    ctx.sfx.disparo();
    ctx.hacerRuido(camara.position, AJUSTES.ruido);
  }

  /** Enemigo vivo y visible más cercano a la mira (en horizontal), si hay. */
  autoapuntar(ctx, origen) {
    const yaw = Math.atan2(dir.x, dir.z);
    let mejor = null, mejorAngulo = Infinity;
    for (const e of ctx.enemigos) {
      if (!e.vivo) continue;
      const dx = e.pos.x - origen.x, dz = e.pos.z - origen.z;
      const d = Math.hypot(dx, dz);
      if (d > 30 || d < 0.1) continue;
      let a = Math.abs(Math.atan2(dx, dz) - yaw);
      if (a > Math.PI) a = 2 * Math.PI - a;
      // la tolerancia crece al acercarse (el cuerpo ocupa más ángulo)
      const tolerancia = Math.max(AJUSTES.autoapuntado, Math.atan(e.tipo.radio / d));
      if (a < tolerancia && a < mejorAngulo && ctx.nivel.lineaDeVision(origen.x, origen.z, e.pos.x, e.pos.z)) {
        mejor = e;
        mejorAngulo = a;
      }
    }
    return mejor;
  }
}
