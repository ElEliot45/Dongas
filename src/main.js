// Punto de entrada: crea el renderer, carga assets, arma el nivel y corre el bucle.
import * as THREE from 'three/webgpu';
import './style.css';
import { CONFIG, asset } from './config.js';
import { cargarAssets } from './nucleo/assets.js';
import { Entrada } from './nucleo/entrada.js';
import { aDistancia, atenuar, iniciarAudio, sfx } from './nucleo/audio.js';
import { Nivel } from './mundo/nivel.js';
import { construirNivel } from './mundo/construir.js';
import { crearAmbiente } from './mundo/ambiente.js';
import { CampoDeFlujo } from './mundo/navegacion.js';
import { Jugador } from './entidades/jugador.js';
import { separarEnemigos } from './entidades/cerebro.js';
import { Enemigo } from './entidades/enemigo.js';
import { Proyectiles } from './entidades/proyectiles.js';
import { Explosiones } from './entidades/explosiones.js';
import { Objetos } from './entidades/objetos.js';
import { Sangre } from './entidades/sangre.js';
import { ARMAS, armasDe, ORDEN } from './armas/definiciones.js';
import { Inventario } from './armas/inventario.js';
import { colocarBoca } from './armas/arma.js';
import { Balanceo, moverPunto } from './ui/balanceo.js';
import { Blaster } from './armas/blaster.js';
import { Escopeta } from './armas/escopeta.js';
import { Laser } from './armas/laser.js';
import { Lanzacohetes } from './armas/lanzacohetes.js';
import { Espada } from './armas/espada.js';
import { Hud } from './ui/hud.js';
import { Marcador } from './ui/marcador.js';
import { Menu } from './ui/menu.js';
import { crearCamaraMenu } from './ui/camaraMenu.js';
import { iniciarMultijugador } from './red/multijugador.js';
import { COLORES } from './red/colores.js';
import { indiceColor, leerPerfil } from './red/perfil.js';
import { BAJAS_PARA_GANAR, NUEVA_RONDA_S, REAPARICION_S } from './red/protocolo.js';
import { Mecanismos } from './mundo/mecanismos.js';
import { CAMPANA, MAPAS } from './mundo/mapas/index.js';
import { borrarPartida, guardarNivel, guardarPartida, hace, leerCampana, leerPartida, ranuraReciente } from './campana.js';
import { fotografiar, restaurar } from './partida.js';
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
  let mundo, flujo, objetos, enemigos, mecanismos;
  let campana = null; // { n, guardado (equipo con que empezaste el nivel), tiempo } mientras la juegas
  let porGuardar = null; // 'auto' | 'rapida': se guarda al acabar el frame, con todo ya movido
  const cielo = crearAmbiente(escena, assets);

  const hud = new Hud(ORDEN.map((id) => ({ id, ...ARMAS[id] })), assets.iconos);
  const marcador = new Marcador();
  const entrada = new Entrada();
  const jugador = new Jugador(camara, renderer.domElement, nivel);
  const proyectiles = new Proyectiles(escena, assets);
  const explosiones = new Explosiones(escena, assets.sprites.explosion);
  const sangre = new Sangre(escena);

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
    escena, camara, jugador, assets,
    eventos: { // llegan cuando el servidor contesta, con todo lo demás ya creado
      entrar({ mapa: id, pos, recogidos = [] }) {
        const mapa = MAPAS.find((m) => m.id === id);
        cargarMapa(mapa); // aunque sea la estación: los enemigos ya no son los de un jugador
        menu.lugar(mapa.nombre);
        ponerColor(red.color);
        if (red.color !== red.colorPedido) {
          menu.aviso(`El color ${COLORES[red.colorPedido].nombre} ya está ocupado: te tocó ${COLORES[red.color].nombre}.`);
        }
        for (const [id, def] of Object.entries(armasDe(red.modo))) armas[id].def = def; // daños de este modo
        jugador.arbitro = red.herirme;
        jugador.colocar({ ...pos, angulo: pos.a });
        for (const i of recogidos) objetos.mostrar(i, false);
      },
      danio(soloEscudo) {
        hud.recibirDanio(soloEscudo);
        if (performance.now() - ultimoQuejido < 150) return; // el láser hiere muchas veces por segundo
        ultimoQuejido = performance.now();
        sfx.dolorJugador();
      },
      morir(autor) {
        const duelo = red.modo === 'duelo';
        if (duelo) inventario.reiniciar(ctx);
        else inventario.arma.interrumpir(ctx); // en cooperativo conservas las armas
        const texto = autor ? `Te eliminó ${autor.apodo}` : duelo ? 'Te eliminaste tú' : 'Te eliminaron los hostiles';
        hud.mostrarBreve('HAS MUERTO', texto, `Reapareces en ${REAPARICION_S} segundos`);
      },
      matar(victima, porMi) {
        aDistancia(atenuar(victima.distanciaA(jugador)), () => sfx.muerte('jugador'));
        if (porMi) hud.aviso(`Eliminaste a ${victima.apodo}`);
        else if (red.modo === 'coop') hud.aviso(`Cayó ${victima.apodo}`);
      },
      reaparecer(pos) {
        jugador.colocar({ ...pos, angulo: pos.a });
        if (finDeRonda) mostrarFin();
        else hud.ocultarPantalla();
      },
      victoria() {
        finDeRonda = ['SECTOR DESPEJADO', `${nivel.datos.nombre}: no queda ni un hostil.`];
        if (jugador.vivo) mostrarFin();
      },
      fin(ganador, n) {
        const bajas = `${n} ${n === 1 ? 'baja' : 'bajas'}`;
        finDeRonda = ganador.yo
          ? ['¡GANASTE!', `Quedaste en primer lugar con ${bajas}`]
          : ['FIN DE LA RONDA', `Ganó ${ganador.apodo} con ${bajas}`];
        mostrarFin();
      },
      ronda() { // las posiciones y la vida llegan justo después, en 'reaparece'
        finDeRonda = null;
        for (const o of objetos.objetos) objetos.mostrar(o.i, true);
        inventario.reiniciar(ctx);
        hud.aviso('¡Nueva ronda!');
      },
      recogido(i, porMi) {
        objetos.mostrar(i, false);
        if (porMi) objetos.entregar(i, ctx);
      },
      aparece(i) { objetos.mostrar(i, true); },
    },
  });
  let ultimoQuejido = 0;
  let finDeRonda = null; // [título, texto] entre una ronda y la siguiente
  const mostrarFin = () => hud.mostrarBreve(...finDeRonda, `Nueva ronda en ${NUEVA_RONDA_S} segundos`);
  let carpetaArmas = '';
  /** El color de tu personaje: el retrato y los tentáculos que sostienen las armas. */
  function ponerColor(color) {
    const { id } = COLORES[color];
    hud.cambiarCara(asset(`sprites/caras/${id}.png`));
    carpetaArmas = asset(`armas/${id}/`);
    hud.precargar(ORDEN.flatMap((a) => [ARMAS[a].hoja, ARMAS[a].manoLibre ?? []].flat()).map((hoja) => carpetaArmas + hoja));
    armaEnPantalla = null; // que el HUD vuelva a pedir la hoja
  }
  ponerColor(indiceColor(leerPerfil()?.color)); // en una sala, el que confirme el servidor

  /** Reloj y líder de todos contra todos, para el HUD. */
  function lecturaRonda() {
    const reloj = red?.reloj;
    if (!reloj) return null;
    if (!reloj.corre) return { reloj: 'Esperando rivales', lider: `Gana quien llegue a ${BAJAS_PARA_GANAR} bajas`, urgente: false };
    const s = Math.ceil(reloj.s), [primero, segundo] = red.tabla;
    const empate = segundo && segundo.bajas === primero.bajas;
    return {
      reloj: s > 0 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : 'MUERTE SÚBITA',
      lider: `${empate ? 'Empate' : primero.yo ? 'Vas ganando' : `Gana ${primero.nombre}`} · ${primero.bajas} de ${BAJAS_PARA_GANAR}`,
      urgente: s <= 30,
    };
  }

  // estado: 'menu' | 'jugando' | 'pausa' | 'muerto' | 'victoria'
  let estado = 'menu';
  const vivos = () => ctx.enemigos.filter((e) => e.vivo).length;

  // Todo lo que los sistemas necesitan unos de otros
  const ctx = {
    jugador, camara, proyectiles, explosiones, sangre, sfx, hud, inventario,
    nivel: null, objetos: null, enemigos: [], companeros: [], mecanismos: null, llaves: new Set(), // los pone cargarMapa()
    luzArma: inventario.luz,
    /** Lo llama cada arma al disparar: (id, { origen, direccion, ... }). Para el multijugador. */
    alDisparar: null,
    hacerRuido(pos, radio) {
      for (const e of enemigos) if (e.vivo && e.pos.distanceTo(pos) < radio) e.despertar(ctx);
    },
    // Lo que necesita el Cerebro de los enemigos (en cooperativo, esto lo hace servidor/coop.js)
    objetivos: [jugador],
    flujoDe: () => flujo,
    sonido(e, nombre) {
      const v = atenuar(e.distanciaA(jugador));
      if (nombre === 'alerta' || nombre === 'muerte') sfx[nombre](e.id, v);
      else sfx[nombre](v);
    },
    lanzar: (e, opciones) => proyectiles.disparar(opciones),
    alMorirEnemigo() {
      if (vivos() === 0 && !campana) terminar('victoria'); // en la campaña se gana llegando a la salida
    },
    alSalir() { terminar('victoria'); },
    alTomarLlave() { porGuardar ??= 'auto'; },
    alMorirJugador() {
      terminar('muerto');
    },
  };
  if (red) red.ctx = ctx;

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
    // en una sala, los enemigos y los objetos los lleva el servidor
    const enSala = !!red?.dentro;
    if (enSala) {
      objetos.pedir = red.pedirObjeto;
      red.crearEnemigos(nivel.spawns, mundo);
    }
    enemigos = enSala ? [] : nivel.spawns.map((s) => new Enemigo(s.tipo, s.x, s.z, assets, mundo));
    mecanismos = new Mecanismos(nivel, assets, mundo);
    jugador.colocar(nivel.inicio);
    Object.assign(ctx, { nivel, objetos, mecanismos, llaves: new Set(), enemigos: enSala ? red.blancos : enemigos, companeros: enSala ? red.companeros : [] });
  }
  cargarMapa(estacion);

  /**
   * Empieza (o repite) el nivel `n` de la campaña con el equipo guardado; sin él, el inicial.
   * @param anotar  guardarlo como punto automático (no, si es para cargar una partida encima)
   */
  function empezarNivel(n, guardado, anotar = true) {
    campana = { n, guardado, tiempo: 0 };
    porGuardar = null;
    if (anotar) guardarPartida('auto', { id: CAMPANA[n].id, guardado, tiempo: 0, foto: null });
    proyectiles.vaciar();
    inventario.reiniciar(ctx);
    if (guardado) inventario.equipar(guardado);
    jugador.vida = guardado?.vida ?? CONFIG.jugador.vida;
    jugador.escudo = guardado?.escudo ?? 0;
    cargarMapa(CAMPANA[n]);
    menu.lugar(`Campaña · Nivel ${n + 1}: ${CAMPANA[n].nombre}`);
  }

  const nivelDe = (partida) => CAMPANA.findIndex((m) => m.id === partida?.id);

  function guardar(ranura) {
    const { guardado, tiempo } = campana;
    const seRecordara = guardarPartida(ranura, { id: nivel.datos.id, guardado, tiempo, foto: fotografiar(ctx) });
    if (ranura === 'rapida') hud.aviso(seRecordara ? 'Partida guardada' : 'Guardada solo hasta que cierres la pestaña');
  }

  /** Vuelve a la partida de esa ranura. Devuelve false si no hay ninguna que sirva. */
  function cargar(ranura) {
    const partida = leerPartida(ranura), n = nivelDe(partida);
    if (n < 0) return false;
    empezarNivel(n, partida.guardado, false);
    if (!partida.foto) return true;
    if (restaurar(partida.foto, ctx)) {
      campana.tiempo = partida.tiempo;
      hud.aviso('Partida cargada');
    } else hud.aviso('El nivel cambió desde que guardaste: empiezas desde el principio');
    return true;
  }

  /** "Guardado rápido, hace 5 min": para el menú y la pantalla de muerte. null si no hay. */
  function describir(ranura) {
    const partida = ranura && leerPartida(ranura);
    if (nivelDe(partida) < 0) return null;
    return `${ranura === 'rapida' ? 'Guardado rápido' : partida.foto ? 'Última llave' : 'Principio del nivel'}, ${hace(partida.ms)}`;
  }

  /** Carga desde un menú o la pantalla de muerte: hay que volver a capturar el ratón. */
  function retomar(ranura) {
    if (!cargar(ranura)) return;
    iniciarAudio();
    jugador.controles.lock();
  }

  function reiniciarNivel() {
    empezarNivel(campana.n, campana.guardado);
    jugador.controles.lock();
  }

  let alSeguir = null; // qué hace el click en la pantalla final de un nivel de la campaña
  function terminarNivel(final) {
    const { n, tiempo } = campana;
    if (final === 'muerto') {
      const ranura = ranuraReciente();
      const opciones = [ranura === 'rapida' && '<kbd>A</kbd> último punto automático', '<kbd>R</kbd> reiniciar el nivel'];
      hud.mostrarPantalla('HAS MUERTO', `${nivel.datos.nombre}<br>${opciones.filter(Boolean).join(' · ')}`, `Click para seguir · ${describir(ranura)}`);
      alSeguir = () => cargar(ranura);
      return;
    }
    sfx.nivelCompletado();
    const s = Math.floor(tiempo), total = nivel.spawns.length;
    const resumen = `Hostiles eliminados: ${total - vivos()} de ${total}<br>Tiempo: ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    if (n + 1 === CAMPANA.length) {
      borrarPartida('auto'); // ya no hay nada que continuar
      hud.mostrarPantalla('CAMPAÑA COMPLETADA', resumen, 'Click para volver al menú');
      alSeguir = null;
      return;
    }
    // al menos media salud: si no, llegar muy herido dejaría atascado el siguiente
    const equipo = { ...inventario.equipo, vida: Math.max(50, jugador.vida), escudo: jugador.escudo };
    guardarNivel(n + 1, equipo);
    guardarPartida('auto', { id: CAMPANA[n + 1].id, guardado: equipo, tiempo: 0, foto: null }); // por si cierras aquí
    hud.mostrarPantalla('NIVEL COMPLETADO', resumen, `Click para seguir: ${CAMPANA[n + 1].nombre}`);
    alSeguir = () => empezarNivel(n + 1, equipo);
  }

  function terminar(final) {
    estado = final;
    jugador.controles.unlock();
    if (campana) return terminarNivel(final);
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
    campana: red ? null : CAMPANA,
    desbloqueados: () => leerCampana().length,
    jugarNivel(n) {
      empezarNivel(n, leerCampana()[n]);
      iniciarAudio();
      jugador.controles.lock();
    },
    continuar: () => retomar(ranuraReciente()),
    cargar: retomar,
    guardar() {
      guardar('rapida');
      menu.abrir('pausa'); // para que se vea la hora nueva
      menu.aviso('Partida guardada.');
    },
    reiniciar: reiniciarNivel,
    partidas() {
      const reciente = ranuraReciente(), n = nivelDe(leerPartida(reciente));
      return {
        enCampana: !!campana,
        continuar: n < 0 ? null : `Nivel ${n + 1} · ${describir(reciente)}`,
        rapida: describir('rapida'),
        auto: describir('auto'),
      };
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
  const invitacion = !red && new URLSearchParams(location.search).get('sala');
  if (invitacion) menu.invitar(invitacion);
  hud.alClickPantalla(() => { // pantallas de muerte y victoria
    if (!campana || !alSeguir) return volverAlMenu();
    alSeguir(); // si el navegador aún no deja capturar el ratón, la pantalla sigue ahí y se repite
    jugador.controles.lock();
  });
  function empezar() {
    estado = 'jugando';
    menu.ocultar();
    hud.juegoActivo = true;
    if (campana) hud.ocultarPantalla();
  }
  jugador.controles.addEventListener('lock', empezar);

  // Solo si lo principal es el dedo: un portátil con pantalla táctil sigue con el ratón.
  // Va en un archivo aparte que en el ordenador ni se descarga.
  if (navigator.maxTouchPoints > 0 && matchMedia('(pointer: coarse)').matches) {
    const { activarTactil } = await import('./ui/tactil.js');
    activarTactil({ entrada, camara, controles: jugador.controles, enSala: !!red });
  }

  // Guardar y cargar con el teclado (solo en la campaña)
  addEventListener('keydown', (e) => {
    if (!campana || (estado !== 'jugando' && estado !== 'muerto')) return;
    if (e.code === 'F6' || e.code === 'F9') e.preventDefault(); // F6 llevaría a la barra de direcciones
    if (e.repeat) return;
    if (estado === 'jugando') {
      if (e.code === 'F6') porGuardar = 'rapida';
      else if (e.code === 'F9' && !cargar('rapida')) hud.aviso('No hay guardado rápido: pulsa F6');
    } else if (e.code === 'F9') retomar('rapida');
    else if (e.code === 'KeyA') retomar('auto');
    else if (e.code === 'KeyR') reiniciarNivel();
  });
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
      ctx, entrada, armas, inventario, THREE, red, cargarMapa, MAPAS, CAMPANA, empezarNivel, guardar, cargar,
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
      if (jugador.vivo) {
        jugador.actualizar(dt, entrada, nivel, sfx);
        inventario.actualizar(dt, entrada, ctx);
      } else jugador.caer(dt); // esperando a reaparecer
      flujo.actualizar(jugador.pos.x, jugador.pos.z, jugador.suelo);
      for (const e of enemigos) e.actualizar(dt, ctx);
      separarEnemigos(enemigos, nivel);
      objetos.actualizar(dt, ctx);
      if (campana) campana.tiempo += dt;
      mecanismos.actualizar(dt, ctx); // al final: puede acabar el nivel
      if (porGuardar && estado === 'jugando' && jugador.vivo) guardar(porGuardar);
      porGuardar = null;
    } else if (inventario.arma.activo) {
      inventario.arma.alGuardar(ctx); // en pausa, apaga el rayo láser
    }
    // en una sala el mundo no se detiene cuando tú haces pausa
    if (estado === 'jugando' || (red && estado === 'pausa')) proyectiles.actualizar(dt, ctx);
    explosiones.actualizar(dt, camara);
    sangre.actualizar(dt, ctx);

    red?.actualizar(dt, estado !== 'menu'); // también en pausa: los demás siguen jugando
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
      hud.cambiarArma(carpetaArmas + hoja, cuadros, tamano, manoLibre && carpetaArmas + manoLibre);
    }
    const arma = inventario.arma;
    if (bocaPendiente) medirBoca();
    if (estado === 'jugando') balanceo.actualizar(dt, jugador.fase, jugador.balanceo, innerHeight);
    if (punta) { // los rayos salen de la boca también mientras el arma se balancea
      const p = moverPunto(punta, punta.pivote, balanceo.arma);
      colocarBoca(camara, p.x, p.y, innerWidth, innerHeight);
    }
    hud.actualizar(dt, {
      ronda: lecturaRonda(),
      llaves: nivel.datos.llaves?.map(({ id }) => ({ id, tiene: ctx.llaves.has(id) })) ?? [],
      vida: jugador.vida,
      escudo: jugador.escudo,
      municion: inventario.lecturaMunicion,
      ranuras: { actual: inventario.pendiente ?? inventario.actual, tiene: inventario.tiene },
      contador: red?.modo === 'duelo' ? { etiqueta: 'BAJAS', valor: red.bajas } : { etiqueta: 'HOSTILES', valor: vivos() },
      arma: {
        cuadro: arma.cuadro,
        balanceo: balanceo.arma,
        bajada: arma.retroceso + (jugador.vivo ? inventario.desplazamiento : 1) * 450,
        balanceoMano: balanceo.mano,
        bajadaMano: Math.max(arma.bajadaMano, inventario.desplazamiento, jugador.vivo ? 0 : 1) * innerHeight * 0.6,
      },
    });

    const verPuntos = !!red?.dentro && estado === 'jugando' && (entrada.teclas.Tab || !jugador.vivo || finDeRonda);
    marcador.actualizar(verPuntos, verPuntos ? red.tabla : null);

    renderer.render(escena, vista);
    entrada.finDeFrame();
  });
}

iniciar().catch((error) => {
  console.error(error);
  document.body.innerHTML = `<pre style="color:#f66;padding:24px;white-space:pre-wrap">No se pudo iniciar el juego:\n${error.message}</pre>`;
});
