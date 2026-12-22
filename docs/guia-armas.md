# Guía: 5 armas e inventario

> **Ya está implementado.** El código de esta guía existe en `src/armas/`, `src/entidades/`
> (`explosiones.js`, `objetos.js`) y el resto de archivos que se mencionan. Úsala para
> **entender** cómo funciona cada pieza y su matemática. Diferencias con los esqueletos de
> abajo:
> - La **escopeta es de doble cañón**: cada disparo usa 2 cartuchos (7 perdigones por
>   cañón, o un solo cañón si te queda 1 cartucho) y se abre para recargar (cuadro 2).
> - La espada es la **Hoja gemela**, estilo katar: se agarra por una barra en el centro de
>   un marco ancho y sus dos filos de energía verde se juntan en una sola punta. Además del
>   cono de daño, **desvía el plasma enemigo** (`proyectiles.desviarEnCono`).
> - Las armas se ven **desde la derecha**: el HUD coloca el cuadro un poco a la izquierda
>   del centro (`style.css`, `#hud .arma`) y el láser sale de una boca desplazada a la derecha.
> - Cada arma llama a `ctx.alDisparar(id, datos)` al disparar (gancho para el multijugador).

Esta guía te lleva paso a paso para pasar del blaster solo a un arsenal de 5 armas:

| Ranura | Arma | Cómo hace daño | Munición |
|---|---|---|---|
| 1 | Blaster | Proyectil (ya existe) | Energía propia que se recarga |
| 2 | Escopeta de doble cañón | **Impacto instantáneo** con 14 perdigones | Cartuchos |
| 3 | Rayo láser | **Rayo continuo**, daño por segundo | Celdas |
| 4 | Lanzacohetes | Proyectil que **explota** y daña en un área | Cohetes |
| 5 | Hoja gemela (espada de energía) | **Cuerpo a cuerpo** en un cono frente a ti | Ninguna |

Cada arma te enseña una técnica matemática distinta: rayos sobre una cuadrícula,
intersección con cilindros, producto punto, cuaterniones y daño con caída por distancia.

**Cómo leerla:** cada paso tiene *Concepto → Matemática → Dónde va → Código → Cómo probar*.
Algunas partes son ejercicios con la solución escondida en un bloque «Ver solución»:
intenta primero y ábrelo solo si te atoras.

**Consejo:** haz un commit al terminar cada paso (`git add -A && git commit -m "Paso N: ..."`).
Si algo se rompe, siempre puedes volver al último paso que funcionaba.

---

## 0. Los assets (ya están hechos)

`npm run assets` genera todo esto en `public/assets/`. El código de dibujo está en
`tools/arsenal.mjs`, por si quieres cambiar colores o formas.

| Archivo | Contenido |
|---|---|
| `armas/escopeta.png` | 3 cuadros de 128×96: reposo, disparo, recarga |
| `armas/laser.png` | 2 cuadros: reposo, disparando |
| `armas/lanzacohetes.png` | 2 cuadros: reposo, disparo |
| `armas/espada.png` | 3 cuadros: reposo, golpe A, golpe B |
| `sprites/objetos.png` | 8 iconos de 32×32: blaster, escopeta, láser, lanzacohetes, espada, cartuchos, celdas, cohetes |
| `sprites/explosion.png` | 5 cuadros de 64×64 |
| `sprites/cohete.png` | el cohete en vuelo (16×16) |
| `sprites/chispa.png` | impacto de perdigón (16×16) |
| `sprites/rayo_laser.png` | textura del rayo (16×64) |

Los iconos de `objetos.png` sirven para dos cosas: son los objetos que recoges en el
mapa y también los iconos de la barra de inventario del HUD.

---

## 1. La arquitectura: qué archivos vas a crear

```
src/
├─ armas/
│  ├─ definiciones.js   NUEVO  Datos de las 5 armas y de la munición (sin lógica)
│  ├─ arma.js           NUEVO  Clase base: cadencia, munición, cuadro del HUD
│  ├─ inventario.js     NUEVO  Qué armas tienes, munición, cambio de arma
│  ├─ rayo.js           NUEVO  Matemática de rayos (escopeta y láser la usan)
│  ├─ blaster.js        CAMBIA Pasa a heredar de Arma
│  ├─ escopeta.js       NUEVO
│  ├─ laser.js          NUEVO
│  ├─ lanzacohetes.js   NUEVO
│  └─ espada.js         NUEVO
├─ entidades/
│  ├─ explosiones.js    NUEVO  Daño por área + animación
│  ├─ objetos.js        NUEVO  Armas y munición para recoger
│  └─ proyectiles.js    CAMBIA Admite cohetes que explotan
├─ nucleo/
│  ├─ entrada.js        CAMBIA Teclas "recién pulsadas" y rueda del ratón
│  └─ assets.js         CAMBIA Carga las texturas nuevas
├─ mundo/nivel.js       CAMBIA Letras nuevas en el mapa para los objetos
├─ ui/hud.js            CAMBIA Hojas de N cuadros, munición, barra de ranuras
└─ main.js              CAMBIA Usa el inventario en vez del blaster
```

### El patrón: datos + clase base + especialización

Ya lo usas con los enemigos: `tiposEnemigo.js` tiene los **datos** y `enemigo.js` la
**lógica**. Con las armas haremos lo mismo, y además usaremos **herencia**:

```
                 Arma (arma.js)
     cadencia, munición, cuadro del HUD, autoapuntado
   ┌──────────┬─────────┼──────────┬──────────────┐
Blaster   Escopeta    Láser   Lanzacohetes     Espada
   cada una solo implementa lo que la hace distinta: disparar()
```

La regla de oro: **todo lo que se repite va en `Arma`, todo lo distinto va en la subclase**.

### Qué pasa en cada frame

```
main.js
 └─ inventario.actualizar(dt, entrada, ctx)
     ├─ ¿pulsaste 1-5 o moviste la rueda? → empieza el cambio de arma
     ├─ si está cambiando: anima bajar/subir el arma (no dispara)
     └─ si no: armaActual.actualizar(dt, entrada, ctx)
          └─ si disparas, hay munición y pasó la cadencia → disparar(ctx)
```

---

## Paso 1. Entrada: teclas "recién pulsadas" y rueda

### Concepto
Hoy `entrada.teclas.Digit2` vale `true` **mientras** mantienes la tecla. Para cambiar de
arma necesitas saber cuándo **se acaba de pulsar** (un solo frame); si no, mantener la
tecla dispararía el cambio 60 veces por segundo.

### Matemática: detección de flanco
Es lógica booleana. Una tecla "se acaba de pulsar" si:

```
pulsadaAhora = abajoEnEsteFrame  Y  NO abajoEnElFrameAnterior
```

En el navegador es más fácil: el evento `keydown` trae `e.repeat = true` cuando es la
repetición automática por mantener la tecla. Guardamos solo los que **no** son repetición
y vaciamos la lista al final de cada frame.

