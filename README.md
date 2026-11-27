# Tetris

Implementación del clásico **Tetris** en JavaScript vanilla, usando HTML5 Canvas y CSS. Sin dependencias externas, sin frameworks, sin proceso de build: solo abrir y jugar.

![Tech](https://img.shields.io/badge/HTML5-Canvas-orange)
![Tech](https://img.shields.io/badge/CSS3-blueviolet)
![Tech](https://img.shields.io/badge/JavaScript-Vanilla-yellow)

---

## Tabla de contenidos

- [Tetris](#tetris)
  - [Tabla de contenidos](#tabla-de-contenidos)
  - [Qué hace el proyecto](#qué-hace-el-proyecto)
  - [Cómo ejecutar el juego](#cómo-ejecutar-el-juego)
    - [Opción 1: abrir el archivo directamente](#opción-1-abrir-el-archivo-directamente)
    - [Opción 2: servidor local (recomendado)](#opción-2-servidor-local-recomendado)
  - [Controles](#controles)
  - [Cómo funciona](#cómo-funciona)
    - [1. `index.html`](#1-indexhtml)
    - [2. `style.css`](#2-stylecss)
    - [3. `skins.js`](#3-skinsjs)
    - [4. `game.js`](#4-gamejs)
    - [5. `records.js` y `records.css`](#5-recordsjs-y-recordscss)
    - [6. `powerups.js`](#6-powerupsjs)
    - [Flujo del juego](#flujo-del-juego)
  - [Tecnologías](#tecnologías)
  - [Estructura del proyecto](#estructura-del-proyecto)
  - [Personalización](#personalización)
  - [Licencia](#licencia)

---

## Qué hace el proyecto

Es una versión jugable del Tetris clásico con todas las mecánicas que esperarías:

- Tablero de **10 × 20** celdas.
- Las **7 piezas estándar** (I, O, T, S, Z, J, L) con colores diferenciados.
- **Piezas no estándar** que aparecen de vez en cuando:
  - Pentominós **`+`**, **`U`** e **`Y`** (8 % de probabilidad en total).
  - **3×3 hueca** como reto (3 % de probabilidad).
  - **1×1** (_single_) como recompensa: tras un Tetris (4 líneas a la vez) la siguiente pieza que se genera es una 1×1. Aparece primero en la vista previa, así que nunca sustituye por sorpresa a la pieza que ya se veía.
- **Rotación** con _wall kicks_ básicos (pequeños desplazamientos para que la pieza pueda rotar pegada a la pared).
- **Soft drop** (bajada acelerada) y **hard drop** (caída instantánea).
- **Pieza fantasma** (_ghost piece_): muestra dónde aterrizará la pieza actual.
- **Vista previa** de la siguiente pieza.
- **Sistema de puntuación** clásico de Tetris (100 / 300 / 500 / 800 multiplicado por nivel).
- **Niveles** que aumentan cada 10 líneas y aceleran la caída.
- **Menú de pausa** (`P` / `Esc`) con _Reanudar_, _Reiniciar_, _Ver controles_ y selector de **nivel inicial** (1–10, guardado en `localStorage` con la clave `tetris.startLevel`). Se maneja con teclado o ratón y bloquea las teclas del juego mientras está abierto.
- **Game Over** con opción de reinicio.
- **Pantalla de inicio** con botón _Jugar_ (o `Enter`): el juego ya no arranca solo al cargar la página.
- **Tabla de records local** (top 5) guardada en `localStorage`, con nombre del jugador, puntos, líneas y mejor combo. Se muestra en la pantalla de inicio y en el Game Over, resaltando la puntuación nueva si entra en el top. Incluye un botón para resetear records.
- **Mejor combo** y **líneas máximas** históricas.
- **Power-ups aleatorios**: cada 5 líneas la siguiente pieza es un orbe especial (ver [Power-ups](#6-powerupsjs)).
- **Skins visuales** seleccionables desde el panel (Retro, Neón, Pastel y Pixel art); el cambio se aplica al instante, sin recargar, y la preferencia se guarda en `localStorage` (clave `tetris.skin`).

---

## Cómo ejecutar el juego

No hay nada que instalar ni compilar. Tienes dos opciones:

### Opción 1: abrir el archivo directamente

```bash
open index.html        # macOS
xdg-open index.html    # Linux
start index.html       # Windows
```

### Opción 2: servidor local (recomendado)

Cualquier servidor estático funciona. Algunos ejemplos:

```bash
# Con Python 3
python3 -m http.server 8000

# Con Node.js (npx)
npx serve .

# Con PHP
php -S localhost:8000
```

Después abre `http://localhost:8000` en el navegador.

---

## Controles

| Tecla     | Acción                            |
| --------- | --------------------------------- |
| `←` / `→` | Mover la pieza horizontalmente    |
| `↑` o `X` | Rotar la pieza en sentido horario |
| `↓`       | Soft drop (bajar más rápido)      |
| `Espacio` | Hard drop (caída instantánea)     |
| `P` / `Esc` | Abrir / cerrar el menú de pausa |
| `M`       | Activar / desactivar el sonido    |
| `Enter`   | Empezar partida (pantalla de inicio) / guardar nombre del record |

Dentro del menú de pausa:

| Tecla               | Acción                                    |
| ------------------- | ----------------------------------------- |
| `↑` / `↓`           | Moverse entre opciones                    |
| `Enter` / `Espacio` | Elegir la opción seleccionada             |
| `←` / `→`           | Cambiar el nivel inicial (sobre su fila)  |
| `P` / `Esc`         | Reanudar                                  |

El nivel inicial se cambia desde el menú de pausa (durante una partida; en _Game Over_ la pausa no está disponible) y se aplica en la siguiente partida, ya sea con _Reiniciar_ del menú, con el botón de _Game Over_ o al recargar la página. El nivel es `max(nivelInicial, floor(líneas / 10) + 1)`: nunca baja del inicial y empieza a subir cuando las líneas alcanzan `nivelInicial × 10`.

---

## Cómo funciona

El juego se compone de varios archivos que cooperan:

### 1. `index.html`

Define la estructura visual:

- Un título `TETRIS` (`<h1 class="game-title">`) centrado sobre el tablero y el panel, con cada letra coloreada con los colores de las piezas. También es el `<title>` de la pestaña.
- Un `<canvas id="board">` de **300 × 600** píxeles donde se renderiza el tablero.
- Un panel lateral con `SCORE`, `LINES`, `LEVEL`, vista de la siguiente pieza, selector de skin (`<select id="skin-select">`) y la lista de controles.
- Un overlay para el estado **GAME OVER** (incluye el campo de nombre y la tabla de records) y otro (`#pause-menu`) para el menú de pausa.
- Un overlay `#start-screen` con el botón **Jugar** y la tabla de records.

### 2. `style.css`

Aporta el aspecto visual con estética _dark / retro arcade_: fondo oscuro, tipografía monoespaciada para los marcadores y _backdrop blur_ en los overlays.

### 3. `skins.js`

Define el objeto `SKINS` con las cuatro apariencias. Cada skin tiene:

- `name`: etiqueta que se muestra en el selector.
- `colors`: paleta por tipo de pieza (índice 0 vacío, 1–7 para I, O, T, S, Z, J, L y 8–12 para `+`, `U`, `Y`, 1×1 y 3×3 hueca).
- `boardBg`, `gridColor`, `nextBg`: fondo del tablero, color de la rejilla y fondo de la vista previa (`null` = usar los colores del tema claro/oscuro).
- `drawBlock(ctx, px, py, size, color, alpha)`: cómo se pinta un bloque.

| Skin      | Estilo                                                                         |
| --------- | ------------------------------------------------------------------------------ |
| Retro     | Bloques cuadrados y colores planos (el aspecto original).                      |
| Neón      | Fondo negro y efecto _glow_ con `shadowBlur` del color de la pieza.            |
| Pastel    | Colores suaves y bordes redondeados (`roundRect`, con _fallback_ a `arcTo`).   |
| Pixel art | Bisel y patrón de píxeles claros/oscuros dibujado sobre cada bloque.           |

También expone `getSkin()` (skin activa), `getSkinId()` (su identificador) y `setSkin(id)` (cambia y guarda la preferencia en `localStorage`; por defecto `retro`). Se carga **antes** que `game.js`.

> Retro usa los colores del tema claro/oscuro; Neón, Pastel y Pixel art pintan su propio fondo en el canvas, por lo que el tablero mantiene su aspecto en ambos temas.

### 4. `game.js`

Contiene toda la lógica del juego. A grandes rasgos:

- **Modelo del tablero**: una matriz `ROWS × COLS` donde cada celda guarda `0` (vacía) o un índice de color (1–12) que identifica la pieza.
- **Piezas**: definidas como matrices cuadradas. Para rotar se calcula la transposición + reverso de filas (`rotateCW`).
- **Generación de piezas** (`randomType`): si hay una recompensa pendiente (`rewardPending`, activada en `clearLines` al hacer un Tetris) sale la 1×1; si no, la 3×3 hueca con `HOLLOW_CHANCE`, un pentominó (`+`, `U`, `Y`) con `PENTOMINO_CHANCE` y, en el resto de casos, una de las 7 estándar.
- **Detección de colisiones** (`collide`): comprueba que ninguna celda de la pieza salga del tablero ni se solape con bloques ya fijados.
- **Wall kicks** (`tryRotate`): si la rotación choca, intenta desplazar la pieza ±1 y ±2 columnas antes de descartar el giro.
- **Game loop** (`loop`): basado en `requestAnimationFrame`, acumula el tiempo transcurrido y baja la pieza una fila cuando se supera `dropInterval`.
- **Limpieza de líneas** (`clearLines`): recorre el tablero de abajo hacia arriba; cada fila completa se elimina y se inserta una vacía en la cima.
- **Puntuación**: usa la tabla clásica `[0, 100, 300, 500, 800]` multiplicada por el nivel actual (con los bonus del modo combo, ver `combo.js`); el hard drop suma 2 puntos por celda recorrida y el soft drop 1 punto por fila.
- **Nivel y velocidad**: la partida empieza en el nivel inicial elegido y el nivel es `max(nivelInicial, floor(líneas / 10) + 1)`; la velocidad de caída se calcula como `max(100, 1000 − (level − 1) × 90)` milisegundos.
- **Ghost piece** (`ghostY`): proyecta la posición final de la pieza actual hacia abajo y la dibuja con `globalAlpha = 0.2`.

### 5. `records.js` y `records.css`

Tabla de records local. `records.js` se carga **antes** de `game.js` y expone unos ganchos que el juego llama:

| Función                  | Llamada desde    | Qué hace                                                                                                 |
| ------------------------ | ---------------- | -------------------------------------------------------------------------------------------------------- |
| `recordsOnGameStart()`   | `init()`         | Reinicia el combo, oculta la pantalla de inicio y guarda un record pendiente con el nombre por defecto. |
| `recordsTrackClear(n)`   | `clearLines()`   | Lleva el combo: +1 si la pieza fijada eliminó líneas, 0 si no.                                           |
| `recordsOnGameOver()`    | `endGame()`      | Actualiza estadísticas y, si la puntuación entra en el top 5, pide el nombre.                            |
| `showStartScreen()`      | arranque         | Muestra la pantalla de inicio con la tabla.                                                              |

Datos en `localStorage` (lecturas y escrituras protegidas con `try/catch`; datos corruptos = lista vacía):

- `tetris.records`: `[{ name, score, lines, maxCombo, date }]`, ordenado por puntuación descendente, máximo 5 entradas.
- `tetris.stats`: `{ bestCombo, maxLines }`, mejor combo y líneas máximas históricas. Se guardan aparte para que cuenten aunque la partida no entre en el top 5.

El **combo** es el número de piezas fijadas consecutivas que eliminan al menos una línea. El nombre admite hasta 12 caracteres (`Jugador` si se deja vacío) y se pinta con `textContent`, nunca como HTML. Si se pulsa **Reiniciar** sin guardar, el record se guarda con el nombre por defecto. **Resetear records** pide confirmación y borra ambas claves.

### 6. `combo.js` y `combo.css`

Modo combo y multiplicadores. `combo.js` se carga **antes** de `game.js`; `lockPiece()` detecta el T-spin antes de fijar la pieza y `clearLines()` llama a `comboOnLock(líneas, tspin, perfectClear)`, que devuelve los puntos base (game.js los multiplica por el nivel).

| Concepto | Regla | Puntos base (× nivel) |
| -------- | ----- | --------------------- |
| **Combo** | Cada pieza consecutiva que limpia líneas sube el multiplicador: x1, x2, x3, x4… Una pieza que no limpia lo reinicia. | Puntos de la jugada × multiplicador |
| **T-spin** | Pieza T, último movimiento = rotación y ≥ 3 de las 4 esquinas de su caja 3×3 ocupadas (o fuera del tablero). Es _mini_ si no están ocupadas las dos esquinas del lado hacia el que apunta. | 400 / 800 / 1200 / 1600 (0–3 líneas); mini: 100 / 200 / 400 |
| **Back-to-Back** | Dos limpiezas "difíciles" seguidas (Tetris o T-spin con líneas). Las piezas sin líneas no lo rompen; una limpieza normal sí. | × 1,5 |
| **Perfect Clear** | El tablero queda vacío tras limpiar. Se suma aparte (no lo afecta el multiplicador de combo). | 800 / 1200 / 1800 / 2000 (1–4 líneas); B2B Tetris: 3200 |

Fórmula: `(base × 1,5 si B2B) × multiplicador de combo + bonus Perfect Clear`, todo × nivel.

Efectos: textos flotantes sobre el tablero (`COMBO x3`, `T-SPIN DOUBLE`, `BACK-TO-BACK`, `PERFECT CLEAR!`), indicador **COMBO** y distintivo **B2B** en el panel, sacudida del tablero en B2B, combos ≥ x4 y Perfect Clear (con destello), y sonidos sintetizados con Web Audio cuyo tono sube con el multiplicador. La tecla `M` activa/desactiva el sonido (`tetris.sound` en `localStorage`). Con `prefers-reduced-motion` se omiten sacudidas y escalados.

> `records.js` sigue contando su propio combo (`maxCombo`) para las estadísticas; el estado del modo combo vive en el objeto `chain` para no chocar con esas globales.

### 7. `powerups.js`

Cada `POWERUP_EVERY` (5) líneas, la siguiente pieza de la cola es un **orbe** de 1×1 con un efecto elegido al azar. Se mueve, rota y cae como cualquier pieza (también aparece en _NEXT_), pero al fijarse **no se queda en el tablero**: dispara su efecto en la celda donde aterriza. El panel muestra cuántas líneas faltan para el siguiente y el tiempo restante de Congelar.

| Power-up    | Efecto                                                                                                                    |
| ----------- | ------------------------------------------------------------------------------------------------------------------------- |
| 💣 Bomba    | Destruye el área 3×3 centrada en el orbe.                                                                                 |
| ⚡ Rayo     | Limpia la fila y la columna completas del orbe.                                                                           |
| 🎨 Tinte    | Convierte en **comodines** todos los bloques del color sobre el que cae (si cae al suelo, el color más abundante).        |
| 🧲 Gravedad | Compacta el tablero: los bloques de cada columna caen hasta rellenar los huecos.                                          |
| ❄️ Congelar | Detiene la caída automática durante 5 s (la pieza se sigue moviendo y se puede bajar a mano). El tiempo no corre en pausa. |

- Los **comodines** (bloques arcoíris con ★) cuentan como bloque normal para completar líneas y dan **50 × nivel** puntos extra cada uno al eliminarse.
- Bomba y Rayo dan **10 × nivel** puntos por bloque destruido.
- Tras el efecto se comprueban líneas completas como en cualquier fijado (p. ej. Gravedad puede completar varias).
- Se carga antes de `game.js`, que lo usa en `spawn()` (`nextPieceWithPowerups`), `lockPiece()` (`applyPowerUp`), `clearLines()` (`powerupsOnLines`, `wildBonus`), `loop()` (`powerupsTick`, `isFrozen`), `init()` (`powerupsReset`) y en el dibujo.

### Flujo del juego

```
showStartScreen()  → botón Jugar / Enter
        ↓
init()
  ├─ createBoard()                  → matriz vacía
  ├─ next = randomPiece()
  ├─ spawn()                        → mueve next a current y genera nueva next
  └─ requestAnimationFrame(loop)
        ↓
   loop(timestamp)
     ├─ acumula dt
     ├─ si dt ≥ dropInterval → baja la pieza o llama a lockPiece()
     ├─ draw()  (grid + tablero + ghost + pieza actual)
     └─ requestAnimationFrame(loop)

   keydown → mover / rotar / soft-drop / hard-drop / pausa
```

Cuando una pieza recién generada ya colisiona al aparecer (`spawn`), se dispara `endGame()` y se muestra el overlay de **Game Over** con la tabla de records.

---

## Tecnologías

- **HTML5** — marcado y dos elementos `<canvas>` (tablero y vista previa).
- **CSS3** — _flexbox_, variables de color, `backdrop-filter` y `box-shadow`.
- **JavaScript (ES6+) vanilla** — `const`/`let`, _arrow functions_, _spread operator_, `Array.from`, _template literals_…
- **Canvas 2D API** — para todo el renderizado del juego.
- **`requestAnimationFrame`** — para el bucle de juego sincronizado con el navegador.

**Sin dependencias.** No hay `package.json`, ni bundler, ni transpilador.

---

## Estructura del proyecto

```
03-tetris/
├── index.html      # Estructura del DOM y canvas
├── style.css       # Estilos del juego (dark theme)
├── skins.js        # Skins visuales (paletas y funciones de dibujo)
├── game.js         # Lógica principal del Tetris
├── records.js      # Tabla de records local (localStorage)
├── records.css     # Estilos de la tabla de records y pantalla de inicio
├── pause.js        # Menú de pausa y nivel inicial (se carga antes de game.js)
├── pause.css       # Estilos del menú de pausa
├── combo.js        # Modo combo: multiplicador, T-spin, B2B, Perfect Clear y sonido
├── combo.css       # Efectos visuales del modo combo
├── powerups.js     # Power-ups aleatorios (se carga antes de game.js)
└── README.md
```

---

## Personalización

Algunos parámetros fáciles de tunear en `game.js` y `skins.js`:

| Constante      | Significado                              | Por defecto           |
| -------------- | ---------------------------------------- | --------------------- |
| `COLS`         | Columnas del tablero                     | `10`                  |
| `ROWS`         | Filas del tablero                        | `20`                  |
| `BLOCK`        | Tamaño en píxeles de cada celda          | `30`                  |
| `SKINS[id].colors` (`skins.js`) | Paleta de colores por tipo de pieza de cada skin | 12 colores por skin |
| `PENTOMINO_CHANCE` | Probabilidad de que salga un pentominó (`+`, `U`, `Y`) | `0.08` |
| `HOLLOW_CHANCE` | Probabilidad de que salga la 3×3 hueca   | `0.03`                |
| `LINE_SCORES`  | Puntos por 1, 2, 3 o 4 líneas eliminadas | `[0,100,300,500,800]` |
| `TSPIN_SCORES`, `PERFECT_CLEAR_SCORES`, `B2B_FACTOR` (`combo.js`) | Bonus del modo combo | ver sección 6 |
| `dropInterval` | Velocidad inicial de caída en ms         | `1000`                |

> Para añadir una skin nueva basta con agregar una entrada a `SKINS` en `skins.js`: aparecerá automáticamente en el selector.

> Si cambias `COLS`, `ROWS` o `BLOCK`, recuerda ajustar también `width` y `height` del `<canvas id="board">` en `index.html` para que coincida (`COLS × BLOCK` × `ROWS × BLOCK`).

---

## Licencia

Proyecto de uso libre con fines educativos y de práctica.
