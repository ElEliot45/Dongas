// Ajustes globales del juego. Cambia valores aquí en vez de buscar números sueltos.
export const CONFIG = {
  // Activa la opción "Multijugador" del menú (en pausa: falta el servidor definitivo)
  multijugador: false,

  // Mundo (1 unidad = 1 casilla del mapa)
  alturaPared: 3.5, // techos altos: hay plataformas y balcones a distintas alturas
  alturaPaso: 0.25, // desnivel máximo que se sube sin saltar (escalones)
  gravedad: 14,

  // Cámara
  fov: 75,
  cerca: 0.05,
  lejos: 600,

  jugador: {
    alturaOjos: 0.6,
    alturaCuerpo: 0.85, // hasta la coronilla: decide con qué techos chocas
    radio: 0.22,
    velocidad: 3.2,
    velocidadCorrer: 5.2,
    alturaSalto: 0.7,   // no alcanza la pasarela (1.25): para subir hace falta la escalera
    margenSalto: 0.12,  // segundos de tolerancia al pulsar un poco antes o después
    vida: 100,          // al empezar; también es el máximo
    escudoMaximo: 100,  // empieza en 0 y recibe el daño antes que la salud
  },

  // Ambiente espacial
  niebla: { color: 0x05070d, cerca: 5, lejos: 28 },
};

/** Ruta a un archivo dentro de public/assets (respeta el `base` de Vite). */
export const asset = (ruta) => `${import.meta.env.BASE_URL}assets/${ruta}`;