La rueda del ratón llega como `e.deltaY` (positivo = hacia abajo). Solo nos importa el
**signo**: `Math.sign(e.deltaY)` da `-1`, `0` o `1`.

### Dónde va
`src/nucleo/entrada.js`.

### Código
En el constructor, cambia el listener de `keydown` y añade la rueda:

```js
this.pulsadas = new Set(); // códigos pulsados en ESTE frame
this.rueda = 0;            // -1, 0 o 1 (acumulado del frame)

addEventListener('keydown', (e) => {
  this.teclas[e.code] = true;
  if (!e.repeat) this.pulsadas.add(e.code);
});
addEventListener('wheel', (e) => (this.rueda += Math.sign(e.deltaY)));
```

Y dos métodos nuevos:

```js
fuePulsada(codigo) { return this.pulsadas.has(codigo); }

/** Llamar al FINAL de cada frame, después de que todos lean la entrada. */
finDeFrame() {
  this.pulsadas.clear();
  this.rueda = 0;
}
```

En `main.js`, al final del callback de `setAnimationLoop` (después de `renderer.render`):

```js
entrada.finDeFrame();
```

### Cómo probar
Temporalmente, en el bucle: `if (entrada.fuePulsada('Digit2')) console.log('2!')`.
Mantén la tecla: el mensaje debe salir **una sola vez**.

---

## Paso 2. Las definiciones (solo datos)

### Concepto
Separar números de lógica te deja balancear el juego (daño, cadencia, munición) sin
tocar código. Es el mismo patrón que `tiposEnemigo.js`.

### Matemática: radianes
Las aperturas y ángulos van en **radianes**, porque `Math.sin/cos/tan` trabajan así:

```
radianes = grados × π / 180          5° = 0.087 rad      60° = 1.047 rad
```

### Dónde va
Crea `src/armas/definiciones.js`:

```js
// Datos de las armas. Para balancear el juego, cambia números aquí.
const grados = (g) => (g * Math.PI) / 180;

/** Tipos de munición: máximo que puedes cargar e icono en objetos.png */
export const MUNICION = {
  cartuchos: { max: 50, icono: 5 },
  celdas: { max: 200, icono: 6 },
  cohetes: { max: 20, icono: 7 },
};

/** `icono` = cuadro en objetos.png · `cuadros` = cuadros de su hoja del HUD */
export const ARMAS = {
  blaster: {
    nombre: 'Blaster', ranura: 1, icono: 0, hoja: 'armas/blaster.png', cuadros: 2,
    municion: null, costo: 0, cadencia: 0.2,
  },
  escopeta: {
    nombre: 'Escopeta', ranura: 2, icono: 1, hoja: 'armas/escopeta.png', cuadros: 3,
    municion: 'cartuchos', costo: 1, cadencia: 0.9,
    perdigones: 8, apertura: grados(6), danio: [5, 9], alcance: 40,
  },
  laser: {
    nombre: 'Láser', ranura: 3, icono: 2, hoja: 'armas/laser.png', cuadros: 2,
    municion: 'celdas', costo: 0, cadencia: 0,
    consumoPorSegundo: 12, danioPorSegundo: 60, alcance: 30,
  },
  lanzacohetes: {
    nombre: 'Lanzacohetes', ranura: 4, icono: 3, hoja: 'armas/lanzacohetes.png', cuadros: 2,
    municion: 'cohetes', costo: 1, cadencia: 0.85,
    velocidad: 11, radioExplosion: 2.5, danio: 110,
  },
  espada: {
    nombre: 'Espada', ranura: 5, icono: 4, hoja: 'armas/espada.png', cuadros: 3,
    municion: null, costo: 0, cadencia: 0.45,
    alcance: 1.4, anguloMedio: grados(60), danio: [40, 55], momentoGolpe: 0.1,
  },
};
```

---

## Paso 3. La clase base `Arma`

### Concepto
Toda arma tiene: cadencia (tiempo mínimo entre disparos), un costo de munición, un
cuadro del HUD que mostrar y una forma de disparar. La base implementa todo menos
`disparar()`.

### Matemática: el temporizador de cadencia
`enfriamiento` es una cuenta regresiva en segundos:

```
cada frame:            enfriamiento ← enfriamiento − dt
puedes disparar si:    enfriamiento ≤ 0
al disparar:           enfriamiento ← cadencia
```

¿Por qué no contar frames? Porque a 144 FPS y a 30 FPS los frames duran distinto.
Restar `dt` (segundos reales) hace que la cadencia sea igual en cualquier PC.

### Dónde va
Crea `src/armas/arma.js`. Para el autoapuntado, **mueve** el método `autoapuntar` que
ya existe en `blaster.js` a esta clase, así todas las armas lo heredan.

### Código (completa los `TODO`)

```js
import * as THREE from 'three/webgpu';

const dir = new THREE.Vector3();

export class Arma {
  constructor(id, def, camara) {
    this.id = id;
    this.def = def;
    this.camara = camara;
    this.enfriamiento = 0;
    this.desdeDisparo = 99; // segundos desde el último disparo (para animar)
  }

  /** ¿Hay munición? Las armas con munición propia (blaster) lo sobrescriben. */
  puedeDisparar(ctx) {
    return ctx.inventario.hay(this.def.municion, this.def.costo);
  }

  consumir(ctx) {
    ctx.inventario.gastar(this.def.municion, this.def.costo);
  }

  actualizar(dt, entrada, ctx) {
    this.enfriamiento -= dt;
    this.desdeDisparo += dt;
    // TODO: si entrada.disparando, enfriamiento <= 0 y puedeDisparar(ctx):
    //       consumir, reiniciar enfriamiento y desdeDisparo, y llamar a this.disparar(ctx)
  }

  /** Cada subclase hace aquí lo suyo. */
  disparar(ctx) {}

  /** Cuadro de la hoja del HUD. Por defecto: 1 (disparo) durante 0.08 s. */
  get cuadro() {
    return this.desdeDisparo < 0.08 ? 1 : 0;
  }

  /** Se llama al guardar el arma (el láser apaga su rayo aquí). */
  alGuardar() {}

  /** Dirección de la mira con autoapuntado vertical (movido desde blaster.js). */
  direccionApuntada(ctx, origen) {
    this.camara.getWorldDirection(dir);
    // TODO: pega aquí la lógica de autoapuntar() del blaster
    return dir.clone();
  }
}
```

<details><summary>Ver solución de actualizar()</summary>

```js
actualizar(dt, entrada, ctx) {
  this.enfriamiento -= dt;
  this.desdeDisparo += dt;
  if (entrada.disparando && this.enfriamiento <= 0 && this.puedeDisparar(ctx)) {
    this.consumir(ctx);
    this.enfriamiento = this.def.cadencia;
    this.desdeDisparo = 0;
    this.disparar(ctx);
  }
}
```
</details>

