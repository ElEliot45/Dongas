// Inventario: qué armas tienes, cuánta munición, cuál está en la mano y la
// animación de cambio (bajar el arma vieja, subir la nueva).
import * as THREE from 'three/webgpu';
import { ARMAS, MUNICION, ORDEN } from './definiciones.js';

const DURACION_CAMBIO = 0.15; // segundos de cada fase (bajar / subir)
const SACAR_MINIMO = 0.3;     // desde aquí, un click interrumpe la animación de sacar
const suave = (t) => t * t * (3 - 2 * t); // smoothstep
const mod = (a, n) => ((a % n) + n) % n;  // módulo que funciona con negativos

export class Inventario {
  /** @param armas  objeto { id: instancia de Arma } */
  constructor(armas, camara) {
    this.armas = armas;
    this.tiene = new Set(['blaster']);
    this.municion = Object.fromEntries(Object.keys(MUNICION).map((t) => [t, 0]));
    this.actual = 'blaster';
    this.pendiente = null;
    this.fase = 'lista'; // 'lista' | 'bajando' | 'subiendo'
    this.t = 0;

    // una sola luz para todas las armas: solo cambian color e intensidad
    // (crear luces nuevas obliga a recompilar los shaders)
    this.luz = new THREE.PointLight(0x66ccff, 0, 7, 1.5);
    this.luz.position.set(0, -0.1, -0.6);
    camara.add(this.luz);
  }

  get arma() { return this.armas[this.actual]; }
  get def() { return ARMAS[this.actual]; }

  /** Segundos que tarda en sacarse el arma actual (la espada tiene su propia animación). */
  get duracionSacar() { return this.def.duracionSacar ?? DURACION_CAMBIO; }

  /** Subida del arma, 0..1: siempre dura DURACION_CAMBIO, aunque la animación siga. */
  get subida() { return Math.min(1, (this.t * this.duracionSacar) / DURACION_CAMBIO); }

  hay(tipo, cantidad) {
    return tipo === null || this.municion[tipo] >= cantidad;
  }

  gastar(tipo, cantidad) {
    if (tipo) this.municion[tipo] = Math.max(0, this.municion[tipo] - cantidad);
  }

  /** Devuelve true si la recogió (false si ya estaba lleno). */
  agregarMunicion(tipo, cantidad) {
    const antes = this.municion[tipo];
    this.municion[tipo] = Math.min(MUNICION[tipo].max, antes + cantidad);
    return this.municion[tipo] !== antes;
  }

  /** Devuelve true si sirvió de algo (arma nueva o munición). */
  darArma(id) {
    const nueva = !this.tiene.has(id);
    this.tiene.add(id);
    const def = ARMAS[id];
    const conMunicion = def.municion ? this.agregarMunicion(def.municion, def.municionInicial ?? 0) : false;
    if (nueva) this.seleccionar(id); // al recoger un arma nueva, la sacas
    return nueva || conMunicion;
  }

  seleccionar(id) {
    if (!this.tiene.has(id) || id === this.pendiente || this.arma.ocupada) return;
    if (id === this.actual && this.fase === 'lista') return;
    this.pendiente = id === this.actual ? null : id;
    if (this.fase === 'lista') {
      this.fase = 'bajando';
      this.t = 0;
    } else if (this.fase === 'subiendo' && this.pendiente) {
      // estaba subiendo la anterior: baja desde donde está
      this.t = 1 - this.subida;
      this.fase = 'bajando';
    }
  }

  ciclar(direccion) {
    const disponibles = ORDEN.filter((id) => this.tiene.has(id));
    const i = disponibles.indexOf(this.pendiente ?? this.actual);
    this.seleccionar(disponibles[mod(i + direccion, disponibles.length)]);
  }

  actualizar(dt, entrada, ctx) {
    // 1) selección con teclas 1..5 y rueda
    ORDEN.forEach((id, i) => {
      if (entrada.fuePulsada(`Digit${i + 1}`) || entrada.fuePulsada(`Numpad${i + 1}`)) this.seleccionar(id);
    });
    if (entrada.rueda) this.ciclar(entrada.rueda);

    // 2) animación de cambio
    if (this.fase === 'bajando') {
      this.t += dt / DURACION_CAMBIO;
      if (this.t >= 1) {
        this.arma.alGuardar(ctx);
        if (this.pendiente) this.actual = this.pendiente;
        this.pendiente = null;
        this.fase = 'subiendo';
        this.t = 0;
        this.arma.alSacar(ctx);
      }
    } else if (this.fase === 'subiendo') {
      this.t += dt / this.duracionSacar;
      const interrumpe = (entrada.disparando || entrada.especialPulsado) && this.t * this.duracionSacar >= SACAR_MINIMO;
      if (this.t >= 1 || interrumpe) {
        this.t = 0;
        this.fase = 'lista';
      }
    }

    // 3) solo dispara el arma lista en la mano
    if (this.fase === 'lista') this.arma.actualizar(dt, entrada, ctx);
    else this.arma.enReposo(dt, ctx);
    // el blaster recarga su energía aunque esté guardado
    if (this.actual !== 'blaster') this.armas.blaster.recargar(dt);
    for (const id in this.armas) if (id !== this.actual) this.armas[id].enReposo(dt, ctx);

    this.luz.intensity = Math.max(0, this.luz.intensity - dt * 40);
  }

  /** 0 = arma en su sitio, 1 = totalmente abajo (fuera de pantalla). */
  get desplazamiento() {
    if (this.fase === 'bajando') return suave(Math.min(this.t, 1));
    if (this.fase === 'subiendo') return 1 - suave(this.subida);
    return 0;
  }

  /** Lo que muestra el HUD en el contador de munición. */
  get lecturaMunicion() {
    const def = this.def;
    if (this.actual === 'blaster') return { tipo: 'barra', valor: this.arma.porcentaje, etiqueta: 'ENERGÍA' };
    if (!def.municion) return { tipo: 'nada', etiqueta: def.nombre.toUpperCase() };
    return {
      tipo: 'numero',
      valor: Math.ceil(this.municion[def.municion]),
      etiqueta: MUNICION[def.municion].nombre.toUpperCase(),
    };
  }

  /** Como al empezar: solo el blaster, cargado. */
  reiniciar(ctx) {
    this.arma.interrumpir(ctx);
    this.tiene = new Set(['blaster']);
    for (const tipo in this.municion) this.municion[tipo] = 0;
    this.armas.blaster.energia = this.armas.blaster.def.energiaMax;
    this.actual = 'blaster';
    this.pendiente = null;
    this.fase = 'subiendo';
    this.t = 0;
  }

  /** Copia de lo que llevas, para el siguiente nivel de la campaña o una partida guardada. */
  get equipo() {
    return { tiene: [...this.tiene], municion: { ...this.municion }, actual: this.pendiente ?? this.actual };
  }

  /** Pone un `equipo` guardado (después de reiniciar). */
  equipar({ tiene, municion, actual }) {
    this.tiene = new Set(tiene);
    Object.assign(this.municion, municion);
    this.actual = actual;
  }

  /** ¿Serviría de algo recoger esto? */
  leSirve(tipo, id) {
    const municion = tipo === 'arma' ? ARMAS[id].municion : id;
    return (tipo === 'arma' && !this.tiene.has(id)) || (!!municion && this.municion[municion] < MUNICION[municion].max);
  }

  /** Para pruebas desde la consola: juego.ctx.inventario.darTodo() */
  darTodo() {
    for (const id of ORDEN) this.tiene.add(id);
    for (const tipo in this.municion) this.municion[tipo] = MUNICION[tipo].max;
  }
}
