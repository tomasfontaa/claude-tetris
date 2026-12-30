'use strict';

// Skins del juego: paletas, rejillas y forma de dibujar cada bloque.
// Va aparte de game.js (y se carga antes) para añadir o retocar skins sin tocar la lógica.

// Paletas indexadas por tipo de pieza (1–9): I, O, T, S, Z, J, L, tuerca y bomba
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

// Paleta más saturada para el tema claro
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

// Colores de la skin Retro en cada tema
const THEMES = {
  dark:  { colors: COLORS,       grid: '#22222e', highlight: 'rgba(255,255,255,0.12)' },
  light: { colors: COLORS_LIGHT, grid: '#e1e3ec', highlight: 'rgba(255,255,255,0.3)' },
};

// Neon no tiene variante clara: su fondo es siempre negro
const NEON_PALETTE = {
  colors: [null, '#00f0ff', '#fff200', '#b026ff', '#39ff14', '#ff3131', '#2979ff', '#ff9100', '#c0c8ff', '#ff007f'],
  grid: '#14142b',
  highlight: 'rgba(255,255,255,0.55)',
};

const PASTEL_THEMES = {
  dark: {
    colors: [null, '#a8e6ef', '#ffe8a3', '#d9b8e8', '#b9e4bc', '#f4b4b4', '#b8d4f8', '#ffd0a1', '#c9ced8', '#d9737f'],
    grid: '#332f45',
    highlight: 'rgba(255,255,255,0.35)',
  },
  light: {
    colors: [null, '#7fd3e0', '#f8d66d', '#c39bda', '#94d099', '#ee9a9a', '#94b8ee', '#f9b877', '#aab2c0', '#c95d6b'],
    grid: '#f0e4ee',
    highlight: 'rgba(255,255,255,0.45)',
  },
};

const PIXEL_THEMES = {
  dark: {
    colors: [null, '#3cbcfc', '#f8b800', '#9878f8', '#58d854', '#f83800', '#4868fc', '#fc7c2c', '#a4a4a4', '#a80020'],
    grid: '#2a2540',
    highlight: 'rgba(255,255,255,0.45)',
  },
  light: {
    colors: [null, '#0098e8', '#e09800', '#7850f0', '#00a800', '#d82800', '#0048d8', '#e45c10', '#707070', '#880018'],
    grid: '#ddd6c4',
    highlight: 'rgba(255,255,255,0.45)',
  },
};

// Sombra y motas de la textura Pixel art; las motas son [columna, fila] en una rejilla de 6 × 6
const PIXEL_SHADOW = 'rgba(0,0,0,0.3)';
const PIXEL_DARK_SPOTS = [[3, 2], [2, 3], [4, 4]];
const PIXEL_LIGHT_SPOTS = [[1, 1], [2, 1], [1, 2]];

// Bloque cuadrado de color plano con una franja de brillo. Recibe el contexto, la esquina en px,
// el tamaño de celda, el color y el brillo; no devuelve nada (igual que las demás de dibujo).
function drawRetroBlock(context, px, py, size, color, highlight) {
  context.fillStyle = color;
  context.fillRect(px + 1, py + 1, size - 2, size - 2);
  context.fillStyle = highlight;
  context.fillRect(px + 1, py + 1, size - 2, 4);
}

// Bloque con halo de su propio color y un borde interior claro, como un tubo de neón
function drawNeonBlock(context, px, py, size, color, highlight) {
  context.shadowColor = color;
  context.shadowBlur = size * 0.6;
  context.fillStyle = color;
  context.fillRect(px + 3, py + 3, size - 6, size - 6);
  context.shadowBlur = 0;
  context.strokeStyle = highlight;
  context.lineWidth = 1.5;
  context.strokeRect(px + 6, py + 6, size - 12, size - 12);
}

// Rellena un rectángulo de esquinas redondeadas; en navegadores sin roundRect, uno normal.
// Recibe el contexto, la posición, las medidas y el radio; no devuelve nada.
function fillRoundedRect(context, x, y, width, height, radius) {
  context.beginPath();
  if (context.roundRect) context.roundRect(x, y, width, height, radius);
  else context.rect(x, y, width, height);
  context.fill();
}

// Bloque de esquinas redondeadas con un reflejo en la parte superior
function drawPastelBlock(context, px, py, size, color, highlight) {
  context.fillStyle = color;
  fillRoundedRect(context, px + 1, py + 1, size - 2, size - 2, size * 0.3);
  context.fillStyle = highlight;
  fillRoundedRect(context, px + 6, py + 4, size - 12, size * 0.2, size * 0.1);
}

// Bloque con bisel y motas cuadradas que imitan una textura de 8 bits
function drawPixelBlock(context, px, py, size, color, highlight) {
  const pixel = size / 6;
  context.fillStyle = color;
  context.fillRect(px, py, size, size);
  // Los lados del bisel no se solapan para que la pieza fantasma no tenga esquinas más opacas
  context.fillStyle = highlight;
  context.fillRect(px, py, size - pixel, pixel);
  context.fillRect(px, py + pixel, pixel, size - 2 * pixel);
  context.fillStyle = PIXEL_SHADOW;
  context.fillRect(px + pixel, py + size - pixel, size - pixel, pixel);
  context.fillRect(px + size - pixel, py + pixel, pixel, size - 2 * pixel);
  drawPixelSpots(context, px, py, pixel, PIXEL_DARK_SPOTS, PIXEL_SHADOW);
  drawPixelSpots(context, px, py, pixel, PIXEL_LIGHT_SPOTS, highlight);
}

// Pinta las motas de la textura. Recibe el contexto, la esquina del bloque, el tamaño de mota,
// las posiciones y el color; no devuelve nada.
function drawPixelSpots(context, px, py, pixel, spots, color) {
  context.fillStyle = color;
  for (const [column, row] of spots) {
    context.fillRect(px + column * pixel, py + row * pixel, pixel, pixel);
  }
}

// La clave de cada skin es el valor del <select>, de data-skin y de la preferencia guardada
const SKINS = {
  retro:  { themes: THEMES,                                      drawBlock: drawRetroBlock },
  neon:   { themes: { dark: NEON_PALETTE }, onlyDark: true,      drawBlock: drawNeonBlock },
  pastel: { themes: PASTEL_THEMES,                               drawBlock: drawPastelBlock },
  pixel:  { themes: PIXEL_THEMES,                                drawBlock: drawPixelBlock },
};

const DEFAULT_SKIN = 'retro';
const SKIN_STORAGE_KEY = 'tetris.skin';

// Devuelve el nombre de la skin guardada, o la de por defecto si no hay ninguna válida
function loadSkinName() {
  try {
    const savedName = localStorage.getItem(SKIN_STORAGE_KEY);
    if (Object.hasOwn(SKINS, savedName)) return savedName;
  } catch {
    // localStorage puede estar bloqueado: se juega con la skin por defecto
  }
  return DEFAULT_SKIN;
}

// Guarda la preferencia. Recibe el nombre de la skin; no devuelve nada.
function saveSkinName(name) {
  try {
    localStorage.setItem(SKIN_STORAGE_KEY, name);
  } catch {
    // Sin almacenamiento la skin solo dura hasta recargar
  }
}
