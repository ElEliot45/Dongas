// Hoja gemela: espada de energía de dos hojas. Golpea en un cono frente a ti
// (producto punto) y, durante el golpe, desvía el plasma enemigo.
// Especial: embestida que corta a todos los que encuentra en su camino.
import * as THREE from 'three/webgpu';
import { Arma } from './arma.js';

const adelante = new THREE.Vector3();

// Animaciones: [hasta qué segundo, cuadro de la hoja]
const SACAR = [[0.18, 5], [0.25, 6], [0.34, 7]];
// se alza a la derecha y corta en diagonal hacia abajo a la izquierda
const GOLPE = [[0.045, 1], [0.095, 2], [0.145, 3], [0.21, 4]];
const FIN_GOLPE = 0.21, REGRESO = 0.2; // al terminar vuelve a subir desde abajo
const ENCENDIDO = 0.18;                // segundo en que brotan las hojas

const cuadroEn = (animacion, t) => animacion.find(([hasta]) => t < hasta)?.[1] ?? 0;

export class Espada extends Arma {
  constructor(id, def, camara) {
    super(id, def, camara);
    this.yaGolpeo = true; // que no golpee al sacarla
    this.desdeSacar = 99;
    this.cortados = new Set(); // enemigos ya heridos en esta embestida
  }

  alSacar() {
    this.desdeSacar = 0;
    this.desdeDisparo = this.desdeEspecial = 99; // que no siga un golpe anterior
    this.yaGolpeo = true;
  }

  /** Mientras se saca: al encenderse, zumbido y destello verde. */
  enReposo(dt, ctx) {
    super.enReposo(dt, ctx);
    this.enfriamiento -= dt; // la espera también corre mientras la sacas
    const antes = this.desdeSacar;
    this.desdeSacar += dt;
    if (antes < ENCENDIDO && this.desdeSacar >= ENCENDIDO) {
      ctx.sfx.encenderEspada();
      this.destello(ctx, 0x40ffa0, 5);
    }
  }

  alGuardar() {
    this.desdeSacar = 99; // guardada a medias: que no se encienda sola
  }

  /** El daño se aplica en actualizar(), cuando la hoja "llega" (momentoGolpe). */
  disparar(ctx) {
    this.yaGolpeo = false;
    ctx.sfx.espada();
    this.avisar(ctx, { origen: this.camara.position, direccion: this.camara.getWorldDirection(new THREE.Vector3()) });
  }

  actualizar(dt, entrada, ctx) {
    this.desdeSacar += dt;
    super.actualizar(dt, entrada, ctx);
    if (this.desdeEspecial <= this.def.especial.duracion + dt) this.cortarAlPasar(ctx);
    if (!this.yaGolpeo && this.desdeDisparo >= this.def.momentoGolpe) {
      this.yaGolpeo = true;
      this.golpear(ctx);
    }
  }

  especial(ctx) {
    const e = this.def.especial;
    this.camara.getWorldDirection(adelante);
    ctx.jugador.embestir(adelante, e.distancia, e.duracion);
    this.cortados.clear();
    this.yaGolpeo = true;
    ctx.sfx.embestida();
    ctx.hacerRuido(this.camara.position, e.ruido);
    this.avisar(ctx, { origen: this.camara.position, direccion: adelante, especial: true });
  }

