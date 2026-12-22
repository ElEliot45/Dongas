// Punto de entrada: crea el renderer, carga assets, arma el nivel y corre el bucle.
import * as THREE from 'three/webgpu';
import './style.css';
import { CONFIG } from './config.js';
import { cargarAssets } from './nucleo/assets.js';
import { Entrada } from './nucleo/entrada.js';
import { iniciarAudio, sfx } from './nucleo/audio.js';
import { Nivel } from './mundo/nivel.js';
import { construirNivel } from './mundo/construir.js';
import { crearAmbiente } from './mundo/ambiente.js';
import { CampoDeFlujo } from './mundo/navegacion.js';
import { Jugador } from './entidades/jugador.js';
import { Enemigo, separarEnemigos } from './entidades/enemigo.js';
import { Proyectiles } from './entidades/proyectiles.js';
import { Blaster } from './armas/blaster.js';
import { Hud } from './ui/hud.js';
import estacion from './mundo/mapas/estacion.js';

const CONTROLES = `
  <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> moverse &nbsp; <kbd>Shift</kbd> correr<br>
  <kbd>Ratón</kbd> mirar &nbsp; <kbd>Click</kbd> disparar &nbsp; <kbd>Esc</kbd> pausa`;

async function iniciar() {
  const renderer = new THREE.WebGPURenderer({ antialias: false });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight);
  document.body.append(renderer.domElement);
  await renderer.init();

  const assets = await cargarAssets();

  const escena = new THREE.Scene();
  const camara = new THREE.PerspectiveCamera(CONFIG.fov, innerWidth / innerHeight, CONFIG.cerca, CONFIG.lejos);
  escena.add(camara); // necesario para que la luz del arma (hija de la cámara) exista

  const nivel = new Nivel(estacion);
  crearAmbiente(escena, assets, nivel);
  construirNivel(nivel, assets, escena);

  const hud = new Hud(assets.armas.blaster);
  const entrada = new Entrada();
  const jugador = new Jugador(camara, renderer.domElement, nivel);
  const flujo = new CampoDeFlujo(nivel);
  const proyectiles = new Proyectiles(escena, assets);
  const blaster = new Blaster(camara);
  const enemigos = nivel.spawns.map((s) => new Enemigo(s.tipo, s.x, s.z, assets, escena));

  // estado: 'menu' | 'jugando' | 'pausa' | 'muerto' | 'victoria'
  let estado = 'menu';
  const vivos = () => enemigos.filter((e) => e.vivo).length;

  // Todo lo que los sistemas necesitan unos de otros
  const ctx = {
    nivel, jugador, camara, flujo, proyectiles, enemigos, sfx, hud,
    hacerRuido(pos, radio) {
      for (const e of enemigos) if (e.vivo && e.pos.distanceTo(pos) < radio) e.despertar(ctx);
    },
    alMorirEnemigo() {
      if (vivos() === 0) terminar('victoria');
    },
    alMorirJugador() {
      terminar('muerto');
    },
  };

  function terminar(final) {
    estado = final;
    jugador.controles.unlock();
    if (final === 'victoria') {
      hud.mostrarPantalla('SECTOR DESPEJADO', `${estacion.nombre} está a salvo.`, 'Click para jugar otra vez');
    } else {
      hud.mostrarPantalla('HAS MUERTO', `Quedaban ${vivos()} hostiles a bordo.`, 'Click para reintentar');
    }
  }

  // ---------- Pantallas y bloqueo del ratón ----------
  hud.mostrarPantalla('DONGAS', `${estacion.nombre}<br><br>${CONTROLES}`, 'Click para jugar');
  hud.alClickPantalla(() => {
    if (estado === 'muerto' || estado === 'victoria') return location.reload();
    iniciarAudio();
    jugador.controles.lock();
  });
  jugador.controles.addEventListener('lock', () => {
    estado = 'jugando';
    hud.ocultarPantalla();
    hud.juegoActivo = true;
  });
  jugador.controles.addEventListener('unlock', () => {
    hud.juegoActivo = false;
    entrada.disparando = false;
    if (estado !== 'jugando') return;
    estado = 'pausa';
    hud.mostrarPantalla('PAUSA', CONTROLES, 'Click para continuar');
  });

  addEventListener('resize', () => {
    camara.aspect = innerWidth / innerHeight;
    camara.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  });

  // Solo en `npm run dev`: acceso desde la consola para depurar (window.juego)
  if (import.meta.env.DEV) {
    window.juego = {
      ctx, entrada, blaster, THREE,
      get estado() { return estado; },
      /** Juega sin bloquear el ratón (útil para pruebas automáticas). */
      jugarSinRaton() {
        estado = 'jugando';
        hud.ocultarPantalla();
        hud.juegoActivo = true;
      },
    };
  }

  // ---------- Bucle principal ----------
  let anterior = performance.now();
  renderer.setAnimationLoop((t) => {
    const dt = Math.min((t - anterior) / 1000, 0.05);
    anterior = t;

    if (estado === 'jugando') {
      jugador.actualizar(dt, entrada, nivel);
      flujo.actualizar(jugador.pos.x, jugador.pos.z);
      blaster.actualizar(dt, entrada, ctx);
      for (const e of enemigos) e.actualizar(dt, ctx);
      separarEnemigos(enemigos, nivel);
      proyectiles.actualizar(dt, ctx);
    }

    for (const e of enemigos) e.sprite.mirarA(camara);

    hud.actualizar(dt, {
      vida: jugador.vida,
      energia: blaster.porcentaje,
      enemigos: vivos(),
      arma: {
        cuadro: blaster.fogonazo > 0 ? 1 : 0,
        bobX: Math.sin(jugador.fase) * 14 * jugador.balanceo,
        bobY: Math.abs(Math.cos(jugador.fase)) * 10 * jugador.balanceo + (blaster.fogonazo > 0 ? 8 : 0),
      },
    });

    renderer.render(escena, camara);
  });
}

iniciar().catch((error) => {
  console.error(error);
  document.body.innerHTML = `<pre style="color:#f66;padding:24px;white-space:pre-wrap">No se pudo iniciar el juego:\n${error.message}</pre>`;
});
