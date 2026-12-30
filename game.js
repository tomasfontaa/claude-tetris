'use strict';

const COLS = 10;
const ROWS = 20;
const BLOCK = 30;

const COLORS = [
  null,
  '#4dd0e1', // I - cyan
  '#ffd54f', // O - yellow
  '#ba68c8', // T - purple
  '#81c784', // S - green
  '#e57373', // Z - red
  '#90caf9', // J - azul pálido
  '#ffb74d', // L - orange
  '#9ea7b3', // Tuerca - gris metálico
  '#b71c1c', // Bomba - rojo oscuro
];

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

// Paleta más saturada para el tema claro (mismo índice de tipo 1–9)
const COLORS_LIGHT = [
  null,
  '#00acc1', // I
  '#f9a825', // O
  '#8e24aa', // T
  '#43a047', // S
  '#e53935', // Z
  '#1e66d0', // J
  '#ef6c00', // L
  '#6b7380', // Tuerca
  '#d50000', // Bomba
];

const THEMES = {
  dark:  { colors: COLORS,       grid: '#22222e', highlight: 'rgba(255,255,255,0.12)' },
  light: { colors: COLORS_LIGHT, grid: '#e1e3ec', highlight: 'rgba(255,255,255,0.3)' },
};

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
const startScreen = document.getElementById('start-screen');
const playBtn = document.getElementById('play-btn');
const startRecordsEl = document.getElementById('start-records');
const gameOverPanel = document.getElementById('game-over-panel');
const gameOverRecordsEl = document.getElementById('game-over-records');
const nameForm = document.getElementById('name-form');
const nameInput = document.getElementById('name-input');
const resetRecordsBtns = document.querySelectorAll('.reset-records-btn');

// El tema vive fuera de init(): reiniciar la partida no lo cambia. Por defecto, oscuro.
let theme = 'dark';

// Tampoco se reinicia: una vez pulsado «Jugar», no se vuelve a la pantalla de inicio
let started = false;

let board, current, next, score, lines, level, paused, gameOver, lastTime, dropAccum, dropInterval, animId, nextBombAt;
// combo: piezas seguidas que limpian líneas. pendingScore: puntuación del top aún sin guardar.
let combo, bestCombo, pendingScore, savedRank;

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
  return cleared;
}

// Recibe las líneas limpiadas por la pieza fijada y si era una bomba; actualiza el combo
function updateCombo(cleared, wasBomb) {
  if (cleared) {
    combo++;
    bestCombo = Math.max(bestCombo, combo);
  } else if (!wasBomb) {
    combo = 0;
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
  const cleared = clearLines();
  // Antes de spawn(), que puede terminar la partida y guardar el mejor combo
  updateCombo(cleared, current.type === BOMB_TYPE);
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

function drawBlock(context, x, y, colorIndex, size, alpha) {
  if (!colorIndex) return;
  const color = THEMES[theme].colors[colorIndex];
  context.globalAlpha = alpha ?? 1;
  context.fillStyle = color;
  context.fillRect(x * size + 1, y * size + 1, size - 2, size - 2);
  // highlight
  context.fillStyle = THEMES[theme].highlight;
  context.fillRect(x * size + 1, y * size + 1, size - 2, 4);
  context.globalAlpha = 1;
}

function drawGrid() {
  ctx.strokeStyle = THEMES[theme].grid;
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

function setTheme(name) {
  theme = name;
  document.documentElement.dataset.theme = name;
  const isLight = name === 'light';
  themeBtn.textContent = isLight ? 'Dark mode' : 'Light mode';
  themeBtn.setAttribute('aria-pressed', String(isLight));
  themeBtn.setAttribute('aria-label', isLight ? 'Cambiar a modo oscuro' : 'Cambiar a modo claro');
  // loop() no redibuja en pausa ni en game over, así que se redibuja aquí
  draw();
  drawNext();
}

function endGame() {
  gameOver = true;
  cancelAnimationFrame(animId);
  overlayTitle.textContent = 'GAME OVER';
  overlayScore.textContent = `Puntuación: ${score.toLocaleString()}`;
  overlay.classList.remove('hidden');
  showGameOverRecords();
}

// Guarda las marcas de la partida y muestra los récords, pidiendo el nombre si entra en el top
function showGameOverRecords() {
  saveBestStats(bestCombo, lines);
  pendingScore = qualifiesForTop(score) ? score : null;
  gameOverPanel.classList.remove('hidden');
  nameForm.classList.toggle('hidden', pendingScore === null);
  renderGameOverRecords();
  if (pendingScore !== null) nameInput.focus();
}

// Pinta los récords del game over; si hay una puntuación sin guardar, muestra dónde quedará
function renderGameOverRecords() {
  const records = loadRecords();
  if (pendingScore === null) {
    renderRecords(gameOverRecordsEl, records, savedRank);
    return;
  }
  const entry = { name: normalizeName(nameInput.value), score: pendingScore };
  const { top, rank } = addToTop(records.top, entry);
  renderRecords(gameOverRecordsEl, { ...records, top }, rank);
}

// Guarda en el top la puntuación pendiente, si la hay, con el nombre escrito
function savePendingScore() {
  if (pendingScore === null) return;
  savedRank = saveScore(nameInput.value, pendingScore);
  pendingScore = null;
  nameForm.classList.add('hidden');
  renderGameOverRecords();
}

// Borra los récords tras confirmarlo, porque no se puede deshacer
function resetRecords() {
  if (!confirm('¿Borrar todos los récords? Esta acción no se puede deshacer.')) return;
  clearRecords();
  savedRank = -1;
  renderRecords(startRecordsEl, loadRecords());
  renderGameOverRecords();
}

// Muestra la pantalla de inicio con los récords y detiene el bucle hasta pulsar «Jugar»
function showStartScreen() {
  cancelAnimationFrame(animId);
  renderRecords(startRecordsEl, loadRecords());
  startScreen.classList.remove('hidden');
}

// Empieza una partida nueva desde la pantalla de inicio
function startGame() {
  started = true;
  startScreen.classList.add('hidden');
  init();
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
  combo = 0;
  bestCombo = 0;
  pendingScore = null;
  savedRank = -1;
  nameInput.value = '';
  gameOverPanel.classList.add('hidden');
  lastTime = performance.now();
  next = randomPiece();
  spawn();
  updateHUD();
  overlay.classList.add('hidden');
  cancelAnimationFrame(animId);
  animId = requestAnimationFrame(loop);
}

document.addEventListener('keydown', e => {
  // Lo que se escribe en el nombre (P, Space, flechas) no son órdenes del juego
  if (e.target === nameInput) {
    // El campo recibe el foco al perder: una tecla que siga mantenida no debe llenar el nombre
    if (e.repeat && e.key.length === 1) e.preventDefault();
    return;
  }
  // Con el foco en un botón, Space/Enter no deben activarlo: Space es la caída
  if (e.target === themeBtn && (e.code === 'Space' || e.code === 'Enter')) {
    e.preventDefault();
    if (e.code === 'Enter') return;
  }
  if (!started) return;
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

restartBtn.addEventListener('click', () => {
  savePendingScore();
  init();
});
playBtn.addEventListener('click', startGame);
nameForm.addEventListener('submit', e => {
  e.preventDefault();
  savePendingScore();
});
nameInput.addEventListener('input', renderGameOverRecords);
resetRecordsBtns.forEach(button => button.addEventListener('click', resetRecords));
themeBtn.addEventListener('click', () => {
  setTheme(theme === 'dark' ? 'light' : 'dark');
  themeBtn.blur();
});

init();
showStartScreen();
