// Armas, munición, salud y escudos repartidos por el mapa. Flotan y se recogen al pasar encima.
import { ARMAS, MUNICION } from '../armas/definiciones.js';
import { CURAS } from './curas.js';
import { Billboard } from './sprite.js';

const TAMANO = 0.5;
const RADIO_RECOGER = 0.55; // distancia horizontal (centro a centro)
const CUADROS = 8;          // iconos en objetos.png
const CUADROS_CURAS = 4;    // y en curas.png

export class Objetos {
  /** @param sprites  assets.sprites (usa `objetos` y `curas`) */
  constructor(lista, sprites, escena) {
    this.objetos = lista.map(({ tipo, id, x, z }, i) => {
      const cura = tipo === 'cura';
      const def = { arma: ARMAS, municion: MUNICION, cura: CURAS }[tipo][id];
      const lado = cura ? def.tamano : TAMANO;
      const sprite = new Billboard(cura ? sprites.curas : sprites.objetos, {
        cuadros: cura ? CUADROS_CURAS : CUADROS, ancho: lado, alto: lado,
      });
      sprite.cuadro(def.icono);
      sprite.mesh.position.set(x, 0, z);
      escena.add(sprite.mesh);
      return { i, tipo, id, x, z, sprite, fase: i * 1.7, activo: true, pedido: -1 };
    });
    this.tiempo = 0;
    this.pedir = null; // (i) → pedírselo al servidor (todos contra todos)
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

      const sirve = o.tipo === 'cura' ? jugador.leSirve(CURAS[o.id].da) : inventario.leSirve(o.tipo, o.id);
      if (!sirve) continue; // lleno: se queda en el mapa

      if (this.pedir) { // lo reparte el servidor: se espera su respuesta
        if (this.tiempo - o.pedido < 0.4 && o.pedido >= 0) continue;
        o.pedido = this.tiempo;
        this.pedir(o.i);
        continue;
      }
      this.mostrar(o.i, false);
      if (o.tipo === 'cura') jugador.recuperar(CURAS[o.id].da, CURAS[o.id].puntos);
      this.entregar(o.i, ctx);
    }
  }

  /** Pone o quita del mapa el objeto número `i`. */
  mostrar(i, activo) {
    this.objetos[i].activo = this.objetos[i].sprite.mesh.visible = activo;
  }

  /** Da el objeto al jugador, con su sonido y su aviso (los puntos de las curas van aparte). */
  entregar(i, ctx) {
    const { tipo, id } = this.objetos[i], { inventario, sfx, hud } = ctx;
    if (tipo === 'cura') {
      sfx.curar(CURAS[id].da);
      hud.aviso(`${CURAS[id].nombre} +${CURAS[id].puntos}`);
      return;
    }
    if (tipo === 'arma') inventario.darArma(id);
    else inventario.agregarMunicion(id, MUNICION[id].caja);
    sfx.recoger(tipo === 'arma');
    hud.aviso(tipo === 'arma' ? `¡${ARMAS[id].nombre}!` : `${MUNICION[id].nombre} +${MUNICION[id].caja}`);
  }
}
