// Prueba del cooperativo, sin red y con un reloj simulado: npm run prueba:coop
import assert from 'node:assert';
import { Nivel } from '../src/mundo/nivel.js';
import { MAPAS } from '../src/mundo/mapas/index.js';
import { NUEVA_RONDA_S, REAPARICION_S } from '../src/red/protocolo.js';
import { Sala } from './sala.js';

const cliente = () => ({ readyState: 1, m: [], send(t) { this.m.push(JSON.parse(t)); } });
const todos = (ws, t) => ws.m.filter((x) => x.t === t);
const ultimo = (ws, t) => todos(ws, t).at(-1);

for (const datos of MAPAS) {
  const nivel = new Nivel(datos), sala = new Sala('ABCDE', 'coop', nivel), { partida } = sala;
  const wa = cliente(), wb = cliente();
  const a = sala.entrar(wa, 'A'), b = sala.entrar(wb, 'B');
  let t = performance.now();
  const estado = (j) => sala.recibir(j, { t: 'estado', x: j.x, y: j.y, z: j.z, a: 0 }, t);
  const pasar = (s, quietos = [a, b]) => {
    for (let i = 0; i < s * 20; i++) { t += 50; for (const j of quietos) estado(j); sala.avanzar(t); }
  };
  assert.equal(ultimo(wa, 'bienvenida').enemigos.length, nivel.spawns.length);

  // en el menú el mundo espera
  for (let i = 0; i < 40; i++) sala.avanzar(t += 50);
  assert(partida.enemigos.every((e) => e.estado === 'dormido') && a.vida === 100);

  // los enemigos despiertan con el ruido, los persiguen y los hieren, sin meterse en las paredes
  estado(a); estado(b);
  const antes = partida.enemigos.map((e) => ({ ...e.pos }));
  sala.recibir(a, { t: 'disparo', arma: 'escopeta', o: [a.x, 0.6, a.z], d: [1, 0, 0] }, t);
  partida.alDisparar(a, 999);
  assert(partida.enemigos.every((e) => e.estado === 'persiguiendo') && ultimo(wb, 'disparo'));
  pasar(25);
  assert(partida.enemigos.some((e, i) => Math.hypot(e.pos.x - antes[i].x, e.pos.z - antes[i].z) > 2), `${datos.id}: nadie se movió`);
  for (const e of partida.enemigos) assert(!nivel.esSolido(e.pos.x, e.pos.z) && Number.isFinite(e.pos.y));
  // tiros y garras: el tiro lo cuenta cada cliente; la garra, el servidor
  assert(todos(wa, 'tiro').length + todos(wa, 'enemigo').filter((x) => x.s === 'garra').length > 0, `${datos.id}: nadie atacó`);
  for (const x of todos(wa, 'tiro')) assert(Math.abs(Math.hypot(...x.d) - 1) < 0.01 && partida.enemigos[x.i]);
  // la foto solo lleva lo que cambió, y b recibe lo mismo que a
  assert.deepEqual(ultimo(wa, 'foto'), ultimo(wb, 'foto'));

  // sin fuego amigo; uno mismo sí se puede herir
  Object.assign(a, { vida: 100, muerto: false }); Object.assign(b, { vida: 100, muerto: false }); t += 3000;
  sala.recibir(a, { t: 'golpe', g: [[b.id, 50]] }, t); assert.equal(b.vida, 100);
  sala.recibir(b, { t: 'golpe', g: [[b.id, 30]] }, t); assert.equal(b.vida, 70);
  const muertes = b.muertes;
  sala.recibir(b, { t: 'golpe', g: [[b.id, 99]] }, t); assert(b.muerto && b.muertes === muertes + 1);
  partida.avanzar(t += REAPARICION_S * 1000 + 1, 0); assert(!b.muerto);
  // en el inicio, o lejos de todos si lo tienen rodeado
  const lejania = Math.min(...partida.enemigos.map((e) => Math.hypot(e.pos.x - b.x, e.pos.z - b.z)));
  assert(Math.hypot(b.x - nivel.inicio.x, b.z - nivel.inicio.z) < 0.01 || lejania > 3, `${datos.id}: reaparece rodeado (${lejania.toFixed(1)} m)`);

  // las armas son para cada quien; el resto, del primero que llega
  const i = nivel.objetos.findIndex((o) => o.tipo === 'arma'), arma = nivel.objetos[i];
  for (const j of [a, b]) Object.assign(j, { x: arma.x, z: arma.z });
  const n = [wa, wb].map((w) => todos(w, 'recogido').length);
  for (const j of [a, a, b]) sala.recibir(j, { t: 'recoger', i }, t);
  assert.deepEqual([wa, wb].map((w) => todos(w, 'recogido').length), n.map((x) => x + 1));

  // matarlos a todos: puntos, victoria y otra ronda
  const bajas = a.bajas;
  for (const malo of [null, [[999, 5]], [[0, NaN]], [[-1, 5]], 'x']) sala.recibir(a, { t: 'golpe', e: malo }, t);
  assert.equal(a.bajas, bajas);
  sala.recibir(a, { t: 'golpe', e: partida.enemigos.map((e) => [e.i, 300]) }, t);
  assert.equal(a.bajas, bajas + nivel.spawns.length); assert.equal(todos(wb, 'victoria').length, 1);
  assert.deepEqual(ultimo(wb, 'puntos').p[0], [a.id, a.bajas, a.muertes]);
  partida.avanzar(t += NUEVA_RONDA_S * 1000 + 1, 0);
  assert(partida.enemigos.every((e) => e.vivo) && a.bajas === 0 && a.vida === 100);
  assert.equal(ultimo(wb, 'ronda').enemigos.length, nivel.spawns.length);

  // si se van todos menos uno, siguen con el que queda
  sala.salir(a); pasar(2, [b]); assert(partida.enemigos.every((e) => e.objetivo !== a.cuerpo));
  // coste con la sala llena
  const llenos = Array.from({ length: 9 }, () => sala.entrar(cliente(), 'X')); for (const j of llenos) estado(j); partida.alDisparar(b, 999);
  const r0 = performance.now(); pasar(5, [b, ...llenos]); const ms = (performance.now() - r0) / 100;
  assert(ms < 15, `muy lento: ${ms.toFixed(1)} ms por paso`);
  const kb = JSON.stringify(ultimo(wb, 'foto')).length * 20 / 1024;
  console.log(`${datos.id.padEnd(14)} ${ms.toFixed(2)} ms/paso  foto ~${kb.toFixed(0)} KB/s por jugador`);
}
console.log('TODO OK: cooperativo en', MAPAS.length, 'mapas');
