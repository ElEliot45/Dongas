// Punto de entrada: crea el renderer, carga assets, arma el nivel y corre el bucle.
import * as THREE from 'three/webgpu';
import './style.css';
import { CONFIG, asset } from './config.js';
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
import { Explosiones } from './entidades/explosiones.js';
import { Objetos } from './entidades/objetos.js';
import { ARMAS, ORDEN } from './armas/definiciones.js';
import { Inventario } from './armas/inventario.js';
import { colocarBoca } from './armas/arma.js';
import { Balanceo, moverPunto } from './ui/balanceo.js';
import { Blaster } from './armas/blaster.js';
import { Escopeta } from './armas/escopeta.js';
import { Laser } from './armas/laser.js';
import { Lanzacohetes } from './armas/lanzacohetes.js';
import { Espada } from './armas/espada.js';
import { Hud } from './ui/hud.js';
import { Menu } from './ui/menu.js';
import { crearCamaraMenu } from './ui/camaraMenu.js';
import { iniciarMultijugador } from './red/multijugador.js';
import { MAPAS } from './mundo/mapas/index.js';
import estacion from './mundo/mapas/estacion.js';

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

  // Lo que depende del mapa; lo rellena cargarMapa(). La estación es el fondo del menú.
  let nivel = new Nivel(estacion);
  let mundo, flujo, objetos, enemigos;
  const cielo = crearAmbiente(escena, assets);

  const hud = new Hud(ORDEN.map((id) => ({ id, ...ARMAS[id] })), assets.iconos);
  const entrada = new Entrada();
  const jugador = new Jugador(camara, renderer.domElement, nivel);
  const proyectiles = new Proyectiles(escena, assets);
  const explosiones = new Explosiones(escena, assets.sprites.explosion);

  // Armas: una instancia de cada una; el inventario decide cuáles tienes
  const armas = {
    blaster: new Blaster('blaster', ARMAS.blaster, camara),
    escopeta: new Escopeta('escopeta', ARMAS.escopeta, camara),
    laser: new Laser('laser', ARMAS.laser, camara, assets.sprites.rayoLaser, assets.sprites.chispa),
    lanzacohetes: new Lanzacohetes('lanzacohetes', ARMAS.lanzacohetes, camara),
    espada: new Espada('espada', ARMAS.espada, camara),
  };
  escena.add(...armas.laser.mallas, ...armas.blaster.mallas); // rayos
  const inventario = new Inventario(armas, camara);
  let armaEnPantalla = null;

  // null si la URL no trae ?sala= (juego de un jugador)
  const red = iniciarMultijugador({
    escena, camara, jugador,
    alEntrar(id) { // llega cuando el servidor contesta, con el menú ya creado
      const mapa = MAPAS.find((m) => m.id === id);
      if (mapa !== nivel.datos) cargarMapa(mapa);
      menu.lugar(mapa.nombre);
    },
  });

  // estado: 'menu' | 'jugando' | 'pausa' | 'muerto' | 'victoria'
  let estado = 'menu';
  const vivos = () => enemigos.filter((e) => e.vivo).length;

  // Todo lo que los sistemas necesitan unos de otros
  const ctx = {
    jugador, camara, proyectiles, explosiones, sfx, hud, inventario,
    nivel: null, flujo: null, enemigos: [], // los pone cargarMapa()
    luzArma: inventario.luz,
    /** Lo llama cada arma al disparar: (id, { origen, direccion, ... }). Para el multijugador. */
    alDisparar: null,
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

  /** Quita el mapa actual y pone otro: geometría, objetos, enemigos y jugador en su inicio. */
  function cargarMapa(datos) {
    if (mundo) {
      mundo.removeFromParent();
      mundo.traverse((o) => { // las texturas son compartidas: esas no se liberan
        o.geometry?.dispose();
        for (const m of [o.material ?? []].flat()) m.dispose();
        if (o.isInstancedMesh) o.dispose();
      });
    }
    nivel = new Nivel(datos);
    mundo = new THREE.Group();
    escena.add(mundo);
    construirNivel(nivel, assets, mundo);
    cielo.position.set(nivel.ancho / 2, 0, nivel.alto / 2);
    flujo = new CampoDeFlujo(nivel);
    objetos = new Objetos(nivel.objetos, assets.sprites, mundo);
    enemigos = nivel.spawns.map((s) => new Enemigo(s.tipo, s.x, s.z, assets, mundo));
    jugador.colocar(nivel.inicio);
    Object.assign(ctx, { nivel, flujo, enemigos });
  }
  cargarMapa(estacion);

  function terminar(final) {
    estado = final;
    jugador.controles.unlock();
    if (final === 'victoria') {
      hud.mostrarPantalla('SECTOR DESPEJADO', `${nivel.datos.nombre}: no queda ni un hostil.`, 'Click para volver al menú');
    } else {
      hud.mostrarPantalla('HAS MUERTO', `${nivel.datos.nombre}: quedaban ${vivos()} hostiles.`, 'Click para volver al menú');
    }
  }

  // ---------- Pantallas y bloqueo del ratón ----------
  // Volver al menú recarga la página: así la partida siguiente empieza limpia
  const volverAlMenu = () => location.assign(location.pathname);
  const menu = new Menu({
    lugar: estacion.nombre,
    mapas: red ? null : MAPAS, // en una sala el mapa lo pone el servidor
    jugar(mapa) {
      if (red && !red.dentro) return menu.aviso(red.texto); // aún no sabemos qué mapa toca
      if (mapa && mapa !== nivel.datos) cargarMapa(mapa);
      iniciarAudio();
      jugador.controles.lock(); // el juego empieza al recibir 'lock'
    },
    salir: volverAlMenu,
    async copiar() {
      try {
        await navigator.clipboard.writeText(location.href);
        menu.aviso('Enlace copiado: mándaselo a tus amigos.');
      } catch {
        menu.aviso(`Comparte este enlace: ${location.href}`);
      }
    },
    multijugador: (datos) => location.assign(`?${new URLSearchParams(datos)}`),
  });
  const vistaMenu = crearCamaraMenu({ posicion: { x: 5, y: 1.1, z: 3.3 }, mira: { x: -0.5, y: 1.35, z: 6.2 } });
  menu.mostrar('principal');
  hud.alClickPantalla(volverAlMenu); // pantallas de muerte y victoria
  function empezar() {
    estado = 'jugando';
    menu.ocultar();
    hud.juegoActivo = true;
  }
  jugador.controles.addEventListener('lock', empezar);
  // Chrome exige esperar ~1 s tras Esc antes de volver a capturar el ratón
  document.addEventListener('pointerlockerror', () => {
    menu.aviso('El navegador no dejó capturar el ratón. Espera un segundo e inténtalo otra vez.');
  });
  jugador.controles.addEventListener('unlock', () => {
    hud.juegoActivo = false;
    entrada.soltarGatillos();
    if (estado !== 'jugando') return;
    estado = 'pausa';
    menu.mostrar('pausa');
  });

  function ajustarTamano() {
    for (const c of [camara, vistaMenu.camara]) {
      c.aspect = innerWidth / innerHeight;
      c.updateProjectionMatrix();
    }
    renderer.setSize(innerWidth, innerHeight);
    bocaPendiente = true;
  }
  // El arma va pegada al borde derecho: su punta (y de ahí los rayos) depende del
  // ancho. Se mide cuando el HUD ya está en pantalla (en el menú no tiene tamaño).
  let bocaPendiente = true;
  let punta = null;
  const balanceo = new Balanceo();
  function medirBoca() {
    punta = hud.puntaArma();
    bocaPendiente = !punta;
  }
  addEventListener('resize', ajustarTamano);
  ajustarTamano();

  // Solo en `npm run dev`: acceso desde la consola para depurar (window.juego)
  if (import.meta.env.DEV) {
    window.juego = {
      ctx, entrada, armas, inventario, THREE, red, cargarMapa, MAPAS,
      get estado() { return estado; },
      /** Juega sin bloquear el ratón (útil para pruebas automáticas). */
      jugarSinRaton: empezar,
    };
  }

  // ---------- Bucle principal ----------
  let anterior = performance.now();
  renderer.setAnimationLoop((t) => {
    const dt = Math.min((t - anterior) / 1000, 0.05);
    anterior = t;

    if (estado === 'jugando') {
      jugador.actualizar(dt, entrada, nivel, sfx);
      flujo.actualizar(jugador.pos.x, jugador.pos.z);
      inventario.actualizar(dt, entrada, ctx);
      for (const e of enemigos) e.actualizar(dt, ctx);
      separarEnemigos(enemigos, nivel);
      proyectiles.actualizar(dt, ctx);
      objetos.actualizar(dt, ctx);
    } else if (inventario.arma.activo) {
      inventario.arma.alGuardar(ctx); // en pausa, apaga el rayo láser
    }
    explosiones.actualizar(dt, camara);

    red?.actualizar(dt); // también en pausa: los demás siguen jugando
    // en el menú se ve la estación desde otra cámara
    // (está puesta para la estación; si ya se cargó otro mapa, vale la del jugador)
    const enMenu = estado === 'menu' && nivel.datos === estacion;
    const vista = enMenu ? vistaMenu.camara : camara;
    if (enMenu) vistaMenu.actualizar(t / 1000);
    for (const e of enemigos) e.sprite.mirarA(vista);

    // el HUD cambia de hoja cuando el inventario cambia de arma (con el arma abajo)
    if (armaEnPantalla !== inventario.actual) {
      armaEnPantalla = inventario.actual;
      const { hoja, cuadros, tamano, manoLibre } = ARMAS[armaEnPantalla];
      hud.cambiarArma(asset(hoja), cuadros, tamano, manoLibre && asset(manoLibre));
    }
    const arma = inventario.arma;
    if (bocaPendiente) medirBoca();
    if (estado === 'jugando') balanceo.actualizar(dt, jugador.fase, jugador.balanceo, innerHeight);
    if (punta) { // los rayos salen de la boca también mientras el arma se balancea
      const p = moverPunto(punta, punta.pivote, balanceo.arma);
      colocarBoca(camara, p.x, p.y, innerWidth, innerHeight);
    }
    hud.actualizar(dt, {
      vida: jugador.vida,
      escudo: jugador.escudo,
      municion: inventario.lecturaMunicion,
      ranuras: { actual: inventario.pendiente ?? inventario.actual, tiene: inventario.tiene },
      enemigos: vivos(),
      arma: {
        cuadro: arma.cuadro,
        balanceo: balanceo.arma,
        bajada: arma.retroceso + inventario.desplazamiento * 450,
        balanceoMano: balanceo.mano,
        bajadaMano: Math.max(arma.bajadaMano, inventario.desplazamiento) * innerHeight * 0.6,
      },
    });

    renderer.render(escena, vista);
    entrada.finDeFrame();
  });
}

iniciar().catch((error) => {
  console.error(error);
  document.body.innerHTML = `<pre style="color:#f66;padding:24px;white-space:pre-wrap">No se pudo iniciar el juego:\n${error.message}</pre>`;
});
