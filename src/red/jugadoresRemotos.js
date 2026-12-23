// Dibuja a los demás jugadores de la sala: sprites con 8 vistas, uno por color.
import * as THREE from 'three/webgpu';
import { CONFIG } from '../config.js';
import { Billboard } from '../entidades/sprite.js';
import { textura } from '../nucleo/assets.js';
import { COLORES } from './colores.js';
import { muestrear, vistaDesde } from './interpolacion.js';
import { RETRASO_MS } from './protocolo.js';

const TAMANO = 0.92;            // lado del cuadro: el muñeco llega a los 0.85 de alturaCuerpo
const CUADROS = 6, VISTAS = 8;  // ver tools/jugadores.mjs
const QUIETO = 0, PASOS = [1, 2], DISPARO = 3, DOLOR = 4, MUERTO = 5;
const RADIO = 0.24;             // un poco más que el cuerpo, para que acertar no sea tan difícil
const ZANCADA = 0.55;           // metros que avanza con cada paso
const VELOCIDAD_MINIMA = 0.3;   // m/s: por debajo se le ve quieto

/** Hojas de sprites: cada color se descarga solo si alguien lo lleva. */
const materiales = new Map();
function materialDe(color) {
  const { id } = COLORES[color];
  if (!materiales.has(id)) {
    const material = new THREE.MeshBasicMaterial({ alphaTest: 0.5, visible: false });
    textura(`sprites/jugadores/${id}.png`, { mipmaps: false }).then((mapa) => {
      Object.assign(material, { map: mapa, visible: true, needsUpdate: true });
    }).catch((error) => console.error(`No se pudo cargar el jugador ${id}`, error));
    materiales.set(id, material);
  }
  return materiales.get(id);
}

/**
 * Otro jugador. Tiene la misma forma que un Enemigo (pos, tipo, vivo, contiene, herir...),
 * así que las armas le aciertan sin saber que es una persona.
 */
class Remoto {
  constructor({ id, nombre, color, muerto = false }, escena) {
    Object.assign(this, { id, nombre, color, muerto });
    this.sprite = new Billboard(null, {
      cuadros: CUADROS, filas: VISTAS, ancho: TAMANO, alto: TAMANO, material: materialDe(color),
    });
    this.sprite.mesh.visible = false; // hasta recibir su primera posición
    escena.add(this.sprite.mesh);
    this.tipo = { radio: RADIO, golpe: [0, CONFIG.jugador.alturaCuerpo] };
    this.historial = [];
    this.a = this.p = 0;                       // hacia dónde mira: giro e inclinación
    this.recorrido = this.velocidad = 0;
    this.disparando = this.dolor = this.sangrado = 0; // segundos que faltan
    this.laser = false;                        // tiene el láser encendido
    this.gigante = 0;                          // segundos de rayo gigante
    this.rayo = null;                          // rayo del blaster { desde, hasta, queda }
    this.danio = 0;                            // el que le hiciste y falta avisar
  }

  get pos() { return this.sprite.mesh.position; }
  get vivo() { return !this.muerto && this.sprite.mesh.visible; }
  get centroY() { return this.pos.y + 0.45; }
  /** Para los mensajes: "Ana (Rojo)". */
  get apodo() { return `${this.nombre} (${COLORES[this.color].nombre})`; }

  distanciaA(jugador) { return Math.hypot(jugador.pos.x - this.pos.x, jugador.pos.z - this.pos.z); }

  contiene(p, margen = 0.08) {
    return Math.hypot(p.x - this.pos.x, p.z - this.pos.z) < RADIO + margen
      && p.y >= this.pos.y && p.y <= this.pos.y + CONFIG.jugador.alturaCuerpo;
  }

  /** Le diste: sangra ya, y el daño se manda al servidor, que es quien decide. */
  herir(danio, ctx) {
    if (!this.vivo || danio <= 0) return;
    this.danio += danio;
    this.sangrar(ctx, danio);
  }

  sangrar(ctx, danio) {
    this.dolor = 0.12;
    if (this.sangrado > 0) return; // el láser hiere en cada cuadro: no tantas gotas
    this.sangrado = 0.08;
    ctx.sangre.salpicar({ x: this.pos.x, y: this.centroY, z: this.pos.z }, Math.min(16, 4 + danio / 6));
  }

  morir(ctx) {
    this.muerto = true;
    this.laser = false;
    this.gigante = this.danio = 0;
    this.rayo = null;
    ctx.sangre.salpicar({ x: this.pos.x, y: this.centroY, z: this.pos.z }, 26);
  }

  revivir() {
    this.muerto = false;
    this.historial.length = 0;        // que no cruce el mapa deslizándose
    this.sprite.mesh.visible = false; // hasta que llegue su nueva posición
  }

  actualizar(dt, ms, camara) {
    for (const k of ['disparando', 'dolor', 'sangrado']) this[k] = Math.max(0, this[k] - dt);
    const m = muestrear(this.historial, ms);
    if (!m) return;
    const { mesh } = this.sprite;
    // los pasos siguen a la distancia recorrida; la velocidad se suaviza para que no parpadee
    const avance = mesh.visible ? Math.hypot(m.x - mesh.position.x, m.z - mesh.position.z) : 0;
    this.recorrido += avance;
    if (dt > 0) this.velocidad += (avance / dt - this.velocidad) * Math.min(1, dt * 12);
    mesh.visible = true;
    mesh.position.set(m.x, m.y, m.z);
    this.a = m.a;
    this.p = m.p ?? 0;
    this.sprite.cuadro(this.cuadro, vistaDesde(camara.position.x - m.x, camara.position.z - m.z, m.a));
    this.sprite.mirarA(camara);
  }

  get cuadro() {
    if (this.muerto) return MUERTO;
    if (this.dolor > 0) return DOLOR;
    if (this.disparando > 0) return DISPARO;
    return this.velocidad < VELOCIDAD_MINIMA ? QUIETO : PASOS[Math.floor(this.recorrido / ZANCADA) % 2];
  }
}

export class JugadoresRemotos {
  constructor(escena, camara) {
    this.escena = escena;
    this.camara = camara;
    this.lista = new Map(); // id → Remoto
    this.blancos = [];      // los mismos, en una lista que se mantiene al día (ctx.enemigos en duelo, ctx.companeros en cooperativo)
    this.desfase = Infinity; // reloj local - reloj del servidor
  }

  agregar(datos) {
    if (this.lista.has(datos.id)) return;
    const r = new Remoto(datos, this.escena);
    this.lista.set(datos.id, r);
    this.blancos.push(r);
  }

  quitar(id) {
    const r = this.lista.get(id);
    if (!r) return;
    r.sprite.destruir(); // el material se queda: lo puede usar otro
    this.lista.delete(id);
    this.blancos.splice(this.blancos.indexOf(r), 1);
  }

  vaciar() {
    for (const id of [...this.lista.keys()]) this.quitar(id);
  }

  recibirFoto({ ms, j }) {
    this.desfase = Math.min(this.desfase, performance.now() - ms);
    for (const [id, x, y, z, a, p] of j) {
      const r = this.lista.get(id); // el jugador local no está en la lista
      if (!r) continue;
      r.historial.push({ ms, x, y, z, a, p });
      if (r.historial.length > 20) r.historial.shift(); // 1 segundo
    }
  }

  /** Instante que toca dibujar, en el reloj del servidor. */
  get reloj() { return performance.now() - this.desfase - RETRASO_MS; }

  actualizar(dt) {
    const ms = this.reloj;
    for (const r of this.blancos) r.actualizar(dt, ms, this.camara);
  }
}
