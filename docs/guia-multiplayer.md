# Guía: multijugador por internet

Aquí construyes la **base común** de los dos modos: conexión, salas con código, ver moverse a los
demás y publicarlo en internet. El cooperativo y el todos contra todos se montan encima (paso 9).

**El código de los pasos 1 a 7 ya está en el proyecto**: usa la guía para entenderlo.
Con el servidor encendido, `npm run prueba:red` lo comprueba.

El código de esta guía se probó en una copia del proyecto con un servidor real, un jugador
simulado y el juego en el navegador.

**Al terminar esta etapa**, cada jugador ve a los otros, pero los enemigos y los disparos siguen
siendo locales: cada quien tiene los suyos. Es lo esperado hasta el paso 9.

> El juego ya va más adelante que esta guía: disparos y vida compartidos se explican en
> `docs/contexto/sesion-multijugador.md`.

## Índice

0. La idea: quién decide la verdad
1. Preparar el proyecto
2. El protocolo
3. La sala: validar el movimiento
4. El servidor
5. La conexión del cliente
6. Interpolación: que los demás se muevan suave
7. Unirlo con el juego
8. Publicarlo en internet
9. Lo que sigue: cooperativo y todos contra todos

---

## 0. La idea: quién decide la verdad

Cada navegador corre su propia copia del juego. Si dos copias no coinciden ("yo te di" / "no me
diste"), alguien tiene que desempatar: el **servidor**. Usaremos este reparto:

| Dato | Quién lo calcula | Por qué |
|---|---|---|
| Tu movimiento | Tu navegador; el servidor lo **valida** | Respuesta inmediata, sin esperar a la red |
| Posición de los demás | El servidor la reparte | Todos ven lo mismo |
| Vida, daño, enemigos, puntos (paso 9) | El servidor | Es lo que más se presta a trampas |

```
Navegador A ──estado 20/s──►  SERVIDOR  ◄──estado 20/s── Navegador B
            ◄──foto 20/s────  (salas)   ────foto 20/s──►
```

### Archivos

```
Dongas/
├─ servidor/               NUEVO  Corre en Node, no en el navegador
│  ├─ index.js                    HTTP + WebSocket + lista de salas
│  └─ sala.js                     Una partida y sus reglas
└─ src/red/                NUEVO
   ├─ protocolo.js                Lo que comparten cliente y servidor
   ├─ conexion.js                 Enviar y recibir (sin Three.js)
   ├─ interpolacion.js            Matemática pura
   ├─ jugadoresRemotos.js         Dibuja a los demás
   └─ multijugador.js             Lo único que conoce main.js
```

El servidor **reutiliza** `config.js`, `mundo/nivel.js` y `mapas/estacion.js`: las paredes son
las mismas en ambos lados. Por eso esos archivos no deben importar Three.js ni tocar el DOM.

---

## Paso 1. Preparar el proyecto

```bash
npm install ws
```

Node ya trae cliente WebSocket, pero no servidor; `ws` es esa parte. En `package.json`, dentro
de `scripts`, añade:

```json
"servidor": "node --watch servidor/index.js",
"start": "node servidor/index.js"
```

En `vite.config.js`, añade `server` junto a `devtools`:

```js
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  server: {
    // En desarrollo, Vite reenvía el WebSocket al servidor del juego
    proxy: { '/red': { target: 'ws://localhost:8787', ws: true } },
  },
  devtools: {
    // Remove this `apply` property to enable devtools for build as well
    apply: 'serve',
  },
})
```

**Por qué el proxy:** en desarrollo hay dos programas, Vite (5173) y tu servidor (8787). Con el
proxy, el navegador siempre habla con la dirección de la página, igual que en producción.
Elegí 8787 porque el 8080 ya está ocupado en tu PC por otro programa.

---

## Paso 2. El protocolo

### Concepto
Un WebSocket es un tubo de texto abierto en los dos sentidos. Tú defines qué significa cada
texto. Usaremos JSON con un campo `t` (tipo):

| Dirección | `t` | Contenido |
|---|---|---|
| cliente → servidor | `crear` | `modo`, `nombre` |
| | `unir` | `sala`, `nombre` |
| | `estado` | `x, y, z, a` (posición de los pies y ángulo) |
| servidor → cliente | `bienvenida` | tu `id`, `sala`, `modo`, `jugadores` |
| | `entra` / `sale` | quién |
| | `foto` | `ms` (hora) y `j`: lista de `[id, x, y, z, a]` |
| | `corregir` | tu última posición válida |
| | `error` | `texto` |

### Matemática: cuántos datos son
Con 60 envíos por segundo gastarías el triple que con 20 sin que se note, gracias a la
interpolación. Cada jugador ocupa unos 30 bytes en la foto. Con 4 jugadores:

```
foto       ≈ 40 + 4·30             = 160 bytes
por sala   = 160 · 20 Hz · 4 dest. = 12 800 bytes/s ≈ 13 KB/s de subida
```

Crece con el **cuadrado** de los jugadores (N datos para N destinos): 8 jugadores no cuestan el
doble, sino casi 4 veces más.

### Código: `src/red/protocolo.js`

```js
// Lo que cliente y servidor deben compartir. Sin DOM ni Three.js: Node también lo importa.
export const RUTA = '/red';
export const HZ = 20;                 // estados por segundo
export const MAX_JUGADORES = 4;
export const MODOS = ['coop', 'duelo'];
export const RETRASO_MS = 100;        // cuánto "en el pasado" se dibuja a los demás

export const codificar = (tipo, datos = {}) => JSON.stringify({ t: tipo, ...datos });

/** Devuelve el mensaje como objeto, o null si no es válido. */
export function decodificar(texto) {
  try {
    const m = JSON.parse(texto);
    return m && typeof m.t === 'string' ? m : null;
  } catch {
    return null;
  }
}
```

---

## Paso 3. La sala: validar el movimiento

### Concepto
Nunca confíes en lo que llega: cualquiera puede abrir la consola y enviar `x: 40`. El servidor
revisa cada posición propuesta y, si es imposible, responde `corregir`.

### Matemática: la reserva de distancia
La idea obvia es `distancia ≤ velocidad · tiempo desde el último mensaje`. Falla en internet,
porque los mensajes llegan a ráfagas. Dos mensajes separados 50 ms pueden llegar con 2 ms de
diferencia:

```
permitido = 5.2 · 0.002 = 0.01      recorrido real = 5.2 · 0.05 = 0.26   → acusación falsa
```

En vez de eso, cada jugador tiene una **reserva** que se llena con el tiempo y se gasta al moverse:

```
reserva = min(V · 1 s,  reserva + V · Δt)       V = 5.2 · 1.1 = 5.72 casillas/s
se acepta si distancia ≤ reserva;  después  reserva -= distancia
```

Una ráfaga usa lo ahorrado, pero el promedio nunca supera `V`. El tope de 1 s impide quedarse
quieto un minuto y luego teletransportarse 343 casillas.

Falta cubrir un salto corto a través de una pared delgada. Por eso además se pide
`lineaDeVision(anterior, nueva)`, que ya tenías para la IA.

### Código: `servidor/sala.js`

```js
// Una partida: sus jugadores y las reglas que el servidor hace cumplir.
import { CONFIG } from '../src/config.js';
import { codificar, MAX_JUGADORES } from '../src/red/protocolo.js';

const TOLERANCIA = 1.1;  // 10 % de margen
const RESERVA_S = 1;     // máximo de segundos de movimiento acumulables
const VEL = CONFIG.jugador.velocidadCorrer * TOLERANCIA;

export class Sala {
  constructor(codigo, modo, nivel) {
    this.codigo = codigo;
    this.modo = modo;
    this.nivel = nivel;
    this.jugadores = new Map(); // id → jugador
    this.siguienteId = 1;
    this.vaciaDesde = performance.now();
  }

  get llena() { return this.jugadores.size >= MAX_JUGADORES; }

  entrar(ws, nombre) {
    const { x, z, angulo } = this.nivel.inicio;
    const j = {
      id: this.siguienteId++, ws, nombre,
      x, y: 0, z, a: angulo,
      reserva: VEL * RESERVA_S, ultimo: performance.now(),
    };
    this.jugadores.set(j.id, j);
    ws.send(codificar('bienvenida', {
      id: j.id, sala: this.codigo, modo: this.modo,
      jugadores: [...this.jugadores.values()].map(({ id, nombre }) => ({ id, nombre })),
    }));
    this.difundir(codificar('entra', { id: j.id, nombre }), j.id);
    return j;
  }

  salir(j) {
    this.jugadores.delete(j.id);
    if (this.jugadores.size === 0) this.vaciaDesde = performance.now();
    this.difundir(codificar('sale', { id: j.id }));
  }

  /** El cliente propone una posición; el servidor la acepta o lo corrige. */
  mover(j, { x, y, z, a }, ahora = performance.now()) {
    if (![x, y, z, a].every(Number.isFinite)) return;
    j.reserva = Math.min(VEL * RESERVA_S, j.reserva + VEL * (ahora - j.ultimo) / 1000);
    j.ultimo = ahora;

    const d = Math.hypot(x - j.x, z - j.z);
    const valido = d <= j.reserva
      && y >= 0 && y <= CONFIG.alturaPared
      && !this.nivel.esSolido(x, z)
      && this.nivel.lineaDeVision(j.x, j.z, x, z);
    if (!valido) {
      j.ws.send(codificar('corregir', { x: j.x, y: j.y, z: j.z }));
      return;
    }
    j.reserva -= d;
    Object.assign(j, { x, y, z, a });
  }

  /** Foto del mundo para todos. Se llama HZ veces por segundo. */
  enviarFoto() {
    if (this.jugadores.size < 2) return;
    const r = (n) => Math.round(n * 1000) / 1000;
    const j = [...this.jugadores.values()].map((p) => [p.id, r(p.x), r(p.y), r(p.z), r(p.a)]);
    this.difundir(codificar('foto', { ms: performance.now(), j }));
  }

  difundir(texto, excepto = null) {
    for (const j of this.jugadores.values()) {
      if (j.id !== excepto && j.ws.readyState === 1) j.ws.send(texto); // 1 = OPEN
    }
  }
}
```

**Para pensar:** ¿por qué se usa `Number.isFinite` y no `typeof x === 'number'`? (Pista:
`NaN > 5` es falso y `NaN < 5` también.)

---

## Paso 4. El servidor

### Concepto
Un solo proceso hace dos trabajos en el mismo puerto: entrega los archivos de `dist/` y atiende
los WebSocket en `/red`. Tener un solo origen simplifica mucho publicar el juego.

### Matemática: ¿se puede adivinar un código de sala?
31 letras en 5 posiciones dan `31⁵ ≈ 28.6 millones` de códigos. Con 100 salas abiertas, un
intento al azar acierta una vez de cada 286 000. Basta para jugar con amigos, pero **no es una
contraseña**. Se excluyen I, L, O, 0 y 1 porque se confunden al dictarlos.

### Código: `servidor/index.js`

```js
// Servidor de Dongas: sirve dist/ y las partidas por WebSocket en el mismo puerto.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { randomInt } from 'node:crypto';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { Nivel } from '../src/mundo/nivel.js';
import estacion from '../src/mundo/mapas/estacion.js';
import { codificar, decodificar, HZ, MODOS, RUTA } from '../src/red/protocolo.js';
import { Sala } from './sala.js';

const PUERTO = process.env.PORT ?? 8787;
const DIST = resolve(fileURLToPath(new URL('../dist', import.meta.url)));
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
  '.png': 'image/png', '.svg': 'image/svg+xml',
};
const MAX_SALAS = 100;
const SALA_VACIA_MS = 60_000;
const MAX_MENSAJES_S = 60;

// ---------- Archivos del juego ----------
const http = createServer(async (req, res) => {
  try {
    const ruta = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const archivo = resolve(DIST, '.' + (ruta === '/' ? '/index.html' : ruta));
    if (!archivo.startsWith(DIST + sep)) throw new Error('fuera de dist');
    const datos = await readFile(archivo);
    res.writeHead(200, { 'Content-Type': MIME[extname(archivo)] ?? 'application/octet-stream' });
    res.end(datos);
  } catch {
    res.writeHead(404).end('No encontrado');
  }
});

// ---------- Salas ----------
const nivel = new Nivel(estacion); // solo se lee: lo comparten todas las salas
const salas = new Map();
const LETRAS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // sin I, L, O, 0, 1

function crearSala(modo) {
  let codigo;
  do codigo = Array.from({ length: 5 }, () => LETRAS[randomInt(LETRAS.length)]).join('');
  while (salas.has(codigo));
  const sala = new Sala(codigo, modo, nivel);
  salas.set(codigo, sala);
  return sala;
}

// ---------- Conexiones ----------
const wss = new WebSocketServer({ server: http, path: RUTA, maxPayload: 1024 });

wss.on('connection', (ws) => {
  let sala = null, jugador = null;
  let mensajes = 0, ventana = performance.now();
  ws.vivo = true;
  ws.on('pong', () => (ws.vivo = true));
  ws.on('error', () => {}); // siempre va seguido de 'close'

  const rechazar = (texto) => {
    ws.send(codificar('error', { texto }));
    ws.close();
  };

  ws.on('message', (bruto) => {
    const ahora = performance.now();
    if (ahora - ventana > 1000) { ventana = ahora; mensajes = 0; }
    if (++mensajes > MAX_MENSAJES_S) return ws.close();

    const m = decodificar(bruto.toString());
    if (!m) return;

    if (jugador) {
      if (m.t === 'estado') sala.mover(jugador, m);
      return;
    }
    if (m.t === 'crear') {
      if (!MODOS.includes(m.modo)) return rechazar('Modo desconocido');
      if (salas.size >= MAX_SALAS) return rechazar('Servidor lleno');
      sala = crearSala(m.modo);
    } else if (m.t === 'unir') {
      sala = salas.get(String(m.sala).toUpperCase());
      if (!sala) return rechazar('Esa sala no existe');
      if (sala.llena) return rechazar('La sala está llena');
    } else return;
    jugador = sala.entrar(ws, String(m.nombre ?? '').trim().slice(0, 16) || 'Marine');
  });

  ws.on('close', () => jugador && sala.salir(jugador));
});

// ---------- Relojes ----------
setInterval(() => {
  for (const s of salas.values()) s.enviarFoto();
}, 1000 / HZ);

setInterval(() => {
  for (const ws of wss.clients) {          // conexiones muertas
    if (!ws.vivo) { ws.terminate(); continue; }
    ws.vivo = false;
    ws.ping();
  }
  for (const [codigo, s] of salas) {       // salas abandonadas
    if (s.jugadores.size === 0 && performance.now() - s.vaciaDesde > SALA_VACIA_MS) salas.delete(codigo);
  }
}, 15_000);

http.listen(PUERTO, () => console.log(`Dongas en http://localhost:${PUERTO}`));
```

Defensas que conviene reconocer: `maxPayload` (mensajes enormes), `MAX_MENSAJES_S` (inundación),
`startsWith(DIST + sep)` (pedir archivos fuera de `dist`) y el `ping` cada 15 s (detecta a quien
perdió la red sin avisar).

### Cómo probar

```bash
npm run servidor
```

Debe decir `Dongas en http://localhost:8787`. Abre esa dirección (verás "No encontrado" si aún no
hay `dist/`; está bien) y en la consola del navegador:

