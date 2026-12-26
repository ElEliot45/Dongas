// Controles táctiles. Este archivo (y su CSS) solo se descarga en móviles: ver main.js.
//   mitad izquierda: palanca que nace donde pones el dedo (pasarse del borde = correr)
//   mitad derecha:   arrastrar para mirar; desde los botones de ataque también se puede,
//                    para apuntar sin soltar el gatillo
// Escribe en la misma Entrada que el teclado y el ratón: el resto del juego no nota la diferencia.
import * as THREE from 'three/webgpu';
import './tactil.css';

const RADIO = 52;             // px hasta el tope de la palanca
const MUERTA = 0.15;          // parte del centro que no hace nada
const CORRER = 1.25;          // pasarse este tanto del tope es correr
const SENSIBILIDAD = 0.0055;  // radianes por px
const TOPE_VERTICAL = Math.PI / 2 - 0.01;

const AYUDA = [
  ['Lado izquierdo', 'Moverse (empuja más allá del borde para correr)'],
  ['Lado derecho', 'Arrastra para mirar'],
  ['◎', 'Disparar (arrastra para apuntar)'],
  ['✦', 'Ataque especial'],
  ['▲', 'Saltar'],
  ['⟳', 'Cambiar de arma (o toca una de la barra)'],
  ['Ⅱ', 'Pausa, guardar y cargar'],
];

/**
 * @param op.controles  PointerLockControls del jugador: aquí deja de capturar el ratón,
 *                      pero sigue avisando con 'lock' (a jugar) y 'unlock' (pausa)
 * @param op.enSala     multijugador: añade el botón de la tabla de puntos
 */
