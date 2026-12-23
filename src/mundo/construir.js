// Crea la geometría visible del nivel: paredes, ventanas, piso, techo,
// escaleras, puentes y luces.
import * as THREE from 'three/webgpu';
import { ALTO_PUERTA, GROSOR_PUENTE, SOLIDOS } from './nivel.js';

/**
 * Caja cuyas UV están en unidades del mundo: la textura se repite 1 vez por
 * unidad en lugar de estirarse (pared de 3 de alto = textura repetida 3 veces).
 */
function cajaRepetida(w, h, d) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.attributes.uv;
  // Orden de caras de BoxGeometry: +x, -x, +y, -y, +z, -z (4 vértices cada una)
  const escala = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let i = 0; i < uv.count; i++) {
    const [su, sv] = escala[Math.floor(i / 4)];
    uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
  }
  return geo;
}

/** `escala` = repeticiones por unidad (0.5 => la textura cubre 2x2 casillas). */
function planoRepetido(w, h, escala = 1) {
  const geo = new THREE.PlaneGeometry(w, h);
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w * escala, uv.getY(i) * h * escala);
  return geo;
}

/** Rampa maciza: una caja con la cara de arriba inclinada, de `base` a `alto` a lo largo de +x. */
function cuna(largo, base, alto, ancho) {
  const geo = new THREE.BoxGeometry(largo, 1, ancho);
  const { position: p, uv } = geo.attributes;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) < 0 ? 0 : p.getX(i) < 0 ? base : alto;
    p.setY(i, y);
    const cara = Math.floor(i / 4); // +x, -x, +y, -y, +z, -z
    if (cara < 2) uv.setXY(i, p.getZ(i), y);
    else uv.setXY(i, p.getX(i), cara < 4 ? p.getZ(i) : y);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Un InstancedMesh con una copia de `geo` en cada posición. */
function instancias(geo, mat, posiciones) {
  const malla = new THREE.InstancedMesh(geo, mat, posiciones.length);
  const m = new THREE.Matrix4();
  posiciones.forEach(([x, y, z], i) => malla.setMatrixAt(i, m.makeTranslation(x, y, z)));
  malla.instanceMatrix.needsUpdate = true;
  return malla;
}

