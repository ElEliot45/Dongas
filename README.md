# Dongas

Shooter estilo Doom en una estación espacial, hecho con Three.js (`WebGPURenderer`) y Vite.

```bash
npm install
npm run dev       # juego en http://localhost:5173
npm run assets    # regenera los PNG de public/assets
npm run build     # versión de producción en dist/
npm run prueba:mapas  # comprueba que los mapas se pueden recorrer enteros
```

Controles: `WASD` moverse · `Shift` correr · `Espacio` saltar · ratón mirar · click disparar · click derecho ataque especial ·
`1`–`5` o rueda cambiar de arma · `Esc` pausa ·
`F6` guardar y `F9` cargar (campaña).

## Estructura

```
Dongas/
├─ index.html
├─ docs/guia-armas.md           Cómo funcionan las 5 armas y el inventario (con la matemática)
├─ servidor/                    Servidor Node + WebSocket del multijugador (npm run servidor)
│  ├─ index.js                  Sirve dist/ y las partidas en el mismo puerto
│  ├─ sala.js                   Una partida: jugadores y reglas que hace cumplir el servidor
│  ├─ partida.js                Reglas comunes: vida, muertes, reaparición, objetos y puntos
│  ├─ duelo.js, coop.js         Lo propio de cada modo (en coop, los enemigos piensan aquí)
│  ├─ prueba-duelo.mjs, prueba-coop.mjs   Pruebas de esas reglas (npm run prueba:duelo / prueba:coop)
│  └─ prueba.mjs                Prueba automática de la red (npm run prueba:red)
├─ tools/                       Scripts de Node (no forman parte del juego)
│  ├─ generar-assets.mjs        Dibuja todas las texturas/sprites → public/assets
│  ├─ enemigos.mjs              Los 4 enemigos (modelos 3D, como las armas)
│  ├─ llaves.mjs                Llaves de la campaña
│  ├─ caras.mjs                 Retrato del HUD: 6 etapas de daño por color
│  ├─ curas.mjs                 Salud (carne verde) y escudos (frasco y jarra)
│  ├─ arsenal.mjs               Las 5 armas (modeladas en 3D con lib/escena3d.mjs, sostenidas por tentáculos), objetos, efectos
│  └─ lib/                      raster.mjs (dibujo + PNG), sombreado.mjs (esfera, cilindro…)
├─ public/assets/               Assets servidos tal cual (reemplázalos por arte propio)
│  ├─ texturas/                 pared, pared_panel(+emisivo), piso, techo(+emisivo), ventana
│  ├─ sprites/                  centinela, bruto, legionario, trasgo (5 cuadros de 128x128), plasma, objetos, explosión…
│  ├─ armas/                    blaster, escopeta, laser, lanzacohetes, espada (una carpeta por color de jugador, `src/red/colores.js`; cuadros de 240x144, la espada 400x256; entran por la esquina derecha)
│  └─ cielo/                    nebulosa (panorama), planeta
└─ src/
   ├─ main.js                   Arranque, estados del juego y bucle principal
   ├─ config.js                 Constantes globales (alturas, velocidades, niebla…)
   ├─ style.css                 Estilos del HUD
   ├─ nucleo/                   Sistemas base
   │  ├─ assets.js              Carga de texturas
   │  ├─ entrada.js             Teclado y ratón
   │  └─ audio.js               Efectos de sonido sintetizados (WebAudio)
   ├─ mundo/                    El nivel
   │  ├─ mapas/                 Los 6 mapas sueltos y los 2 de la campaña (celdas, escaleras, plataformas, luces) e index.js
   │  ├─ mecanismos.js          Puertas, trampas y salida de la campaña
   │  ├─ nivel.js               Lógica: colisiones, alturas, línea de visión
   │  ├─ construir.js           Geometría visible: paredes, ventanas, piso, techo…
   │  ├─ ambiente.js            Espacio exterior, niebla y luz base
   │  └─ navegacion.js          Campo de flujo (BFS) para que los enemigos te sigan
   ├─ entidades/
   │  ├─ jugador.js             Movimiento, escaleras, caídas, vida
   │  ├─ enemigo.js             IA (dormido → persiguiendo ⇄ atacando → muerto)
   │  ├─ tiposEnemigo.js        Estadísticas de Centinela y Bruto
   │  ├─ proyectiles.js         Plasma, cohetes, chispas e impactos
   │  ├─ explosiones.js         Daño por área con caída lineal + animación
   │  ├─ objetos.js             Armas y munición para recoger
   │  └─ sprite.js              Billboard estilo Doom con hoja de sprites
   ├─ armas/
   │  ├─ definiciones.js        Datos de las 5 armas y la munición (balanceo)
   │  ├─ arma.js                Clase base: cadencia, munición, autoapuntado
   │  ├─ inventario.js          Armas que tienes, munición, cambio con 1–5 / rueda
   │  ├─ rayo.js                Rayos: DDA sobre la cuadrícula, rayo contra cilindro
   │  ├─ haz.js                 Haces visibles (láser, rayo grande del blaster)
   │  └─ blaster, escopeta, laser, lanzacohetes, espada .js
   ├─ red/                      Multijugador (cliente)
   │  ├─ multijugador.js        Une la red con el juego (main.js solo habla con este)
   │  ├─ conexion.js            WebSocket con el servidor
   │  ├─ protocolo.js           Mensajes compartidos con el servidor
   │  ├─ interpolacion.js       Movimiento suave de los jugadores remotos
   │  └─ jugadoresRemotos.js    Dibuja a los demás jugadores
   └─ ui/
      ├─ hud.js                 Arma en pantalla, munición, ranuras, avisos
      ├─ menu.js / menu.css     Menú principal y de pausa
      ├─ titulo.js              Título en pixel art dibujado por código
      └─ camaraMenu.js          Cámara que recorre la estación detrás del menú
```