### Luz del fogonazo compartida
Hoy el blaster crea su propia `PointLight`. Con 5 armas, **no** crees 5 luces: cada luz
nueva obliga a recompilar shaders y cuesta rendimiento. Crea **una** en el inventario y
pásala por `ctx` (`ctx.luzArma`). Cada arma solo cambia su `color` e `intensity`.

---

## Paso 4. El inventario

### Concepto
El inventario sabe: qué armas tienes, cuánta munición de cada tipo, cuál está en la
mano y si estás cambiando de arma (animación de bajar y subir).

### Matemática 1: ciclar con la rueda (aritmética modular)
Las armas que tienes forman una lista circular: después de la última viene la primera.
Eso es el **módulo**:

```
siguiente = (i + dir) mod n
```

Ojo: en JavaScript `%` **no** es el módulo matemático con negativos: `-1 % 5 === -1`.
La fórmula segura es:

```js
const mod = (a, n) => ((a % n) + n) % n;
mod(0 - 1, 5) // → 4  (desde la primera, rueda arriba → la última)
```

### Matemática 2: animación de cambio con *smoothstep*
Si el arma baja a velocidad constante (lineal), se ve robótica. *Smoothstep* arranca
lento, acelera y frena al final:

```
s(t) = 3t² − 2t³        con t de 0 a 1

t:    0     0.25    0.5    0.75    1
s:    0     0.156   0.5    0.844   1
```

¿Por qué esa fórmula? Es el polinomio de grado 3 que cumple `s(0)=0`, `s(1)=1` y
derivada 0 en ambos extremos (velocidad cero al salir y al llegar).

El cambio tiene dos fases de 0.15 s:

```
bajando:   desplazamiento = s(t)          (0 → 1: el arma se va hacia abajo)
            al llegar a 1: cambia el arma actual
subiendo:  desplazamiento = 1 − s(t)      (1 → 0: el arma nueva aparece)
```

El HUD convierte el `desplazamiento` (0..1) a píxeles: `y = desplazamiento × 300`.

### Dónde va
`src/armas/inventario.js`.

### Código

```js
import * as THREE from 'three/webgpu';
import { ARMAS, MUNICION } from './definiciones.js';

const DURACION_CAMBIO = 0.15;
const suave = (t) => t * t * (3 - 2 * t);
const mod = (a, n) => ((a % n) + n) % n;

export class Inventario {
  /** @param armas  objeto { id: instancia de Arma } */
  constructor(armas, camara) {
    this.armas = armas;
    this.orden = Object.keys(ARMAS).sort((a, b) => ARMAS[a].ranura - ARMAS[b].ranura);
    this.tiene = new Set(['blaster']);
    this.municion = { cartuchos: 0, celdas: 0, cohetes: 0 };
    this.actual = 'blaster';
    this.pendiente = null;
    this.fase = 'lista'; // 'lista' | 'bajando' | 'subiendo'
    this.t = 0;

    this.luz = new THREE.PointLight(0x66ccff, 0, 7, 1.5);
    this.luz.position.set(0, -0.1, -0.6);
    camara.add(this.luz);
  }

  get arma() { return this.armas[this.actual]; }

  hay(tipo, cantidad) {
    return tipo === null || this.municion[tipo] >= cantidad;
  }

  gastar(tipo, cantidad) {
    if (tipo) this.municion[tipo] = Math.max(0, this.municion[tipo] - cantidad);
  }

  /** Devuelve true si la recogió (false si ya estaba lleno). */
  agregarMunicion(tipo, cantidad) {
    // TODO: no pasar de MUNICION[tipo].max; devolver si cambió algo
  }

  darArma(id, municionInicial = 0) {
    const nueva = !this.tiene.has(id);
    this.tiene.add(id);
    if (ARMAS[id].municion) this.agregarMunicion(ARMAS[id].municion, municionInicial);
    if (nueva) this.seleccionar(id); // como en Doom: al recoger un arma nueva, la sacas
    return true;
  }

  seleccionar(id) {
    if (!this.tiene.has(id) || id === this.actual || id === this.pendiente) return;
    this.pendiente = id;
    if (this.fase === 'lista') {
      this.fase = 'bajando';
      this.t = 0;
    }
  }

  ciclar(direccion) {
    const disponibles = this.orden.filter((id) => this.tiene.has(id));
    const i = disponibles.indexOf(this.pendiente ?? this.actual);
    // TODO: usa mod() para elegir la siguiente y llama a seleccionar()
  }

  actualizar(dt, entrada, ctx) {
    // 1) selección con teclas 1..5 y rueda
    this.orden.forEach((id, i) => {
      if (entrada.fuePulsada(`Digit${i + 1}`)) this.seleccionar(id);
    });
    if (entrada.rueda) this.ciclar(entrada.rueda);

    // 2) animación de cambio
    if (this.fase === 'bajando') {
      this.t += dt / DURACION_CAMBIO;
      if (this.t >= 1) {
        // TODO: avisar al arma vieja (alGuardar), cambiar actual por pendiente,
        //       limpiar pendiente y pasar a 'subiendo' con t = 0
      }
    } else if (this.fase === 'subiendo') {
      // TODO: avanzar t; al llegar a 1 → 'lista'
    }

    // 3) solo dispara con el arma lista en la mano
    if (this.fase === 'lista') this.arma.actualizar(dt, entrada, ctx);

    this.luz.intensity = Math.max(0, this.luz.intensity - dt * 40);
  }

  /** 0 = arma en su sitio, 1 = totalmente abajo (fuera de pantalla). */
  get desplazamiento() {
    if (this.fase === 'bajando') return suave(Math.min(this.t, 1));
    if (this.fase === 'subiendo') return 1 - suave(Math.min(this.t, 1));
    return 0;
  }

  /** Para pruebas desde la consola: juego.ctx.inventario.darTodo() */
  darTodo() {
    for (const id of this.orden) this.tiene.add(id);
    for (const tipo in this.municion) this.municion[tipo] = MUNICION[tipo].max;
  }
}
```

<details><summary>Ver solución de los TODO</summary>

```js
agregarMunicion(tipo, cantidad) {
  const antes = this.municion[tipo];
  this.municion[tipo] = Math.min(MUNICION[tipo].max, antes + cantidad);
  return this.municion[tipo] !== antes;
}

ciclar(direccion) {
  const disponibles = this.orden.filter((id) => this.tiene.has(id));
  const i = disponibles.indexOf(this.pendiente ?? this.actual);
  this.seleccionar(disponibles[mod(i + direccion, disponibles.length)]);
}

// dentro de actualizar(), fase 'bajando':
if (this.t >= 1) {
  this.arma.alGuardar();
  this.actual = this.pendiente;
  this.pendiente = null;
  this.fase = 'subiendo';
  this.t = 0;
}

// fase 'subiendo':
this.t += dt / DURACION_CAMBIO;
if (this.t >= 1) {
  this.t = 0;
  // ¿pidieron otra arma mientras esta subía? entonces vuelve a bajar
  this.fase = this.pendiente ? 'bajando' : 'lista';
}
```

