// Escopeta de doble cañón: impacto instantáneo con perdigones en un cono.
// Dispara los dos cañones a la vez (2 cartuchos) y luego se abre para recargar.
// Especial: un estallido enorme justo delante del cañón.
import * as THREE from 'three/webgpu';
import { Arma, BOCA } from './arma.js';
import { lanzarRayo } from './rayo.js';

const derecha = new THREE.Vector3();
const arriba = new THREE.Vector3();

export class Escopeta extends Arma {
  /** Basta con 1 cartucho: dispara solo un cañón. */
  puedeDisparar(ctx) {
    return ctx.inventario.hay(this.def.municion, 1);
  }

  consumir(ctx) {
    ctx.inventario.gastar(this.def.municion, this.canones);
  }

  disparar(ctx) {
    const d = this.def;
    this.canones = Math.min(2, Math.floor(ctx.inventario.municion[d.municion]));
    const origen = this.camara.position.clone();
    const adelante = this.direccionApuntada(ctx, origen);
    derecha.set(1, 0, 0).applyQuaternion(this.camara.quaternion);
    arriba.set(0, 1, 0).applyQuaternion(this.camara.quaternion);

    // daño acumulado por enemigo: así cada uno recibe un solo golpe (un destello, un dado de dolor)
    const golpes = new Map();
    for (let i = 0; i < d.perdigonesPorCanon * this.canones; i++) {
      // punto uniforme dentro de un disco: ρ = R·√u (si no, se amontonan en el centro)
      const rho = d.apertura * Math.sqrt(Math.random());
      const phi = Math.random() * Math.PI * 2;
      const dir = adelante.clone()
        .addScaledVector(derecha, Math.tan(rho * Math.cos(phi)))
        .addScaledVector(arriba, Math.tan(rho * Math.sin(phi) * 0.7)) // un poco más abierta en horizontal
        .normalize();
      const impacto = lanzarRayo(ctx, origen, dir, d.alcance);
      if (impacto.enemigo) {
        const danio = d.danio[0] + Math.random() * (d.danio[1] - d.danio[0]);
        golpes.set(impacto.enemigo, (golpes.get(impacto.enemigo) ?? 0) + danio);
      }
      ctx.proyectiles.chispa(impacto.punto.addScaledVector(dir, -0.05), impacto.enemigo ? 0.22 : 0.15);
    }
    for (const [enemigo, danio] of golpes) enemigo.herir(Math.round(danio), ctx);

    this.destello(ctx, 0xffa040, 6);
    ctx.sfx.escopeta();
    ctx.hacerRuido(origen, d.ruido);
    this.avisar(ctx, { origen, direccion: adelante, canones: this.canones });
  }

  especial(ctx) {
    const e = this.def.especial;
    const origen = this.camara.position.clone();
    const dir = this.direccionApuntada(ctx, origen);
    // el centro del daño va delante de ti, sin meterse en la pared
    const { t } = lanzarRayo(ctx, origen, dir, e.distancia);
    const centro = origen.clone().addScaledVector(dir, Math.max(0, t - 0.15));
    ctx.explosiones.daniar(centro, { radio: e.radioExplosion, danio: e.danio, autodanio: 0 }, ctx);
    ctx.explosiones.llamarada(BOCA.clone().multiplyScalar(1.8), 2); // en la línea de la boca, un poco más lejos

    this.destello(ctx, 0xffa040, 14);
    ctx.sfx.explosionGrande();
    ctx.hacerRuido(origen, 28);
    this.avisar(ctx, { origen, direccion: dir, especial: true });
  }

  /** 3 cuadros: disparo (0–0.09 s), abierta recargando (0.35–0.8 s), reposo. */
  get cuadro() {
    if (this.desdeDisparo < 0.09) return 1;
    if (this.desdeDisparo > 0.35 && this.desdeDisparo < 0.8) return 2;
    return 0;
  }

  get retroceso() {
    const t = this.desdeDisparo;
    if (this.desdeEspecial < 0.3) return 45 * (1 - this.desdeEspecial / 0.3); // coz
    if (t < 0.09) return 14;
    if (t > 0.3 && t < 0.85) return 10; // al abrirla, baja un poco
    return 0;
  }

  /** Sonido de recarga al abrir y cerrar. */
  actualizar(dt, entrada, ctx) {
    const antes = this.desdeDisparo;
    super.actualizar(dt, entrada, ctx);
    const ahora = this.desdeDisparo;
    if (antes < 0.35 && ahora >= 0.35) ctx.sfx.recargaEscopeta(false);
    if (antes < 0.8 && ahora >= 0.8) ctx.sfx.recargaEscopeta(true);
  }
}
