// Armas y munición repartidas por el mapa. Flotan y se recogen al pasar encima.
import { ARMAS, MUNICION } from '../armas/definiciones.js';
import { Billboard } from './sprite.js';

const TAMANO = 0.5;
const RADIO_RECOGER = 0.55; // distancia horizontal (centro a centro)
const CUADROS = 8;          // iconos en objetos.png

export class Objetos {
  constructor(lista, textura, escena) {
    this.objetos = lista.map(({ tipo, id, x, z }, i) => {
      const def = tipo === 'arma' ? ARMAS[id] : MUNICION[id];
      const sprite = new Billboard(textura, { cuadros: CUADROS, ancho: TAMANO, alto: TAMANO });
      sprite.cuadro(def.icono);
      sprite.mesh.position.set(x, 0, z);
      escena.add(sprite.mesh);
      return { tipo, id, x, z, sprite, fase: i * 1.7, activo: true };
    });
    this.tiempo = 0;
  }

  actualizar(dt, ctx) {
    this.tiempo += dt;
    const { jugador, inventario, nivel } = ctx;
    for (const o of this.objetos) {
      if (!o.activo) continue;
      // flotar: y = base + 0.06·sin(2π·f·t + fase), con f = 0.8 Hz
      const base = nivel.altura(o.x, o.z, 99) + 0.12;
      o.sprite.mesh.position.y = base + 0.06 * Math.sin(2 * Math.PI * 0.8 * this.tiempo + o.fase);
      o.sprite.mirarA(ctx.camara);

      // recoger: comparar distancias al cuadrado ahorra la raíz
      const dx = jugador.pos.x - o.x, dz = jugador.pos.z - o.z;
      if (dx * dx + dz * dz > RADIO_RECOGER * RADIO_RECOGER) continue;
      if (Math.abs(jugador.pies - (base - 0.12)) > 0.6) continue; // en otro piso (puente)

      const recogido = o.tipo === 'arma'
        ? inventario.darArma(o.id)
        : inventario.agregarMunicion(o.id, MUNICION[o.id].caja);
      if (!recogido) continue; // lleno: se queda en el mapa

      o.activo = false;
      o.sprite.destruir();
      ctx.sfx.recoger(o.tipo === 'arma');
      const nombre = o.tipo === 'arma' ? ARMAS[o.id].nombre : `${MUNICION[o.id].nombre} +${MUNICION[o.id].caja}`;
      ctx.hud.aviso(o.tipo === 'arma' ? `¡${nombre}!` : nombre);
    }
  }
}
