// Matemática de rayos (impacto instantáneo). La usan la escopeta y el láser.
// Un rayo es P(t) = O + t·D con D unitario, así que t es la distancia recorrida.

/**
 * Distancia t a la primera pared en dirección `dir` (unitaria), o Infinity.
 * Algoritmo DDA (Amanatides & Woo): visita exactamente las celdas que cruza el rayo.
 * La celda (x, z) está centrada en (x, z), así que se desplaza 0.5 para que vaya de i a i+1.
 */
export function distanciaAPared(nivel, origen, dir, maxDist = 60) {
  const u = origen.x + 0.5, v = origen.z + 0.5;
  let cx = Math.floor(u), cz = Math.floor(v);
  const pasoX = Math.sign(dir.x), pasoZ = Math.sign(dir.z);
  const deltaX = Math.abs(1 / dir.x), deltaZ = Math.abs(1 / dir.z);
  // si dir.x = 0 nunca cruza un borde en X (ojo: 0 × Infinity = NaN)
  let maxX = dir.x === 0 ? Infinity : (dir.x > 0 ? cx + 1 - u : u - cx) * deltaX;
  let maxZ = dir.z === 0 ? Infinity : (dir.z > 0 ? cz + 1 - v : v - cz) * deltaZ;

  let t = 0;
  while (t <= maxDist) {
    if (maxX < maxZ) {
      t = maxX; maxX += deltaX; cx += pasoX;
    } else {
      t = maxZ; maxZ += deltaZ; cz += pasoZ;
    }
    if (nivel.esSolido(cx, cz)) return t; // fuera del mapa también cuenta como sólido
  }
  return Infinity;
}

/**
 * Rayo contra un enemigo (cilindro vertical). En el plano XZ:
 *   |O + t·D − C|² = r²   →   a·t² + b·t + c = 0
 * y luego se comprueba que la altura en ese t caiga en su franja de golpe.
 * `margen` engorda el cilindro: equivale a un rayo de ese radio.
 */
export function distanciaAEnemigo(origen, dir, e, margen = 0) {
  const mx = origen.x - e.pos.x, mz = origen.z - e.pos.z;
  const a = dir.x * dir.x + dir.z * dir.z;
  if (a < 1e-8) return Infinity; // disparo totalmente vertical
  const b = 2 * (dir.x * mx + dir.z * mz);
  const c = mx * mx + mz * mz - (e.tipo.radio + margen) ** 2;
  const disc = b * b - 4 * a * c;
  if (disc < 0) return Infinity;
  const raiz = Math.sqrt(disc);
  let t = (-b - raiz) / (2 * a);    // punto de entrada
  if (t < 0) t = (-b + raiz) / (2 * a); // estás dentro del cilindro: usa la salida
  if (t < 0) return Infinity;           // está detrás
  const y = origen.y + t * dir.y;
  const [g0, g1] = e.tipo.golpe;
  return y >= e.pos.y + g0 - margen && y <= e.pos.y + g1 + margen ? t : Infinity;
}

/**
 * Primer t en que el rayo se mete en algo macizo del suelo (plataformas,
 * escalones, puentes vistos desde arriba) o en el dintel de una puerta. Avanza en pasos de 0.2 y luego
 * afina con una búsqueda binaria entre el último punto libre y el primero dentro.
 */
function distanciaASuelo(nivel, origen, dir, maxT) {
  const dentro = (t) => {
    const y = origen.y + dir.y * t;
    const x = origen.x + dir.x * t, z = origen.z + dir.z * t;
    return y < nivel.altura(x, z, y) || y > nivel.tope(x, z);
  };
  for (let t = 0.2; t < maxT; t += 0.2) {
    if (!dentro(t)) continue;
    let a = t - 0.2, b = t;
    for (let i = 0; i < 6; i++) {
      const m = (a + b) / 2;
      if (dentro(m)) b = m; else a = m;
    }
    return a;
  }
  return maxT;
}

/** Distancia a lo primero que no sea un enemigo: pared, piso, techo, plataforma. */
function distanciaATerreno(ctx, origen, dir, maxDist) {
  let t = Math.min(maxDist, distanciaAPared(ctx.nivel, origen, dir, maxDist));
  if (dir.y < 0) t = Math.min(t, (0 - origen.y) / dir.y);                  // piso
  if (dir.y > 0) t = Math.min(t, (ctx.nivel.alturaPared - origen.y) / dir.y); // techo
  return Math.min(t, distanciaASuelo(ctx.nivel, origen, dir, t));            // plataformas y escaleras
}

/** Rayo de radio `radio` que atraviesa enemigos: { t, punto, enemigos } hasta el terreno. */
export function lanzarRayoPerforante(ctx, origen, dir, maxDist, radio) {
  const t = distanciaATerreno(ctx, origen, dir, maxDist);
  return {
    t,
    punto: origen.clone().addScaledVector(dir, t),
    enemigos: ctx.enemigos.filter((e) => e.vivo && distanciaAEnemigo(origen, dir, e, radio) < t),
  };
}

/** Lanza un rayo: devuelve { t, punto, enemigo } con lo primero que toca. */
export function lanzarRayo(ctx, origen, dir, maxDist) {
  let t = distanciaATerreno(ctx, origen, dir, maxDist);

  let enemigo = null;
  for (const e of ctx.enemigos) {
    if (!e.vivo) continue;
    const te = distanciaAEnemigo(origen, dir, e);
    if (te < t) {
      t = te;
      enemigo = e;
    }
  }
  const punto = origen.clone().addScaledVector(dir, t);
  // escaleras y puentes: si el punto quedó bajo el suelo real, súbelo un poco
  const suelo = ctx.nivel.altura(punto.x, punto.z, punto.y);
  if (!enemigo && punto.y < suelo) punto.y = suelo + 0.02;
  return { t, punto, enemigo };
}