```js
const ws = new WebSocket('ws://localhost:8787/red');
ws.onmessage = (e) => console.log(e.data);
ws.onopen = () => ws.send(JSON.stringify({ t: 'crear', modo: 'coop', nombre: 'Yo' }));
```

Recibirás la `bienvenida`. Ahora haz trampa:

```js
ws.send(JSON.stringify({ t: 'estado', x: 40, y: 0, z: 5, a: 0 }));
```

Debe llegar `{"t":"corregir","x":2,"y":0,"z":5}`.

---

## Paso 5. La conexión del cliente

### Matemática: enviar a 20 Hz desde un bucle a 60 fps
Se acumula `dt` y se envía al pasar de 1/20 = 0.05 s. Se usa `%=` y no `= 0` para conservar el
sobrante: con frames de 16.7 ms cruzas en 0.0501 y no quieres perder ese resto cada vez.

### Código: `src/red/conexion.js`

```js
// Habla con el servidor. No sabe nada de Three.js ni del juego.
import { codificar, decodificar, HZ, RUTA } from './protocolo.js';

export class Conexion {
  /** @param manejadores { bienvenida, entra, sale, foto, corregir, error, cerrada } */
  constructor(manejadores) {
    this.manejadores = manejadores;
    this.acumulado = 0;
    this.lista = false; // true cuando ya estamos dentro de una sala
  }

  /** `saludo` es el primer mensaje: ['crear', {...}] o ['unir', {...}] */
  conectar(saludo) {
    const esquema = location.protocol === 'https:' ? 'wss' : 'ws';
    this.ws = new WebSocket(`${esquema}://${location.host}${RUTA}`);
    this.ws.onopen = () => this.ws.send(codificar(...saludo));
    this.ws.onmessage = (e) => {
      const m = decodificar(e.data);
      if (!m) return;
      if (m.t === 'bienvenida') this.lista = true;
      this.manejadores[m.t]?.(m);
    };
    this.ws.onclose = () => {
      this.lista = false;
      this.manejadores.cerrada?.();
    };
  }

  /** Llamar en cada frame: solo envía HZ veces por segundo. */
  enviarEstado(dt, estado) {
    this.acumulado += dt;
    if (this.acumulado < 1 / HZ) return;
    this.acumulado %= 1 / HZ;
    if (this.lista) this.ws.send(codificar('estado', estado));
  }
}
```

---

## Paso 6. Interpolación: que los demás se muevan suave

### Concepto
Llegan 20 posiciones por segundo y dibujas 60 cuadros. Si pones la última recibida, los demás
avanzan a saltos. La solución es dibujarlos **100 ms en el pasado**: así casi siempre conoces la
foto anterior *y* la siguiente, y calculas el punto intermedio.

### Matemática 1: interpolación lineal
```
t = (ms - A.ms) / (B.ms - A.ms)        pos = A + (B - A)·t
```
Ejemplo: A llegó en ms = 1000 con x = 3.0 y B en ms = 1050 con x = 3.2. Para dibujar 1020:
`t = 20/50 = 0.4` → `x = 3.0 + 0.2·0.4 = 3.08`.

**¿Por qué 100 ms?** Son 2 fotos de 50 ms: toleras que una se retrase. Con más, ves a los demás
más atrasados; con menos, aparecen tirones.

### Matemática 2: ángulos
Pasar de 3.1 a −3.1 rad es girar apenas 0.083, pero una resta directa da −6.2: casi una vuelta
entera al revés. `atan2(sin d, cos d)` lleva cualquier diferencia al rango (−π, π]:
```
d = -6.2   →   atan2(sin(-6.2), cos(-6.2)) = 0.083 ✔
```

### Matemática 3: dos relojes distintos
`ms` es el reloj del servidor, que no coincide con el tuyo. Cada foto da
`desfase = relojLocal − ms = diferencia real + retraso de la red`. El retraso nunca es negativo,
así que el desfase **mínimo** observado es la mejor estimación.

### Código: `src/red/interpolacion.js`

```js
// Matemática para mover suavemente a los jugadores remotos. Funciones puras.
const lerp = (a, b, t) => a + (b - a) * t;

