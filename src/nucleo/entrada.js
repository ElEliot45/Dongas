// Estado del teclado y el ratón.
export class Entrada {
  constructor() {
    this.teclas = {};
    this.disparando = false;

    addEventListener('keydown', (e) => (this.teclas[e.code] = true));
    addEventListener('keyup', (e) => (this.teclas[e.code] = false));
    addEventListener('mousedown', (e) => e.button === 0 && (this.disparando = true));
    addEventListener('mouseup', (e) => e.button === 0 && (this.disparando = false));
    addEventListener('blur', () => {
      this.teclas = {};
      this.disparando = false;
    });
  }

  get adelante() { return this.teclas.KeyW || this.teclas.ArrowUp ? 1 : 0; }
  get atras() { return this.teclas.KeyS || this.teclas.ArrowDown ? 1 : 0; }
  get izquierda() { return this.teclas.KeyA || this.teclas.ArrowLeft ? 1 : 0; }
  get derecha() { return this.teclas.KeyD || this.teclas.ArrowRight ? 1 : 0; }
  get corriendo() { return !!(this.teclas.ShiftLeft || this.teclas.ShiftRight); }
}
