'use strict';

const COLS = 10;
const ROWS = 20;
const BLOCK = 30;

const PIECES = [
  null,
  [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]], // I
  [[2,2],[2,2]],                               // O
  [[0,3,0],[3,3,3],[0,0,0]],                  // T
  [[0,4,4],[4,4,0],[0,0,0]],                  // S
  [[5,5,0],[0,5,5],[0,0,0]],                  // Z
  [[6,0,0],[6,6,6],[0,0,0]],                  // J
  [[0,0,7],[7,7,7],[0,0,0]],                  // L
  [[8,8,8],[8,0,8],[8,8,8]],                  // Tuerca (reto: hueco central)
  [[9]],                                       // Bomba (1 celda, explota 3×3 al aterrizar)
];

// Probabilidad de que salga la tuerca; el resto se reparte entre las 7 piezas estándar
const NUT_TYPE = 8;
const NUT_CHANCE = 0.05;

// Las piezas estándar son los tipos 1–7; la tuerca (8) y la bomba (9) son especiales
const STANDARD_COUNT = 7;

// La bomba aparece cada BOMB_EVERY_LINES líneas y destruye un área 3×3 al aterrizar
const BOMB_TYPE = 9;
const BOMB_EVERY_LINES = 10;
const BOMB_CELL_SCORE = 10;

const LINE_SCORES = [0, 100, 300, 500, 800];

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const nextCanvas = document.getElementById('next-canvas');
const nextCtx = nextCanvas.getContext('2d');
const scoreEl = document.getElementById('score');
const linesEl = document.getElementById('lines');
const levelEl = document.getElementById('level');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayScore = document.getElementById('overlay-score');
const restartBtn = document.getElementById('restart-btn');
const themeBtn = document.getElementById('theme-btn');
const skinSelect = document.getElementById('skin-select');

// Tema y skin viven fuera de init(): reiniciar la partida no los cambia. Por defecto, tema oscuro.
let theme = 'dark';
let skinName = loadSkinName();

let board, current, next, score, lines, level, paused, gameOver, lastTime, dropAccum, dropInterval, animId, nextBombAt;

function createBoard() {
  return Array.from({ length: ROWS }, () => new Array(COLS).fill(0));
}

function randomPiece() {
  let type;
  if (lines >= nextBombAt) {
    // Solo sale una bomba aunque se hayan superado varios umbrales de golpe
    type = BOMB_TYPE;
    nextBombAt = (Math.floor(lines / BOMB_EVERY_LINES) + 1) * BOMB_EVERY_LINES;
  } else if (Math.random() < NUT_CHANCE) {
    type = NUT_TYPE;
  } else {
    type = Math.floor(Math.random() * STANDARD_COUNT) + 1;
  }
  const shape = PIECES[type].map(row => [...row]);
  return { type, shape, x: Math.floor(COLS / 2) - Math.floor(shape[0].length / 2), y: 0 };
}

function collide(shape, ox, oy) {
  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r].length; c++) {
      if (!shape[r][c]) continue;
      const nx = ox + c;
      const ny = oy + r;
      if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
      if (ny >= 0 && board[ny][nx]) return true;
    }
  }
  return false;
}

function rotateCW(shape) {
  const rows = shape.length, cols = shape[0].length;
  const result = Array.from({ length: cols }, () => new Array(rows).fill(0));
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      result[c][rows - 1 - r] = shape[r][c];
  return result;
}

function tryRotate() {
  const rotated = rotateCW(current.shape);
  const kicks = [0, -1, 1, -2, 2];
  for (const kick of kicks) {
    if (!collide(rotated, current.x + kick, current.y)) {
      current.shape = rotated;
      current.x += kick;
      return;
    }
  }
}

function merge() {
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        board[current.y + r][current.x + c] = current.shape[r][c];
}

// Borra el área 3×3 centrada en la bomba (recortada a los límites) y puntúa las celdas no vacías
function explode() {
  const cx = current.x, cy = current.y;
  let destroyed = 0;
  for (let r = Math.max(0, cy - 1); r <= Math.min(ROWS - 1, cy + 1); r++) {
    for (let c = Math.max(0, cx - 1); c <= Math.min(COLS - 1, cx + 1); c++) {
      if (board[r][c]) destroyed++;
      board[r][c] = 0;
    }
  }
  score += destroyed * BOMB_CELL_SCORE * level;
  updateHUD();
}

