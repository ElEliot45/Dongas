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

// ---------- Partidas guardadas ----------
// Dos ranuras: 'auto' (al empezar un nivel y con cada llave) y 'rapida' (F6). Cada una es
//   { id (del mapa), guardado (equipo con que empezaste el nivel), tiempo, ms (cuándo), foto }
// Sin `foto` es el principio del nivel. La foto la hace partida.js.
const RANURA = 'dongas.partida.';
const enMemoria = {}; // por si el navegador no deja guardar: al menos sirve hasta cerrar la pestaña

/** Devuelve false si no se podrá recordar al cerrar la pestaña. */
export function guardarPartida(ranura, partida) {
  enMemoria[ranura] = { ...partida, ms: Date.now() };
  try {
    localStorage.setItem(RANURA + ranura, JSON.stringify(enMemoria[ranura]));
    return true;
  } catch {
    return false;
  }
}

/** La partida de una ranura, o null. */
export function leerPartida(ranura) {
  try {
    const p = JSON.parse(localStorage.getItem(RANURA + ranura));
    if (p?.id && p.ms) return p;
  } catch { /* ilegible o sin permiso */ }
  return enMemoria[ranura] ?? null;
}

export function borrarPartida(ranura) {
  delete enMemoria[ranura];
  try {
    localStorage.removeItem(RANURA + ranura);
  } catch { /* no había nada que borrar */ }
}

/** Nombre de la ranura más reciente, o null si no hay ninguna. */
export function ranuraReciente() {
  const auto = leerPartida('auto'), rapida = leerPartida('rapida');
  if (!auto || !rapida) return auto ? 'auto' : rapida ? 'rapida' : null;
  return rapida.ms > auto.ms ? 'rapida' : 'auto';
}

/** "hace 5 min" */
export function hace(ms) {
  const min = Math.floor((Date.now() - ms) / 60_000);
  if (min < 1) return 'hace un momento';
  if (min < 60) return `hace ${min} min`;
  if (min < 24 * 60) return `hace ${Math.floor(min / 60)} h`;
  const dias = Math.floor(min / (24 * 60));
  return `hace ${dias} ${dias === 1 ? 'día' : 'días'}`;
}
