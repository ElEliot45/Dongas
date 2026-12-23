// Interfaz en HTML sobre el canvas: arma en primera persona, mira, barra de
// estado (salud, munición, ranuras de armas, hostiles), avisos, destello de
// daño y pantallas (inicio, pausa, muerte, victoria).
import { asset, CONFIG } from '../config.js';
import { LLAVES } from '../entidades/llaves.js';

const ICONOS = 8; // cuadros de objetos.png
const CARAS = 6;  // cuadros del retrato (tools/caras.mjs): 0 sano ... 4 a punto de caer, 5 muerto
/** Cuadro del retrato según la fracción de vida: uno por cada 20 %. */
const etapaCara = (vida) => (vida <= 0 ? 5 : Math.min(4, Math.floor((1 - vida) * 5)));
// Boca del cañón, en píxeles del sprite desde la esquina inferior derecha del cuadro
// (todas las hojas comparten esa esquina). Es W - PUNTA[0], H - PUNTA[1] en tools/arsenal.mjs.
const PUNTA_ARMA = [240 - 70, 144 - 62];

/** background-position para ver el cuadro i de una hoja de N: p = i / (N − 1). */
const posicionCuadro = (i, n) => `${n > 1 ? (i / (n - 1)) * 100 : 0}% 0`;

/** CSS del balanceo (ver balanceo.js) más lo que esté bajado el sprite, en píxeles. */
const transformacion = (b, bajada) =>
  `translate(${b.x.toFixed(1)}px, ${(b.y + bajada).toFixed(1)}px) rotate(${b.giro.toFixed(2)}deg) scaleY(${b.estiron.toFixed(4)})`;

export class Hud {
  /**
   * @param ranuras  [{ id, ranura, icono }] en orden de tecla
   * @param urlIconos  objetos.png
   */
  constructor(ranuras, urlIconos) {
    const raiz = document.createElement('div');
    raiz.id = 'hud';
    raiz.innerHTML = `
      <div class="danio"></div>
      <div class="mira"></div>
      <div class="mano" hidden></div>
      <div class="arma"></div>
      <div class="aviso" data-aviso></div>
      <div class="ronda" hidden><b data-reloj></b><span data-lider></span></div>
      <div class="estado">
        <div class="medidores">
          <span class="etiqueta">SALUD</span><span class="valor" data-vida>100</span>
          <div class="medidor"><div class="relleno vida" data-relleno-vida></div></div>
          <span class="etiqueta">ESCUDO</span><span class="valor escudo" data-escudo>0</span>
          <div class="medidor"><div class="relleno escudo" data-relleno-escudo></div></div>
        </div>
        <div class="cara"></div>
      </div>
      <div class="barra">
        <div class="dato municion">
          <span class="etiqueta" data-etiqueta-municion>ENERGÍA</span>
          <div class="medidor" data-medidor><div class="relleno" data-energia></div></div>
          <span class="valor" data-municion hidden>0</span>
        </div>
        <div class="ranuras">
          ${ranuras.map((r) => `
            <div class="ranura" data-ranura="${r.id}">
              <span class="tecla">${r.ranura}</span>
              <div class="icono" style="background-image:url('${urlIconos}');background-position:${posicionCuadro(r.icono, ICONOS)}"></div>
            </div>`).join('')}
        </div>
        <div class="llaves" hidden></div>
        <div class="dato"><span class="etiqueta" data-etiqueta-contador></span><span class="valor" data-contador>0</span></div>
      </div>
      <div class="pantalla" data-pantalla>
        <h1 data-titulo></h1>
        <p data-texto></p>
        <span class="accion" data-accion></span>
      </div>`;
    document.body.append(raiz);

    const $ = (sel) => raiz.querySelector(sel);
    this.el = {
      danio: $('.danio'),
      arma: $('.arma'),
      mano: $('.mano'),
      aviso: $('[data-aviso]'),
      ronda: $('.ronda'),
      reloj: $('[data-reloj]'),
      lider: $('[data-lider]'),
      vida: $('[data-vida]'),
      escudo: $('[data-escudo]'),
      etiquetaMunicion: $('[data-etiqueta-municion]'),
      medidor: $('[data-medidor]'),
      energia: $('[data-energia]'),
      municion: $('[data-municion]'),
      contador: $('[data-contador]'),
      llaves: $('.llaves'),
      etiquetaContador: $('[data-etiqueta-contador]'),
      estado: $('.estado'),
      cara: $('.cara'),
      rellenoVida: $('[data-relleno-vida]'),
      rellenoEscudo: $('[data-relleno-escudo]'),
      ranuras: Object.fromEntries(ranuras.map((r) => [r.id, raiz.querySelector(`[data-ranura="${r.id}"]`)])),
      pantalla: $('[data-pantalla]'),
      titulo: $('[data-titulo]'),
      texto: $('[data-texto]'),
      accion: $('[data-accion]'),
    };
    this.intensidadDanio = 0;
    this.tiempoAviso = 0;
    this.cuadrosArma = 2;
    this.ultimo = {};

    const escalar = () => {
      this.escala = Math.max(2, Math.round(innerHeight / 270));
      raiz.style.setProperty('--escala', this.escala);
    };
    escalar();
    addEventListener('resize', escalar);

  }