/** Interpola ángulos por el camino corto. */
export function lerpAngulo(a, b, t) {
  const d = Math.atan2(Math.sin(b - a), Math.cos(b - a));
  return a + d * t;
}

/**
 * @param historial [{ ms, x, y, z, a }] ordenado de viejo a nuevo
 * @param ms        instante que queremos dibujar (reloj del servidor)
 */
export function muestrear(historial, ms) {
  if (historial.length === 0) return null;
  const ultimo = historial[historial.length - 1];
  if (ms >= ultimo.ms) return ultimo;         // no hay futuro: espera quieto
  if (ms <= historial[0].ms) return historial[0];
  const i = historial.findIndex((h) => h.ms > ms);
  const A = historial[i - 1], B = historial[i];
  const t = (ms - A.ms) / (B.ms - A.ms);
  return {
    x: lerp(A.x, B.x, t), y: lerp(A.y, B.y, t), z: lerp(A.z, B.z, t),
    a: lerpAngulo(A.a, B.a, t),
  };
}
```

### Código: `src/red/jugadoresRemotos.js`

```js
// Dibuja a los demás jugadores de la sala.
import * as THREE from 'three/webgpu';
import { muestrear } from './interpolacion.js';
import { RETRASO_MS } from './protocolo.js';

const COLORES = [0x55ff88, 0xffb040, 0x66aaff, 0xff66cc];

