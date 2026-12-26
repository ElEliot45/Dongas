// Efectos de sonido con WebAudio: los de MUESTRAS salen de public/assets/sonidos
// (ver LICENCIAS.md ahí); el resto, y cualquiera cuyo archivo no cargue, se sintetizan.
import { asset } from '../config.js';

// volumen de cada archivo (todos vienen al mismo pico)
const MUESTRAS = {
  disparo: 0.5, laser: 0.3, cohete: 0.7, explosion: 1.3, espada: 0.45, impactoEspada: 0.6,
  escopeta: 1.2, recargaAbrir: 0.7, recargaCerrar: 0.7,
  disparoEnemigo: 0.55, rafaga: 0.5, coheteEnemigo: 0.7, garra: 0.8,
  alertaCentinela: 0.55, alertaLegionario: 0.5, alertaTrasgo: 0.7,
  rayoGrande: 1.3, explosionGrande: 1.8, salvaCohetes: 1, embestida: 0.8, cargaLaser: 0.4, rayoGigante: 0.6,
  alertaBruto: 0.9,
  muerteBruto: 1, muerteCentinela: 0.9, muerteLegionario: 0.8, muerteTrasgo: 0.8,
};
const cargadas = {};
let ctx = null;
let maestro = null;
let bufferRuido = null;
let cercania = 1; // volumen de lo que suena ahora (ver aDistancia)

/** El navegador solo permite audio tras una interacción: llámalo en un click. */
export function iniciarAudio() {
  if (!ctx) {
    ctx = new AudioContext();
    maestro = ctx.createGain();
    maestro.gain.value = 0.35;
    maestro.connect(ctx.destination);
    bufferRuido = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = bufferRuido.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    cargarMuestras();
  }
  if (ctx.state === 'suspended') ctx.resume();
}

function cargarMuestras() {
  for (const nombre of Object.keys(MUESTRAS)) {
    fetch(asset(`sonidos/${nombre}.mp3`))
      .then((r) => r.arrayBuffer())
      .then((datos) => ctx.decodeAudioData(datos))
      .then((buffer) => (cargadas[nombre] = buffer))
      .catch(() => {}); // sin archivo: se queda el sintetizado
  }
}

/** Reproduce el archivo de `nombre`; false si no lo hay, para que suene el sintetizado. */
function muestra(nombre, v = 1, ritmo = 1) {
  if (!ctx || !cargadas[nombre]) return false;
  const vol = MUESTRAS[nombre] * v * cercania;
  if (vol > 0.001) {
    const g = ctx.createGain();
    g.gain.value = vol;
    g.connect(maestro);
    const s = ctx.createBufferSource();
    s.buffer = cargadas[nombre];
    s.playbackRate.value = ritmo;
    s.connect(g);
    s.start();
  }
  return true;
}

// 'alerta' + 'bruto' → 'alertaBruto'
const deTipo = (que, tipo = '') => que + tipo.charAt(0).toUpperCase() + tipo.slice(1);

function envolvente(vol, dur, retardo) {
  vol = Math.max(vol * cercania, 0.0002);
  const g = ctx.createGain();
  const t = ctx.currentTime + retardo;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  g.connect(maestro);
  return { g, t };
}

function tono({ tipo = 'square', desde, hasta = desde, dur, vol = 0.3, retardo = 0 }) {
  if (!ctx || vol <= 0.001) return;
  const { g, t } = envolvente(vol, dur, retardo);
  const o = ctx.createOscillator();
  o.type = tipo;
  o.frequency.setValueAtTime(desde, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(hasta, 1), t + dur);
  o.connect(g);
  o.start(t);
  o.stop(t + dur + 0.05);
}

function ruido({ dur, vol = 0.3, desde = 2000, hasta = desde, retardo = 0 }) {
  if (!ctx || vol <= 0.001) return;
  const { g, t } = envolvente(vol, dur, retardo);
  const s = ctx.createBufferSource();
  s.buffer = bufferRuido;
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.setValueAtTime(desde, t);
  f.frequency.exponentialRampToValueAtTime(Math.max(hasta, 20), t + dur);
  s.connect(f).connect(g);
  s.start(t, Math.random() * 0.5);
  s.stop(t + dur + 0.05);
}

