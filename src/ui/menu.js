// Menú principal y de pausa. Solo muestra opciones y avisa qué se eligió:
// no sabe nada del jugador, los enemigos ni la red.
import './menu.css';
import { CONFIG } from '../config.js';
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
  [['Esc'], 'Pausa'],
];

const PANELES = {
  principal: `
    <button data-accion="jugar">Jugar</button>
    <button data-panel="multijugador" ${CONFIG.multijugador ? '' : 'disabled'}>
      Multijugador ${CONFIG.multijugador ? '' : '<small>Próximamente</small>'}
    </button>
    <button data-panel="controles">Controles</button>`,

  pausa: `
    <h2>Pausa</h2>
    <button data-accion="jugar">Continuar</button>
    <button data-panel="controles">Controles</button>
    <button data-accion="salir">Salir al menú</button>`,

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
   * @param op.jugar         (mapa?) empezar en ese mapa, o continuar la partida
   * @param op.salir         abandonar la partida
   * @param op.copiar        copiar el enlace de la sala
   * @param op.multijugador  ({ sala, modo?, mapa?, nombre }) → entrar a una sala
   */
  constructor({ lugar, mapas, jugar, salir, copiar, multijugador }) {
    this.acciones = { jugar, salir, copiar };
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
      this.el.querySelector('[data-id=principal] [data-accion=jugar]').outerHTML = '<button data-panel="mapas">Jugar</button>';
      this.el.querySelector('.mapas').append(...mapas.map((m, i) => this.tarjeta(m, i)));
    } else {
      this.el.querySelector('[data-panel=multijugador]').outerHTML =
        '<button data-accion="copiar">Copiar enlace de la sala</button><button data-accion="salir">Salir de la sala</button>';
    }
    document.body.append(this.el);

    this.el.addEventListener('click', (e) => this.alClick(e.target.closest('button')));
    this.el.addEventListener('submit', (e) => {
      e.preventDefault();
      this.entrarASala({ sala: this.campo('sala').toUpperCase() });
    });
    addEventListener('keydown', (e) => this.alTeclear(e));
  }

  /** Botón de un mapa: su plano, el nombre, cuántos hostiles tiene y una frase. */
  tarjeta(mapa, i) {
    const boton = document.createElement('button');
    boton.dataset.mapa = i;
    const { lienzo, hostiles } = miniatura(mapa);
    boton.innerHTML = '<span><strong></strong><em></em><span class="frase"></span></span>';
    boton.querySelector('strong').textContent = mapa.nombre;
    boton.querySelector('em').textContent = `${hostiles} hostiles`;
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
    this.multijugador({ ...datos, nombre: this.campo('nombre') || 'Marine' });
  }

  alClick(boton) {
    if (!boton) return;
    const { accion, panel, crear, mapa } = boton.dataset;
    if (mapa && this.modo) {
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
    const items = [...this.el.querySelectorAll('nav:not([hidden]) :is(button, input):enabled')];
    const i = items.indexOf(document.activeElement);
    // sin foco: bajar va al primero y subir al último
    items[i < 0 ? (paso > 0 ? 0 : items.length - 1) : (i + paso + items.length) % items.length].focus();
  }

  aviso(texto) {
    this.el.querySelector('.aviso').textContent = texto;
  }

  abrir(panel) {
    this.panel = panel;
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
