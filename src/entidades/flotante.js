// Cómo se mueve un enemigo volador, siguiendo el comportamiento del cacodemon de Doom:
// no mantiene distancia ni sigue al suelo. Avanza en zigzag (8 direcciones) hasta morder,
// flota a velocidad constante hacia la altura de su objetivo solo cuando ya está cerca y,
// cuanto más cerca, más probable es que dispare.
// Lo usa cerebro.js, que también corre en el servidor: sin Three.js ni DOM.
import { CONFIG } from '../config.js';

// Doom piensa en "tics" (35 por segundo) y 64 unidades suyas son una casilla nuestra
const PASO = 3 / 35;             // cada cuánto decide
const FLOTAR = 4 * 35 / 64;      // u/s al acercarse a la altura del objetivo
const SUBIR = FLOTAR / 3;        // u/s cuando un desnivel le cierra el paso
const SOBRE_PIES = 28 / 64;      // altura a la que se pone, sobre los pies del objetivo

const azar = (n) => Math.floor(Math.random() * n);
// dirección d (0..7): ángulo d·45° en el plano (x, z)
const vector = (d) => [Math.cos(d * Math.PI / 4), Math.sin(d * Math.PI / 4)];

/**
 * Intenta avanzar `paso` en la dirección d. Si lo que estorba es un desnivel, cuenta
 * como avance: se queda en el sitio y sube (`c.subir`) hasta poder pasar.
 */
function avanzar(c, d, paso, nivel, soloProbar = false) {
  const { radio: r, tamano } = c.tipo;
  const [dx, dz] = vector(d);
  const x = c.pos.x + dx * paso, z = c.pos.z + dz * paso;
  if (!nivel.puedeOcupar(x, z, c.pos.y, r, true)) return false; // pared
  const o = c.objetivo; // es sólido: no se mete dentro de él
  if (o && Math.hypot(o.pos.x - x, o.pos.z - z) < Math.min(r + CONFIG.jugador.radio, c.distanciaA(o))) return false;
  let piso = 0;
  for (const ox of [-r, r]) for (const oz of [-r, r]) piso = Math.max(piso, nivel.altura(x + ox, z + oz, c.pos.y));
  if (piso > Math.max(c.vueloY, c.suelo) + 0.02) {
    if (piso + tamano > nivel.techo(x, z, piso, r)) return false; // no cabe arriba
    if (!soloProbar) c.subir = piso;
    return true;
  }
  if (!soloProbar) {
    c.pos.x = x;
    c.pos.z = z;
    c.subir = null;
  }
  return true;
}

/** Nueva dirección hacia `meta`: diagonal, luego por ejes y, si todo está tapado, cualquiera. */
function nuevaDireccion(c, meta, nivel) {
  const dx = meta.x - c.pos.x, dz = meta.z - c.pos.z;
  const vuelta = c.dir === null ? null : (c.dir + 4) % 8;
  const ejeX = dx > 0.15 ? 0 : dx < -0.15 ? 4 : null;
  const ejeZ = dz > 0.15 ? 2 : dz < -0.15 ? 6 : null;
  const opciones = [];
  if (ejeX !== null && ejeZ !== null) opciones.push(dz > 0 ? (dx > 0 ? 1 : 3) : (dx > 0 ? 7 : 5));
  // primero el eje x; a veces (o si z está más lejos) al revés
  const ejes = Math.random() < 0.22 || Math.abs(dz) > Math.abs(dx) ? [ejeZ, ejeX] : [ejeX, ejeZ];
  opciones.push(...ejes, c.dir);
  const todas = [0, 1, 2, 3, 4, 5, 6, 7];
  opciones.push(...(Math.random() < 0.5 ? todas : todas.reverse()));
  // darse la vuelta es lo último que prueba
  const elegida = [...opciones.filter((d) => d !== null && d !== vuelta), vuelta]
    .find((d) => d !== null && avanzar(c, d, c.tipo.velocidad * PASO, nivel, true));
  c.dir = elegida ?? null;
  c.pasosRectos = azar(16); // cuánto insiste antes de volver a elegir (y de poder disparar)
}

/** ¿Dispara ahora? A quemarropa siempre; de lejos, hasta 200 veces de cada 256 no. */
function quiereAtacar(c, dist) {
  if (!c.ve || dist > c.tipo.ataque.alcance) return false;
  if (c.devolver) { // le acaban de dar: contesta ya
    c.devolver = false;
    return true;
  }
  if (c.reaccion > 0) return false; // recién despierto
  return azar(256) >= Math.min(200, Math.max(0, dist * 64 - 192));
}

export function perseguirFlotando(c, dt, ctx) {
  const { nivel } = ctx, o = c.objetivo;
  if (!o) return;
  const dist = c.distanciaA(o);
  // sin línea de visión rodea las paredes con el campo de flujo (Doom no hace esto y se atasca)
  const meta = c.ve ? o.pos : ctx.flujoDe(o).siguiente(c.pos.x, c.pos.z, true);
  if (!meta) return;

  c.relojPaso -= dt;
  if (c.relojPaso <= 0) {
    c.relojPaso += PASO;
    c.reaccion--;
    if (c.acaboDeAtacar) { // nunca dos veces seguidas: primero se mueve
      c.acaboDeAtacar = false;
      nuevaDireccion(c, meta, nivel);
    } else if (c.pasosRectos <= 0 && quiereAtacar(c, dist)) {
      c.acaboDeAtacar = true;
      c.empezarAtaque();
      return;
    } else if (--c.pasosRectos < 0 || c.dir === null) {
      nuevaDireccion(c, meta, nivel);
    }
  }
  if (c.dir !== null && !avanzar(c, c.dir, c.tipo.velocidad * dt, nivel)) nuevaDireccion(c, meta, nivel);
}

/** La altura, en cualquier estado mientras viva. Sin gravedad: se queda donde está. */
export function flotar(c, dt, nivel) {
  const { x, z } = c.pos;
  // nace en el suelo de lo que tenga debajo; después, con su altura pasa bajo los puentes
  c.suelo = nivel.altura(x, z, c.vueloY === null ? 99 : c.pos.y);
  c.vueloY ??= c.suelo;

  const o = c.objetivo;
  if (c.subir !== null) {
    c.vueloY = Math.min(c.subir, c.vueloY + SUBIR * dt);
  } else if (o) {
    const delta = o.pies + SOBRE_PIES - c.vueloY;
    // solo cuando la distancia es menor que 3 veces la diferencia de altura
    if (c.distanciaA(o) < 3 * Math.abs(delta)) c.vueloY += Math.sign(delta) * Math.min(Math.abs(delta), FLOTAR * dt);
  }
  // si lo empujaron dentro de una tarima, sale subiendo, no de golpe
  if (c.vueloY < c.suelo) c.vueloY = Math.min(c.suelo, c.vueloY + FLOTAR * dt);
  c.vueloY = Math.min(c.vueloY, nivel.techo(x, z, c.pos.y, c.tipo.radio) - c.tipo.tamano);
  c.pos.y = c.vueloY + Math.sin(c.anim * 2.5) * 0.04;
}
