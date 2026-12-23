// Une la conexión con el juego. main.js solo habla con este archivo.
//   ?sala=crear&modo=coop&mapa=muelle   crea una sala
//   ?sala=K7PMQ                         entra a una sala
import * as THREE from 'three/webgpu';
import { Conexion } from './conexion.js';
import { JugadoresRemotos } from './jugadoresRemotos.js';

const dir = new THREE.Vector3();

/**
 * Devuelve null si la URL no pide multijugador.
 * @param op.alEntrar  (idMapa) la sala nos aceptó: hay que cargar su mapa
 */
export function iniciarMultijugador({ escena, camara, jugador, alEntrar }) {
  const url = new URL(location.href);
  const sala = url.searchParams.get('sala');
  if (!sala) return null;
  const nombre = url.searchParams.get('nombre') ?? 'Marine';

  const cartel = document.createElement('div');
  cartel.style.cssText = 'position:fixed;top:8px;left:8px;z-index:20;color:#9fd8ff;font:14px monospace;pointer-events:none';
  cartel.textContent = 'Conectando…';
  document.body.append(cartel);

  const remotos = new JugadoresRemotos(escena, camara);
  let yo = null, codigo = '', fallo = '';
  const refrescar = () => (cartel.textContent = `SALA ${codigo} · ${remotos.lista.size + 1} jugador(es)`);

  const conexion = new Conexion({
    bienvenida(m) {
      yo = m.id;
      codigo = m.sala;
      for (const j of m.jugadores) if (j.id !== yo) remotos.agregar(j);
      url.searchParams.set('sala', codigo); // la URL queda lista para compartir
      url.searchParams.delete('modo');
      url.searchParams.delete('mapa');
      url.searchParams.delete('nombre');
      history.replaceState(null, '', url);
      refrescar();
      alEntrar(m.mapa);
    },
    entra(m) { remotos.agregar(m); refrescar(); },
    sale(m) { remotos.quitar(m.id); refrescar(); },
    foto(m) { remotos.recibirFoto(m); },
    corregir({ x, y, z }) {
      jugador.pos.x = x;
      jugador.pos.z = z;
      jugador.pies = jugador.suelo = y;
    },
    error(m) { fallo = m.texto; },
    cerrada() { remotos.vaciar(); cartel.textContent = fallo || 'Desconectado: recarga la página'; },
  });
  conexion.conectar(sala === 'crear'
    ? ['crear', {
      modo: url.searchParams.get('modo') ?? 'coop',
      mapa: url.searchParams.get('mapa') ?? 'estacion',
      nombre,
    }]
    : ['unir', { sala, nombre }]);

  return {
    remotos,
    /** ¿Ya nos aceptó una sala? (sigue en true si después se corta la conexión) */
    get dentro() { return yo !== null; },
    /** Lo que dice el cartel: sala, "Conectando…" o el error. */
    get texto() { return cartel.textContent; },
    actualizar(dt) {
      camara.getWorldDirection(dir);
      conexion.enviarEstado(dt, {
        x: jugador.pos.x, y: jugador.pies, z: jugador.pos.z,
        a: Math.atan2(-dir.x, -dir.z),
      });
      remotos.actualizar(dt);
    },
  };
}
