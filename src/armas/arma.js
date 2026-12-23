// Clase base de todas las armas: cadencia, munición, cuadro del HUD y
// autoapuntado vertical. Cada subclase solo implementa lo que la hace distinta:
// disparar() (click) y especial() (click derecho).
import * as THREE from 'three/webgpu';

const dir = new THREE.Vector3();
/**
 * Boca del arma respecto a la cámara: de aquí salen los rayos. Coincide con la
 * punta del sprite del HUD; como el arma va pegada al borde derecho de la
 * pantalla, se recalcula al cambiar el tamaño de la ventana (colocarBoca).
 */
export const BOCA = new THREE.Vector3(0.08, -0.065, -0.5);

/**
 * Pone BOCA detrás del píxel (x, y) de la pantalla, a `distancia` de la cámara.
 * Es la proyección al revés: el píxel pasa a coordenadas normalizadas (-1..1)
 * y a esa distancia la pantalla mide 2·d·tan(fov/2) de alto (y aspect veces eso de ancho).
 */
export function colocarBoca(camara, x, y, ancho, alto, distancia = 0.5) {
  const nx = (x / ancho) * 2 - 1, ny = 1 - (y / alto) * 2;
  const medioAlto = Math.tan(THREE.MathUtils.degToRad(camara.fov) / 2) * distancia;
  BOCA.set(nx * medioAlto * camara.aspect, ny * medioAlto, -distancia);
}

const AUTOAPUNTADO = 0.08; // radianes de tolerancia horizontal

export class Arma {
  constructor(id, def, camara) {
    this.id = id;
    this.def = def;
    this.camara = camara;
    this.enfriamiento = 0;
    this.desdeDisparo = 99; // segundos desde el último disparo (para animar)
    this.desdeEspecial = 99;
  }

  /** ¿Hay munición? Las armas con munición propia (blaster) lo sobrescriben. */
  puedeDisparar(ctx) {
    return ctx.inventario.hay(this.def.municion, this.def.costo);
  }

  consumir(ctx) {
    ctx.inventario.gastar(this.def.municion, this.def.costo);
  }

  actualizar(dt, entrada, ctx) {
    this.enfriamiento -= dt;
    this.desdeDisparo += dt;
    this.desdeEspecial += dt;
    if (this.enfriamiento > 0) return;
    if (entrada.especialPulsado) {
      this.intentarEspecial(ctx);
      return;
    }
    if (!entrada.disparando) return;
    if (this.puedeDisparar(ctx)) {
      this.enfriamiento = this.def.cadencia;
      this.desdeDisparo = 0;
      this.disparar(ctx); // antes de consumir: la escopeta mira cuántos cartuchos quedan
      this.consumir(ctx);
    } else {
      ctx.sfx.sinEnergia();
      this.enfriamiento = 0.3;
    }
  }

  intentarEspecial(ctx) {
    if (!this.puedeEspecial(ctx)) return this.negarEspecial(ctx);
    this.enfriamiento = this.def.especial.cadencia;
    this.desdeDisparo = this.desdeEspecial = 0;
    this.especial(ctx);
    this.consumirEspecial(ctx);
  }

  puedeEspecial(ctx) {
    return ctx.inventario.hay(this.def.municion, this.def.especial.costo ?? 0);
  }

  consumirEspecial(ctx) {
    ctx.inventario.gastar(this.def.municion, this.def.especial.costo ?? 0);
  }

  negarEspecial(ctx) {
    ctx.sfx.sinEnergia();
    ctx.hud.aviso(this.def.especial.falta);
    this.enfriamiento = 0.3;
  }

  /** Cada subclase hace aquí lo suyo. */
  disparar(ctx) {}
  especial(ctx) {}

  /** true = no se puede cambiar de arma ahora (láser cargando, embestida). */
  get ocupada() { return false; }

  /** Cuadro de la hoja del HUD. Por defecto: 1 (disparo) durante 0.08 s. */
  get cuadro() {
    return this.desdeDisparo < 0.08 ? 1 : 0;
  }

  /** Empujón del arma hacia abajo en el HUD (en píxeles de pantalla). */
  get retroceso() {
    return this.desdeDisparo < 0.08 ? 8 : 0;
  }

  /** Cuánto está bajada la mano libre (0 = a la vista, 1 = fuera). Solo con `manoLibre`. */
  get bajadaMano() { return 0; }

  /** Cada frame en que el arma no está lista en la mano: solo avanzan sus relojes. */
  enReposo(dt, ctx) {
    this.desdeDisparo += dt;
    this.desdeEspecial += dt;
  }

  /** Se llama al empezar a sacar el arma. */
  alSacar(ctx) {}

  /** Se llama al guardar el arma (el láser apaga su rayo aquí). */
  alGuardar() {}

  /** Corta lo que esté haciendo (al morir). */
  interrumpir(ctx) { this.alGuardar(ctx); }

  /** Destello de la luz del arma (una sola luz compartida, ver Inventario). */
  destello(ctx, color, intensidad) {
    ctx.luzArma.color.set(color);
    ctx.luzArma.intensity = intensidad;
  }

  /** Avisa a quien escuche (p. ej. el multijugador). Pasa copias de los vectores. */
  avisar(ctx, datos) {
    ctx.alDisparar?.(this.id, {
      ...datos,
      origen: datos.origen?.clone(),
      direccion: datos.direccion?.clone(),
    });
  }

  /**
   * Dirección de la mira con autoapuntado vertical (como el Doom original:
   * solo corrige la altura, la puntería horizontal es tuya). Devuelve un vector nuevo.
   */
  direccionApuntada(ctx, origen) {
    this.camara.getWorldDirection(dir);
    const objetivo = this.autoapuntar(ctx, origen);
    if (objetivo) {
      // conserva la dirección horizontal y corrige solo la inclinación
      const h = Math.hypot(dir.x, dir.z);
      const dh = Math.hypot(objetivo.pos.x - origen.x, objetivo.pos.z - origen.z);
      dir.y = ((objetivo.centroY - origen.y) / dh) * h;
      dir.normalize();
    }
    return dir.clone();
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
      const tolerancia = Math.max(AUTOAPUNTADO, Math.atan(e.tipo.radio / d));
      if (a < tolerancia && a < mejorAngulo && ctx.nivel.lineaDeVision(origen.x, origen.z, e.pos.x, e.pos.z)) {
        mejor = e;
        mejorAngulo = a;
      }
    }
    return mejor;
  }
}
