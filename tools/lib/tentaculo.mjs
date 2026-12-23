// Tentáculos en 3D: los comparten las "manos" del jugador y los enemigos.

/** Punto de una curva de Bézier cúbica en 3D. */
function bezier([p0, p1, p2, p3], t) {
  const a = 1 - t;
  return [0, 1, 2].map((i) => a * a * a * p0[i] + 3 * a * a * t * p1[i] + 3 * a * t * t * p2[i] + t * t * t * p3[i]);
}

const enTramo = (tramo, t) => (typeof tramo === 'function' ? tramo(t) : bezier(tramo, t));

/**
 * Un tentáculo: tramos de Bézier encadenados (o funciones t → punto), dibujados
 * como esferas que se solapan. El radio baja de r0 a r1.
 * op.ventosas = hacia dónde miran [a, h, l] · op.radioVentosa = respecto al grosor
 */
export function tentaculo(e, tramos, r0, r1, { piel, ventosa, ventosas = [-0.6, 0.3, 0.74], radioVentosa = 0.5 }) {
  const PASOS = 120, total = tramos.length * PASOS;
  const en = (i) => {
    const tramo = Math.min(tramos.length - 1, Math.floor(i / PASOS));
    return enTramo(tramos[tramo], i / PASOS - tramo);
  };
  const radio = (i) => r0 + ((r1 - r0) * i) / total;
  e.id++;
  for (let i = 0; i <= total; i++) e.esfera(en(i), radio(i), piel, { mismaPieza: true, metal: 40, desgaste: 0.25 });
  for (let i = 24; i < total - 16; i += 30) {
    const rad = radio(i);
    e.esfera(en(i).map((v, k) => v + ventosas[k] * rad * 0.72), rad * radioVentosa, ventosa, { mismaPieza: true });
  }
}