## Cómo extender

- **Editar el mapa**: `src/mundo/mapas/` (la leyenda está en `estacion.js`).
  Un mapa nuevo es otro archivo ahí, añadido a `mapas/index.js`: sale solo en el menú.
  Los niveles con llaves van en `CAMPANA`, en el mismo archivo (ver `docs/contexto/sesion-campana.md`).
  Compruébalo con `npm run prueba:mapas`.
- **Balancear armas**: números en `src/armas/definiciones.js`. Objetos en el mapa: letras
  `E L R X` (armas) y `c p k` (munición).
- **Enemigos del mapa**: `d` centinela, `b` bruto, `m` legionario (ráfagas), `g` trasgo
  (cohetes). Legionarios y trasgos se quedan apostados: ponlos sobre `plataformas`
  (bloques macizos en `estacion.js`; hasta 0.95 de diferencia se suben saltando).
- **Nuevo enemigo**: entrada en `tiposEnemigo.js` + hoja de 5 cuadros en
  `public/assets/sprites/` + letra en `ENEMIGOS` de `mundo/nivel.js`.
- **Arte propio**: reemplaza el PNG manteniendo el nombre y tamaño. Ojo: `npm run assets`
  sobrescribe los archivos de `public/assets`.
- **Depurar**: en `npm run dev` existe `window.juego` en la consola
  (`juego.ctx.jugador`, `juego.ctx.enemigos`, `juego.jugarSinRaton()`,
  `juego.inventario.darTodo()`…).

## Servidor con Docker

Para desarrollar sin reconstruir en cada cambio, añade a tu `.env` (solo en tu PC):

```
COMPOSE_FILE=docker-compose.yml;docker-compose.dev.yml
```

`docker compose up -d` montará la carpeta del repo con Vite: al guardar, el navegador se
actualiza solo en http://localhost:8787. Los errores se ven con `docker compose logs -f dongas`.

```bash
docker compose up -d --build   # http://localhost:8787
docker compose down
```

Para abrirlo a internet con un túnel de Cloudflare, copia `.env.example` como `.env`
y pon ahí el token (no se sube a git). En el panel del túnel, el servicio es
`http://dongas:8787`. No enciendas el mismo túnel en dos equipos a la vez: las salas
viven en la memoria de cada servidor.

### Actualizarse solo (Windows)

En el servidor, en PowerShell como administrador, dentro de la carpeta del repo y con el
usuario que usa Docker (la tarea corre mientras ese usuario tenga la sesión iniciada):

```powershell
powershell -ExecutionPolicy Bypass -File tools\desplegar.ps1 -Instalar      # revisa main cada 5 minutos
powershell -ExecutionPolicy Bypass -File tools\desplegar.ps1 -Ahora         # despliega ya, aunque haya gente jugando
powershell -ExecutionPolicy Bypass -File tools\desplegar.ps1 -Desinstalar
```

Si hay cambios, espera a que no quede nadie en una sala (`/estado`) y reconstruye. Si algo
falla, lo reintenta en la siguiente revisión; el registro queda en `desplegar.log`.
