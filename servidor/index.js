// Servidor de Dongas: sirve dist/ y las partidas por WebSocket en el mismo puerto.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { randomInt } from 'node:crypto';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { Nivel } from '../src/mundo/nivel.js';
import { MAPAS } from '../src/mundo/mapas/index.js';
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
const MAX_MENSAJES_S = 120; // 20 de posición, hasta 20 de golpes, los disparos y margen para ráfagas

// ---------- Archivos del juego ----------
const http = createServer(async (req, res) => {
  try {
    const ruta = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (ruta === '/estado') { // lo consulta tools/desplegar.ps1 para no cortar partidas
      const jugadores = [...salas.values()].reduce((n, s) => n + s.jugadores.size, 0);
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ jugadores }));
      return;
    }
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
const niveles = new Map(MAPAS.map((m) => [m.id, new Nivel(m)])); // solo se leen: los comparten todas las salas
const salas = new Map();
const LETRAS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // sin I, L, O, 0, 1

function crearSala(modo, nivel) {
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
      sala.recibir(jugador, m);
      return;
    }
    if (m.t === 'crear') {
      if (!MODOS.includes(m.modo)) return rechazar('Modo desconocido');
      const nivel = niveles.get(m.mapa ?? 'estacion');
      if (!nivel) return rechazar('Mapa desconocido');
      if (salas.size >= MAX_SALAS) return rechazar('Servidor lleno');
      sala = crearSala(m.modo, nivel);
    } else if (m.t === 'unir') {
      sala = salas.get(String(m.sala).toUpperCase());
      if (!sala) return rechazar('Esa sala no existe');
      if (sala.llena) return rechazar('La sala está llena');
    } else return;
    jugador = sala.entrar(ws, String(m.nombre ?? '').trim().slice(0, 16) || 'Marine', m.color);
  });

  ws.on('close', () => jugador && sala.salir(jugador));
});

// ---------- Relojes ----------
setInterval(() => {
  for (const s of salas.values()) s.avanzar();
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