</details>

---

## Paso 5. Adaptar el blaster, el HUD y main.js

Al terminar este paso el juego debe funcionar **igual que antes** (solo con el blaster),
pero ya con la arquitectura nueva. Es el paso más importante: no sigas hasta que funcione.

### 5.1 `blaster.js` hereda de `Arma`
El blaster tiene munición propia (energía que se recarga), así que **sobrescribe**
`puedeDisparar` y `consumir`:

```js
import { Arma } from './arma.js';

export class Blaster extends Arma {
  constructor(id, def, camara) {
    super(id, def, camara);
    this.energia = 100;
  }

  puedeDisparar() { return this.energia >= 5; }
  consumir() { this.energia -= 5; }

  actualizar(dt, entrada, ctx) {
    super.actualizar(dt, entrada, ctx); // cadencia y disparo: los hace la base
    // TODO: recarga de energía (lo que ya tenías, usando this.desdeDisparo)
  }

  disparar(ctx) {
    const origen = this.camara.position.clone();
    origen.y -= 0.08;
    const dir = this.direccionApuntada(ctx, origen);
    // ... lo mismo que ya tenías: ctx.proyectiles.disparar(...), sonido, ruido
    ctx.luzArma.color.set(0x66ccff);
    ctx.luzArma.intensity = 4;
  }
}
```

`super.actualizar(...)` llama al método de la clase padre. Así reutilizas la cadencia
y solo añades la recarga.

### 5.2 HUD: hojas de N cuadros
Hoy el HUD asume 2 cuadros (`'100% 0'`). Con 3 cuadros eso falla. La matemática de
`background-position` en porcentajes es curiosa:

> Con `background-position: p%`, el punto que está al `p%` de la imagen se alinea con
> el punto al `p%` del contenedor.

Si la hoja mide `N` veces el ancho del contenedor `w`, el desplazamiento es:

```
desplazamiento = p × (w − N·w) = −p·(N − 1)·w
```

Para ver el cuadro `i` necesitamos desplazar `−i·w`, así que:

```
p·(N − 1) = i    →    p = i / (N − 1)
```

Ejemplo con la escopeta (`N = 3`): cuadro 0 → `0%`, cuadro 1 → `50%`, cuadro 2 → `100%`.

En `hud.js` añade:

```js
/** Cambia la hoja del arma en pantalla. */
cambiarArma(url, cuadros) {
  this.cuadrosArma = cuadros;
  this.el.arma.style.backgroundImage = `url('${url}')`;
  this.el.arma.style.backgroundSize = `${cuadros * 100}% 100%`;
  this.ultimo.arma = null; // fuerza a redibujar
}
```

Y donde hoy pones `backgroundPosition`:

```js
const p = this.cuadrosArma > 1 ? (arma.cuadro / (this.cuadrosArma - 1)) * 100 : 0;
this.el.arma.style.backgroundPosition = `${p}% 0`;
```

Para la munición, cambia el texto "ENERGÍA" por el nombre del arma y muestra un número
para las que tienen munición (`ctx.inventario.municion[def.municion]`), o la barra
para el blaster.

**Barra de ranuras (reto de HUD):** 5 casillas con el icono de cada arma. Cada icono es
un `div` con `background-image: objetos.png`, `background-size: 800% 100%` (8 iconos) y
`background-position: (icono / 7 × 100)% 0`: es la misma fórmula, con `N = 8`. Marca
la actual con un borde y baja la opacidad de las que no tienes.

### 5.3 `main.js`
Sustituye la creación del blaster por:

```js
import { ARMAS } from './armas/definiciones.js';
import { Inventario } from './armas/inventario.js';
import { Blaster } from './armas/blaster.js';
// (después importarás las demás)

const CLASES = { blaster: Blaster /*, escopeta: Escopeta, ... */ };
const armas = {};
for (const [id, def] of Object.entries(ARMAS)) {
  if (CLASES[id]) armas[id] = new CLASES[id](id, def, camara);
}
const inventario = new Inventario(armas, camara);
```

Añade `inventario` y `luzArma: inventario.luz` al objeto `ctx`. En el bucle, cambia
`blaster.actualizar(...)` por `inventario.actualizar(dt, entrada, ctx)`.

Para el HUD: cuando `inventario.actual` cambie, llama a
`hud.cambiarArma(asset(ARMAS[id].hoja), ARMAS[id].cuadros)`. Para el balanceo, súmale
el cambio de arma a `bobY`: `+ inventario.desplazamiento * 300`.

**Cuidado:** el orden de `Object.keys(ARMAS)` sí importa, porque las teclas 1 a 5 usan
`orden`, que ya se ordena por `ranura`. Mientras no existan todas las clases, el
inventario solo puede tener las que creaste: no uses `darTodo()` todavía.

### Cómo probar
El juego debe verse y jugarse igual que antes. Si dispara, recarga y el arma se
balancea, puedes seguir.

---

## Paso 6. Escopeta: impacto instantáneo (*hitscan*)

### Concepto
Los perdigones son tan rápidos que no los simulamos como proyectiles: lanzamos un
**rayo** y vemos qué toca primero, si una pared o un enemigo. Es lo que hacía Doom con
la pistola y la escopeta.

Un rayo es una semirrecta:

```
P(t) = O + t·D        O = origen, D = dirección (unitaria), t ≥ 0 = distancia
```

Como `D` mide 1, **`t` es exactamente la distancia recorrida**. Calcularemos el `t` de
la pared más cercana y el de cada enemigo; gana el menor.

### Matemática 1: recorrer la cuadrícula (algoritmo DDA)
Podríamos avanzar el rayo de 0.1 en 0.1 (como `lineaDeVision`), pero es lento y puede
saltarse esquinas. El algoritmo **DDA** (Amanatides & Woo, 1987) visita *exactamente*
las celdas que el rayo cruza, una por una.

**Detalle de tu mapa:** la celda `(x, z)` está *centrada* en `(x, z)`, así que ocupa de
`x − 0.5` a `x + 0.5`. El DDA es más simple si cada celda va de `i` a `i + 1`, así que
primero desplazamos: `u = x + 0.5`, `v = z + 0.5`. Ahora la celda es `floor(u)`.

Ideas clave:

- `deltaX = 1 / |Dx|`: cuánto `t` cuesta cruzar **una celda entera** en X.
  Si el rayo va casi horizontal en X (`Dx` grande), cruza celdas en X muy rápido.
- `maxX`: el `t` en el que el rayo toca el **próximo borde vertical**.
- En cada paso avanzas por el eje cuyo borde está **más cerca** (el menor de `maxX`, `maxZ`).

```
     borde X       borde X
        │             │
  ──────┼─────────────┼────── borde Z
        │      ╱      │
        │    ╱        │        el rayo cruza primero el borde
        │  ╱          │        que tenga menor t
        │╱ O          │
  ──────┼─────────────┼──────
```