export function activarTactil({ entrada, camara, controles, enSala }) {
  document.body.classList.add('tactil');
  // sin zoom al tocar dos veces, y usando también la zona de la cámara frontal
  document.querySelector('meta[name=viewport]').content = 'width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover';

  const capa = document.createElement('div');
  capa.id = 'tactil';
  capa.innerHTML = `
    <div class="palanca" hidden><i></i></div>
    <button data-boton="pausa" aria-label="Pausa">Ⅱ</button>
    ${enSala ? '<button data-boton="puntos" aria-label="Tabla de puntos">☰</button>' : ''}
    <button data-boton="cambiar" aria-label="Cambiar de arma">⟳</button>
    <button data-boton="saltar" aria-label="Saltar">▲</button>
    <button data-boton="especial" aria-label="Ataque especial">✦</button>
    <button data-boton="disparar" aria-label="Disparar">◎</button>
    <p class="girar">Gira el teléfono: se juega mejor en horizontal</p>`;
  document.body.append(capa);
  const palanca = capa.querySelector('.palanca'), perilla = palanca.firstElementChild;

  document.querySelector('#menu [data-id=controles] dl').innerHTML =
    AYUDA.map(([donde, que]) => `<dt><kbd>${donde}</kbd></dt><dd>${que}</dd>`).join('');

  // ---------- Entrar y pausar ----------
  let jugando = false;
  controles.lock = () => {
    pantallaCompleta();
    jugando = true;
    controles.dispatchEvent({ type: 'lock' });
  };
  controles.unlock = () => {
    if (!jugando) return;
    jugando = false;
    soltarTodo();
    controles.dispatchEvent({ type: 'unlock' });
  };
  document.addEventListener('visibilitychange', () => document.hidden && controles.unlock());
  document.addEventListener('fullscreenchange', () => !document.fullscreenElement && controles.unlock()); // gesto de "atrás"

  /** Si el navegador no puede (iPhone), se juega con sus barras. */
  async function pantallaCompleta() {
    try {
      if (!document.fullscreenElement) await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
      await screen.orientation.lock('landscape');
    } catch { /* no es imprescindible */ }
  }

  // ---------- Botones ----------
  const BOTONES = {
    disparar: { mira: true, pulsar: () => (entrada.disparando = true), soltar: () => (entrada.disparando = false) },
    especial: { mira: true, pulsar: () => (entrada.especial = entrada.especialPulsado = true), soltar: () => (entrada.especial = false) },
    saltar: { mira: true, pulsar: () => entrada.pulsadas.add('Space') },
    cambiar: { pulsar: () => (entrada.rueda = 1) },
    puntos: { pulsar: () => (entrada.teclas.Tab = true), soltar: () => (entrada.teclas.Tab = false) },
    pausa: { pulsar: () => controles.unlock() },
  };

  // ---------- Dedos ----------
  const dedos = new Map(); // pointerId → { que: 'mover' | 'mirar' | 'boton', x, y, boton, el }
  const giro = new THREE.Euler(0, 0, 0, 'YXZ');

  function mirar(dx, dy) {
    giro.setFromQuaternion(camara.quaternion);
    giro.y -= dx * SENSIBILIDAD;
    giro.x = Math.max(-TOPE_VERTICAL, Math.min(TOPE_VERTICAL, giro.x - dy * SENSIBILIDAD));
    camara.quaternion.setFromEuler(giro);
  }

  function mover(dx, dy) {
    const fuerza = Math.hypot(dx, dy) / RADIO; // 1 = en el tope
    const k = fuerza > 1 ? 1 / fuerza : 1;
    perilla.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
    palanca.classList.toggle('corre', fuerza > CORRER);
    entrada.palanca = fuerza < MUERTA ? null : { x: (dx * k) / RADIO, y: (-dy * k) / RADIO, correr: fuerza > CORRER };
  }

  function soltar(id) {
    const d = dedos.get(id);
    if (!d) return;
    dedos.delete(id);
    if (d.que === 'mover') {
      palanca.hidden = true;
      entrada.palanca = null;
    } else if (d.que === 'boton') {
      d.el.classList.remove('pulsado');
      d.boton.soltar?.();
    }
  }
  const soltarTodo = () => [...dedos.keys()].forEach(soltar);

  capa.addEventListener('pointerdown', (e) => {
    const el = e.target.closest('[data-boton]');
    capa.setPointerCapture(e.pointerId); // el dedo sigue siendo nuestro aunque salga de la capa
    if (el) {
      const boton = BOTONES[el.dataset.boton];
      dedos.set(e.pointerId, { que: 'boton', x: e.clientX, y: e.clientY, boton, el });
      el.classList.add('pulsado');
      navigator.vibrate?.(8);
      boton.pulsar();
    } else if (e.clientX < innerWidth * 0.45 && ![...dedos.values()].some((d) => d.que === 'mover')) {
      dedos.set(e.pointerId, { que: 'mover', x: e.clientX, y: e.clientY });
      palanca.hidden = false;
      palanca.style.left = `${e.clientX}px`;
      palanca.style.top = `${e.clientY}px`;
      mover(0, 0);
    } else dedos.set(e.pointerId, { que: 'mirar', x: e.clientX, y: e.clientY });
  });
  capa.addEventListener('pointermove', (e) => {
    const d = dedos.get(e.pointerId);
    if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (d.que === 'mover') return mover(dx, dy); // siempre desde donde empezó
    if (d.que === 'mirar' || d.boton.mira) mirar(dx, dy);
    d.x = e.clientX;
    d.y = e.clientY;
  });
  for (const tipo of ['pointerup', 'pointercancel']) capa.addEventListener(tipo, (e) => soltar(e.pointerId));
  addEventListener('blur', soltarTodo);

  // Sin esto el navegador simula después un click de ratón, que dispararía el arma
  const sinRaton = (el) => el.addEventListener('touchstart', (e) => e.cancelable && e.preventDefault(), { passive: false });
  sinRaton(capa);

  // ---------- Partes del HUD que se tocan ----------
  document.querySelectorAll('#hud .ranura').forEach((el, i) => {
    sinRaton(el);
    el.addEventListener('pointerdown', () => entrada.pulsadas.add(`Digit${i + 1}`));
  });
  // Al morir en la campaña se ofrecen teclas (A, R): aquí son botones
  document.querySelector('#hud .pantalla').addEventListener('click', (e) => {
    const tecla = e.target.closest('kbd');
    if (!tecla) return;
    e.stopImmediatePropagation(); // si no, contaría como tocar la pantalla para seguir
    dispatchEvent(new KeyboardEvent('keydown', { code: `Key${tecla.textContent}` }));
    dispatchEvent(new KeyboardEvent('keyup', { code: `Key${tecla.textContent}` }));
  }, true);
}
