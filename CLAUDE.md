# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Proyecto

Tetris en JavaScript vanilla con HTML5 Canvas: `index.html`, `style.css`, `game.js` y `pause-menu.js`, sin dependencias ni build. La interfaz, los comentarios y el README están en español (las etiquetas del panel lateral, en inglés).

## Comandos

```powershell
start index.html               # abrir el juego directamente
python -m http.server 8000     # o servirlo en http://localhost:8000
node --check game.js           # comprobar la sintaxis (requiere Node.js)
node --check pause-menu.js
```

No hay tests ni linter. Los cambios de comportamiento se verifican jugando en el navegador.

## Arquitectura

La lógica de la partida está en `game.js` y el menú de pausa en `pause-menu.js`. Son scripts clásicos (no módulos) que comparten el ámbito global, y `pause-menu.js` se carga antes. El estado de la partida es global en `game.js`: `board`, `current`, `next`, puntuación, flags y temporizadores. `init()` lo reinicia por completo y sirve tanto para el arranque como para el botón de reinicio, así que cualquier estado nuevo debe inicializarse ahí.

- **El índice de tipo de pieza (1–7) lo une todo:** indexa `PIECES` y `COLORS`, y es también el valor de las celdas en las matrices de las piezas y en `board` (`0` = vacía). Añadir una pieza implica tocar `PIECES`, `COLORS` y el `7` fijo de `randomPiece()`.
- **Dos vías hacen avanzar el juego:** `loop()` (gravedad, con `requestAnimationFrame`) y el listener `keydown` (input). Ambas pueden acabar en `lockPiece()` → `merge()` → `clearLines()` → `spawn()`, y `spawn()` puede llamar a `endGame()`.
- **Redibujado:** solo `loop()` llama a `draw()`; el input modifica el estado y se ve en el siguiente frame. La vista previa (`drawNext()`) solo se redibuja en `spawn()`.
- **HUD:** no se actualiza solo; tras cambiar `score`, `lines` o `level` hay que llamar a `updateHUD()`.
- **Overlays:** `#overlay` es solo para game over y `#pause-menu` para la pausa; se muestran u ocultan con la clase `hidden`.
- **Teclas y pausa:** con el menú abierto no actúa ninguna tecla del juego, y las pulsadas entonces se ignoran hasta soltarlas (`rememberKeyPressedInMenu` / `isKeyHeldSinceMenu`).
- **Nivel inicial:** `init()` lo lee del selector del menú en `initialLevel`; cambiarlo no afecta a la partida en curso.

## Al cambiar constantes

- `COLS`, `ROWS` y `BLOCK` deben coincidir con `width`/`height` de `<canvas id="board">` en `index.html` (300 × 600).
- La vista previa usa su propio tamaño de celda (`NB` en `drawNext()`) y una rejilla de 4 × 4 en un canvas de 120 × 120.
- La velocidad de caída sale solo de `dropIntervalForLevel(level)`.
- `README.md` documenta controles, puntuación, velocidad y constantes: actualízalo si cambian.

## Idioma

- Escribe siempre en español: respuestas, comentarios en issues y PRs, mensajes de commit, y títulos y descripciones de pull requests.
- Mantén en inglés solo los prefijos de commit (`feat:`, `fix:`) y las palabras clave de GitHub (`Closes #N`).