export class JugadoresRemotos {
  constructor(escena) {
    this.escena = escena;
    this.lista = new Map(); // id → { nombre, mesh, historial }
    this.desfase = Infinity; // reloj local - reloj del servidor
  }

  agregar({ id, nombre }) {
    if (this.lista.has(id)) return;
    // Provisional: cápsula de 0.8 de alto con un visor que indica hacia dónde mira
    const cuerpo = new THREE.CapsuleGeometry(0.2, 0.4).translate(0, 0.4, 0);
    const mesh = new THREE.Mesh(cuerpo, new THREE.MeshBasicMaterial({ color: COLORES[id % COLORES.length] }));
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.1, 0.1), new THREE.MeshBasicMaterial({ color: 0x101820 }));
    visor.position.set(0, 0.62, -0.17); // -z es "adelante"
    mesh.add(visor);
    mesh.visible = false; // hasta recibir su primera posición
    this.escena.add(mesh);
    this.lista.set(id, { nombre, mesh, historial: [] });
  }

  quitar(id) {
    const r = this.lista.get(id);
    if (!r) return;
    r.mesh.removeFromParent();
    r.mesh.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
    this.lista.delete(id);
  }

  vaciar() {
    for (const id of [...this.lista.keys()]) this.quitar(id);
  }

  recibirFoto({ ms, j }) {
    this.desfase = Math.min(this.desfase, performance.now() - ms);
    for (const [id, x, y, z, a] of j) {
      const r = this.lista.get(id); // el jugador local no está en la lista
      if (!r) continue;
      r.historial.push({ ms, x, y, z, a });
      if (r.historial.length > 20) r.historial.shift(); // 1 segundo
    }
  }

  actualizar() {
    const ms = performance.now() - this.desfase - RETRASO_MS;
    for (const r of this.lista.values()) {
      const p = muestrear(r.historial, ms);
      if (!p) continue;
      r.mesh.visible = true;
      r.mesh.position.set(p.x, p.y, p.z);
      r.mesh.rotation.y = p.a;
    }
  }
}
```

La cápsula es provisional, hasta tener un sprite de marine.

---

## Paso 7. Unirlo con el juego

### Concepto
Todo lo de red queda detrás de `iniciarMultijugador()`. Si la URL no trae `?sala=`, devuelve
`null` y el juego de un jugador sigue igual.

### Detalle: el ángulo
`camara.rotation.y` no sirve: la cámara también mira arriba y abajo, y eso mezcla los tres
ángulos. Se obtiene de la dirección de la mirada: `a = atan2(-dir.x, -dir.z)`. Comprobación: al
mirar a +x, `dir = (1, 0, 0)` → `atan2(-1, 0) = -π/2`, justo el `anguloInicial` de tu mapa.

### Código: `src/red/multijugador.js`

```js
// Une la conexión con el juego. main.js solo habla con este archivo.
//   ?sala=crear&modo=coop   crea una sala
//   ?sala=K7PMQ             entra a una sala
import * as THREE from 'three/webgpu';
import { Conexion } from './conexion.js';
import { JugadoresRemotos } from './jugadoresRemotos.js';

