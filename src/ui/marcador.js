// Tabla de puntos: una fila por jugador. Se ve al mantener Tab, al morir y al ganar.
import { asset } from '../config.js';
import { COLORES } from '../red/colores.js';

export class Marcador {
  constructor() {
    this.el = document.createElement('div');
    this.el.id = 'marcador';
    this.el.innerHTML = `
      <table>
        <thead><tr><th></th><th>Jugador</th><th>Bajas</th><th>Muertes</th></tr></thead>
        <tbody></tbody>
      </table>`;
    this.cuerpo = this.el.querySelector('tbody');
    this.clave = '';
    document.body.append(this.el);
  }

  /** @param filas  [{ nombre, color, bajas, muertes, yo }] ya ordenadas */
  actualizar(visible, filas) {
    this.el.classList.toggle('visible', visible);
    if (!visible) return;
    const clave = JSON.stringify(filas);
    if (clave === this.clave) return; // solo se redibuja si algo cambió
    this.clave = clave;
    this.cuerpo.replaceChildren(...filas.map(({ nombre, color, bajas, muertes, yo }) => {
      const fila = document.createElement('tr');
      fila.classList.toggle('yo', yo);
      const cara = document.createElement('i');
      cara.style.backgroundImage = `url('${asset(`sprites/caras/${COLORES[color].id}.png`)}')`;
      // textContent: el nombre lo escribe otro jugador, nunca va como HTML
      fila.append(...[cara, nombre, bajas, muertes].map((x) => {
        const celda = document.createElement('td');
        celda.append(x instanceof Node ? x : String(x));
        return celda;
      }));
      return fila;
    }));
  }
}
