// Balanceo al caminar del arma y de la mano libre en el HUD. Matemática pura.
//
// Para que no se vea tieso, cada parte va a su ritmo: el vaivén sigue los pasos,
// el giro llega un poco después y el estirón va al doble de velocidad (una vez
// por pie). Un resorte da la fuerza: al arrancar y al frenar se pasa un poco y vuelve.
const RIGIDEZ = 170, FRENO = 15; // resorte: aceleración = RIGIDEZ·(meta − x) − FRENO·v

const ARMA = { vaiven: 14, margenX: 20, margenY: 12, salto: 16, giro: 1.3, estiron: 0.02 };
const MANO = { vaiven: 14, margenX: 10, margenY: 11, salto: 14, giro: 2.4, estiron: 0.045 };

export class Balanceo {
  constructor() {
    this.fuerza = 0;
    this.velocidad = 0;
    this.arma = { x: 0, y: 0, giro: 0, estiron: 1 };
    this.mano = { x: 0, y: 0, giro: 0, estiron: 1 };
  }

  /**
   * @param fase  avanza con los pasos (jugador.fase)
   * @param meta  0..1, cuánto se está moviendo (jugador.balanceo)
   * @param alto  alto de la ventana: el movimiento crece con ella
   */
  actualizar(dt, fase, meta, alto) {
    this.velocidad += (RIGIDEZ * (meta - this.fuerza) - FRENO * this.velocidad) * dt;
    this.fuerza += this.velocidad * dt;
    const f = this.fuerza, k = (f * alto) / 1000;

    // `margenX` y `margenY` empujan cada sprite hacia su orilla: así nunca se le ve el borde cortado
    let p = ARMA;
    this.arma.x = (p.margenX + p.vaiven * Math.sin(fase)) * k;
    this.arma.y = (p.margenY + p.salto * Math.abs(Math.cos(fase))) * Math.max(0, k); // el rebote no lo levanta
    this.arma.giro = p.giro * Math.sin(fase - 0.7) * f;
    this.arma.estiron = 1 + p.estiron * Math.sin(2 * fase + 0.5) * f;

    p = MANO; // al revés que el arma, como los brazos al caminar
    this.mano.x = -(p.margenX + p.vaiven * Math.sin(fase)) * k;
    this.mano.y = (p.margenY + p.salto * Math.abs(Math.sin(fase))) * Math.max(0, k); // el rebote no lo levanta
    this.mano.giro = p.giro * Math.sin(fase - 1) * f;
    this.mano.estiron = 1 + p.estiron * Math.sin(2 * fase - 0.6) * f;
  }
}

/** Mueve un punto del sprite como lo hace el CSS: estira, gira alrededor del pivote y desplaza. */
export function moverPunto({ x, y }, pivote, b) {
  const g = (b.giro * Math.PI) / 180, c = Math.cos(g), s = Math.sin(g);
  const dx = x - pivote.x, dy = (y - pivote.y) * b.estiron;
  return { x: pivote.x + dx * c - dy * s + b.x, y: pivote.y + dx * s + dy * c + b.y };
}
