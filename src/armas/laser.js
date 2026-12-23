// Rayo láser continuo: mientras mantienes el click lanza un rayo cada frame,
// hace daño por segundo y dibuja una cinta brillante del arma al impacto.
// Especial: mantén el click derecho para cargar un rayo gigante de un segundo.
import * as THREE from 'three/webgpu';
import { Arma, BOCA } from './arma.js';
import { Haz, texturaRayo } from './haz.js';
import { lanzarRayo, lanzarRayoPerforante } from './rayo.js';

export class Laser extends Arma {
  constructor(id, def, camara, textura, texturaBrillo) {
    super(id, def, camara);
    this.activo = false;
    this.tiempoActivo = 0;
    this.haz = new Haz(textura, { ancho: 0.07 });

    this.carga = 0;      // 0..1
    this.gigante = 0;    // segundos que le quedan al rayo gigante
    this.hazGigante = new Haz(texturaRayo(0xff2070), { ancho: 1, punta: 0.15, repeticion: 0.5, volumen: 0xff2070 });
    // orbe de energía que crece en la boca del arma al cargar
    this.orbe = new THREE.Mesh(
      new THREE.PlaneGeometry(0.3, 0.3),
      new THREE.MeshBasicMaterial({
        map: texturaBrillo, color: 0xff70c0, transparent: true, depthWrite: false, depthTest: false,
        blending: THREE.AdditiveBlending, fog: false,
      }),
    );
    this.orbe.position.copy(BOCA);
    this.orbe.visible = false;
    camara.add(this.orbe);
  }

  /** Mallas que main.js añade a la escena. */
  get mallas() { return [this.haz.objeto, this.hazGigante.objeto]; }

  // El láser no usa la cadencia de la base: sobrescribe actualizar completo.
  actualizar(dt, entrada, ctx) {
    const d = this.def;
    this.enfriamiento -= dt;
    if (this.actualizarEspecial(dt, entrada, ctx)) {
      this.cambiarEstado(false, ctx);
      return;
    }

    const gasto = d.consumoPorSegundo * dt;
    const activo = entrada.disparando && ctx.inventario.municion[d.municion] > 0;
    if (entrada.disparando && !activo && !this.activo && this.enfriamiento <= 0) {
      ctx.sfx.sinEnergia();
      this.enfriamiento = 0.3;
    }
    this.cambiarEstado(activo, ctx);
    if (!activo) return;

    this.tiempoActivo += dt;
    ctx.inventario.gastar(d.municion, gasto); // queda con decimales: el HUD redondea
    const origen = this.camara.position.clone();
    const dir = this.direccionApuntada(ctx, origen);
    const impacto = lanzarRayo(ctx, origen, dir, d.alcance);
    // daño × dt: el mismo daño por segundo a 30 o a 144 FPS
    if (impacto.enemigo) impacto.enemigo.herir(d.danioPorSegundo * dt, ctx, { continuo: true });

    this.haz.colocar(this.camara, this.camara.localToWorld(BOCA.clone()), impacto.punto);
    this.haz.fluir(this.tiempoActivo * 6);
    if (Math.random() < dt * 20) ctx.proyectiles.chispa(impacto.punto.addScaledVector(dir, -0.05), 0.18, 'laser');

    this.destello(ctx, 0xff3c8c, 2.5);
    this.zumbido -= dt;
    if (this.zumbido <= 0) {
      ctx.sfx.laser();
      this.zumbido = 0.11;
    }
    this.ruido -= dt;
    if (this.ruido <= 0) {
      ctx.hacerRuido(origen, d.ruido);
      this.ruido = 0.5;
    }
  }

