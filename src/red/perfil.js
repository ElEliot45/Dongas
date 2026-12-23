// Tu nombre y tu color, recordados en este navegador: quien entra por un enlace no pasa por el menú.
import { COLORES } from './colores.js';

const CLAVE = 'dongas.perfil';

/** { nombre, color } con el id del color, o null si aún no los has elegido. */
export function leerPerfil() {
  try {
    const { nombre, color } = JSON.parse(localStorage.getItem(CLAVE));
    return { nombre: String(nombre), color: String(color) };
  } catch {
    return null; // nada guardado, o el navegador no deja guardar
  }
}

export function guardarPerfil({ nombre, color }) {
  try {
    localStorage.setItem(CLAVE, JSON.stringify({ nombre, color }));
  } catch { /* sin permiso para guardar: solo no se recordará */ }
}

/** Posición en COLORES; si el id no existe, 0 (verde). */
export const indiceColor = (id) => Math.max(0, COLORES.findIndex((c) => c.id === id));
