// Carga de todos los archivos de public/assets. Si cambias un PNG por arte propio,
// mantén el mismo nombre y tamaño (o ajusta los "cuadros" de las hojas de sprites).
import * as THREE from 'three/webgpu';
import { asset } from '../config.js';

const cargador = new THREE.TextureLoader();

export async function textura(ruta, { repetir = false, pixelado = true, mipmaps = true } = {}) {
  const t = await cargador.loadAsync(asset(ruta));
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = pixelado ? THREE.NearestFilter : THREE.LinearFilter;
  t.generateMipmaps = mipmaps;
  t.minFilter = mipmaps ? THREE.LinearMipmapLinearFilter : t.magFilter;
  if (repetir) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

export async function cargarAssets() {
  const mundo = { repetir: true };
  const sprite = { mipmaps: false };
  const [pared, panel, panelEmisivo, piso, techo, techoEmisivo, ventana, puerta, puertaEmisivo, nebulosa, planeta, centinela, bruto, plasmaAzul, plasmaRojo,
    objetos, explosion, cohete, chispa, rayoLaser, legionario, trasgo, curas, llaves] =
    await Promise.all([
      textura('texturas/pared.png', mundo),
      textura('texturas/pared_panel.png', mundo),
      textura('texturas/pared_panel_emisivo.png', mundo),
      textura('texturas/piso.png', mundo),
      textura('texturas/techo.png', mundo),
      textura('texturas/techo_emisivo.png', mundo),
      textura('texturas/ventana.png'),
      textura('texturas/puerta.png'),
      textura('texturas/puerta_emisivo.png'),
      textura('cielo/nebulosa.png', { pixelado: false }),
      textura('cielo/planeta.png', { pixelado: false }),
      textura('sprites/centinela.png', sprite),
      textura('sprites/bruto.png', sprite),
      textura('sprites/plasma_azul.png', { ...sprite, pixelado: false }),
      textura('sprites/plasma_rojo.png', { ...sprite, pixelado: false }),
      textura('sprites/objetos.png', sprite),
      textura('sprites/explosion.png', sprite),
      textura('sprites/cohete.png', { ...sprite, pixelado: false }),
      textura('sprites/chispa.png', { ...sprite, pixelado: false }),
      textura('sprites/rayo_laser.png', { ...sprite, repetir: true, pixelado: false }),
      textura('sprites/legionario.png', sprite),
      textura('sprites/trasgo.png', sprite),
      textura('sprites/curas.png', sprite),
      textura('sprites/llaves.png', sprite),
    ]);

  return {
    texturas: { pared, panel, panelEmisivo, piso, techo, techoEmisivo, ventana, puerta, puertaEmisivo },
    cielo: { nebulosa, planeta },
    sprites: { centinela, bruto, legionario, trasgo, plasmaAzul, plasmaRojo, objetos, explosion, cohete, chispa, rayoLaser, curas, llaves },
    // Las armas se dibujan en el HUD (HTML): basta con la URL de cada hoja (ver armas/definiciones.js).
    // La de los iconos del inventario también se usa en el HUD.
    iconos: asset('sprites/objetos.png'),
  };
}
