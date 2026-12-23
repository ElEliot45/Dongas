// Progreso de la campaña, guardado en este navegador: con qué llegaste a cada nivel.
const CLAVE = 'dongas.campana';

/** [estado al empezar el nivel 0, el 1, ...]: hay tantos como niveles desbloqueados. El primero es null (equipo inicial). */
export function leerCampana() {
  try {
    const lista = JSON.parse(localStorage.getItem(CLAVE));
    if (Array.isArray(lista) && lista.length) return lista;
  } catch { /* nada guardado, o no se puede leer */ }
  return [null];
}

/** @param estado  { vida, escudo, tiene, municion, actual } */
export function guardarNivel(n, estado) {
  const lista = leerCampana();
  lista[n] = estado;
  try {
    localStorage.setItem(CLAVE, JSON.stringify(lista));
  } catch { /* sin permiso para guardar: la campaña sigue, pero no se recordará */ }
}
