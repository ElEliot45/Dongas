// Lo que se mueve o reacciona en el mapa: puertas (con llave, normales o trampas) y la salida.
// Los datos y las colisiones están en nivel.js; aquí van el dibujo, la animación y las reglas.
import * as THREE from 'three/webgpu';
import { LLAVES } from '../entidades/llaves.js';
import { ALTO_PUERTA } from './nivel.js';

const DURACION = 0.7;    // segundos que tarda en subir la hoja
const PASO_LIBRE = 0.6;  // fracción abierta a partir de la que ya se puede pasar
const CERCA = 1.5;       // distancia del jugador al hueco para que se abra
const COLOR_NORMAL = 0x5fd4ff, COLOR_SALIDA = 0x50ffa0;
const RADIO_SALIDA = 0.8;

export class Mecanismos {
  constructor(nivel, assets, grupo) {
    this.nivel = nivel;
    this.tiempo = 0;
    this.puertas = nivel.puertas.map((p) => ({ p, hoja: this.crearHoja(p, assets, grupo), abriendo: false, t: 0, avisada: false }));
    this.haz = nivel.salida && this.crearSalida(nivel.salida, grupo);
  }

  crearHoja(p, { texturas }, grupo) {
    const { x0, x1, z0, z1 } = p;
    const ancho = p.cruzaX ? z1 - z0 : x1 - x0;
    const geo = new THREE.BoxGeometry(ancho, ALTO_PUERTA, 0.86);
    // las trampas se ven como la pared: no avisan de lo que esconden
    const material = p.alTomar
      ? new THREE.MeshLambertMaterial({ map: texturas.pared, color: this.nivel.datos.colores?.pared ?? 0xffffff })
      : new THREE.MeshLambertMaterial({
        map: texturas.puerta, emissiveMap: texturas.puertaEmisivo, emissive: p.llave ? LLAVES[p.llave].color : COLOR_NORMAL,
      });
    if (p.llave) material.color.lerp(new THREE.Color(LLAVES[p.llave].color), 0.65).multiplyScalar(1.6); // la hoja también lleva su color
    if (p.alTomar) { // la textura de la pared, 1 vez por unidad
      const uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * ancho, uv.getY(i) * ALTO_PUERTA);
    }
    const hoja = new THREE.Mesh(geo, material);
    hoja.position.set((x0 + x1) / 2, p.base + ALTO_PUERTA / 2, (z0 + z1) / 2);
    if (p.cruzaX) hoja.rotation.y = Math.PI / 2;
    grupo.add(hoja);
    return hoja;
  }

  /** Plataforma luminosa con un haz de luz que se ve desde lejos. */
  crearSalida({ x, z }, grupo) {
    const y = this.nivel.altura(x, z, 99), alto = this.nivel.alturaPared - y;
    const disco = new THREE.Mesh(new THREE.CylinderGeometry(RADIO_SALIDA, RADIO_SALIDA + 0.1, 0.06, 24), new THREE.MeshBasicMaterial({ color: COLOR_SALIDA }));
    disco.position.set(x, y + 0.03, z);
    const haz = new THREE.Mesh(
      new THREE.CylinderGeometry(RADIO_SALIDA * 0.9, RADIO_SALIDA * 0.9, alto, 24, 1, true),
      new THREE.MeshBasicMaterial({ color: COLOR_SALIDA, transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }),
    );
    haz.position.set(x, y + alto / 2, z);
    grupo.add(disco, haz);
    return haz;
  }

  /** Se recogió una llave: se abren las trampas y los atajos que dependían de ella. */
  alTomar(llave, ctx) {
    for (const o of this.puertas) if (o.p.alTomar === llave) this.abrir(o, ctx);
  }

  abrir(o, ctx) {
    if (o.abriendo) return;
    o.abriendo = true;
    const { x0, x1, z0, z1 } = o.p;
    ctx.sfx.puerta(Math.max(0.25, 1 - Math.hypot((x0 + x1) / 2 - ctx.jugador.pos.x, (z0 + z1) / 2 - ctx.jugador.pos.z) / 25));
  }

  actualizar(dt, ctx) {
    this.tiempo += dt;
    const { jugador } = ctx;
    for (const o of this.puertas) {
      if (o.t >= 1) continue;
      if (o.abriendo) this.subir(o, dt, ctx);
      else if (!o.p.alTomar) this.acercarse(o, ctx);
    }
    const { salida } = this.nivel;
    if (!salida) return;
    this.haz.material.opacity = 0.22 + 0.08 * Math.sin(this.tiempo * 3);
    if (jugador.vivo && Math.hypot(jugador.pos.x - salida.x, jugador.pos.z - salida.z) < RADIO_SALIDA
      && Math.abs(jugador.pies - this.nivel.altura(salida.x, salida.z, 99)) < 0.3) ctx.alSalir();
  }

  acercarse(o, ctx) {
    const { p } = o, { pos, pies } = ctx.jugador;
    const d = Math.hypot(Math.max(p.x0 - pos.x, 0, pos.x - p.x1), Math.max(p.z0 - pos.z, 0, pos.z - p.z1));
    if (d > CERCA || Math.abs(pies - p.base) > 1) {
      if (d > CERCA + 0.5) o.avisada = false;
      return;
    }
    if (!p.llave || ctx.llaves.has(p.llave)) return this.abrir(o, ctx);
    if (o.avisada) return;
    o.avisada = true;
    ctx.sfx.cerrada();
    ctx.hud.aviso(`Necesitas la ${LLAVES[p.llave].nombre.toLowerCase()}`);
  }

  /** Pone la hoja a su altura según `t`. Devuelve true si con eso acaba de dejar pasar. */
  colocarHoja(o, ctx) {
    o.hoja.position.y = o.p.base + ALTO_PUERTA / 2 + o.t * o.t * (3 - 2 * o.t) * ALTO_PUERTA;
    if (o.t === 1) o.hoja.visible = false; // quedó dentro del dintel
    if (o.t < PASO_LIBRE || o.p.abierta) return false;
    this.nivel.abrirPuerta(o.p);
    ctx.flujoDe().refrescar(o.p.celdas);
    return true;
  }

  /** Puertas de una partida guardada. Las que iban a medias siguen subiendo: al dejar pasar despiertan a los de la trampa. */
  restaurar(puertas, ctx) {
    puertas.forEach((guardada, i) => {
      Object.assign(this.puertas[i], guardada);
      this.colocarHoja(this.puertas[i], ctx);
    });
  }

  subir(o, dt, ctx) {
    o.t = Math.min(1, o.t + dt / DURACION);
    if (!this.colocarHoja(o, ctx) || !o.p.alTomar) return;
    const x = (o.p.x0 + o.p.x1) / 2, z = (o.p.z0 + o.p.z1) / 2;
    for (const e of ctx.enemigos) if (e.vivo && Math.hypot(e.pos.x - x, e.pos.z - z) < 4) e.despertar(ctx);
  }
}
