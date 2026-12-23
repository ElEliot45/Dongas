# Contexto: sesión de arsenal, enemigos y mapa

Resumen para retomar el trabajo en otra sesión. Lo hecho aquí, por etapas, y lo
que quedó pendiente. (El multijugador, el menú, el salto y los ataques
especiales los hizo otra sesión en paralelo: ver `sesion-multijugador.md`.)

## 1. Arsenal de 5 armas + inventario

Primero se escribió `docs/guia-armas.md` como guía para que el usuario lo
programara; luego pidió que lo implementara Claude. La guía tiene una nota
arriba con las diferencias entre la guía y lo implementado.

- `src/armas/definiciones.js`: datos puros (sin Three.js, el servidor los lee):
  MUNICION y ARMAS (blaster, escopeta, laser, lanzacohetes, espada) y ORDEN.
- `src/armas/arma.js`: clase base (cadencia, munición, cuadro del HUD,
  retroceso, autoapuntado, `avisar()` → `ctx.alDisparar` para la red).
- `src/armas/inventario.js`: armas que tienes, munición, cambio con suavizado
  (smoothstep), teclas 1–5 y rueda.
- `src/armas/rayo.js`: impacto instantáneo. DDA sobre la cuadrícula para las
  paredes, rayo contra cilindro para los enemigos y `distanciaASuelo()` para
  plataformas y escalones (avanza a pasos de 0.2 y afina con búsqueda binaria).
- Escopeta de **doble cañón** (perdigones en cono, se abre para recargar).
  Láser continuo (cinta que mira a la cámara). Lanzacohetes (daño por área
  `D·(1 − d/R)`). Espada **"Hoja gemela"**: diseño propio con
  dos hojas planas de energía verde (bisel, diente y una más larga que la otra) y
  un agarre corto atravesado entre sus cuernos (`SILUETA` en `tools/arsenal.mjs`).
  Golpea en un cono (producto punto) y
  devuelve el plasma enemigo.
- `src/entidades/explosiones.js`, `src/entidades/objetos.js` (objetos que flotan
  y se recogen; también son los iconos del inventario).

## 2. Sprites de las armas (`tools/arsenal.mjs`)

- Todo es procedural (Node, clase `Raster`). `npm run assets` regenera los PNG.
- Las armas **entran por la esquina inferior derecha** y se les ven el **costado
  izquierdo y la parte de arriba**, en perspectiva. El cuadro va pegado al borde
  derecho de la pantalla. Cada cuadro mide 240x144,
  salvo la espada: 400x256 (`tamano` en definiciones.js), para que el corte cruce la pantalla.
- Cada arma es un modelo 3D sencillo (prismas y esferas, en cm) que dibuja
  `tools/lib/escena3d.mjs`. Coordenadas [a, h, l]: a lo largo del cañón (0 = boca,
  negativo = culata), altura, y hacia la izquierda.
- `CAMARA` y `POSE` fijan el ángulo de todas las armas de fuego a la vez
  (guiñada 21°, cabeceo 8°). La espada tiene sus poses en `POSES_ESPADA`.
- Animaciones de la espada (tiempos en `SACAR` y `GOLPE`, `src/armas/espada.js`): al
  sacarla aparece apagada y se enciende (0.5 s, un click la interrumpe desde 0.3 s); el
  golpe va de arriba a la derecha a abajo a la izquierda y regresa subiendo desde abajo.
- Con la espada se ve también la **mano libre** (`manoLibre` en definiciones.js): otro
  tentáculo, pegado al borde izquierdo y con el ángulo de la espada en espejo. Es un solo
  cuadro; lo mueve el HUD.
- Balanceo al caminar de todas las armas: `src/ui/balanceo.js` (vaivén, giro, estirón y
  un resorte). `BOCA` lo sigue, así que los rayos salen siempre de la boca.
- **La boca no se ve de frente**: apunta lejos de ti, y el fogonazo va detrás.
- Las "manos" son **un solo tentáculo por mano** (curvas de Bézier con ventosas), del
  color de tu personaje: hay un juego de hojas por color en `public/assets/armas/<color>/`
  y `ponerColor()` en `main.js` elige la carpeta (verde si nunca has escogido color). El lanzacohetes es futurista, de 4 tubos (2x2).
- Todas las armas apuntan a la misma punta del cuadro (`PUNTA_ARMA` en
  `src/ui/hud.js`). El juego mide esa punta en pantalla y pone `BOCA`, de donde
  salen los rayos, detrás de ella con `colocarBoca()` en `src/armas/arma.js`
  (proyección al revés). Si mueves la punta en los sprites, cambia `PUNTA_ARMA`.

## 3. Enemigos nuevos y verticalidad

Son diseños **originales** (nombre, forma y colores propios), no copias de
personajes de otros juegos.

- **Legionario** (`m` en el mapa): soldado con armadura y rifle de ráfagas de 3
  tiros (proyectil `bala`).
- **Trasgo** (`g`): criatura pequeña con gafas y lanzacohetes al hombro (su
  cohete explota y daña a quien esté cerca, también a otros enemigos).
- Ambos son `apostado`: no persiguen; si te ven, se mueven de lado sin bajar
  de su plataforma. Datos en `tiposEnemigo.js`, IA en `enemigo.js`
  (`seguirRafaga`, `dispararA`, `moverApostado`), dibujos en `tools/enemigos.mjs`.
- Los 4 enemigos son modelos 3D con el mismo motor que las armas (cuadros de 128x128);
  las partes vivas usan `tools/lib/tentaculo.mjs`, compartido con las manos del jugador.
- `config.alturaPared` subió a 3.5 (techos más altos).
- `nivel.plataformas`: bloques macizos `{x0, x1, z0, z1, alto}` (bordes de
  casilla) que `altura()` siempre cuenta. Con el salto se suben 0.95 de
  diferencia; para más, hace falta una escalera.
- `estacion.js`: balcón en la sala central, cubierta en el puente de mando,
  galería en observación, pila de cajas en el almacén, litera en camarotes y
  cajas en el hangar, cada uno con legionarios o trasgos.

## 4. Mapas y selector

- `src/mundo/mapas/index.js` lista los 6 mapas. Los 5 nuevos (muelle, tuneles,
  cuadrilatero, anillo, salon) son diseños propios inspirados en la estructura de
  mapas clásicos; cada uno puede llevar `colores` (tinte) y luces con `alcance`.
- "Jugar" abre el selector (`menu.js`, planos en `miniatura.js`). `cargarMapa()` en
  `main.js` cambia el mapa sin recargar la página. El servidor sigue usando la estación.
- `navegacion.js` tiene dos campos de flujo: quien vuela va recto y quien anda rodea
  tarimas y sube por las escaleras.

- **Salud y escudo**: datos en `src/entidades/curas.js`, letras `h H a A` en el mapa,
  dibujos en `tools/curas.mjs`. El escudo (0 a 100) recibe el daño antes que la salud.
  Todos los mapas llevan todas las armas, munición y curas: `prueba:mapas` lo exige.

## Probado

- `npx vite build` pasa.
- En el navegador:
  - armas: cambio, daño de cada una, recoger objetos, haz del láser saliendo de
    la punta del sprite;
  - enemigos: los nuevos nacen a la altura de su plataforma, el legionario
    llega a tener 3 balas en el aire y los cohetes del trasgo explotan.
- Sin errores en la consola.

## Pendiente / ideas

- Que la pila de cajas del almacén se pueda escalar caja por caja (cada una
  sube 0.75) solo está calculado; no se probó jugando.
- Las balas del legionario y los cohetes del trasgo todavía no pasan por la red
  (multijugador en pausa).
