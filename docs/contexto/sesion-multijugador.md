# Contexto: multijugador, menú, salto y ataques especiales

Notas para continuar en otra sesión. Fecha: 2026-12-22. El resto del juego (armas base,
enemigos, mapa, sprites) lo hizo otra sesión en paralelo y tiene sus propias notas.

## Estado

| Parte | Estado |
|---|---|
| Multijugador | Activo en el menú; por ahora solo se comparte el movimiento |
| Menú principal y pausa | Terminado |
| Salto | Terminado |
| Ataques especiales (click derecho) | Terminado |

## Cómo trabajar con el usuario

- Responder en español.
- Quiere aprender: por defecto, explicar concepto → matemática con números → dónde va → código.
- Para el multijugador, el menú, el salto y los especiales pidió que el código lo escribiera
  Claude y que luego se le explicara.

## 1. Multijugador (en pausa)

**Qué hay:** servidor Node con WebSocket (`ws`), salas de hasta 10 jugadores con código de 5
caracteres, movimiento validado en el servidor e interpolación de los demás jugadores.
Explicación completa: `docs/guia-multiplayer.md`.

**Qué se comparte:** todo. Disparos, vida, escudo, muertes, reaparición (3 s), objetos (vuelven a los
20 s), puntos y, en `coop`, los enemigos. Reglas comunes en `servidor/partida.js`; cada modo añade las
suyas (`duelo.js`, `coop.js`). La tabla de puntos se ve con Tab, al morir y al ganar.

**Todos contra todos**
- Ronda: gana quien llega a 20 bajas o quien va primero a los 10 min (`BAJAS_PARA_GANAR` y
  `DURACION_RONDA_S` en `src/red/protocolo.js`). Con empate, muerte súbita. 10 s después empieza otra.
- El reloj lo lleva el servidor y solo corre con dos o más jugando; el cliente recibe `reloj` cuando
  cambia y cuenta por su lado.
- Daños propios de este modo: `DUELO` en `src/armas/definiciones.js` (`armasDe(modo)`). Si suben, revisar
  `tope` en `servidor/duelo.js`; `prueba:duelo` avisa si un ataque mata de un golpe.
- Recién aparecido no recibes daño durante 1.5 s, o hasta que ataques.

**Cooperativo**
- La lógica de un enemigo es `src/entidades/cerebro.js`, sin Three.js: en solitario la usa
  `enemigo.js` y en cooperativo corre en el servidor. Cambiarla ahí afecta a los dos.
- Cada enemigo persigue al jugador más cercano (antes, al que ve). La foto solo lleva los que cambiaron.
- El servidor avisa de cada proyectil (`tiro`); vuela en cada cliente y **cada quien cuenta si le dio
  a él**, para que esquivar dependa de lo que se ve. Los golpes cuerpo a cuerpo los decide el servidor.
- Sin fuego amigo. Al morir conservas las armas y vuelves al inicio, o lejos si hay enemigos allí.
- Las armas del mapa son una para cada jugador; munición y curas, del primero que llega.
- Con el mapa limpio, a los 10 s empieza otra ronda desde cero (también los puntos).
- Quien está en el menú aún no cuenta (`enJuego`): ni se le ve ni lo atacan. En pausa sí.

Los demás jugadores son
calamares astronautas de 10 colores (`tools/jugadores.mjs`, `src/red/colores.js`), con 8 vistas
según el ángulo (`vistaDesde`).

**Elegir color**: se escoge junto al nombre, en el menú de multijugador. Viaja en `crear`/`unir`
(`color`, índice de `COLORES`); si está ocupado, el servidor da el primero libre y el menú lo avisa.
Nombre y color se recuerdan en el navegador (`src/red/perfil.js`). Quien abre un enlace por primera
vez pasa antes por esa pantalla; si ya los eligió, entra directamente.

**Cómo viaja un disparo**
1. El arma dispara igual que siempre: `ctx.enemigos` contiene a los demás jugadores (`Remoto`) o, en
   cooperativo, a los `EnemigoRemoto`; los dos tienen la misma forma que un `Enemigo`, y avisa con `ctx.alDisparar` → mensaje `disparo`, solo para verlo.
2. Si acierta, `Remoto.herir()` acumula el daño y cada 50 ms sale un `golpe`:
   `g: [[id, daño]]` para jugadores y `e: [[índice, daño, continuo]]` para enemigos.
3. El servidor recorta el daño (`permitido`), gasta escudo y luego vida, y difunde `vida` y `muerte`.
   Tu propia vida también llega de ahí (`jugador.arbitro`).

Quien dispara decide si acertó (cuenta lo que vio en su pantalla, así que no hace falta compensar la
latencia). A cambio, un cliente modificado podría mentir sobre su puntería: el servidor solo limita
cuánto daño puede hacer, no comprueba la línea de visión. Aceptable entre amigos.

| Archivo | Función |
|---|---|
| `servidor/index.js` | HTTP + WebSocket + lista de salas (puerto 8787 o `PORT`) |
| `servidor/sala.js` | Una partida: valida posiciones y reparte la foto 20 veces por segundo |
| `servidor/partida.js` | Reglas comunes: vida, muertes, reaparición, objetos y puntos |
| `servidor/duelo.js` / `coop.js` | Lo propio de cada modo |
| `src/red/enemigosRemotos.js` | Dibuja los enemigos que piensa el servidor |
| `src/ui/marcador.js` | Tabla de puntos |
| `src/red/disparosRemotos.js` | Dibuja y hace sonar los disparos de los demás (sin daño) |
| `src/red/protocolo.js` | Mensajes y constantes que comparten ambos lados |
| `src/red/conexion.js` | WebSocket del navegador |
| `src/red/interpolacion.js` | Matemática pura (posición y ángulo) |
| `src/red/jugadoresRemotos.js` | Dibuja a los demás, 100 ms en el pasado |
| `src/red/multijugador.js` | Lo único que conoce `main.js`; se activa con `?sala=` en la URL |