**Ejemplo con números.** Estás en el hangar en `O = (2.3, 5.2)` mirando con
`D = (0.8, 0.6)` (unitario: 0.8² + 0.6² = 1).

```
u = 2.8   v = 5.7     →  celda inicial (2, 5)
deltaX = 1/0.8 = 1.25     deltaZ = 1/0.6 = 1.667
maxX = (3 − 2.8)/0.8 = 0.25    (borde x=3 en u)
maxZ = (6 − 5.7)/0.6 = 0.50    (borde z=6 en v)

paso 1: maxX 0.25 < 0.50 → x = 3, t = 0.25, maxX = 1.50   → celda (3, 5)
paso 2: maxZ 0.50 < 1.50 → z = 6, t = 0.50, maxZ = 2.167  → celda (3, 6)
paso 3: maxX 1.50 < 2.17 → x = 4, t = 1.50, maxX = 2.75   → celda (4, 6)
...hasta encontrar una celda sólida: ese t es la distancia a la pared.
```

### Dónde va
`src/armas/rayo.js`: funciones puras, sin clases. La escopeta y el láser las comparten.

### Código del DDA

```js
import { CONFIG } from '../config.js';

/** Distancia t a la primera pared en dirección `dir` (unitaria), o Infinity. */
export function distanciaAPared(nivel, origen, dir, maxDist = 60) {
  const u = origen.x + 0.5, v = origen.z + 0.5;
  let cx = Math.floor(u), cz = Math.floor(v);
  const pasoX = Math.sign(dir.x), pasoZ = Math.sign(dir.z);
  const deltaX = Math.abs(1 / dir.x), deltaZ = Math.abs(1 / dir.z);
  // Si dir.x = 0 nunca cruzas un borde en X (ojo: 0 × Infinity = NaN en JS)
  let maxX = dir.x === 0 ? Infinity : (dir.x > 0 ? cx + 1 - u : u - cx) * deltaX;
  let maxZ = dir.z === 0 ? Infinity : (dir.z > 0 ? cz + 1 - v : v - cz) * deltaZ;

  let t = 0;
  while (t <= maxDist) {
    if (maxX < maxZ) {
      t = maxX; maxX += deltaX; cx += pasoX;
    } else {
      t = maxZ; maxZ += deltaZ; cz += pasoZ;
    }
    if (nivel.esSolido(cx, cz)) return t; // fuera del mapa también cuenta como sólido
  }
  return Infinity;
}
```

**¿Y el rayo es 3D?** Sí: `dir` tiene componente `y` (miras arriba o abajo). Pero las
paredes son columnas verticales, así que basta con recorrer la cuadrícula con `dir.x`
y `dir.z`. Como `dir` es unitario en 3D, el `t` que sale **ya es la distancia 3D**.

### Matemática 2: piso y techo
Son planos horizontales. Despeja `t` de `O.y + t·D.y = altura`:

```
t = (altura − O.y) / D.y
```

- Piso (y = 0): solo si `D.y < 0` (miras hacia abajo).
- Techo (y = `CONFIG.alturaPared`): solo si `D.y > 0`.

Ejemplo: ojos a 0.6, miras 10° abajo (`D.y = −sin 10° = −0.174`) → `t = (0 − 0.6)/(−0.174) = 3.45`.
El perdigón pega en el piso a 3.45 m.

### Matemática 3: rayo contra enemigo (cilindro)
Los enemigos son cilindros verticales: un círculo de radio `r` en el plano XZ, entre dos
alturas. Primero el círculo: buscamos `t` tal que el punto del rayo esté a distancia `r`
del centro `C`:

```
|O + t·D − C|² = r²             (solo componentes x, z)

llamando m = O − C:
(D·D)·t² + 2(D·m)·t + (m·m − r²) = 0       ← ecuación cuadrática  a·t² + b·t + c = 0

a = Dx² + Dz²
b = 2(Dx·mx + Dz·mz)
c = mx² + mz² − r²

discriminante = b² − 4ac
  < 0  → el rayo no toca el círculo
  ≥ 0  → t = (−b − √disc) / (2a)    (el "−" da el PRIMER punto de entrada)
```

Luego la altura: en ese `t`, `y = O.y + t·D.y` tiene que estar dentro de la franja
`[pos.y + golpe[0], pos.y + golpe[1]]` del enemigo (ya existe en `tiposEnemigo.js`).

**Ejemplo:** `O = (0, 0)`, `D = (1, 0)`, enemigo en `C = (5, 0.2)` con `r = 0.35`.

```
m = (−5, −0.2)
a = 1    b = 2(−5) = −10    c = 25 + 0.04 − 0.1225 = 24.9175
disc = 100 − 4(24.9175) = 0.33      √disc = 0.574
t = (10 − 0.574) / 2 = 4.71   → le pega a 4.71 m (antes del centro a 5 m ✓)
```

**Ejercicio:** escribe `distanciaAEnemigo(origen, dir, enemigo)` en `rayo.js`.

<details><summary>Ver solución</summary>

```js
export function distanciaAEnemigo(origen, dir, e) {
  const mx = origen.x - e.pos.x, mz = origen.z - e.pos.z;
  const a = dir.x * dir.x + dir.z * dir.z;
  if (a < 1e-8) return Infinity; // disparo totalmente vertical
  const b = 2 * (dir.x * mx + dir.z * mz);
  const c = mx * mx + mz * mz - e.tipo.radio * e.tipo.radio;
  const disc = b * b - 4 * a * c;
  if (disc < 0) return Infinity;
  const t = (-b - Math.sqrt(disc)) / (2 * a);
  if (t < 0) return Infinity; // está detrás
  const y = origen.y + t * dir.y;
  const [g0, g1] = e.tipo.golpe;
  return y >= e.pos.y + g0 && y <= e.pos.y + g1 ? t : Infinity;
}
```
</details>

Y la función que lo junta todo:

```js
/** Lanza un rayo: devuelve { t, punto, enemigo } con lo primero que toca. */
export function lanzarRayo(ctx, origen, dir, maxDist) {
  let t = Math.min(maxDist, distanciaAPared(ctx.nivel, origen, dir, maxDist));
  if (dir.y < 0) t = Math.min(t, (0 - origen.y) / dir.y);
  if (dir.y > 0) t = Math.min(t, (CONFIG.alturaPared - origen.y) / dir.y);

  let enemigo = null;
  for (const e of ctx.enemigos) {
    if (!e.vivo) continue;
    const te = distanciaAEnemigo(origen, dir, e);
    if (te < t) { t = te; enemigo = e; }
  }
  const punto = origen.clone().addScaledVector(dir, t);
  return { t, punto, enemigo };
}
```

(El piso usa y = 0 e ignora escaleras y puentes: es una simplificación aceptable.
**Reto:** usa `nivel.altura()` en el punto final para corregirlo.)