function clearLines() {
  let cleared = 0;
  for (let r = ROWS - 1; r >= 0; r--) {
    if (board[r].every(v => v !== 0)) {
      board.splice(r, 1);
      board.unshift(new Array(COLS).fill(0));
      cleared++;
      r++;
    }
  }
  if (cleared) {
    lines += cleared;
    score += (LINE_SCORES[cleared] || 0) * level;
    level = Math.floor(lines / 10) + 1;
    dropInterval = Math.max(100, 1000 - (level - 1) * 90);
    updateHUD();
  }
}

function ghostY() {
  let gy = current.y;
  while (!collide(current.shape, current.x, gy + 1)) gy++;
  return gy;
}

function hardDrop() {
  const gy = ghostY();
  score += (gy - current.y) * 2;
  current.y = gy;
  lockPiece();
}

function softDrop() {
  if (!collide(current.shape, current.x, current.y + 1)) {
    current.y++;
    score += 1;
    updateHUD();
  } else {
    lockPiece();
  }
}

function lockPiece() {
  if (current.type === BOMB_TYPE) explode();
  else merge();
  clearLines();
  spawn();
}

function spawn() {
  current = next;
  next = randomPiece();
  if (collide(current.shape, current.x, current.y)) {
    endGame();
  }
  drawNext();
}

function updateHUD() {
  scoreEl.textContent = score.toLocaleString();
  linesEl.textContent = lines;
  levelEl.textContent = level;
}

// Devuelve el tema que se ve: el elegido, salvo en las skins que solo tienen oscuro
function visibleTheme() {
  return SKINS[skinName].onlyDark ? 'dark' : theme;
}

// Devuelve los colores, la rejilla y el brillo de la skin y el tema activos
function activePalette() {
  return SKINS[skinName].themes[visibleTheme()];
}

// Dibuja una celda con la skin activa. Recibe contexto, columna, fila, tipo de pieza,
// tamaño de celda y opacidad (opcional); no devuelve nada.
function drawBlock(context, x, y, colorIndex, size, alpha) {
  if (!colorIndex) return;
  const palette = activePalette();
  // save/restore evita que globalAlpha o shadowBlur se cuelen en el siguiente dibujo
  context.save();
  context.globalAlpha = alpha ?? 1;
  SKINS[skinName].drawBlock(context, x * size, y * size, size, palette.colors[colorIndex], palette.highlight);
  context.restore();
}

function drawGrid() {
  ctx.strokeStyle = activePalette().grid;
  ctx.lineWidth = 0.5;
  for (let c = 1; c < COLS; c++) {
    ctx.beginPath();
    ctx.moveTo(c * BLOCK, 0);
    ctx.lineTo(c * BLOCK, ROWS * BLOCK);
    ctx.stroke();
  }
  for (let r = 1; r < ROWS; r++) {
    ctx.beginPath();
    ctx.moveTo(0, r * BLOCK);
    ctx.lineTo(COLS * BLOCK, r * BLOCK);
    ctx.stroke();
  }
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawGrid();

  // board
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++)
      drawBlock(ctx, c, r, board[r][c], BLOCK);

  // ghost
  const gy = ghostY();
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        drawBlock(ctx, current.x + c, gy + r, current.shape[r][c], BLOCK, 0.2);

  // current piece
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      drawBlock(ctx, current.x + c, current.y + r, current.shape[r][c], BLOCK);
}

function drawNext() {
  const NB = 30;
  nextCtx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
  const shape = next.shape;
  const offX = Math.floor((4 - shape[0].length) / 2);
  const offY = Math.floor((4 - shape.length) / 2);
  for (let r = 0; r < shape.length; r++)
    for (let c = 0; c < shape[r].length; c++)
      drawBlock(nextCtx, offX + c, offY + r, shape[r][c], NB);
}

