// Comprueba los mapas sin abrir el juego: recorre cada uno como el jugador
// (andando, subiendo escaleras y saltando) y avisa si algo queda inalcanzable.
// Uso: npm run prueba:mapas
import { Nivel, SOLIDOS } from '../src/mundo/nivel.js';
import { CONFIG } from '../src/config.js';
import { ARMAS, MUNICION } from '../src/armas/definiciones.js';
import { CURAS } from '../src/entidades/curas.js';
import { LLAVES } from '../src/entidades/llaves.js';
import { CAMPANA, MAPAS } from '../src/mundo/mapas/index.js';

const PASO = 0.25;   // resolución del recorrido
const FUERA = 0.01;  // un pelo fuera de la rejilla: justo en el borde de una pieza la altura es ambigua
const { alturaSalto, radio } = CONFIG.jugador;
const SUBE_ANDANDO = CONFIG.alturaPaso, SUBE_SALTANDO = alturaSalto + CONFIG.alturaPaso;

/** Todo lo que se alcanza desde el inicio subiendo como mucho `sube` de golpe: "x,z" → alturas (bajo un puente y encima de él son dos). */
function recorrer(nivel, desde, r, sube) {
  const clave = (i, j) => `${i},${j}`;
  const i0 = Math.round(desde.x / PASO), j0 = Math.round(desde.z / PASO);
  const visto = new Map();
  const cola = [];
  const visitar = (i, j, h) => {
    const k = clave(i, j), alturas = visto.get(k) ?? [];
    if (alturas.some((a) => Math.abs(a - h) < 0.02)) return;
    visto.set(k, [...alturas, h]);
    cola.push([i, j, h]);
  };
  visitar(i0, j0, nivel.altura(desde.x, desde.z, 0));
  for (const [i, j, h] of cola) {
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = (i + di) * PASO + FUERA, z = (j + dj) * PASO + FUERA;
      const esquinas = [-r, r].flatMap((ox) => [-r, r].map((oz) => [x + ox, z + oz]));
      if (esquinas.some(([px, pz]) => nivel.esSolido(px, pz))) continue;
      const nueva = nivel.altura(x, z, h + sube);
      if (nueva - h > sube + 1e-6) continue;
      visitar(i + di, j + dj, nueva);
    }
  }
  return visto;
}

/** ¿Se llega a (x, z) a la altura de lo que hay allí? (no vale pasar por debajo del puente) */
const alcanza = (nivel, mapa, { x, z }) => (mapa.get(`${Math.round(x / PASO)},${Math.round(z / PASO)}`) ?? [])
  .some((h) => Math.abs(h - nivel.altura(x, z, 99)) < 0.5);

/** Juega el nivel sin enemigos: coge llaves y abre puertas hasta que no queda nada. `sin` = llave que se ignora. */
function completar(datos, sin = null) {
  const nivel = new Nivel(datos), llaves = [];
  for (;;) {
    const mapa = recorrer(nivel, nivel.inicio, radio, SUBE_SALTANDO);
    if (alcanza(nivel, mapa, nivel.salida)) return { sale: true, llaves };
    const nuevas = datos.llaves.filter((l) => l.id !== sin && !llaves.includes(l.id) && alcanza(nivel, mapa, l));
    llaves.push(...nuevas.map((l) => l.id));
    const abre = nivel.puertas.filter((p) => !p.abierta && (p.alTomar ? llaves.includes(p.alTomar) : (!p.llave || llaves.includes(p.llave))));
    if (!nuevas.length && !abre.length) return { sale: false, llaves };
    for (const p of abre) nivel.abrirPuerta(p);
  }
}