### Matemática 4: la dispersión de los perdigones
Cada perdigón sale con un pequeño desvío aleatorio dentro de un **cono**. Para desviar
la dirección usamos los ejes de la cámara: `adelante`, `derecha` y `arriba`.

```
dir = normalizar( adelante + derecha·tan(α) + arriba·tan(β) )
```

donde `α`, `β` son ángulos pequeños. Para elegirlos, toma un punto al azar dentro de un
**disco** de radio `R` (= `apertura`):

```
ρ = R · √(aleatorio)        φ = 2π · aleatorio
α = ρ·cos φ                 β = ρ·sin φ
```

**¿Por qué la raíz cuadrada?** El área de un círculo crece con el radio al cuadrado. Si
usaras `ρ = R·aleatorio`, la mitad de los perdigones caería en el círculo de radio R/2,
que es solo el 25 % del área: se amontonarían en el centro. Con `√`:

```
P(ρ ≤ R/2) = P(√u ≤ 1/2) = P(u ≤ 1/4) = 25 %   ✓ igual a la fracción de área
```

Los ejes de la cámara se obtienen girando los ejes base con su cuaternión:

```js
const derecha = new THREE.Vector3(1, 0, 0).applyQuaternion(camara.quaternion);
const arriba = new THREE.Vector3(0, 1, 0).applyQuaternion(camara.quaternion);
```

### Dónde va
`src/armas/escopeta.js`.

### Código (completa los `TODO`)

```js
import * as THREE from 'three/webgpu';
import { Arma } from './arma.js';
import { lanzarRayo } from './rayo.js';

export class Escopeta extends Arma {
  disparar(ctx) {
    const d = this.def;
    const origen = this.camara.position.clone();
    const adelante = this.direccionApuntada(ctx, origen);
    const derecha = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camara.quaternion);
    const arriba = new THREE.Vector3(0, 1, 0).applyQuaternion(this.camara.quaternion);

    for (let i = 0; i < d.perdigones; i++) {
      // TODO: ρ y φ aleatorios, α y β, y la dirección desviada `dir`
      const impacto = lanzarRayo(ctx, origen, dir, d.alcance);
      if (impacto.enemigo) {
        // TODO: daño aleatorio entre d.danio[0] y d.danio[1]
      }
      // TODO: efecto de chispa en impacto.punto (ver nota abajo)
    }
    ctx.hacerRuido(origen, 18);
    ctx.luzArma.color.set(0xffa040);
    ctx.luzArma.intensity = 6;
    // sonido: añade sfx.escopeta() en audio.js (ruido grave + tono corto)
  }

  /** 3 cuadros: disparo (0–0.08 s), recarga (0.25–0.6 s), reposo. */
  get cuadro() {
    if (this.desdeDisparo < 0.08) return 1;
    if (this.desdeDisparo > 0.25 && this.desdeDisparo < 0.6) return 2;
    return 0;
  }
}
```

**Chispas:** en `Proyectiles` ya existe un destello de impacto. Sepáralo en un método
público `destello(pos, material)` y crea un material con la textura `chispa.png`;
así lo reutilizas aquí.

**Nota:** al morir, un enemigo llama a `herir()` con varios perdigones del mismo
disparo; eso ya funciona porque `herir` ignora a los muertos.

### Cómo probar
En la consola: `juego.ctx.inventario.darTodo()`, pulsa 2 y dispara a un bruto de cerca
(deberían entrarle casi todos los perdigones) y luego de lejos (se dispersan).

---

## Paso 7. Espada: el cono del producto punto

### Concepto
La espada no lanza nada: al golpear, revisa qué enemigos están **cerca** y **delante**
de ti, dentro de un cono.

### Matemática: el producto punto
Para dos vectores, `a · b = |a| |b| cos θ`, donde θ es el ángulo entre ellos. Si `f` es
tu dirección horizontal (unitaria) y `v` va de ti al enemigo:

```
cos θ = (f · v) / |v|
```

El enemigo está dentro del cono si `θ ≤ anguloMedio`, es decir, si
`cos θ ≥ cos(anguloMedio)`. Comparar cosenos evita calcular `acos`, que es más lento.

**Ejemplo:** miras al norte, `f = (0, −1)`; el enemigo está en `v = (1, −1.2)`.

```
|v| = √(1 + 1.44) = 1.562
f · v = 0·1 + (−1)(−1.2) = 1.2
cos θ = 1.2 / 1.562 = 0.768   →  θ ≈ 39.8°
cos(60°) = 0.5   →   0.768 ≥ 0.5  ✓ está dentro del cono
distancia 1.562 ≤ alcance 1.4 + radio 0.35 = 1.75  ✓ lo alcanza
```

```
            ╲   60°  ╱
             ╲   │  ╱     el cono: 120° en total
              ╲  │ ╱      (60° a cada lado de la mira)
               ╲ │╱
                 ●  tú
```

### Matemática: el momento del golpe
Un espadazo no daña al instante: hay un momento en la animación en que la hoja "llega".
Usa `momentoGolpe` (0.1 s) y aplica el daño una sola vez cuando `desdeDisparo` cruce ese
valor. Para que pase una sola vez, guarda una bandera `yaGolpeo`.

### Dónde va
`src/armas/espada.js`.

### Código

```js
import * as THREE from 'three/webgpu';
import { Arma } from './arma.js';

const adelante = new THREE.Vector3();

export class Espada extends Arma {
  disparar() {
    this.yaGolpeo = false; // el daño se aplica en actualizar(), en el momento del golpe
  }

  actualizar(dt, entrada, ctx) {
    super.actualizar(dt, entrada, ctx);
    if (!this.yaGolpeo && this.desdeDisparo >= this.def.momentoGolpe) {
      this.yaGolpeo = true;
      this.golpear(ctx);
    }
  }

  golpear(ctx) {
    const d = this.def;
    this.camara.getWorldDirection(adelante);
    adelante.y = 0;
    adelante.normalize();
    const cosLimite = Math.cos(d.anguloMedio);
    const yo = this.camara.position;

    for (const e of ctx.enemigos) {
      if (!e.vivo) continue;
      // TODO: v = (e.pos − yo) en x,z; distancia |v|
      // TODO: si |v| ≤ alcance + radio  Y  (adelante·v)/|v| ≥ cosLimite  → herir
      // (bonus: compara alturas, que no golpees a un dron que vuela muy alto)
    }
  }

  /** 3 cuadros: golpe A (0–0.1 s), golpe B (0.1–0.22 s), reposo. */
  get cuadro() {
    // TODO
  }
}
```

Inicializa `this.yaGolpeo = true` en el constructor (o con un campo de clase), para
que no golpee al sacar la espada.

**Detalle:** la cadencia (0.45 s) es mayor que la animación (0.22 s); el tiempo que
sobra es la "recuperación" entre espadazos.

---

## Paso 8. Rayo láser: daño continuo y una cinta que mira a la cámara

### Concepto
Mientras mantienes el click, el láser lanza un rayo **cada frame** (reutiliza
`lanzarRayo`), daña lo que toca y dibuja una cinta brillante del arma al impacto.