// Refleja el tema y la skin en la página (variables CSS y controles del panel); no dibuja
function applyAppearance() {
  document.documentElement.dataset.theme = visibleTheme();
  document.documentElement.dataset.skin = skinName;
  skinSelect.value = skinName;
  const isLight = visibleTheme() === 'light';
  themeBtn.disabled = Boolean(SKINS[skinName].onlyDark);
  themeBtn.textContent = isLight ? 'Dark mode' : 'Light mode';
  themeBtn.setAttribute('aria-pressed', String(isLight));
  themeBtn.setAttribute('aria-label', isLight ? 'Cambiar a modo oscuro' : 'Cambiar a modo claro');
}

// loop() no redibuja en pausa ni en game over, así que tras cambiar el aspecto se fuerza aquí
function redraw() {
  draw();
  drawNext();
}

// Cambia entre claro y oscuro. Recibe 'dark' o 'light'; no devuelve nada.
function setTheme(name) {
  theme = name;
  applyAppearance();
  redraw();
}

// Cambia de skin y la recuerda. Recibe una clave de SKINS; no devuelve nada.
function setSkin(name) {
  skinName = name;
  saveSkinName(name);
  applyAppearance();
  redraw();
}

function endGame() {
  gameOver = true;
  cancelAnimationFrame(animId);
  overlayTitle.textContent = 'GAME OVER';
  overlayScore.textContent = `Puntuación: ${score.toLocaleString()}`;
  overlay.classList.remove('hidden');
}

function togglePause() {
  if (gameOver) return;
  paused = !paused;
  if (!paused) {
    lastTime = performance.now();
    loop(lastTime);
  } else {
    cancelAnimationFrame(animId);
    overlayTitle.textContent = 'PAUSA';
    overlayScore.textContent = '';
    overlay.classList.remove('hidden');
  }
}

function loop(ts) {
  const dt = ts - lastTime;
  lastTime = ts;
  dropAccum += dt;
  if (dropAccum >= dropInterval) {
    dropAccum = 0;
    if (!collide(current.shape, current.x, current.y + 1)) {
      current.y++;
    } else {
      lockPiece();
      // endGame() no puede cancelar el frame en curso: hay que salir sin pedir otro
      if (gameOver) return;
    }
  }
  draw();
  animId = requestAnimationFrame(loop);
}

function init() {
  board = createBoard();
  score = 0;
  lines = 0;
  level = 1;
  paused = false;
  gameOver = false;
  dropInterval = 1000;
  dropAccum = 0;
  nextBombAt = BOMB_EVERY_LINES;
  lastTime = performance.now();
  next = randomPiece();
  spawn();
  updateHUD();
  overlay.classList.add('hidden');
  cancelAnimationFrame(animId);
  animId = requestAnimationFrame(loop);
}

document.addEventListener('keydown', e => {
  // Las teclas sobre el selector de skin son para elegir opción, no para mover la pieza
  if (e.target === skinSelect) {
    // Escape devuelve el control al juego si se cierra el selector sin cambiar de skin
    if (e.code === 'Escape') skinSelect.blur();
    return;
  }
  // Con el foco en un botón, Space/Enter no deben activarlo: Space es la caída
  if (e.target === themeBtn && (e.code === 'Space' || e.code === 'Enter')) {
    e.preventDefault();
    if (e.code === 'Enter') return;
  }
  if (e.code === 'KeyP') { togglePause(); return; }
  if (paused || gameOver) return;
  switch (e.code) {
    case 'ArrowLeft':
      if (!collide(current.shape, current.x - 1, current.y)) current.x--;
      break;
    case 'ArrowRight':
      if (!collide(current.shape, current.x + 1, current.y)) current.x++;
      break;
    case 'ArrowDown':
      softDrop();
      break;
    case 'ArrowUp':
    case 'KeyX':
      tryRotate();
      break;
    case 'Space':
      e.preventDefault();
      hardDrop();
      break;
  }
  updateHUD();
});

restartBtn.addEventListener('click', init);
themeBtn.addEventListener('click', () => {
  setTheme(theme === 'dark' ? 'light' : 'dark');
  themeBtn.blur();
});
skinSelect.addEventListener('change', () => {
  setSkin(skinSelect.value);
  // Sin foco, las flechas vuelven a controlar la partida
  skinSelect.blur();
});

// Antes de init(), que ya dibuja la vista previa con la skin guardada
applyAppearance();
init();