/** Volumen según la distancia al jugador (0 = lejos). */
export const atenuar = (distancia, alcance = 25) => Math.max(0, 1 - distancia / alcance);

/** Ejecuta `fn` (uno o varios sfx) más bajo: `v` = 0..1. Para los disparos de los demás. */
export function aDistancia(v, fn) {
  if (v <= 0.01) return;
  cercania = v;
  fn();
  cercania = 1;
}

export const sfx = {
  disparo() {
    if (muestra('disparo')) return;
    tono({ tipo: 'sawtooth', desde: 1500, hasta: 160, dur: 0.16, vol: 0.3 });
    ruido({ dur: 0.08, vol: 0.18, desde: 4000, hasta: 800 });
  },
  sinEnergia() {
    tono({ tipo: 'square', desde: 180, dur: 0.06, vol: 0.12 });
  },
  impacto(v = 1) {
    ruido({ dur: 0.12, vol: 0.22 * v, desde: 2500, hasta: 300 });
  },
  disparoEnemigo(v = 1) {
    if (muestra('disparoEnemigo', v)) return;
    tono({ tipo: 'square', desde: 620, hasta: 110, dur: 0.28, vol: 0.18 * v });
  },
  alerta(tipo, v = 1) {
    if (muestra(deTipo('alerta', tipo), v)) return;
    if (tipo === 'centinela') {
      tono({ tipo: 'sine', desde: 1100, dur: 0.08, vol: 0.2 * v });
      tono({ tipo: 'sine', desde: 1400, dur: 0.1, vol: 0.2 * v, retardo: 0.1 });
    } else if (tipo === 'legionario') {
      // radio del casco: dos pitidos cortos y estática
      ruido({ dur: 0.15, vol: 0.15 * v, desde: 4000, hasta: 2000 });
      tono({ tipo: 'square', desde: 700, dur: 0.06, vol: 0.12 * v, retardo: 0.15 });
      tono({ tipo: 'square', desde: 700, dur: 0.06, vol: 0.12 * v, retardo: 0.25 });
    } else if (tipo === 'trasgo') {
      // risita aguda
      for (let i = 0; i < 4; i++) tono({ tipo: 'square', desde: 900 - i * 60, hasta: 600, dur: 0.06, vol: 0.14 * v, retardo: i * 0.08 });
    } else {
      tono({ tipo: 'sawtooth', desde: 110, hasta: 60, dur: 0.5, vol: 0.3 * v });
      ruido({ dur: 0.5, vol: 0.2 * v, desde: 500, hasta: 150 });
    }
  },
  garra(v = 1) {
    if (muestra('garra', v)) return;
    ruido({ dur: 0.18, vol: 0.3 * v, desde: 900, hasta: 200 });
  },
  /** Hoja pesada que sube: motor y golpe final. */
  puerta(v = 1) {
    tono({ tipo: 'sawtooth', desde: 55, hasta: 95, dur: 0.65, vol: 0.25 * v });
    ruido({ dur: 0.65, vol: 0.22 * v, desde: 500, hasta: 900 });
    ruido({ dur: 0.12, vol: 0.35 * v, desde: 900, hasta: 100, retardo: 0.62 });
  },
  cerrada() {
    for (const retardo of [0, 0.14]) tono({ tipo: 'square', desde: 130, hasta: 110, dur: 0.1, vol: 0.2, retardo });
  },
  llave() {
    [660, 880, 1320].forEach((desde, i) => tono({ tipo: 'triangle', desde, dur: 0.18, vol: 0.25, retardo: i * 0.09 }));
  },
  nivelCompletado() {
    [392, 523, 659, 784].forEach((desde, i) => tono({ tipo: 'square', desde, dur: i === 3 ? 0.5 : 0.14, vol: 0.16, retardo: i * 0.13 }));
  },
  salto() {
    ruido({ dur: 0.12, vol: 0.12, desde: 700, hasta: 1600 });
  },
  aterrizar() {
    ruido({ dur: 0.1, vol: 0.25, desde: 500, hasta: 90 });
  },
  dolorJugador() {
    tono({ tipo: 'square', desde: 320, hasta: 110, dur: 0.22, vol: 0.25 });
  },
  escopeta() {
    if (muestra('escopeta')) return;
    ruido({ dur: 0.35, vol: 0.5, desde: 3000, hasta: 120 });
    tono({ tipo: 'square', desde: 140, hasta: 40, dur: 0.25, vol: 0.3 });
  },
  recargaEscopeta(cerrar) {
    if (muestra(cerrar ? 'recargaCerrar' : 'recargaAbrir')) return;
    ruido({ dur: 0.05, vol: 0.25, desde: cerrar ? 2500 : 1500, hasta: 600 });
    tono({ tipo: 'square', desde: cerrar ? 520 : 300, hasta: cerrar ? 400 : 220, dur: 0.05, vol: 0.12, retardo: 0.04 });
  },
  laser() {
    if (muestra('laser')) return;
    tono({ tipo: 'sawtooth', desde: 880 + Math.random() * 60, hasta: 820, dur: 0.12, vol: 0.08 });
  },
  cohete() {
    if (muestra('cohete')) return;
    ruido({ dur: 0.5, vol: 0.35, desde: 900, hasta: 200 });
    tono({ tipo: 'sawtooth', desde: 220, hasta: 90, dur: 0.3, vol: 0.18 });
  },
  explosion(v = 1) {
    if (muestra('explosion', v)) return;
    ruido({ dur: 1.1, vol: 0.7 * v, desde: 2000, hasta: 60 });
    tono({ tipo: 'sine', desde: 90, hasta: 30, dur: 0.8, vol: 0.4 * v });
  },
  rayoGrande() {
    if (muestra('rayoGrande')) return;
    tono({ tipo: 'sawtooth', desde: 1800, hasta: 50, dur: 0.7, vol: 0.4 });
    tono({ tipo: 'square', desde: 120, hasta: 35, dur: 0.6, vol: 0.35 });
    ruido({ dur: 0.5, vol: 0.35, desde: 6000, hasta: 150 });
  },
  explosionGrande() {
    if (muestra('explosionGrande')) return;
    ruido({ dur: 0.12, vol: 0.9, desde: 7000, hasta: 1500 });  // chasquido
    ruido({ dur: 1.8, vol: 1, desde: 2600, hasta: 40 });       // cuerpo
    tono({ tipo: 'sine', desde: 110, hasta: 22, dur: 1.4, vol: 0.9 });
    ruido({ dur: 1.2, vol: 0.35, desde: 500, hasta: 50, retardo: 0.25 }); // eco
  },
  salvaCohetes() {
    if (muestra('salvaCohetes')) return;
    for (let i = 0; i < 4; i++) {
      ruido({ dur: 0.5, vol: 0.3, desde: 1000 + i * 150, hasta: 180, retardo: i * 0.035 });
    }
    tono({ tipo: 'sawtooth', desde: 200, hasta: 50, dur: 0.5, vol: 0.35 });
  },
  /** Pitido que sube con la carga (0..1). */
  cargaLaser(carga) {
    // el archivo sube de tono con la carga, como el sintetizado
    if (muestra('cargaLaser', 0.5 + carga * 0.5, 0.8 + carga * 0.8)) return;
    tono({ tipo: 'sawtooth', desde: 180 + carga * 900, hasta: 220 + carga * 1000, dur: 0.12, vol: 0.06 + carga * 0.1 });
  },
  rayoGigante() {
    if (muestra('rayoGigante')) return;
    tono({ tipo: 'sawtooth', desde: 240 + Math.random() * 40, hasta: 200, dur: 0.13, vol: 0.22 });
    tono({ tipo: 'square', desde: 70, hasta: 60, dur: 0.13, vol: 0.22 });
    ruido({ dur: 0.12, vol: 0.15, desde: 3000, hasta: 900 });
  },
  embestida() {
    if (muestra('embestida')) return;
    ruido({ dur: 0.3, vol: 0.35, desde: 800, hasta: 5000 });
    tono({ tipo: 'sawtooth', desde: 180, hasta: 900, dur: 0.22, vol: 0.18 });
  },
  espada() {
    if (muestra('espada')) return;
    tono({ tipo: 'sawtooth', desde: 260, hasta: 700, dur: 0.14, vol: 0.14 });
    ruido({ dur: 0.14, vol: 0.12, desde: 6000, hasta: 1500 });
  },
  encenderEspada() {
    ruido({ dur: 0.18, vol: 0.2, desde: 7000, hasta: 1200 });                       // chasquido
    tono({ tipo: 'sawtooth', desde: 140, hasta: 620, dur: 0.22, vol: 0.16 });       // sube
    tono({ tipo: 'sine', desde: 330, hasta: 300, dur: 0.4, vol: 0.12, retardo: 0.12 }); // zumbido
  },
  impactoEspada() {
    if (muestra('impactoEspada')) return;
    tono({ tipo: 'square', desde: 180, hasta: 70, dur: 0.12, vol: 0.25 });
    ruido({ dur: 0.1, vol: 0.25, desde: 3000, hasta: 400 });
  },
  recoger(esArma) {
    tono({ tipo: 'square', desde: esArma ? 520 : 700, dur: 0.06, vol: 0.15 });
    tono({ tipo: 'square', desde: esArma ? 780 : 1050, dur: 0.08, vol: 0.15, retardo: 0.07 });
    if (esArma) tono({ tipo: 'square', desde: 1040, dur: 0.12, vol: 0.15, retardo: 0.15 });
  },
  /** Salud: un sorbo viscoso. Escudo: burbujas y un tintineo. */
  curar(que) {
    if (que === 'vida') {
      ruido({ dur: 0.16, vol: 0.22, desde: 500, hasta: 1400 });
      tono({ tipo: 'sine', desde: 180, hasta: 420, dur: 0.18, vol: 0.25 });
      tono({ tipo: 'sine', desde: 260, hasta: 560, dur: 0.16, vol: 0.2, retardo: 0.12 });
    } else {
      for (let i = 0; i < 3; i++) tono({ tipo: 'sine', desde: 520 + i * 220, hasta: 900 + i * 260, dur: 0.1, vol: 0.18, retardo: i * 0.06 });
      tono({ tipo: 'triangle', desde: 1500, dur: 0.3, vol: 0.12, retardo: 0.18 });
    }
  },
  rafaga(v = 1) {
    if (muestra('rafaga', v)) return;
    ruido({ dur: 0.07, vol: 0.3 * v, desde: 5000, hasta: 900 });
    tono({ tipo: 'square', desde: 260, hasta: 90, dur: 0.06, vol: 0.12 * v });
  },
  coheteEnemigo(v = 1) {
    if (muestra('coheteEnemigo', v)) return;
    ruido({ dur: 0.45, vol: 0.3 * v, desde: 900, hasta: 200 });
    tono({ tipo: 'sawtooth', desde: 300, hasta: 120, dur: 0.3, vol: 0.14 * v });
  },
  muerte(tipo, v = 1) {
    if (muestra(deTipo('muerte', tipo), v)) return;
    if (tipo === 'trasgo') {
      tono({ tipo: 'square', desde: 1200, hasta: 200, dur: 0.45, vol: 0.2 * v });
      return;
    }
    if (tipo === 'centinela') {
      ruido({ dur: 0.6, vol: 0.4 * v, desde: 3000, hasta: 80 });
      tono({ tipo: 'square', desde: 900, hasta: 60, dur: 0.4, vol: 0.12 * v });
    } else {
      tono({ tipo: 'sawtooth', desde: 140, hasta: 35, dur: 0.8, vol: 0.35 * v });
      ruido({ dur: 0.6, vol: 0.2 * v, desde: 600, hasta: 60 });
    }
  },
};