  /** Descarga ya las hojas de las armas: así la primera vez que sacas una no parpadea. */
  precargar(urls) {
    this.precarga = urls.map((src) => Object.assign(new Image(), { src }));
  }

  /**
   * Punta de las armas en pantalla, en píxeles (sin el balanceo), y el `pivote` sobre el que gira el cuadro. Todas las
   * hojas apuntan al mismo punto, PUNTA_ARMA (ver tools/arsenal.mjs). Lee el tamaño ya maquetado, así que la escala del
   * HUD debe estar al día (este listener de resize va antes que el de main.js).
   */
  puntaArma() {
    const a = this.el.arma;
    if (!a.offsetWidth) return null;
    return {
      x: a.offsetLeft + a.offsetWidth - PUNTA_ARMA[0] * this.escala,
      y: a.offsetTop + a.offsetHeight - PUNTA_ARMA[1] * this.escala,
      pivote: { x: a.offsetLeft + a.offsetWidth, y: a.offsetTop + a.offsetHeight },
    };
  }

  /** Solo toca el DOM si el valor cambió. */
  poner(clave, valor, aplicar) {
    if (this.ultimo[clave] === valor) return;
    this.ultimo[clave] = valor;
    aplicar(valor);
  }

  /** Cambia la hoja del arma en pantalla. `tamano` = píxeles de cada
   * cuadro; `urlMano` = sprite de la mano libre, si el arma la muestra. */
  cambiarArma(url, cuadros, [ancho, alto] = [240, 144], urlMano = null) {
    this.el.mano.hidden = !urlMano;
    if (urlMano) this.el.mano.style.backgroundImage = `url('${urlMano}')`;
    this.el.arma.style.setProperty('--ancho', ancho);
    this.el.arma.style.setProperty('--alto', alto);
    this.cuadrosArma = cuadros;
    this.el.arma.style.backgroundImage = `url('${url}')`;
    this.el.arma.style.backgroundSize = `${cuadros * 100}% 100%`;
    this.ultimo.cuadroArma = null; // fuerza a redibujar
  }

