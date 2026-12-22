# Dongas

Shooter estilo Doom en una estación espacial, hecho con Three.js (`WebGPURenderer`) y Vite.

```bash
npm install
npm run dev       # juego en http://localhost:5173
npm run assets    # regenera los PNG de public/assets
npm run build     # versión de producción en dist/
```

Controles: `WASD` moverse · `Shift` correr · ratón mirar · click disparar · `Esc` pausa.

## Estructura

```
Dongas/
├─ index.html
├─ tools/                       Scripts de Node (no forman parte del juego)
│  ├─ generar-assets.mjs        Dibuja todas las texturas/sprites → public/assets
│  └─ lib/raster.mjs            Mini librería de dibujo pixel-art + codificador PNG
├─ public/assets/               Assets servidos tal cual (reemplázalos por arte propio)
│  ├─ texturas/                 pared, pared_panel(+emisivo), piso, techo(+emisivo), ventana
│  ├─ sprites/                  centinela, bruto (5 cuadros de 64x64), plasma_azul/rojo
│  ├─ armas/                    blaster (2 cuadros de 128x96: reposo, disparo)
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
   │  ├─ mapas/estacion.js      Mapa 48x32: celdas, escaleras, puentes, luces
   │  ├─ nivel.js               Lógica: colisiones, alturas, línea de visión
   │  ├─ construir.js           Geometría visible: paredes, ventanas, piso, techo…
   │  ├─ ambiente.js            Espacio exterior, niebla y luz base
   │  └─ navegacion.js          Campo de flujo (BFS) para que los enemigos te sigan
   ├─ entidades/
   │  ├─ jugador.js             Movimiento, escaleras, caídas, vida
   │  ├─ enemigo.js             IA (dormido → persiguiendo ⇄ atacando → muerto)
   │  ├─ tiposEnemigo.js        Estadísticas de Centinela y Bruto
   │  ├─ proyectiles.js         Plasma del jugador y de enemigos, impactos
   │  └─ sprite.js              Billboard estilo Doom con hoja de sprites
   ├─ armas/blaster.js          Arma: energía, cadencia, autoapuntado vertical
   └─ ui/hud.js                 Arma en pantalla, barra de estado, pantallas
```

## Cómo extender

- **Editar el mapa**: `src/mundo/mapas/estacion.js` (la leyenda está en el archivo).
  Un mapa nuevo es otro archivo en `mapas/` importado en `main.js`.
- **Nuevo enemigo**: entrada en `tiposEnemigo.js` + hoja de 5 cuadros en
  `public/assets/sprites/` + letra en `ENEMIGOS` de `mundo/nivel.js`.
- **Arte propio**: reemplaza el PNG manteniendo el nombre y tamaño. Ojo: `npm run assets`
  sobrescribe los archivos de `public/assets`.
- **Depurar**: en `npm run dev` existe `window.juego` en la consola
  (`juego.ctx.jugador`, `juego.ctx.enemigos`, `juego.jugarSinRaton()`…).