let fallos = 0;
for (const datos of [...MAPAS, ...CAMPANA]) {
  const errores = [];
  const nivel = new Nivel(datos);
  const { ancho, alto } = nivel;
  let recorrido = '';
  if (nivel.salida) {
    const { sale, llaves } = completar(datos);
    recorrido = `  llaves: ${llaves.join(' → ')}`;
    if (!sale) errores.push(`no se puede llegar a la salida (llaves: ${llaves})`);
    for (const { id } of datos.llaves) {
      if (!LLAVES[id]) errores.push(`llave desconocida ${id}`);
      if (completar(datos, id).sale) errores.push(`se puede salir sin la llave ${id}`);
    }
    for (const p of nivel.puertas) {
      if (p.celdas.some(([x, z]) => SOLIDOS.has(nivel.celda(x, z)))) errores.push(`puerta sobre pared (${p.x0}, ${p.z0})`);
      const [x, z] = p.celdas[0], [u, v] = p.celdas.at(-1);
      const costados = p.cruzaX ? [[x, z - 1], [x, v + 1]] : [[x - 1, z], [u + 1, z]];
      if (!costados.every(([a, b]) => SOLIDOS.has(nivel.celda(a, b)))) errores.push(`puerta sin pared a los lados (${p.x0}, ${p.z0})`);
    }
    for (const p of nivel.puertas) nivel.abrirPuerta(p); // lo demás se comprueba con todo abierto
  }
  const llega = (mapa, { x, z }) => mapa.has(`${Math.round(x / PASO)},${Math.round(z / PASO)}`);
  const saltando = recorrer(nivel, nivel.inicio, radio, SUBE_SALTANDO);
  const andando = recorrer(nivel, nivel.inicio, 0.35, SUBE_ANDANDO); // el Bruto, el más ancho

  for (let z = 0; z < alto; z++) for (let x = 0; x < ancho; x++) {
    const orilla = !x || !z || x === ancho - 1 || z === alto - 1;
    const solido = SOLIDOS.has(nivel.celdas[z][x]);
    if (orilla && !solido) errores.push(`hueco al exterior en (${x}, ${z})`);
    if (!orilla && nivel.celdas[z][x] === 'W') errores.push(`ventana interior en (${x}, ${z})`);
    if (!solido && !llega(saltando, { x, z })) errores.push(`casilla inalcanzable (${x}, ${z})`);
  }
  for (const o of nivel.objetos) if (!alcanza(nivel, saltando, o)) errores.push(`no se puede recoger ${o.id} (${o.x}, ${o.z})`);
  const hay = new Set(nivel.objetos.map((o) => o.id)); // los mapas sueltos llevan de todo
  if (!nivel.salida) for (const id of [...Object.keys(ARMAS), ...Object.keys(MUNICION), ...Object.keys(CURAS)]) {
    if (id !== 'blaster' && !hay.has(id)) errores.push(`falta ${id}`); // con el blaster se empieza
  }
  for (const s of nivel.spawns) {
    const h = nivel.altura(s.x, s.z);
    const apostado = s.tipo === 'legionario' || s.tipo === 'trasgo';
    if (apostado && h === 0) errores.push(`${s.tipo} a ras de suelo (${s.x}, ${s.z})`);
    if (s.tipo === 'bruto' && !llega(andando, s)) errores.push(`el bruto de (${s.x}, ${s.z}) no puede llegar andando`);
    if (Math.hypot(s.x - nivel.inicio.x, s.z - nivel.inicio.z) < 6 && nivel.lineaDeVision(s.x, s.z, nivel.inicio.x, nivel.inicio.z)) errores.push(`${s.tipo} pegado al inicio (${s.x}, ${s.z})`);
  }
  // una escalera tiene que acabar en su plataforma (o en su propio descanso)
  for (const e of nivel.escaleras) {
    const fin = e.largo + 0.2, c = (e.ancho - 1) / 2, [dx, dz] = e.d;
    const h = nivel.altura(e.x + dx * fin - dz * c, e.z + dz * fin + dx * c, 99);
    if (Math.abs(h - e.alto) > 0.01) errores.push(`la escalera de (${e.x}, ${e.z}) acaba a ${e.alto} y el suelo está a ${h}`);
  }
  if ((datos.luces ?? []).length > 12) errores.push('más de 12 luces');
  const cuenta = nivel.spawns.reduce((c, s) => ({ ...c, [s.tipo]: (c[s.tipo] ?? 0) + 1 }), {});
  console.log(`${errores.length ? '✗' : '✓'} ${datos.nombre}  ${ancho}x${alto}  ${nivel.spawns.length} hostiles ${JSON.stringify(cuenta)}${recorrido}`);
  for (const e of errores) console.log(`    ${e}`);
  fallos += errores.length;
}
process.exit(fallos ? 1 : 0);
