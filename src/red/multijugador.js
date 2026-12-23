// Une la conexión con el juego. main.js solo habla con este archivo.
//   ?sala=crear&modo=coop&mapa=muelle   crea una sala
//   ?sala=K7PMQ                         entra a una sala
import * as THREE from 'three/webgpu';
import { Conexion } from './conexion.js';
import { DisparosRemotos } from './disparosRemotos.js';
import { EnemigosRemotos } from './enemigosRemotos.js';
import { JugadoresRemotos } from './jugadoresRemotos.js';
import { indiceColor, leerPerfil } from './perfil.js';

const dir = new THREE.Vector3();
const CADA_GOLPES = 0.05; // segundos entre avisos de daño (el láser hiere en cada cuadro)
const redondear = (n) => Math.round(n * 100) / 100;

/**
 * Devuelve null si la URL no pide multijugador, o si es una invitación y aún no has elegido nombre y color.
 * @param op.eventos  lo que main.js hace con cada suceso:
 *   entrar({ mapa, pos, recogidos })  la sala nos aceptó: hay que cargar su mapa
 *   danio(soloEscudo)  morir(autor)  reaparecer(pos)  matar(victima)
 *   recogido(i, porMi)  aparece(i)    objetos del mapa
 *   victoria()                        cooperativo: mapa limpio
 *   fin(ganador, bajas)               todos contra todos: ganador = { apodo, yo }
 *   ronda()                           vuelta a empezar
 */
