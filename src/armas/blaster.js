// Blaster de plasma: dispara proyectiles y gasta energía propia que se recarga sola.
// Especial: descarga toda la energía en un rayo grueso que atraviesa enemigos.
import * as THREE from 'three/webgpu';
import { Arma, BOCA } from './arma.js';
import { Haz, texturaRayo } from './haz.js';
import { lanzarRayoPerforante } from './rayo.js';


export class Blaster extends Arma {
  constructor(id, def, camara) {
    super(id, def, camara);
    this.energia = def.energiaMax;
    this.haz = new Haz(texturaRayo(0x2090ff), { ancho: 0.6, punta: 0.2, repeticion: 0.5, volumen: 0x2090ff });
    this.inicio = new THREE.Vector3();
    this.fin = new THREE.Vector3();
  }

  /** Mallas que main.js añade a la escena. */
  get mallas() { return [this.haz.objeto]; }

  get porcentaje() { return this.energia / this.def.energiaMax; }

  puedeDisparar() { return this.energia >= this.def.costoEnergia; }
  consumir() { this.energia -= this.def.costoEnergia; }

  actualizar(dt, entrada, ctx) {
    super.actualizar(dt, entrada, ctx);
    this.recargar(dt);
    this.animarHaz();
  }

  enReposo(dt, ctx) {
    super.enReposo(dt, ctx);
    this.animarHaz();
  }

  /** El rayo ya hizo su daño: aquí solo se adelgaza hasta desaparecer. */
  animarHaz() {
    const queda = 1 - this.desdeEspecial / this.def.especial.duracion;
    this.haz.visible = queda > 0;
    if (queda <= 0) return;
    this.haz.colocar(this.camara, this.inicio, this.fin, queda);
    this.haz.fluir(this.desdeEspecial * 5);
  }

  puedeEspecial() { return this.energia >= this.def.especial.energiaMinima; }
  consumirEspecial() { this.energia = 0; }

  especial(ctx) {
    const e = this.def.especial;
    const origen = this.camara.position.clone();
    const dir = this.direccionApuntada(ctx, origen);
    const { punto, enemigos } = lanzarRayoPerforante(ctx, origen, dir, e.alcance, e.radio);
    for (const enemigo of enemigos) enemigo.herir(Math.round(e.danio * this.porcentaje), ctx);

    this.camara.localToWorld(this.inicio.copy(BOCA));
    this.fin.copy(punto);
    ctx.proyectiles.chispa(punto.addScaledVector(dir, -0.1), 1, 'jugador');
    this.destello(ctx, 0x66ccff, 12);
    ctx.sfx.rayoGrande();
    ctx.hacerRuido(origen, e.ruido);
    this.avisar(ctx, { origen, direccion: dir, especial: true });
  }

  get cuadro() { return this.desdeEspecial < this.def.especial.duracion ? 1 : super.cuadro; }

  get retroceso() {
    const t = this.desdeEspecial / this.def.especial.duracion;
    return t < 1 ? 26 * (1 - t) : super.retroceso;
  }

  /** La energía se recarga aunque el blaster esté guardado (lo llama el inventario). */
  recargar(dt) {
    const d = this.def;
    if (this.desdeDisparo > d.retrasoRecarga) {
      this.energia = Math.min(d.energiaMax, this.energia + d.recargaPorSegundo * dt);
    }
  }

  disparar(ctx) {
    const d = this.def;
    const origen = this.camara.position.clone();
    origen.y -= 0.08;
    const dir = this.direccionApuntada(ctx, origen);
    origen.addScaledVector(dir, 0.3);

    const [min, max] = d.danio;
    ctx.proyectiles.disparar({
      desde: origen,
      direccion: dir,
      velocidad: d.velocidad,
      danio: Math.round(min + Math.random() * (max - min)),
      delJugador: true,
    });

    this.destello(ctx, 0x66ccff, 4);
    ctx.sfx.disparo();
    ctx.hacerRuido(this.camara.position, d.ruido);
    this.avisar(ctx, { origen, direccion: dir });
  }
}
