# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Proyecto

Tetris en JavaScript vanilla con HTML5 Canvas: `index.html`, `style.css`, `records.js` y `game.js`, sin dependencias ni build. La interfaz, los comentarios y el README están en español (las etiquetas del panel lateral, en inglés).

## Comandos

```powershell
start index.html               # abrir el juego directamente
python -m http.server 8000     # o servirlo en http://localhost:8000
node --check game.js           # comprobar la sintaxis (requiere Node.js)
node --check records.js
```

No hay tests ni linter. Los cambios de comportamiento se verifican jugando en el navegador.

## Arquitectura

La partida está en `game.js` y los récords en `records.js`; ambos son scripts clásicos (no módulos) y `records.js` se carga primero. `game.js` tiene estado global: `board`, `current`, `next`, puntuación, flags y temporizadores. `init()` lo reinicia por completo y sirve tanto para el arranque como para el botón de reinicio, así que cualquier estado nuevo de partida debe inicializarse ahí (`theme` y `started` viven fuera a propósito).

- **El índice de tipo de pieza (1–7) lo une todo:** indexa `PIECES` y `COLORS`, y es también el valor de las celdas en las matrices de las piezas y en `board` (`0` = vacía). Añadir una pieza implica tocar `PIECES`, `COLORS` y el `7` fijo de `randomPiece()`.
- **Dos vías hacen avanzar el juego:** `loop()` (gravedad, con `requestAnimationFrame`) y el listener `keydown` (input). Ambas pueden acabar en `lockPiece()` → `merge()` → `clearLines()` → `spawn()`, y `spawn()` puede llamar a `endGame()`.
- **Redibujado:** solo `loop()` llama a `draw()`; el input modifica el estado y se ve en el siguiente frame. La vista previa (`drawNext()`) solo se redibuja en `spawn()`.
- **HUD:** no se actualiza solo; tras cambiar `score`, `lines` o `level` hay que llamar a `updateHUD()`.
- **Overlay:** `#overlay` se comparte entre pausa y game over; se muestra u oculta con la clase `hidden`. `#game-over-panel` (récords) solo se ve en game over.
- **Pantalla de inicio:** al cargar se llama a `init()` y a `showStartScreen()`, que detiene el bucle. Mientras `started` es `false`, ninguna tecla actúa.
- **Récords:** `localStorage['tetris.records']` = `{ top: [{ name, score }], bestCombo, maxLines }`. Todo acceso pasa por `records.js`, que valida lo leído. Los nombres se pintan con `textContent`, nunca con `innerHTML`.
- **Combo:** `lockPiece()` actualiza `combo` y `bestCombo` antes de `spawn()`, porque `spawn()` puede terminar la partida.

## Al cambiar constantes

- `COLS`, `ROWS` y `BLOCK` deben coincidir con `width`/`height` de `<canvas id="board">` en `index.html` (300 × 600), y con el ancho de `#start-screen` en `style.css`.
- La vista previa usa su propio tamaño de celda (`NB` en `drawNext()`) y una rejilla de 4 × 4 en un canvas de 120 × 120.
- La velocidad inicial (`1000` ms) está repetida en `init()` y en la fórmula de `clearLines()`.
- `README.md` documenta controles, puntuación, velocidad y constantes: actualízalo si cambian.

## Idioma

- Escribe siempre en español: respuestas, comentarios en issues y PRs, mensajes de commit, y títulos y descripciones de pull requests.
- Mantén en inglés solo los prefijos de commit (`feat:`, `fix:`) y las palabras clave de GitHub (`Closes #N`).