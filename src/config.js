// Ajustes globales del juego. Cambia valores aquí en vez de buscar números sueltos.
export const CONFIG = {
  // Mundo (1 unidad = 1 casilla del mapa)
  alturaPared: 2.5,
  alturaPaso: 0.25, // desnivel máximo que se sube sin saltar (escalones)
  gravedad: 14,

  // Cámara
  fov: 75,
  cerca: 0.05,
  lejos: 600,

  jugador: {
    alturaOjos: 0.6,
    radio: 0.22,
    velocidad: 3.2,
    velocidadCorrer: 5.2,
    vida: 100,
  },

  // Ambiente espacial
  niebla: { color: 0x05070d, cerca: 5, lejos: 28 },
};

/** Ruta a un archivo dentro de public/assets (respeta el `base` de Vite). */
export const asset = (ruta) => `${import.meta.env.BASE_URL}assets/${ruta}`;
