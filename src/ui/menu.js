// Menú principal y de pausa. Solo muestra opciones y avisa qué se eligió:
// no sabe nada del jugador, los enemigos ni la red.
import './menu.css';
import { asset, CONFIG } from '../config.js';
import { COLORES } from '../red/colores.js';
import { guardarPerfil, indiceColor, leerPerfil } from '../red/perfil.js';
import { dibujarTitulo } from './titulo.js';
import { miniatura } from './miniatura.js';

const CONTROLES = [
  [['W', 'A', 'S', 'D'], 'Moverse'],
  [['Shift'], 'Correr'],
  [['Espacio'], 'Saltar'],
  [['Ratón'], 'Mirar'],
  [['Click'], 'Disparar'],
  [['Click derecho'], 'Ataque especial'],
  [['1', '–', '5'], 'Elegir arma'],
  [['Rueda'], 'Cambiar de arma'],
  [['Tab'], 'Tabla de puntos (multijugador)'],
  [['F6'], 'Guardar (campaña)'],
  [['F9'], 'Cargar lo guardado (campaña)'],
  [['Esc'], 'Pausa'],
];

const PANELES = {
  principal: `
    <button data-accion="continuar" class="partida">Continuar campaña <small></small></button>
    <button data-panel="campana">Campaña</button>
    <button data-accion="jugar">Jugar</button>
    <button data-panel="multijugador" ${CONFIG.multijugador ? '' : 'disabled'}>
      Multijugador ${CONFIG.multijugador ? '' : '<small>Próximamente</small>'}
    </button>
    <button data-panel="controles">Controles</button>`,

  pausa: `
    <h2>Pausa</h2>
    <button data-accion="jugar">Continuar</button>
    <button data-accion="guardar" class="partida">Guardar partida</button>
    <button data-cargar="rapida" class="partida">Cargar <small></small></button>
    <button data-cargar="auto" class="partida">Cargar <small></small></button>
    <button data-accion="reiniciar" class="partida">Reiniciar nivel</button>
    <button data-panel="controles">Controles</button>
    <button data-accion="salir">Salir al menú</button>`,

  campana: `
    <h2>Campaña: busca las llaves y llega a la salida</h2>
    <div class="mapas niveles"></div>
    <button data-volver>Volver</button>`,

  mapas: `
    <h2>Elige un mapa</h2>
    <div class="mapas"></div>
    <button data-volver>Volver</button>`,

  controles: `
    <h2>Controles</h2>
    <dl>${CONTROLES.map(([teclas, texto]) => `
      <dt>${teclas.map((t) => (t === '–' ? t : `<kbd>${t}</kbd>`)).join('')}</dt><dd>${texto}</dd>`).join('')}
    </dl>
    <button data-volver>Volver</button>`,

  // Solo se llega aquí con CONFIG.multijugador = true
  multijugador: `
    <h2>Multijugador</h2>
    <label>Tu nombre <input name="nombre" maxlength="16" autocomplete="off" placeholder="Marine"></label>
    <fieldset class="colores">
      <legend>Tu color: <b></b></legend>
      ${COLORES.map(({ id, nombre }) => `
        <input type="radio" name="color" value="${id}" aria-label="${nombre}" title="${nombre}"
          style="background-image:url('${asset(`sprites/caras/${id}.png`)}')">`).join('')}
    </fieldset>
    <button data-crear="coop">Crear cooperativo</button>
    <button data-crear="duelo">Crear todos contra todos</button>
    <form>
      <label>Código de sala <input name="sala" maxlength="5" autocomplete="off" required pattern="[A-Za-z0-9]{5}"></label>
      <button>Unirse</button>
    </form>
    <button data-volver>Volver</button>`,
};

