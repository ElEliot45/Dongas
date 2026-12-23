// Prueba de las reglas de todos contra todos, sin red y con un reloj simulado: npm run prueba:duelo
import assert from 'node:assert';
import { Nivel } from '../src/mundo/nivel.js';
import { MAPAS } from '../src/mundo/mapas/index.js';
import { REAPARICION_S } from '../src/red/protocolo.js';
import { Sala } from './sala.js';

const cliente = () => ({ readyState: 1, m: [], send(t) { this.m.push(JSON.parse(t)); } });
const ultimo = (ws, t) => ws.m.filter((x) => x.t === t).at(-1);

for (const datos of MAPAS) {
  const nivel = new Nivel(datos), sala = new Sala('ABCDE', 'duelo', nivel);
  const wa = cliente(), wb = cliente(), wc = cliente();
  const a = sala.entrar(wa, 'A'), b = sala.entrar(wb, 'B'), c = sala.entrar(wc, 'C');
  let t = performance.now();
  const golpe = (de, a, d) => sala.recibir(de, { t: 'golpe', g: [[a.id, d]] }, t);

  // aparecen dentro del mapa, sobre el suelo y separados
  for (const p of sala.partida.puntos) assert(!nivel.esSolido(p.x, p.z) && p.y >= 0 && p.y < 3);
  assert(Math.hypot(a.x - b.x, a.z - b.z) > 3, `${datos.id}: aparecen juntos`);
  assert.deepEqual(ultimo(wa, 'bienvenida').pos, { x: a.x, y: a.y, z: a.z, a: a.a });

  golpe(a, b, 50); assert.equal(b.vida, 100, 'en el menú no recibe daño');
  for (const j of [a, b, c]) sala.recibir(j, { t: 'estado', x: j.x, y: j.y, z: j.z, a: 0 }, t);
  golpe(a, b, 50); assert.equal(b.vida, 100, 'recién aparecido no recibe daño');
  t += 2000;
  golpe(a, b, 30); assert.equal(b.vida, 70);
  b.escudo = 20; golpe(a, b, 30); assert.deepEqual([b.vida, b.escudo], [60, 0], 'el escudo se gasta primero');
  assert.deepEqual(ultimo(wc, 'vida'), { t: 'vida', id: b.id, v: 60, e: 0, d: 30, por: a.id });
  for (const malo of [-50, NaN, null, '9']) golpe(a, b, malo);
  sala.recibir(a, { t: 'golpe', g: 'x' }, t); sala.recibir(a, { t: 'golpe', g: [null, [99, 10]] }, t);
  assert.equal(b.vida, 60);

  golpe(a, b, 60); assert(b.muerto); assert.equal(a.bajas, 1);
  assert.deepEqual(ultimo(wc, 'muerte'), { t: 'muerte', id: b.id, por: a.id });
  assert.deepEqual(ultimo(wc, 'puntos').p, [[a.id, 1, 0], [b.id, 0, 1], [c.id, 0, 0]]);
  golpe(a, b, 60); assert.equal(a.bajas, 1, 'no se mata dos veces');
  const x = b.x; sala.recibir(b, { t: 'estado', x: x + 0.1, y: 0, z: b.z, a: 0 }, t); assert.equal(b.x, x, 'un muerto no se mueve');
  sala.partida.avanzar(t + REAPARICION_S * 1000 - 50); assert(b.muerto);
  sala.partida.avanzar(t += REAPARICION_S * 1000 + 1); assert(!b.muerto && b.vida === 100);
  assert.equal(ultimo(wa, 'reaparece').id, b.id);

  // suicidio con un cohete: no suma bajas
  t += 5000; golpe(c, c, 200); assert(c.muerto && c.bajas === 0);
  // el daño por segundo tiene tope: nadie manda 100000
  const antes = b.vida = 1e6; golpe(a, b, 1e5); golpe(a, b, 1e5); assert(antes - b.vida <= 450); b.vida = 100;

  // objetos: hay que estar cerca, se los lleva el primero y vuelven
  const i = nivel.objetos.findIndex((o) => o.id === 'saludGrande'), o = nivel.objetos[i];
  b.vida = 50; Object.assign(b, { x: o.x + 5, z: o.z }); sala.recibir(b, { t: 'recoger', i }, t); assert.equal(b.vida, 50);
  Object.assign(b, { x: o.x, z: o.z }); Object.assign(a, { x: o.x, z: o.z, vida: 10 });
  sala.recibir(b, { t: 'recoger', i }, t); sala.recibir(a, { t: 'recoger', i }, t);
  assert.deepEqual([b.vida, a.vida], [75, 10]); assert.deepEqual(ultimo(wc, 'recogido'), { t: 'recogido', i, id: b.id });
  sala.partida.avanzar(t += 20_001); assert.equal(ultimo(wc, 'aparece').i, i);
  sala.recibir(a, { t: 'recoger', i: 999 }, t); sala.recibir(a, { t: 'recoger' }, t);

  // disparos: los ven los demás, no quien dispara; los inventados no pasan
  const tiro = { t: 'disparo', arma: 'blaster', o: [a.x, 0.6, a.z], d: [1, 0, 0] };
  sala.recibir(a, tiro, t); assert(ultimo(wb, 'disparo').id === a.id && !ultimo(wa, 'disparo'));
  wb.m.length = 0;
  for (const malo of [{ arma: 'toString' }, { o: [a.x + 50, 0, a.z] }, { d: [1, null, 0] }]) sala.recibir(a, { ...tiro, ...malo }, t);
  assert(!ultimo(wb, 'disparo'));
}
console.log('TODO OK: duelo en', MAPAS.length, 'mapas');
