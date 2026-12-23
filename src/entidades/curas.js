// Objetos que recuperan salud o escudo (solo datos: también los puede leer el servidor).
/**
 * `da` = qué recupera ('vida' | 'escudo') · `puntos` = cuánto
 * `icono` = cuadro en curas.png · `tamano` = lado del sprite en el mundo
 */
export const CURAS = {
  saludPequena: { nombre: 'Salud', da: 'vida', puntos: 10, icono: 0, tamano: 0.42 },
  saludGrande: { nombre: 'Salud', da: 'vida', puntos: 25, icono: 1, tamano: 0.6 },
  escudoPequeno: { nombre: 'Escudo', da: 'escudo', puntos: 10, icono: 2, tamano: 0.42 },
  escudoGrande: { nombre: 'Escudo', da: 'escudo', puntos: 25, icono: 3, tamano: 0.6 },
};