export class Menu {
  /**
   * @param op.lugar         texto bajo el título
   * @param op.mapas         los que se pueden elegir; null si ya estás en una sala ("Jugar" empieza directamente)
   * @param op.campana       sus niveles; null si ya estás en una sala
   * @param op.desbloqueados  () → cuántos niveles se pueden jugar
   * @param op.jugarNivel    (n) empezar el nivel n de la campaña
   * @param op.jugar         (mapa?) empezar en ese mapa, o continuar la partida
   * @param op.continuar     seguir la partida guardada más reciente
   * @param op.guardar, op.reiniciar  desde la pausa, en la campaña
   * @param op.cargar        (ranura) 'rapida' | 'auto'
   * @param op.partidas      () → { enCampana, continuar, rapida, auto }: los tres últimos, su descripción o null
   * @param op.salir         abandonar la partida
   * @param op.copiar        copiar el enlace de la sala
   * @param op.multijugador  ({ sala, modo?, mapa?, nombre, color }) → entrar a una sala
   */
  constructor({ lugar, mapas, campana, desbloqueados, jugarNivel, jugar, continuar, guardar, cargar, reiniciar, partidas, salir, copiar, multijugador }) {
    this.acciones = { jugar, continuar, guardar, reiniciar, salir, copiar };
    Object.assign(this, { desbloqueados, jugarNivel, cargar, partidas });
    this.modo = null; // modo de la sala que se está creando, mientras eliges su mapa
    this.mapas = mapas;
    this.multijugador = multijugador;
    this.raiz = 'principal'; // panel al que regresa "Volver"

    this.el = document.createElement('div');
    this.el.id = 'menu';
    this.el.hidden = true;
    this.el.innerHTML = `
      <header><h1 aria-label="Dongas"></h1><p></p></header>
      ${Object.entries(PANELES).map(([id, html]) => `<nav data-id="${id}" hidden>${html}</nav>`).join('')}
      <p class="aviso" role="status"></p>`;
    this.el.querySelector('h1').append(dibujarTitulo('DONGAS'));
    this.lugar(lugar);
    if (mapas) {
      this.el.querySelector('[data-id=principal] [data-accion=jugar]').outerHTML = '<button data-panel="mapas">Mapas sueltos</button>';
      this.el.querySelector('.niveles').append(...campana.map((m, i) => this.tarjeta(m, i, 'nivel')));
      this.el.querySelector('[data-id=mapas] .mapas').append(...mapas.map((m, i) => this.tarjeta(m, i)));
    } else {
      this.el.querySelector('[data-panel=campana]').remove();
      this.el.querySelectorAll('.partida').forEach((b) => b.remove());
      this.el.querySelector('[data-panel=multijugador]').outerHTML =
        '<button data-accion="copiar">Copiar enlace de la sala</button><button data-accion="salir">Salir de la sala</button>';
    }
    document.body.append(this.el);

    const perfil = leerPerfil();
    this.el.querySelector('[name=nombre]').value = perfil?.nombre ?? '';
    this.el.querySelectorAll('[name=color]')[indiceColor(perfil?.color)].checked = true;
    this.nombrarColor();
    this.el.querySelector('.colores').addEventListener('change', () => this.nombrarColor());

    this.el.addEventListener('click', (e) => this.alClick(e.target.closest('button')));
    this.el.addEventListener('submit', (e) => {
      e.preventDefault();
      this.entrarASala({ sala: this.campo('sala').toUpperCase() });
    });
    addEventListener('keydown', (e) => this.alTeclear(e));
  }

  /** Botón de un mapa (o `clase` = 'nivel' de la campaña): su plano, el nombre, cuántos hostiles tiene y una frase. */
  tarjeta(mapa, i, clase = 'mapa') {
    const boton = document.createElement('button');
    boton.dataset[clase] = i;
    const { lienzo, hostiles } = miniatura(mapa);
    boton.innerHTML = '<span><strong></strong><em></em><span class="frase"></span></span>';
    boton.querySelector('strong').textContent = clase === 'nivel' ? `${i + 1}. ${mapa.nombre}` : mapa.nombre;
    boton.querySelector('em').textContent = `${hostiles} hostiles${mapa.llaves ? ` · ${mapa.llaves.length} ${mapa.llaves.length === 1 ? 'llave' : 'llaves'}` : ''}`;
    boton.querySelector('.frase').textContent = mapa.descripcion;
    boton.prepend(lienzo);
    return boton;
  }

  /** Texto bajo el título. */
  lugar(texto) {
    this.el.querySelector('header p').textContent = texto;
  }

  campo(nombre) {
    return this.el.querySelector(`[name=${nombre}]`).value.trim();
  }