export function iniciarMultijugador({ escena, camara, jugador, assets, eventos }) {
  const url = new URL(location.href);
  const sala = url.searchParams.get('sala');
  const perfil = leerPerfil();
  if (!sala || (!perfil && !url.searchParams.has('nombre'))) return null;
  const nombre = url.searchParams.get('nombre') ?? perfil.nombre;
  const colorPedido = indiceColor(url.searchParams.get('color') ?? perfil?.color);

  const cartel = document.createElement('div');
  cartel.style.cssText = 'position:fixed;top:8px;left:8px;z-index:20;color:#9fd8ff;font:14px monospace;pointer-events:none';
  cartel.textContent = 'Conectando…';
  document.body.append(cartel);

  const remotos = new JugadoresRemotos(escena, camara);
  const disparos = new DisparosRemotos(escena, camara, assets);
  const enemigos = new EnemigosRemotos(assets); // solo se llena en cooperativo
  let ctx = null, modo = null, puntos = new Map(); // puntos: id → [bajas, muertes]
  let ficha = { nombre, color: 0 };
  let reloj = null; // todos contra todos: { s, corre, recibido }
  const ponerReloj = (r) => (reloj = r ? { ...r, recibido: performance.now() } : null);
  let danioPropio = 0, sinAvisar = 0; // tus cohetes también te hieren
  let yo = null, codigo = '', fallo = '';
  const refrescar = () => (cartel.textContent = `SALA ${codigo} · ${remotos.lista.size + 1} jugador(es) · Tab: puntos`);

  const conexion = new Conexion({
    bienvenida(m) {
      yo = m.id;
      codigo = m.sala;
      modo = m.modo;
      ficha = m.jugadores.find((j) => j.id === yo);
      for (const j of m.jugadores) if (j.id !== yo) remotos.agregar(j);
      url.searchParams.set('sala', codigo); // la URL queda lista para compartir
      url.searchParams.delete('modo');
      url.searchParams.delete('mapa');
      url.searchParams.delete('nombre');
      url.searchParams.delete('color');
      history.replaceState(null, '', url);
      ponerReloj(m.reloj);
      refrescar();
      eventos.entrar(m); // carga el mapa, y con él los enemigos
      if (m.enemigos) enemigos.ponerTodos(m.enemigos);
    },
    entra(m) { remotos.agregar(m); refrescar(); },
    sale(m) { remotos.quitar(m.id); disparos.quitar(m.id); refrescar(); },
    foto(m) {
      remotos.recibirFoto(m);
      enemigos.recibirFoto(m);
    },
    disparo(m) {
      const r = remotos.lista.get(m.id);
      if (r?.vivo) disparos.recibir(r, m, ctx);
    },
    vida({ id, v, e, d, por }) {
      if (id === yo) {
        const soloEscudo = v >= jugador.vida;
        jugador.vida = v;
        jugador.escudo = e;
        if (d) eventos.danio(soloEscudo);
      } else if (d && por !== yo) remotos.lista.get(id)?.sangrar(ctx, d); // si fuiste tú, ya sangró
    },
    muerte({ id, por }) {
      const victima = remotos.lista.get(id);
      victima?.morir(ctx);
      if (id === yo) eventos.morir(remotos.lista.get(por));
      else if (victima) eventos.matar(victima, por === yo);
    },
    reaparece(m) {
      if (m.id !== yo) return remotos.lista.get(m.id)?.revivir();
      jugador.vida = m.v;
      jugador.escudo = m.e;
      danioPropio = 0;
      eventos.reaparecer(m);
    },
    recogido({ i, id }) { eventos.recogido(i, id === yo); },
    aparece({ i }) { eventos.aparece(i); },
    puntos({ p }) { puntos = new Map(p.map(([id, ...resto]) => [id, resto])); },
    enemigo(m) { enemigos.sonar(m, ctx); },
    tiro(m) { enemigos.tiro(m, ctx); },
    baja(m) { enemigos.morir(m, ctx); },
    victoria() { eventos.victoria(); },
    reloj(m) { ponerReloj(m); },
    fin({ ganador, bajas }) {
      ponerReloj(null); // hasta la próxima ronda
      eventos.fin({ yo: ganador === yo, apodo: remotos.lista.get(ganador)?.apodo }, bajas);
    },
    ronda(m) {
      if (m.enemigos) enemigos.ponerTodos(m.enemigos);
      ponerReloj(m.reloj);
      eventos.ronda();
    },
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
      nombre, color: colorPedido,
    }]
    : ['unir', { sala, nombre, color: colorPedido }]);

  /** Junta el daño de varios cuadros en un solo mensaje. */
  function avisarGolpes(dt) {
    sinAvisar += dt;
    if (sinAvisar < CADA_GOLPES) return;
    const g = remotos.blancos.filter((r) => r.danio > 0).map((r) => [r.id, redondear(r.danio)]), e = enemigos.sacarGolpes();
    if (danioPropio > 0) g.push([yo, redondear(danioPropio)]);
    if (!g.length && !e.length) return;
    conexion.enviar('golpe', { ...(g.length && { g }), ...(e.length && { e }) });
    for (const r of remotos.blancos) r.danio = 0;
    danioPropio = sinAvisar = 0;
  }

  return {
    remotos,
    /** Lo que comparten los sistemas del juego (ver main.js); avisa a los demás de tus disparos. */
    set ctx(valor) {
      ctx = valor;
      ctx.alDisparar = (arma, { origen, direccion, especial, activo }) => conexion.enviar('disparo', {
        arma, o: origen.toArray().map(redondear), d: direccion.toArray().map((n) => Math.round(n * 1e4) / 1e4),
        ...(especial && { e: 1 }), ...(activo !== undefined && { activo }),
      });
    },
    /** 'coop', 'duelo' o null si aún no entramos. */
    get modo() { return modo; },
    /** A quién le pegan tus armas (ctx.enemigos). */
    get blancos() { return modo === 'duelo' ? remotos.blancos : enemigos.lista; },
    get companeros() { return modo === 'coop' ? remotos.blancos : []; },
    crearEnemigos(spawns, grupo) { if (modo === 'coop') enemigos.crear(spawns, grupo); },
    get color() { return ficha.color; },
    /** El que elegiste; si otro ya lo tenía, `color` es distinto. */
    colorPedido,
    get bajas() { return puntos.get(yo)?.[0] ?? 0; },
    /** Segundos que quedan de ronda, o null si no hay reloj; `corre` es false si faltan rivales. */
    get reloj() {
      if (!reloj) return null;
      const pasado = reloj.corre ? (performance.now() - reloj.recibido) / 1000 : 0;
      return { s: Math.max(0, reloj.s - pasado), corre: reloj.corre };
    },
    /** Filas para el marcador, de más a menos bajas. */
    get tabla() {
      const fila = (id, j) => {
        const [bajas, muertes] = puntos.get(id) ?? [0, 0];
        return { nombre: j.nombre, color: j.color, bajas, muertes, yo: id === yo };
      };
      return [fila(yo, ficha), ...remotos.blancos.map((r) => fila(r.id, r))]
        .sort((a, b) => b.bajas - a.bajas || a.muertes - b.muertes);
    },
    pedirObjeto(i) { conexion.enviar('recoger', { i }); },
    herirme(danio) { danioPropio += danio; },
    /** ¿Ya nos aceptó una sala? (sigue en true si después se corta la conexión) */
    get dentro() { return yo !== null; },
    /** Lo que dice el cartel: sala, "Conectando…" o el error. */
    get texto() { return cartel.textContent; },
    /** @param presente  false en el menú: los demás aún no te ven ni te pueden herir */
    actualizar(dt, presente) {
      camara.getWorldDirection(dir);
      if (presente) conexion.enviarEstado(dt, {
        x: jugador.pos.x, y: jugador.pies, z: jugador.pos.z,
        a: Math.atan2(-dir.x, -dir.z), p: Math.asin(Math.max(-1, Math.min(1, dir.y))),
      });
      remotos.actualizar(dt);
      enemigos.actualizar(dt, remotos.reloj, camara);
      disparos.actualizar(dt, remotos.blancos, ctx);
      avisarGolpes(dt);
    },
  };
}