### Matemática 1: daño y consumo por segundo
Si haces 60 de daño por segundo, cada frame haces `60 × dt`:

```
a 60 FPS:  dt = 0.0167  → 1.0 de daño por frame  → 60 por segundo
a 30 FPS:  dt = 0.0333  → 2.0 de daño por frame  → 60 por segundo  ✓ igual
```

Es la misma idea que la cadencia: multiplicar por `dt` vuelve el efecto independiente
de los FPS. El consumo de celdas funciona igual (`consumoPorSegundo × dt`), así que la
munición queda **con decimales**; muéstrala en el HUD con `Math.ceil`.

Un centinela (30 de vida) muere en 30/60 = 0.5 s de rayo continuo.

### Matemática 2: colocar la cinta entre dos puntos
La cinta es un `PlaneGeometry(ancho, 1)`: mide 1 a lo largo de su eje Y local. Para
llevarla de `A` (la boca del arma) a `B` (el impacto):

```
d = B − A          L = |d|          eje = d / L     (dirección unitaria)
posición = A + d/2                  (el punto medio, porque el plano está centrado)
escala.y = L                        (estirar de 1 a L)
```

**Rotación: "cilindro billboard".** Queremos que el eje Y del plano siga el rayo y que
su cara mire a la cámara todo lo posible (si no, de canto, la cinta desaparece). Con el
**producto cruz** armamos una base de 3 ejes perpendiculares:

```
y' = eje                                  (a lo largo del rayo)
x' = normalizar( eje × (cámara − medio) ) (perpendicular al rayo y a la vista)
z' = x' × y'                              (la normal: apunta hacia la cámara)
```

El producto cruz `a × b` da un vector perpendicular a ambos. Por eso `x'` queda "de
lado" respecto a lo que ves, que es justo el ancho de la cinta.

En Three.js: `matriz.makeBasis(x', y', z')` y luego `mesh.quaternion.setFromRotationMatrix(matriz)`.

**La boca del arma en el mundo:** es un punto fijo respecto a la cámara (un poco abajo y
adelante). `localToWorld` convierte de coordenadas de la cámara a coordenadas del mundo:

```js
const boca = this.camara.localToWorld(new THREE.Vector3(0, -0.12, -0.35));
```

### Dónde va
`src/armas/laser.js`. Necesita la textura `rayo_laser.png`: cárgala en `assets.js` con
`repetir: true` y pásala al constructor (o por `ctx.assets`).

### Código (esqueleto)

```js
import * as THREE from 'three/webgpu';
import { Arma } from './arma.js';
import { lanzarRayo } from './rayo.js';

const BOCA = new THREE.Vector3(0, -0.12, -0.35);
const matriz = new THREE.Matrix4();

export class Laser extends Arma {
  constructor(id, def, camara, texturaRayo) {
    super(id, def, camara);
    this.activo = false;
    this.cinta = new THREE.Mesh(
      new THREE.PlaneGeometry(0.08, 1),
      new THREE.MeshBasicMaterial({
        map: texturaRayo, transparent: true, depthWrite: false,
        blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
      }),
    );
    this.cinta.visible = false;
    // agrégala a la escena una vez (por ejemplo en main.js: escena.add(laser.cinta))
  }

  // El láser no usa la cadencia de la base: sobrescribe actualizar completo
  actualizar(dt, entrada, ctx) {
    const d = this.def;
    this.activo = entrada.disparando && ctx.inventario.hay(d.municion, d.consumoPorSegundo * dt);
    this.cinta.visible = this.activo;
    if (!this.activo) return;

    ctx.inventario.gastar(d.municion, d.consumoPorSegundo * dt);
    const origen = this.camara.position.clone();
    const dir = this.direccionApuntada(ctx, origen);
    const impacto = lanzarRayo(ctx, origen, dir, d.alcance);
    if (impacto.enemigo) impacto.enemigo.herir(d.danioPorSegundo * dt, ctx);

    this.colocarCinta(this.camara.localToWorld(BOCA.clone()), impacto.punto);
    ctx.luzArma.color.set(0xff3c8c);
    ctx.luzArma.intensity = 2.5;
  }

  colocarCinta(A, B) {
    // TODO: d, L, eje; posición en el punto medio; scale.y = L
    // TODO: x' = eje × (cámara − medio) normalizado; z' = x' × eje
    // TODO: matriz.makeBasis(x', eje, z'); quaternion.setFromRotationMatrix(matriz)
  }

  alGuardar() {
    this.activo = false;
    this.cinta.visible = false;
  }

  get cuadro() { return this.activo ? 1 : 0; }
}
```

**Ojo con `herir()`:** hoy cada llamada pone `destello = 0.1` y puede activar el estado
de dolor. Con el láser se llama 60 veces por segundo y el enemigo quedaría aturdido
siempre. Solución: que `herir(danio, ctx, { continuo: true })` no tire el dado de dolor
(o lo haga con `probDolor × dt`).

<details><summary>Ver solución de colocarCinta()</summary>

```js
colocarCinta(A, B) {
  const d = B.clone().sub(A);
  const L = d.length();
  const eje = d.divideScalar(L);
  const medio = A.clone().addScaledVector(eje, L / 2);
  this.cinta.position.copy(medio);
  this.cinta.scale.set(1, L, 1);

  const haciaCamara = this.camara.position.clone().sub(medio);
  const x = new THREE.Vector3().crossVectors(eje, haciaCamara).normalize();
  const z = new THREE.Vector3().crossVectors(x, eje);
  matriz.makeBasis(x, eje, z);
  this.cinta.quaternion.setFromRotationMatrix(matriz);
}
```
</details>

---

## Paso 9. Lanzacohetes: daño por área

### Concepto
El cohete es un proyectil como el del blaster, pero más lento y, al chocar, **explota**:
daña a todo lo que esté dentro de un radio, más cuanto más cerca.

### Matemática: caída lineal del daño

```
          ⎧ D · (1 − d/R)    si d < R
daño(d) = ⎨
          ⎩ 0                si d ≥ R

D = 110 (daño máximo),  R = 2.5 (radio)

d = 0.0  →  110      (impacto directo)
d = 1.0  →  66
d = 2.0  →  22
d = 2.5  →  0
```

```
daño
110 ┤●
    │  ●
 66 ┤     ●
    │        ●
 22 ┤           ●
  0 ┼──────────────●──── d
    0    1    2   2.5
```

**Variante cuadrática:** `D·(1 − d/R)²` cae más rápido, así que hace falta acertar más
cerca. Prueba las dos y elige la que se sienta mejor.

Mide `d` en **3D** desde el centro de la explosión hasta el centro del cuerpo del
enemigo (`e.centroY`). Y comprueba `nivel.lineaDeVision`, para que la explosión no
atraviese paredes.

