// Corre dentro del contenedor de desarrollo (docker-compose.dev.yml): Vite sirve el juego
// (y refresca el navegador al guardar) y el servidor de partidas se reinicia si le afecta.
// Para el servidor se revisan las fechas cada segundo porque desde una carpeta de Windows
// montada no llegan avisos de cambios (por eso no basta con `node --watch`).
import { spawn } from 'node:child_process';
import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';

async function fechas(ruta, lista = new Map()) {
  const info = await stat(ruta).catch(() => null);
  if (info?.isDirectory()) {
    for (const nombre of await readdir(ruta)) await fechas(join(ruta, nombre), lista);
  } else if (info) lista.set(ruta.replaceAll('\\', '/'), info.mtimeMs);
  return lista;
}

// src/ui y src/nucleo son solo del navegador: cambiarlos no debe cortar la partida
const mirar = async () => new Map([...await fechas('servidor'), ...await fechas('src')]
  .filter(([ruta]) => !/^src\/(ui|nucleo)\//.test(ruta)));

let servidor;
async function arrancar() {
  if (servidor && servidor.exitCode === null && servidor.signalCode === null) {
    const salida = new Promise((fin) => servidor.once('exit', fin));
    servidor.kill('SIGKILL');
    await salida;
  }
  servidor = spawn('node', ['servidor/index.js'], { stdio: 'inherit' });
}

let antes = await mirar();
await arrancar();
spawn('npx', ['vite', '--host', '0.0.0.0', '--port', '5173', '--strictPort'], { stdio: 'inherit' })
  .on('exit', (codigo) => process.exit(codigo ?? 1)); // si Vite muere, Docker reinicia todo

for (;;) {
  await new Promise((fin) => setTimeout(fin, 1000));
  const ahora = await mirar();
  const cambios = [...new Set([...antes.keys(), ...ahora.keys()])].filter((r) => antes.get(r) !== ahora.get(r));
  antes = ahora;
  if (!cambios.length) continue;
  console.log('Reinicio el servidor, cambió:', cambios.join(', '));
  await arrancar();
}
