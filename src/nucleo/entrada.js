// Estado del teclado y el ratón (en móviles, ui/tactil.js escribe aquí lo mismo).
export class Entrada {
  constructor() {
    this.teclas = {};
    this.pulsadas = new Set(); // códigos pulsados en ESTE frame (sin la repetición automática)
    this.rueda = 0;            // -1, 0 o 1: hacia dónde giró la rueda en este frame
    this.disparando = false;
    this.especial = false;        // click derecho mantenido
    this.especialPulsado = false; // click derecho pulsado en ESTE frame
    this.palanca = null;          // la táctil: { x, y, correr } con x, y de -1 a 1 (y > 0 = adelante)

    addEventListener('keydown', (e) => {
      this.teclas[e.code] = true;
      // jugando, Tab muestra los puntos; en el menú sigue pasando de un botón a otro
      if (e.code === 'Tab' && document.body.classList.contains('jugando')) e.preventDefault();
      if (!e.repeat) this.pulsadas.add(e.code);
    });
    addEventListener('keyup', (e) => (this.teclas[e.code] = false));
    addEventListener('mousedown', (e) => e.button === 0 && (this.disparando = true));
    addEventListener('mouseup', (e) => e.button === 0 && (this.disparando = false));
    addEventListener('mousedown', (e) => e.button === 2 && (this.especial = this.especialPulsado = true));
    addEventListener('mouseup', (e) => e.button === 2 && (this.especial = false));
    addEventListener('contextmenu', (e) => e.preventDefault()); // el click derecho es del juego
    addEventListener('wheel', (e) => (this.rueda = Math.sign(this.rueda + Math.sign(e.deltaY))), { passive: true });
    addEventListener('blur', () => {
      this.teclas = {};
      this.soltarGatillos();
    });
  }

  get adelante() { return this.teclas.KeyW || this.teclas.ArrowUp ? 1 : Math.max(0, this.palanca?.y ?? 0); }
  get atras() { return this.teclas.KeyS || this.teclas.ArrowDown ? 1 : Math.max(0, -(this.palanca?.y ?? 0)); }
  get izquierda() { return this.teclas.KeyA || this.teclas.ArrowLeft ? 1 : Math.max(0, -(this.palanca?.x ?? 0)); }
  get derecha() { return this.teclas.KeyD || this.teclas.ArrowRight ? 1 : Math.max(0, this.palanca?.x ?? 0); }
  get corriendo() { return !!(this.teclas.ShiftLeft || this.teclas.ShiftRight || this.palanca?.correr); }

  /** ¿Se acaba de pulsar en este frame? (solo una vez aunque la mantengas) */
  fuePulsada(codigo) { return this.pulsadas.has(codigo); }

  soltarGatillos() {
    this.disparando = false;
    this.especial = false;
  }

  /** Llamar al FINAL de cada frame, después de que todos lean la entrada. */
  finDeFrame() {
    this.pulsadas.clear();
    this.rueda = 0;
    this.especialPulsado = false;
  }
}
