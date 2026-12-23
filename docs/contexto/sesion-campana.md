# Campaña: llaves, puertas y salida

Un jugador. Se gana llegando a la **salida** (haz verde), no matando a todos. Lista en
`CAMPANA` (`src/mundo/mapas/index.js`); los mapas sueltos y el multijugador usan `MAPAS`
y no cambian.

| # | Nivel | Llaves | Idea |
|---|---|---|---|
| 1 | Refinería Umbral (`refineria.js`) | roja | la llave se ve al entrar, en una isla a 2.5; se llega por escalera, rampa, galería y puente |
| 2 | Ciudadela Vértigo (`ciudadela.js`) | azul → roja | torre en espiral en el patio, cuatro alturas (hasta 3.75), atajo por lo alto |
| 3 | Estación Kepler-7 | amarilla → azul | el mapa de siempre con puertas encima |
| 4 | El gran salón | azul → roja | igual |

El anillo y Cuadrilátero son arenas abiertas: con llaves no ganan nada.

## Piezas
- `nivel.js`: `llaves`, `puertas`, `salida`, `techo` y `base` en escaleras (formato explicado
  en `refineria.js`). Una puerta cerrada es pared para todo: choques, disparos, vista y caminos.
- `mecanismos.js`: animación y reglas. Con `alTomar` la puerta parece pared y se abre al
  coger esa llave: sirve para trampas (despierta a los de dentro) y para atajos.
- `CampoDeFlujo.refrescar()`: al abrir una puerta, los enemigos aprenden el paso nuevo.
- `src/campana.js`: guarda en el navegador el equipo con que llegas a cada nivel. Al morir se
  repite el nivel con ese equipo; al pasar, se entra con 50 de salud como mínimo.

## Hacer otro nivel
1. Copia `refineria.js` y añádelo a `CAMPANA`.
2. Todo es una sola altura por casilla, salvo los `puentes` (se pasa por debajo). Los que
   andan no cruzan puentes: ahí pon legionarios o trasgos.
3. `npm run prueba:mapas` juega el nivel sin enemigos y falla si no se llega a la salida **o
   si se puede salir sin alguna llave**.

Receta: enseñar la llave o la puerta antes de poder usarlas, subir dando la vuelta, trampa
al coger la llave y un atajo (o un salto abajo) de regreso.
