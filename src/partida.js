// Foto de un nivel de la campaña a medias: solo lo que cambió desde que empezó. Al cargar, el
// nivel se arma de cero y se le aplica encima. Los disparos en el aire no se guardan.
import { CUADRO } from './entidades/cerebro.js';

/** Número que cambia si cambia algo del mapa que afecte a la partida (la foto usa posiciones en sus listas). */
export function huella(datos) {
  const { nombre, descripcion, luces, colores, ...resto } = datos;
  let h = 5381;
  for (const c of JSON.stringify(resto)) h = (h * 33 + c.charCodeAt(0)) >>> 0; // djb2
  return h;
}

export function fotografiar({ nivel, jugador, inventario, llaves, objetos, mecanismos, enemigos }) {
  const { x, z } = jugador.pos;
  return {
    huella: huella(nivel.datos),
    jugador: { x, y: jugador.pies, z, mira: jugador.camara.quaternion.toArray(), vida: jugador.vida, escudo: jugador.escudo },
    equipo: inventario.equipo,
    energia: inventario.armas.blaster.energia,
    llaves: [...llaves],
    recogidos: objetos.objetos.filter((o) => !o.activo).map((o) => o.i),
    puertas: mecanismos.puertas.map(({ abriendo, t }) => ({ abriendo, t })),
    enemigos: enemigos.map((e) => ({
      x: e.pos.x, y: e.pos.y, z: e.pos.z, suelo: e.suelo, vida: e.vida,
      // a medio ataque o quejándose: al cargar vuelve a perseguirte
      estado: e.estado === 'atacando' || e.estado === 'dolor' ? 'persiguiendo' : e.estado,
    })),
  };
}

/** Aplica la foto a un nivel recién cargado. Devuelve false, sin tocar nada, si el mapa cambió desde entonces. */
export function restaurar(foto, ctx) {
  if (foto.huella !== huella(ctx.nivel.datos)) return false;
  const { jugador, inventario, llaves, objetos, mecanismos, enemigos } = ctx;
  const { mira, vida, escudo, ...lugar } = foto.jugador;
  jugador.colocar({ ...lugar, angulo: 0 });
  jugador.camara.quaternion.fromArray(mira);
  Object.assign(jugador, { vida, escudo });
  inventario.equipar(foto.equipo);
  inventario.armas.blaster.energia = foto.energia;
  for (const id of foto.llaves) llaves.add(id);
  for (const i of foto.recogidos) objetos.mostrar(i, false);
  mecanismos.restaurar(foto.puertas, ctx);
  foto.enemigos.forEach(({ x, y, z, ...resto }, i) => {
    const e = enemigos[i];
    Object.assign(e.pos, { x, y, z });
    Object.assign(e, resto, { colocado: true, recarga: 0.5 + Math.random() * 0.5 }); // un respiro antes de que disparen
    if (!e.vivo) e.cuadro = CUADRO.muerto;
    e.sincronizar();
  });
  return true;
}
