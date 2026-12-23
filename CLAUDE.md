# Dongas: notas para Claude

Juego estilo shooter clásico en una estación espacial: Three.js 0.188
(`three/webgpu`) + Vite. Sprites "billboard" sobre un mapa de cuadrícula. Los
assets se generan por código (`npm run assets`). Estructura y controles: ver
`README.md`.

## Cómo trabajar con el usuario

- Responder en **español**.
- Por defecto, **guiar paso a paso**: explicar la matemática y dónde va cada
  cosa, en vez de escribirle todo. Si pide "desarróllalo tú", implementarlo.
- **No hacer commit ni push sin que lo pida explícitamente.** Un push a `main`
  publica en Cloudflare Pages, y el repo es público: nada de datos personales,
  correos ni rutas locales en los archivos.
- Usar la identidad de git ya configurada en este repo (correo noreply de
  GitHub); no cambiarla.
- Diseños propios: personajes, armas y enemigos con nombre, forma y colores
  originales, aunque se inspiren en un género.

## Contexto de sesiones anteriores

- `docs/contexto/sesion-arsenal-enemigos.md`: 5 armas, inventario, sprites
  vistos desde la esquina derecha con tentáculos, enemigos Legionario y Trasgo,
  plataformas y techos altos.
- `docs/contexto/sesion-multijugador.md`: multijugador (servidor y red), menú,
  salto y ataques especiales con click derecho.
- `docs/contexto/sesion-campana.md`: campaña (llaves, puertas, trampas, salida),
  sus 4 niveles y cómo hacer otro.
- Guías: `docs/guia-armas.md`, `docs/guia-multiplayer.md`.

## Reglas técnicas que conviene no romper

- `src/mundo/` (`nivel.js`, `navegacion.js`), `src/entidades/cerebro.js`,
  `src/armas/definiciones.js` y `src/config.js` los
  importa también el servidor (`servidor/`): deben quedar **puros**, sin
  Three.js ni DOM.
- Multijugador: cooperativo + deathmatch por internet. El servidor
  Node corre en Docker y sale a internet por un túnel de Cloudflare (ver README);
  ya no se planea migrar a Workers.
- Si cambias la punta de las armas en `tools/arsenal.mjs`, actualiza
  `PUNTA_ARMA` en `src/ui/hud.js` (de ahí sale `BOCA`, el origen de los rayos).
- Comprobar con `npx vite build` y probar en `npm run dev`. En desarrollo,
  `window.juego` permite depurar desde la consola (`juego.jugarSinRaton()`,
  `juego.ctx.inventario.darTodo()`).
