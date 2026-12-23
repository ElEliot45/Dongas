// Habla con el servidor. No sabe nada de Three.js ni del juego.
import { codificar, decodificar, HZ, RUTA } from './protocolo.js';

export class Conexion {
  /** @param manejadores { bienvenida, entra, sale, foto, corregir, error, cerrada, ... }: uno por tipo de mensaje */
  constructor(manejadores) {
    this.manejadores = manejadores;
    this.acumulado = 0;
    this.lista = false; // true cuando ya estamos dentro de una sala
  }

  /** `saludo` es el primer mensaje: ['crear', {...}] o ['unir', {...}] */
  conectar(saludo) {
    const esquema = location.protocol === 'https:' ? 'wss' : 'ws';
    this.ws = new WebSocket(`${esquema}://${location.host}${RUTA}`);
    this.ws.onopen = () => this.ws.send(codificar(...saludo));
    this.ws.onmessage = (e) => {
      const m = decodificar(e.data);
      if (!m) return;
      if (m.t === 'bienvenida') this.lista = true;
      this.manejadores[m.t]?.(m);
    };
    this.ws.onclose = () => {
      this.lista = false;
      this.manejadores.cerrada?.();
    };
  }

  enviar(tipo, datos) {
    if (this.lista && this.ws.readyState === WebSocket.OPEN) this.ws.send(codificar(tipo, datos));
  }

  /** Llamar en cada frame: solo envía HZ veces por segundo. */
  enviarEstado(dt, estado) {
    this.acumulado += dt;
    if (this.acumulado < 1 / HZ) return;
    this.acumulado %= 1 / HZ;
    this.enviar('estado', estado);
  }
}