**Autodaño:** como en Doom, tú también recibes daño si estás cerca, a la mitad
(`× 0.5`). Así disparar un cohete a la pared de al lado tiene consecuencias.

**Reto (empuje):** aplica a cada enemigo un impulso en la dirección
`(e.pos − centro) / d` con fuerza `F·(1 − d/R)`. Necesitarás añadirles una velocidad que
se vaya frenando (`vel *= 0.9` cada frame) y moverlos con `nivel.mover`.

### Dónde va
- `src/entidades/explosiones.js`: daño por área + animación (5 cuadros de `explosion.png`).
- `src/entidades/proyectiles.js`: `disparar()` acepta una opción `explosion: { radio, danio }`
  y un `material` propio (la textura `cohete.png`). En `terminar()`, si el proyectil tiene
  `explosion`, llama a `ctx.explosiones.crear(posicion, p.explosion, ctx)`.
- `src/armas/lanzacohetes.js`: `disparar()` llama a `ctx.proyectiles.disparar({...})` con
  `explosion`.

**Cuidado:** hoy un proyectil del jugador que toca a un enemigo llama a `herir()` con su
daño. Para el cohete, en `actualizar()` de `proyectiles.js`, si `p.explosion` existe no
llames a `herir()`: solo termina el proyectil y deja que todo el daño lo haga la explosión.

### Código de la explosión (esqueleto)

```js
import * as THREE from 'three/webgpu';
import { Billboard } from './sprite.js';

const DURACION = 0.4; // segundos para recorrer los 5 cuadros

export class Explosiones {
  constructor(escena, textura) {
    this.escena = escena;
    this.activas = [];
    // un solo material para todas: el cuadro de cada una vive en SU geometría (UV)
    this.material = new THREE.MeshBasicMaterial({ map: textura, transparent: true, depthWrite: false });
  }

  crear(centro, { radio, danio }, ctx) {
    // 1) daño a enemigos
    for (const e of ctx.enemigos) {
      if (!e.vivo) continue;
      const d = Math.hypot(e.pos.x - centro.x, e.centroY - centro.y, e.pos.z - centro.z);
      // TODO: si d < radio y hay línea de visión → e.herir(danio * (1 - d / radio), ctx)
    }
    // 2) autodaño (mide desde el pecho del jugador: pies + 0.45)
    // TODO

    // 3) animación
    const sprite = new Billboard(null, {
      cuadros: 5, ancho: radio, alto: radio, centrado: true, material: this.material,
    });
    sprite.mesh.position.copy(centro);
    this.escena.add(sprite.mesh);
    this.activas.push({ sprite, edad: 0 });

    ctx.hacerRuido(centro, 20);
    // sonido: sfx.explosion() → ruido largo con filtro que baja de 2000 a 60 Hz
  }

  actualizar(dt, camara) {
    this.activas = this.activas.filter((x) => {
      x.edad += dt;
      const cuadro = Math.floor((x.edad / DURACION) * 5);
      if (cuadro >= 5) {
        x.sprite.destruir(); // libera su geometría; el material es compartido
        return false;
      }
      x.sprite.cuadro(cuadro);
      x.sprite.mesh.quaternion.copy(camara.quaternion);
      return true;
    });
  }
}
```

**Por qué basta un material:** cada explosión va en un cuadro distinto, pero el cuadro
se elige cambiando las UV de **su propia geometría** (`Billboard.cuadro()`), no la
textura. Por eso todas pueden compartir un material.

---

## Paso 10. Objetos para recoger en el mapa

### Concepto
Armas y munición repartidas por la estación. Al pasar encima se recogen.

### Matemática
- **Recoger:** distancia horizontal menor que la suma de radios. Puedes comparar
  distancias **al cuadrado** para ahorrarte la raíz:
  `dx² + dz² < (r₁ + r₂)²` equivale a `√(dx² + dz²) < r₁ + r₂`, porque ambos lados son
  positivos.
- **Flotar:** `y = base + 0.06 · sin(2π · f · t)` con `f ≈ 0.8` Hz. Suma una fase
  distinta por objeto (`sin(... + fase)`) para que no suban y bajen todos a la vez.

### Dónde va
- `src/mundo/nivel.js`: hoy el constructor lanza un error con letras desconocidas. Añade
  una tabla y guarda los objetos en `this.objetos`:

  ```js
  const OBJETOS = {
    E: 'escopeta', L: 'laser', R: 'lanzacohetes', X: 'espada',
    c: 'cartuchos', p: 'celdas', k: 'cohetes',
  };
  ```

- `src/entidades/objetos.js`: clase `Objetos` que crea un `Billboard` por objeto
  (`objetos.png`, 8 cuadros, tamaño 0.5) usando el `icono` de `ARMAS` o `MUNICION`, y
  revisa cada frame si el jugador está encima:
  - arma → `inventario.darArma(id, municionInicial)`
  - munición → `inventario.agregarMunicion(tipo, cantidad)`; si devuelve `false`
    (estás lleno), **no** lo quites del mapa.

### Dónde ponerlos en el mapa
Ya revisé que estas casillas son piso (`.`) en `estacion.js`:

| Letra | Objeto | Casilla (x, z) | Zona |
|---|---|---|---|
| `E` | Escopeta | (5, 9) | Hangar |
| `X` | Espada | (2, 28) | Camarotes |
| `L` | Láser | (44, 2) | Puente de mando |
| `R` | Lanzacohetes | (46, 29) | Almacén |
| `c` | Cartuchos | (13, 5) y (30, 20) | Pasillo y sala central |
| `p` | Celdas | (35, 2) y (24, 29) | Mando y observación |
| `k` | Cohetes | (39, 15) y (12, 26) | Almacén y observación |

Para cambiar un carácter de una fila (las filas son strings), cuenta la columna desde 0.
Por ejemplo, la fila 9 queda:
`'#....E.....######........PPP...##...........d..#'`

---

## Paso 11. Lista de verificación final

- [ ] `1`–`5` y la rueda cambian de arma con animación; sin parpadeos.
- [ ] No puedes seleccionar un arma que no tienes.
- [ ] La escopeta mata a un centinela de un tiro a corta distancia.
- [ ] El láser hace el mismo daño por segundo con FPS altos y bajos
      (prueba en DevTools → Rendering → limitar FPS).
- [ ] La explosión no daña a través de paredes, y te daña si disparas a tus pies.
- [ ] La espada no golpea a enemigos que están detrás de ti.
- [ ] Recoger munición estando lleno no hace desaparecer la caja.
- [ ] `npm run build` termina sin errores.

### Retos para después
1. **Cambio automático:** si el arma se queda sin munición, cambia sola a la siguiente con munición.
2. **Retroceso de cámara:** inclina la cámara hacia arriba un poco al disparar la escopeta y que vuelva con *smoothstep*.
3. **La espada bloquea plasma:** durante el golpe, destruye los proyectiles enemigos que estén dentro del cono.
4. **Cohete con estela:** deja un rastro de humo con pequeños sprites que se desvanecen.