const dir = new THREE.Vector3();

/** Devuelve null si la URL no pide multijugador. */
export function iniciarMultijugador({ escena, camara, jugador }) {
  const url = new URL(location.href);
  const sala = url.searchParams.get('sala');
  if (!sala) return null;
  const nombre = url.searchParams.get('nombre') ?? 'Marine';

  const cartel = document.createElement('div');
  cartel.style.cssText = 'position:fixed;top:8px;left:8px;z-index:20;color:#9fd8ff;font:14px monospace;pointer-events:none';
  cartel.textContent = 'Conectando…';
  document.body.append(cartel);

  const remotos = new JugadoresRemotos(escena);
  let yo = null, codigo = '', fallo = '';
  const refrescar = () => (cartel.textContent = `SALA ${codigo} · ${remotos.lista.size + 1} jugador(es)`);

  const conexion = new Conexion({
    bienvenida(m) {
      yo = m.id;
      codigo = m.sala;
      for (const j of m.jugadores) if (j.id !== yo) remotos.agregar(j);
      url.searchParams.set('sala', codigo); // la URL queda lista para compartir
      url.searchParams.delete('modo');
      url.searchParams.delete('nombre');
      history.replaceState(null, '', url);
      refrescar();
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
    ? ['crear', { modo: url.searchParams.get('modo') ?? 'coop', nombre }]
    : ['unir', { sala, nombre }]);

  return {
    remotos,
    actualizar(dt) {
      camara.getWorldDirection(dir);
      conexion.enviarEstado(dt, {
        x: jugador.pos.x, y: jugador.pies, z: jugador.pos.z,
        a: Math.atan2(-dir.x, -dir.z),
      });
      remotos.actualizar();
    },
  };
}
```

### Cambios en `main.js` (3 líneas)

```js
// 1. con los demás imports
import { iniciarMultijugador } from './red/multijugador.js';

// 2. después de crear `jugador`
const red = iniciarMultijugador({ escena, camara, jugador });

// 3. en el bucle, FUERA del if (estado === 'jugando')
red?.actualizar(dt);
```

Va fuera del `if` porque en red no existe la pausa: aunque abras el menú, los demás siguen.

### Cómo probar
En dos terminales, `npm run servidor` y `npm run dev`. Luego:

1. Abre `http://localhost:5173/?sala=crear&modo=coop&nombre=Ana`. La URL cambia a `?sala=XXXXX`.
2. Copia esa URL en **otra ventana**, una al lado de la otra. No uses dos pestañas de la misma
   ventana: el navegador detiene la animación de la que queda oculta.
3. Muévete en una y mírate en la otra. Los dos aparecen en el mismo punto: avanza para verte.

Si reinicias el servidor (o guardas un archivo suyo con `--watch`), las salas se pierden: viven
en memoria. Vuelve a crear una.

---

## Paso 8. Publicarlo en internet

### 8.1 Probar la versión final en tu PC

```bash
npm run build
npm start
```

Ahora todo sale de `http://localhost:8787`, sin Vite.

### 8.2 Prueba rápida con un amigo: un túnel
Con [cloudflared](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/)
instalado y `npm start` corriendo:

```bash
cloudflared tunnel --url http://localhost:8787
```

Te da una dirección `https://…trycloudflare.com` temporal. Mientras esté abierto, cualquiera con
esa dirección llega a tu servidor de Dongas; ciérralo con `Ctrl+C` al terminar.

### 8.3 Hosting permanente
Revisa los precios vigentes antes de elegir. El servicio debe cumplir esto:

| Requisito | Motivo |
|---|---|
| Proceso Node **siempre encendido** | Un hosting solo de archivos estáticos no sirve |
| Acepta WebSocket | Es la base de todo |
| Define la variable `PORT` | El servidor ya la lee |
| **Una sola instancia** | Las salas viven en memoria: con dos, tus amigos podrían caer en la otra |
| Región cercana a los jugadores | Define la latencia |

Configuración: instalar y construir con `npm ci --include=dev && npm run build` (Vite es
dependencia de desarrollo) y arrancar con `npm start`.

**HTTPS es obligatorio**: WebGPU solo existe en páginas seguras (o `localhost`). El hosting pone
el certificado y `conexion.js` cambia a `wss://` por su cuenta.

### Matemática: ¿con cuánto retraso ves a otro?
```
hasta 50 ms (su envío) + 40 ida + hasta 50 (foto) + 40 vuelta + 100 interpolación ≈ 280 ms máx.
```
A 5.2 casillas/s, corriendo, ya está hasta 1.5 casillas más adelante. En cooperativo casi no
importa. En todos contra todos es **el** problema, y lo resuelve la compensación de latencia.

---

## Paso 9. Lo que sigue

### 9A. Cooperativo
1. **Separar `Enemigo` en lógica y dibujo.** Hoy crea su `Billboard` en el constructor, así que
   no puede correr en Node.
2. **La IA corre en el servidor** y elige objetivo: hoy usa un único `ctx.jugador`; pasará a ser
   el jugador vivo más cercano. El campo de flujo necesitará uno por objetivo.
3. **Los clientes envían disparos**, no daños. El gancho `ctx.alDisparar(id, { origen, direccion })`
   que deja el inventario de armas es el punto de entrada.
4. **Fin de partida compartido:** se pierde solo cuando caen todos.

### 9B. Todos contra todos
1. **Varios puntos de aparición** en el mapa y reaparición lejos de los rivales.
2. **Vida y marcador** en el servidor.
3. **Compensación de latencia:** el servidor guarda ~1 s de posiciones y, al recibir un disparo,
   retrocede a lo que veía quien disparó. Es la misma función `muestrear()` del paso 6.

Conviene empezar por 9A.1: es un refactor que no cambia el juego y se comprueba jugando solo.
