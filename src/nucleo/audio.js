// Efectos de sonido sintetizados con WebAudio (sin archivos).
// Para usar audios reales, reemplaza el cuerpo de cada función por la reproducción de un archivo.
let ctx = null;
let maestro = null;
let bufferRuido = null;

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
  }
  if (ctx.state === 'suspended') ctx.resume();
}

function envolvente(vol, dur, retardo) {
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

export const sfx = {
  disparo() {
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
    tono({ tipo: 'square', desde: 620, hasta: 110, dur: 0.28, vol: 0.18 * v });
  },
  alerta(tipo, v = 1) {
    if (tipo === 'centinela') {
      tono({ tipo: 'sine', desde: 1100, dur: 0.08, vol: 0.2 * v });
      tono({ tipo: 'sine', desde: 1400, dur: 0.1, vol: 0.2 * v, retardo: 0.1 });
    } else {
      tono({ tipo: 'sawtooth', desde: 110, hasta: 60, dur: 0.5, vol: 0.3 * v });
      ruido({ dur: 0.5, vol: 0.2 * v, desde: 500, hasta: 150 });
    }
  },
  garra(v = 1) {
    ruido({ dur: 0.18, vol: 0.3 * v, desde: 900, hasta: 200 });
  },
  dolorJugador() {
    tono({ tipo: 'square', desde: 320, hasta: 110, dur: 0.22, vol: 0.25 });
  },
  muerte(tipo, v = 1) {
    if (tipo === 'centinela') {
      ruido({ dur: 0.6, vol: 0.4 * v, desde: 3000, hasta: 80 });
      tono({ tipo: 'square', desde: 900, hasta: 60, dur: 0.4, vol: 0.12 * v });
    } else {
      tono({ tipo: 'sawtooth', desde: 140, hasta: 35, dur: 0.8, vol: 0.35 * v });
      ruido({ dur: 0.6, vol: 0.2 * v, desde: 600, hasta: 60 });
    }
  },
};