  entrarASala(datos) {
    const perfil = { nombre: this.campo('nombre') || 'Marine', color: this.color.value };
    guardarPerfil(perfil);
    this.multijugador({ ...datos, ...perfil });
  }

  /** El botón del color elegido. */
  get color() { return this.el.querySelector('[name=color]:checked'); }

  nombrarColor() {
    this.el.querySelector('.colores b').textContent = this.color.title;
  }

  /** Llegó con el enlace de una sala y es su primera vez: que elija nombre y color antes de entrar. */
  invitar(sala) {
    this.el.querySelector('[name=sala]').value = sala.slice(0, 5);
    this.abrir('multijugador');
    this.aviso('Te invitaron a una sala: elige tu nombre y tu color, y pulsa Unirse.');
  }

  alClick(boton) {
    if (!boton) return;
    const { accion, panel, crear, mapa, nivel, cargar } = boton.dataset;
    if (nivel) this.jugarNivel(Number(nivel));
    else if (cargar) this.cargar(cargar);
    else if (mapa && this.modo) {
      this.entrarASala({ sala: 'crear', modo: this.modo, mapa: this.mapas[mapa].id });
    } else if (mapa) {
      this.lugar(this.mapas[mapa].nombre);
      this.acciones.jugar(this.mapas[mapa]);
    } else if (accion) this.acciones[accion]();
    else if (panel) {
      this.modo = null;
      this.abrir(panel);
    } else if (crear) { // falta elegir el mapa de la sala
      this.modo = crear;
      this.abrir('mapas');
    } else if ('volver' in boton.dataset) this.volver();
  }

  volver() {
    this.abrir(this.panel === 'mapas' && this.modo ? 'multijugador' : this.raiz);
  }

  /** Flechas para moverse; Enter ya activa el botón enfocado; Esc regresa. */
  alTeclear(e) {
    if (this.el.hidden) return;
    if (e.code === 'Escape' && this.panel !== this.raiz) return this.volver();
    const paso = { ArrowDown: 1, ArrowUp: -1, ArrowRight: 1, ArrowLeft: -1 }[e.code];
    if (!paso || (e.target.matches?.('input') && /Left|Right/.test(e.code))) return;
    e.preventDefault();
    // los colores cuentan como uno solo: entre ellos se cambia con izquierda y derecha
    const items = [...this.el.querySelectorAll('nav:not([hidden]) :is(button, input:not([type=radio]:not(:checked))):enabled')];
    const i = items.indexOf(document.activeElement);
    // sin foco: bajar va al primero y subir al último
    items[i < 0 ? (paso > 0 ? 0 : items.length - 1) : (i + paso + items.length) % items.length].focus();
  }

  aviso(texto) {
    this.el.querySelector('.aviso').textContent = texto;
  }

  /** Enseña los botones de guardar y cargar que tocan ahora. */
  ponerPartidas() {
    const p = this.partidas();
    for (const b of this.el.querySelectorAll('.partida')) {
      const { accion, cargar } = b.dataset;
      const detalle = p[cargar ?? accion]; // guardar y reiniciar no llevan
      b.hidden = b.disabled = accion === 'continuar' ? !detalle : !p.enCampana || (cargar && !detalle);
      if (detalle) b.querySelector('small').textContent = detalle;
    }
  }

  abrir(panel) {
    this.panel = panel;
    this.ponerPartidas();
    if (panel === 'campana') {
      const n = this.desbloqueados();
      this.el.querySelectorAll('[data-nivel]').forEach((b, i) => (b.disabled = i >= n));
    }
    this.aviso('');
    for (const nav of this.el.querySelectorAll('nav')) nav.hidden = nav.dataset.id !== panel;
    this.el.querySelector('nav:not([hidden]) :is(button, input):enabled').focus();
  }

  /** @param raiz 'principal' | 'pausa' */
  mostrar(raiz) {
    this.raiz = raiz;
    this.el.hidden = false;
    document.body.classList.toggle('en-menu', raiz === 'principal');
    this.abrir(raiz);
  }

  ocultar() {
    this.el.hidden = true;
    document.body.classList.remove('en-menu');
    document.activeElement?.blur(); // que Espacio o Enter no pulsen un botón oculto
  }
}