  /**
   * @param estado.municion  { tipo: 'barra' | 'numero' | 'nada', valor, etiqueta }
   * @param estado.ranuras   { actual, tiene: Set }
   * @param estado.llaves    [{ id, tiene }]: las del nivel (campaña)
   * @param estado.ronda     { reloj, lider, urgente } (todos contra todos) o null
   */
  actualizar(dt, { vida, escudo, municion, ranuras, contador, arma, ronda, llaves }) {
    this.poner('vida', Math.ceil(vida), (v) => {
      this.el.vida.textContent = v;
      this.el.vida.classList.toggle('critico', v <= 25);
      this.el.rellenoVida.style.width = `${(v / CONFIG.jugador.vida) * 100}%`;
      this.el.rellenoVida.classList.toggle('critico', v <= 25);
      this.el.cara.style.backgroundPosition = posicionCuadro(etapaCara(v / CONFIG.jugador.vida), CARAS);
    });

    this.poner('escudo', Math.ceil(escudo), (v) => {
      this.el.escudo.textContent = v;
      this.el.escudo.classList.toggle('vacio', v === 0);
      this.el.rellenoEscudo.style.width = `${(v / CONFIG.jugador.escudoMaximo) * 100}%`;
    });

    this.poner('etiquetaMunicion', municion.etiqueta, (v) => (this.el.etiquetaMunicion.textContent = v));
    this.poner('tipoMunicion', municion.tipo, (v) => {
      this.el.medidor.hidden = v !== 'barra';
      this.el.municion.hidden = v !== 'numero';
    });
    if (municion.tipo === 'barra') {
      this.poner('energia', Math.round(municion.valor * 100), (v) => (this.el.energia.style.width = `${v}%`));
    } else if (municion.tipo === 'numero') {
      this.poner('municion', municion.valor, (v) => {
        this.el.municion.textContent = v;
        this.el.municion.classList.toggle('critico', v === 0);
      });
    }

    const clave = `${ranuras.actual}|${[...ranuras.tiene].join(',')}`;
    this.poner('ranuras', clave, () => {
      for (const [id, el] of Object.entries(this.el.ranuras)) {
        el.classList.toggle('actual', id === ranuras.actual);
        el.classList.toggle('tiene', ranuras.tiene.has(id));
      }
    });
    this.poner('rondaVisible', !!ronda, (v) => (this.el.ronda.hidden = !v));
    if (ronda) {
      this.poner('reloj', ronda.reloj, (v) => (this.el.reloj.textContent = v));
      this.poner('lider', ronda.lider, (v) => (this.el.lider.textContent = v)); // lleva un nombre: nunca como HTML
      this.poner('rondaUrgente', ronda.urgente, (v) => this.el.ronda.classList.toggle('urgente', v));
    }
    this.poner('llaves', llaves.map((l) => l.id + l.tiene).join(), () => {
      this.el.llaves.hidden = !llaves.length;
      this.el.llaves.replaceChildren(...llaves.map(({ id, tiene }) => {
        const icono = document.createElement('i');
        icono.title = LLAVES[id].nombre;
        icono.classList.toggle('tiene', tiene);
        icono.style.background = `url('${asset('sprites/llaves.png')}') ${posicionCuadro(LLAVES[id].icono, 3)} / 300% 100%`;
        return icono;
      }));
    });
    this.poner('contador', contador.valor, (v) => (this.el.contador.textContent = v));
    this.poner('etiquetaContador', contador.etiqueta, (v) => (this.el.etiquetaContador.textContent = v));

    this.poner('cuadroArma', arma.cuadro, () => (this.el.arma.style.backgroundPosition = posicionCuadro(arma.cuadro, this.cuadrosArma)));
    this.poner('arma', transformacion(arma.balanceo, arma.bajada), (v) => (this.el.arma.style.transform = v));

    if (!this.el.mano.hidden) {
      this.poner('mano', transformacion(arma.balanceoMano, arma.bajadaMano), (v) => (this.el.mano.style.transform = v));
    }

    this.intensidadDanio = Math.max(0, this.intensidadDanio - dt * 1.8);
    this.poner('danio', this.intensidadDanio.toFixed(2), (v) => (this.el.danio.style.opacity = v));

    this.tiempoAviso = Math.max(0, this.tiempoAviso - dt);
    this.poner('avisoVisible', this.tiempoAviso > 0, (v) => this.el.aviso.classList.toggle('visible', v));
  }

  /** Mensaje breve arriba (p. ej. al recoger un objeto). */
  aviso(texto) {
    this.el.aviso.textContent = texto;
    this.tiempoAviso = 1.8;
  }

  /** Marco en las orillas y sacudida del retrato: azul si el escudo lo paró todo, rojo si perdiste salud. */
  recibirDanio(soloEscudo = false) {
    this.el.danio.classList.toggle('escudo', soloEscudo);
    this.intensidadDanio = Math.min(1, this.intensidadDanio + 0.85);
    this.el.cara.getAnimations().forEach((a) => a.cancel());
    this.el.cara.animate(
      [{ translate: '0 0' }, { translate: '-5px 3px' }, { translate: '4px -2px' }, { translate: '-2px 1px' }, { translate: '0 0' }],
      { duration: 220 },
    );
  }

  /** Retrato del protagonista: la hoja de su color. */
  cambiarCara(url) {
    this.el.cara.style.backgroundImage = `url('${url}')`;
  }

  /** Mensaje grande sin salir de la partida: se quita con ocultarPantalla(). */
  mostrarBreve(titulo, texto, accion) {
    this.mostrarPantalla(titulo, '', accion);
    this.el.texto.textContent = texto; // lleva el nombre de otro jugador: nunca como HTML
    this.el.pantalla.classList.add('breve');
  }

  mostrarPantalla(titulo, texto, accion) {
    this.el.titulo.textContent = titulo;
    this.el.texto.innerHTML = texto;
    this.el.accion.textContent = accion;
    this.el.pantalla.classList.add('visible');
  }

  ocultarPantalla() {
    this.el.pantalla.classList.remove('visible', 'breve');
  }

  set juegoActivo(activo) {
    document.body.classList.toggle('jugando', activo);
  }

  alClickPantalla(fn) {
    this.el.pantalla.addEventListener('click', fn);
  }
}
