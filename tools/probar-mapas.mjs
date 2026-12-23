// Comprueba los mapas sin abrir el juego: recorre cada uno como el jugador
// (andando, subiendo escaleras y saltando) y avisa si algo queda inalcanzable.
// Uso: npm run prueba:mapas
import { Nivel, SOLIDOS } from '../src/mundo/nivel.js';
import { CONFIG } from '../src/config.js';
import { ARMAS, MUNICION } from '../src/armas/definiciones.js';
import { CURAS } from '../src/entidades/curas.js';
import { MAPAS } from '../src/mundo/mapas/index.js';

const PASO = 0.25;   // resolución del recorrido
const FUERA = 0.01;  // un pelo fuera de la rejilla: justo en el borde de una pieza la altura es ambigua
const { alturaSalto, radio } = CONFIG.jugador;
const SUBE_ANDANDO = CONFIG.alturaPaso, SUBE_SALTANDO = alturaSalto + CONFIG.alturaPaso;

/** Todo lo que se alcanza desde el inicio subiendo como mucho `sube` de golpe: "x,z" → altura. */
function recorrer(nivel, desde, r, sube) {
  const clave = (i, j) => `${i},${j}`;
  const i0 = Math.round(desde.x / PASO), j0 = Math.round(desde.z / PASO);
  const visto = new Map([[clave(i0, j0), nivel.altura(desde.x, desde.z, 0)]]);
  const cola = [[i0, j0]];
  for (const [i, j] of cola) {
    const h = visto.get(clave(i, j));
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const k = clave(i + di, j + dj), x = (i + di) * PASO + FUERA, z = (j + dj) * PASO + FUERA;
      if (visto.has(k)) continue;
      const esquinas = [-r, r].flatMap((ox) => [-r, r].map((oz) => [x + ox, z + oz]));
      if (esquinas.some(([px, pz]) => nivel.esSolido(px, pz))) continue;
      const nueva = nivel.altura(x, z, h + sube);
      if (nueva - h > sube + 1e-6) continue;
      visto.set(k, nueva);
      cola.push([i + di, j + dj]);
    }
  }
  return visto;
}

let fallos = 0;
for (const datos of MAPAS) {
  const errores = [];
  const nivel = new Nivel(datos);
  const { ancho, alto } = nivel;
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
  for (const o of nivel.objetos) if (!llega(saltando, o)) errores.push(`no se puede recoger ${o.id} (${o.x}, ${o.z})`);
  const hay = new Set(nivel.objetos.map((o) => o.id)); // todos los mapas llevan de todo
  for (const id of [...Object.keys(ARMAS), ...Object.keys(MUNICION), ...Object.keys(CURAS)]) {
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
  console.log(`${errores.length ? '✗' : '✓'} ${datos.nombre}  ${ancho}x${alto}  ${nivel.spawns.length} hostiles ${JSON.stringify(cuenta)}`);
  for (const e of errores) console.log(`    ${e}`);
  fallos += errores.length;
}
process.exit(fallos ? 1 : 0);