  /** Durante la embestida hiere una sola vez a cada enemigo que quede al alcance. */
  cortarAlPasar(ctx) {
    const e = this.def.especial;
    const yo = this.camara.position;
    this.destello(ctx, 0x40ffa0, 5);
    for (const enemigo of ctx.enemigos) {
      if (!enemigo.vivo || this.cortados.has(enemigo)) continue;
      if (Math.hypot(enemigo.pos.x - yo.x, enemigo.pos.z - yo.z) > e.alcance + enemigo.tipo.radio) continue;
      const [g0, g1] = enemigo.tipo.golpe;
      if (enemigo.pos.y + g1 < ctx.jugador.pies - 0.2 || enemigo.pos.y + g0 > yo.y + 0.5) continue;
      if (!ctx.nivel.lineaDeVision(yo.x, yo.z, enemigo.pos.x, enemigo.pos.z)) continue;
      this.cortados.add(enemigo);
      enemigo.herir(Math.round(e.danio[0] + Math.random() * (e.danio[1] - e.danio[0])), ctx);
      ctx.proyectiles.chispa(new THREE.Vector3(enemigo.pos.x, enemigo.centroY, enemigo.pos.z), 0.5);
      ctx.sfx.impactoEspada();
    }
  }

  get ocupada() { return this.desdeEspecial < this.def.especial.duracion; }

  golpear(ctx) {
    const d = this.def;
    this.camara.getWorldDirection(adelante);
    adelante.y = 0;
    adelante.normalize();
    const cosLimite = Math.cos(d.anguloMedio); // comparar cosenos evita calcular acos
    const yo = this.camara.position;
    const piesY = ctx.jugador.pies;
    let acerto = false;

    for (const e of ctx.enemigos) {
      if (!e.vivo) continue;
      const vx = e.pos.x - yo.x, vz = e.pos.z - yo.z;
      const dist = Math.hypot(vx, vz);
      if (dist > d.alcance + e.tipo.radio) continue;
      // cos θ = (adelante · v) / |v|   (si está casi encima, cuenta como delante)
      if (dist > 0.2 && (adelante.x * vx + adelante.z * vz) / dist < cosLimite) continue;
      // que la franja de golpe del enemigo quede a la altura de la hoja (pies..ojos+0.5)
      const [g0, g1] = e.tipo.golpe;
      if (e.pos.y + g1 < piesY - 0.2 || e.pos.y + g0 > yo.y + 0.5) continue;
      if (!ctx.nivel.lineaDeVision(yo.x, yo.z, e.pos.x, e.pos.z)) continue;
      e.herir(Math.round(d.danio[0] + Math.random() * (d.danio[1] - d.danio[0])), ctx);
      acerto = true;
    }

    // la hoja desvía el plasma enemigo que esté dentro del cono
    const desviados = ctx.proyectiles.desviarEnCono(yo, adelante, d.alcance + 0.6, cosLimite);

    if (acerto || desviados) ctx.sfx.impactoEspada();
    this.destello(ctx, 0x40ffa0, acerto ? 4 : 2);
    ctx.hacerRuido(yo, d.ruido);
  }

  /** Reloj del golpe. La embestida usa el mismo corte, pero ya con la hoja en alto. */
  get tiempoGolpe() {
    const embistiendo = this.desdeEspecial <= this.desdeDisparo;
    return this.desdeDisparo + (embistiendo ? GOLPE[0][0] : 0);
  }

  get cuadro() {
    if (this.tiempoGolpe < FIN_GOLPE) return cuadroEn(GOLPE, this.tiempoGolpe);
    // si un click interrumpió la animación de sacar, manda el golpe
    return this.desdeDisparo < this.desdeSacar ? 0 : cuadroEn(SACAR, this.desdeSacar);
  }

  /** Tras el corte la hoja salió por abajo: vuelve a subir frenando. */
  get retroceso() {
    const t = (this.tiempoGolpe - FIN_GOLPE) / REGRESO;
    return t < 0 || t >= 1 ? 0 : innerHeight * 0.45 * (1 - t) ** 2;
  }

  /** La mano libre asoma tras el encendido y, en cada golpe, se recoge un poco. */
  get bajadaMano() {
    const sale = Math.min(1, Math.max(0, (this.desdeSacar - ENCENDIDO) / 0.25));
    const g = this.tiempoGolpe / (FIN_GOLPE + REGRESO);
    return (1 - sale) ** 2 + (g < 1 ? Math.sin(g * Math.PI) * 0.3 : 0);
  }
}