**Decisiones del usuario**
- Habrá cooperativo y todos contra todos; primero la base común.
- Por internet desde el inicio.
- Pausar el multijugador para hacer antes el menú.

**Decisiones técnicas**
- Cada cliente calcula su movimiento y el servidor lo valida con una reserva de distancia, para no
  acusar por error cuando los mensajes llegan en ráfagas. La velocidad permitida incluye la
  embestida de la espada.
- Vida, bajas y enemigos los decide el servidor. Los aciertos los
  informa quien dispara (ver arriba).
- El servidor importa `src/config.js`, `src/mundo/nivel.js`, `src/mundo/mapas/estacion.js` y
  `src/armas/definiciones.js`: **deben seguir sin Three.js ni DOM**.

**Actualización 2026-12-23:** el paso 1 se sustituye por Docker + túnel de Cloudflare
(`docker-compose.yml`). Hecho también: menú activado, mapa por sala (`mapa` en `crear` y `bienvenida`)
y cupo de 10. Hechos también los pasos 3, 4 y 5. Ideas sin empezar: avisos de
quién mató a quién, marca de acierto y dirección del daño, reconexión, nombres sobre las cabezas y más enemigos cuantos más jugadores.

**Pendiente, en este orden**
1. **Migrar a Cloudflare Workers + Durable Objects.** Un solo Worker sirve `dist/` y cada sala es
   un Durable Object. Cloudflare Pages solo no basta: no puede definir Durable Objects. Se
   reescribe `servidor/index.js`; `sala.js` y `src/red/` cambian poco, pero el código de sala debe
   ir en la URL de conexión para elegir el objeto. Probar en local con `wrangler`; publicar solo si
   el usuario lo pide. Volver a comprobar los límites del plan gratis.
   *Esta migración se recomendó y quedó anotada para después; no está empezada.*
2. Activar el panel del menú: `multijugador: true` en `src/config.js`.
3. Enemigos compartidos: separar lógica y dibujo en `src/entidades/enemigo.js` (hoy crea su sprite
   en el constructor), correr la IA en el servidor y elegir objetivo entre varios jugadores (hoy usa
   un único `ctx.jugador`).
4. Compartir disparos con el gancho `ctx.alDisparar(id, datos)`, que ya llaman todas las armas. Los
   especiales añaden `especial: true`.
5. Todos contra todos: puntos de aparición, marcador y compensación de latencia (se puede reutilizar
   `muestrear()` de `interpolacion.js`).

## 2. Menú

- `src/ui/menu.js` (paneles y navegación), `menu.css`, `titulo.js` (letras en pixel art) y
  `camaraMenu.js` (cámara del fondo, independiente de la del jugador).
- El menú solo avisa qué se eligió; `main.js` decide qué hacer. `empezar()` inicia o reanuda.
- Volver al menú recarga la página: así la partida siguiente empieza limpia.
- El panel multijugador (crear sala, unirse) ya está hecho, oculto tras `CONFIG.multijugador`.

## 3. Salto

- `moverVertical()` en `src/entidades/jugador.js`; ajustes `alturaSalto` y `margenSalto` en
  `src/config.js`.
- Sube 0.7, a propósito: no alcanza desde el suelo la pasarela (1.25). Con el escalón de 0.25, una
  plataforma de hasta 0.95 se alcanza saltando.
- `nivel.techo()` evita que la cabeza atraviese la pasarela.
- `jugador.pies` es la altura real; `jugador.suelo`, el suelo que tiene debajo; `enSuelo`, si pisa.

## 4. Ataques especiales

- Datos en `ARMAS[id].especial` (`src/armas/definiciones.js`); el código, en el archivo de cada arma.
- La clase base (`arma.js`) gestiona munición, espera y aviso; cada arma implementa `especial(ctx)`.
  El láser es la excepción: carga y dispara en `actualizarEspecial()`.
- `ocupada` impide cambiar de arma mientras el láser carga o dispara, o durante la embestida.
- `src/armas/haz.js` dibuja los rayos: una cinta más halos redondos, porque una cinta sola se ve
  plana al mirarla casi de frente.
- `explosiones.js`: `daniar()` es solo el daño y `llamarada()` solo la animación pegada a la cámara.

## Cómo probar

```bash
npm install
npm run dev         # juego en http://localhost:5173
npm run servidor    # en otra terminal; solo para el multijugador
npm run prueba:red  # prueba automática, con el servidor encendido
npm run prueba:duelo # reglas de todos contra todos (no necesita servidor)
npm run prueba:coop  # reglas del cooperativo (no necesita servidor)
npm run build
```

- Multijugador: abrir `http://localhost:5173/?sala=crear&modo=coop` y luego la URL resultante en
  **otra ventana** (una pestaña oculta se congela).
- En desarrollo, la consola tiene `window.juego`: `juego.jugarSinRaton()` empieza sin capturar el
  ratón y `juego.ctx.inventario.darTodo()` da todas las armas.

## Sin comprobar

- Dos personas jugando a la vez y conexión por internet: solo se probó con jugadores simulados.
- Captura real del ratón al pulsar "Jugar": el navegador automatizado no la permite.
- Cómo suenan los efectos nuevos (salto y especiales): nadie los ha valorado aún.
- Una vez el juego bajó a 1 cuadro por segundo durante unos segundos en una prueba automatizada. Al
  recargar volvió a 60 y no se encontró la causa.
