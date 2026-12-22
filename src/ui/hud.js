// Interfaz en HTML sobre el canvas: arma en primera persona, mira, barra de
// estado, destello de daño y pantallas (inicio, pausa, muerte, victoria).
export class Hud {
  constructor(urlArma) {
    const raiz = document.createElement('div');
    raiz.id = 'hud';
    raiz.innerHTML = `
      <div class="danio"></div>
      <div class="mira"></div>
      <div class="arma" style="background-image:url('${urlArma}')"></div>
      <div class="barra">
        <div class="dato"><span class="etiqueta">SALUD</span><span class="valor" data-vida>100</span></div>
        <div class="dato energia">
          <span class="etiqueta">ENERGÍA</span>
          <div class="medidor"><div class="relleno" data-energia></div></div>
        </div>
        <div class="dato"><span class="etiqueta">HOSTILES</span><span class="valor" data-enemigos>0</span></div>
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
      vida: $('[data-vida]'),
      energia: $('[data-energia]'),
      enemigos: $('[data-enemigos]'),
      pantalla: $('[data-pantalla]'),
      titulo: $('[data-titulo]'),
      texto: $('[data-texto]'),
      accion: $('[data-accion]'),
    };
    this.intensidadDanio = 0;
    this.ultimo = {};

    const escalar = () => raiz.style.setProperty('--escala', Math.max(2, Math.round(innerHeight / 270)));
    escalar();
    addEventListener('resize', escalar);
  }

  /** Solo toca el DOM si el valor cambió. */
  poner(clave, valor, aplicar) {
    if (this.ultimo[clave] === valor) return;
    this.ultimo[clave] = valor;
    aplicar(valor);
  }

  actualizar(dt, { vida, energia, enemigos, arma }) {
    this.poner('vida', Math.ceil(vida), (v) => {
      this.el.vida.textContent = v;
      this.el.vida.classList.toggle('critico', v <= 25);
    });
    this.poner('energia', Math.round(energia * 100), (v) => (this.el.energia.style.width = `${v}%`));
    this.poner('enemigos', enemigos, (v) => (this.el.enemigos.textContent = v));

    const x = Math.round(arma.bobX), y = Math.round(arma.bobY);
    this.poner('arma', `${arma.cuadro}|${x}|${y}`, () => {
      this.el.arma.style.backgroundPosition = arma.cuadro ? '100% 0' : '0 0';
      this.el.arma.style.transform = `translate(calc(-50% + ${x}px), ${y}px)`;
    });

    this.intensidadDanio = Math.max(0, this.intensidadDanio - dt * 2.5);
    this.poner('danio', this.intensidadDanio.toFixed(2), (v) => (this.el.danio.style.opacity = v));
  }

  recibirDanio() {
    this.intensidadDanio = Math.min(0.8, this.intensidadDanio + 0.5);
  }

  mostrarPantalla(titulo, texto, accion) {
    this.el.titulo.textContent = titulo;
    this.el.texto.innerHTML = texto;
    this.el.accion.textContent = accion;
    this.el.pantalla.classList.add('visible');
  }

  ocultarPantalla() {
    this.el.pantalla.classList.remove('visible');
  }

  set juegoActivo(activo) {
    document.body.classList.toggle('jugando', activo);
  }

  alClickPantalla(fn) {
    this.el.pantalla.addEventListener('click', fn);
  }
}