export function construirNivel(nivel, assets, escena) {
  const H = nivel.alturaPared;
  const tx = assets.texturas;
  const { pared: colorPared = 0xffffff, piso: colorPiso = 0xffffff } = nivel.datos.colores ?? {}; // tinte del mapa

  const mat = {
    pared: new THREE.MeshLambertMaterial({ map: tx.pared, color: colorPared }),
    panel: new THREE.MeshLambertMaterial({
      map: tx.panel, color: colorPared, emissiveMap: tx.panelEmisivo, emissive: 0xffffff, emissiveIntensity: 1.4,
    }),
    piso: new THREE.MeshLambertMaterial({ map: tx.piso, color: colorPiso }),
    techo: new THREE.MeshLambertMaterial({
      map: tx.techo, emissiveMap: tx.techoEmisivo, emissive: 0xffffff, emissiveIntensity: 1.2,
    }),
    ventana: new THREE.MeshLambertMaterial({
      map: tx.ventana, transparent: true, side: THREE.DoubleSide, depthWrite: false,
    }),
  };

  // ---------- Paredes ----------
  const visible = (x, z) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => {
    const c = nivel.celdas[z + dz]?.[x + dx];
    return c !== undefined && !SOLIDOS.has(c);
  });

  const porTipo = { '#': [], P: [] };
  const ventanas = [];
  nivel.celdas.forEach((fila, z) => fila.forEach((c, x) => {
    if (!SOLIDOS.has(c) || !visible(x, z)) return; // las celdas encerradas no se ven
    if (c === 'W') ventanas.push([x, z]);
    else porTipo[c].push([x, H / 2, z]);
  }));

  const geoPared = cajaRepetida(1, H, 1);
  escena.add(instancias(geoPared, mat.pared, porTipo['#']));
  escena.add(instancias(geoPared, mat.panel, porTipo.P));

  // ---------- Ventanas: pared abajo y arriba, cristal en medio ----------
  if (ventanas.length) {
    const borde = 0.6;
    const geoBorde = cajaRepetida(1, borde, 1);
    escena.add(instancias(geoBorde, mat.pared, ventanas.flatMap(([x, z]) => [
      [x, borde / 2, z],
      [x, H - borde / 2, z],
    ])));

    const geoCristal = new THREE.PlaneGeometry(1, H - borde * 2);
    for (const [x, z] of ventanas) {
      // el cristal mira hacia la casilla interior vecina
      const dir = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([dx, dz]) => nivel.celdas[z + dz]?.[x + dx] === '.');
      if (!dir) continue;
      const cristal = new THREE.Mesh(geoCristal, mat.ventana);
      cristal.position.set(x + dir[0] * 0.49, H / 2, z + dir[1] * 0.49);
      cristal.rotation.y = Math.atan2(dir[0], dir[1]);
      cristal.renderOrder = 1;
      escena.add(cristal);
    }
  }

  // ---------- Piso y techo ----------
  const { ancho, alto } = nivel;
  const piso = new THREE.Mesh(planoRepetido(ancho, alto), mat.piso);
  piso.rotation.x = -Math.PI / 2;
  piso.position.set((ancho - 1) / 2, 0, (alto - 1) / 2);
  escena.add(piso);

  const techo = new THREE.Mesh(planoRepetido(ancho, alto, 0.5), mat.techo);
  techo.rotation.x = Math.PI / 2;
  techo.position.set((ancho - 1) / 2, H, (alto - 1) / 2);
  escena.add(techo);

  // ---------- Escaleras ----------
  for (const e of nivel.escaleras) {
    const [dx, dz] = e.d;
    const grupo = new THREE.Group();
    grupo.position.set(e.x, 0, e.z);
    grupo.rotation.y = Math.atan2(-dz, dx); // el eje x local apunta hacia `dir`
    escena.add(grupo);

    // avance = distancia desde el pie; el ancho crece hacia +z local
    const bloque = (largo, altura, avance) => {
      const m = new THREE.Mesh(cajaRepetida(largo, altura, e.ancho), mat.piso);
      m.position.set(avance, altura / 2, (e.ancho - 1) / 2);
      grupo.add(m);
      return m;
    };

    if (e.descanso > 0) bloque(e.descanso, e.alto, e.largo + e.descanso / 2);
    if (e.tipo === 'rampa') {
      const rampa = new THREE.Mesh(cuna(e.largo, e.base, e.alto, e.ancho), mat.piso);
      rampa.position.set(e.largo / 2, 0, (e.ancho - 1) / 2);
      grupo.add(rampa);
    } else {
      const huella = e.largo / e.pasos;
      for (let i = 0; i < e.pasos; i++) bloque(huella, e.base + ((i + 1) * (e.alto - e.base)) / e.pasos, huella * (i + 0.5));
    }
  }

  // ---------- Puentes ----------
  for (const p of nivel.puentes) {
    const grosor = GROSOR_PUENTE;
    const w = p.x1 - p.x0, d = p.z1 - p.z0;
    const tablero = new THREE.Mesh(cajaRepetida(w, grosor, d), mat.piso);
    tablero.position.set((p.x0 + p.x1) / 2, p.alto - grosor / 2, (p.z0 + p.z1) / 2);
    escena.add(tablero);
  }

  // ---------- Plataformas (bloques macizos: balcones, cajas) ----------
  // caras en el orden de BoxGeometry: +x, -x, +y (arriba), -y, +z, -z
  const matPlataforma = [mat.pared, mat.pared, mat.piso, mat.piso, mat.pared, mat.pared];
  for (const p of nivel.plataformas) {
    const w = p.x1 - p.x0, d = p.z1 - p.z0;
    const bloque = new THREE.Mesh(cajaRepetida(w, p.alto, d), matPlataforma);
    bloque.position.set((p.x0 + p.x1) / 2, p.alto / 2, (p.z0 + p.z1) / 2);
    escena.add(bloque);
  }

  // ---------- Dinteles: la pared que queda sobre cada puerta (la hoja se guarda dentro) ----------
  for (const p of nivel.puertas) {
    const alto = H - p.base - ALTO_PUERTA;
    if (alto <= 0) continue;
    const dintel = new THREE.Mesh(cajaRepetida(p.x1 - p.x0, alto, p.z1 - p.z0), mat.pared);
    dintel.position.set((p.x0 + p.x1) / 2, H - alto / 2, (p.z0 + p.z1) / 2);
    escena.add(dintel);
  }

  // ---------- Luces ----------
  for (const l of nivel.datos.luces ?? []) {
    const luz = new THREE.PointLight(l.color, l.intensidad, l.alcance ?? 11, 1.4);
    luz.position.set(l.x, l.y ?? H - 0.3, l.z);
    escena.add(luz);
  }
}