  /** Carga → rayo gigante. Devuelve true si el especial tiene ocupada el arma. */
  actualizarEspecial(dt, entrada, ctx) {
    const e = this.def.especial;
    if (this.gigante > 0) {
      this.dispararGigante(dt, ctx);
      return true;
    }
    if (!entrada.especial || this.enfriamiento > 0) {
      this.cancelarCarga(); // soltaste antes de tiempo: no gasta nada
      return false;
    }
    if (!ctx.inventario.hay(this.def.municion, e.costo)) {
      if (entrada.especialPulsado) this.negarEspecial(ctx);
      return false;
    }

    if (this.carga === 0) this.pulso = 0;
    this.carga += dt / e.tiempoCarga;
    this.orbe.visible = true;
    this.orbe.position.copy(BOCA); // BOCA se mueve con el balanceo del arma
    this.orbe.scale.setScalar(0.3 + this.carga * 1.2 + Math.random() * 0.15);
    this.destello(ctx, 0xff3c8c, this.carga * 4);
    this.pulso -= dt;
    if (this.pulso <= 0) {
      ctx.sfx.cargaLaser(this.carga);
      this.pulso = 0.1;
    }
    if (this.carga >= 1) {
      this.cancelarCarga();
      ctx.inventario.gastar(this.def.municion, e.costo);
      this.gigante = e.duracion;
      this.pulso = 0;
      ctx.sfx.rayoGrande();
      ctx.hacerRuido(this.camara.position, e.ruido);
      this.avisar(ctx, {
        origen: this.camara.position, direccion: this.camara.getWorldDirection(new THREE.Vector3()), especial: true,
      });
    }
    return true;
  }

  dispararGigante(dt, ctx) {
    const e = this.def.especial;
    const paso = Math.min(dt, this.gigante); // el último frame no regala daño
    this.gigante -= dt;
    const origen = this.camara.position.clone();
    const dir = this.direccionApuntada(ctx, origen);
    const { punto, enemigos } = lanzarRayoPerforante(ctx, origen, dir, e.alcance, e.radio);
    for (const enemigo of enemigos) enemigo.herir(e.danioPorSegundo * paso, ctx, { continuo: true });

    // aparece de golpe, vibra y se adelgaza al final
    const grosor = Math.min(1, Math.max(0, this.gigante) / 0.15) * (0.9 + Math.random() * 0.2);
    this.hazGigante.visible = this.gigante > 0;
    this.hazGigante.colocar(this.camara, this.camara.localToWorld(BOCA.clone()), punto, grosor);
    this.hazGigante.fluir((e.duracion - this.gigante) * 5);
    ctx.proyectiles.chispa(punto.addScaledVector(dir, -0.1), 0.5 + Math.random() * 0.4, 'laser');
    this.destello(ctx, 0xff3c8c, 9);

    this.pulso -= dt;
    if (this.pulso <= 0) {
      ctx.sfx.rayoGigante();
      this.pulso = 0.09;
    }
    if (this.gigante <= 0) {
      this.gigante = 0;
      this.enfriamiento = e.cadencia;
    }
  }

  cancelarCarga() {
    this.carga = 0;
    this.orbe.visible = false;
  }

  /** Mientras carga o dispara el gigante no se puede cambiar de arma. */
  get ocupada() { return this.gigante > 0 || this.carga > 0; }

  cambiarEstado(activo, ctx) {
    if (activo === this.activo) return;
    this.activo = activo;
    this.haz.visible = activo;
    this.zumbido = 0;
    this.ruido = 0;
    const origen = this.camara.position.clone();
    const direccion = this.camara.getWorldDirection(new THREE.Vector3());
    this.avisar(ctx, { origen, direccion, activo });
  }

  alGuardar(ctx) {
    this.cambiarEstado(false, ctx);
  }

  interrumpir(ctx) {
    super.interrumpir(ctx);
    this.cancelarCarga();
    this.gigante = 0;
    this.hazGigante.visible = false;
  }

  get cuadro() { return this.activo || this.gigante > 0 ? 1 : 0; }

  get retroceso() {
    if (this.gigante > 0) return 14 + Math.random() * 8;
    if (this.carga > 0) return this.carga * 6 * Math.random(); // tiembla cada vez más
    return this.activo ? 2 + Math.random() * 2 : 0;
  }
}
