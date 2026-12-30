'use strict';

// Récords locales: lee, valida y guarda en localStorage el top de puntuaciones y las marcas,
// y los pinta en pantalla. Está aparte de game.js porque no depende de la partida en curso.

const RECORDS_KEY = 'tetris.records';
const MAX_RECORDS = 5;
const MAX_NAME_LENGTH = 12;
const DEFAULT_NAME = 'Anónimo';

// Recorta el nombre recibido y devuelve DEFAULT_NAME si queda vacío
function normalizeName(name) {
  return name.trim().slice(0, MAX_NAME_LENGTH) || DEFAULT_NAME;
}

// Devuelve true si el valor es un entero no negativo
function isValidCount(value) {
  return Number.isInteger(value) && value >= 0;
}

// Devuelve true si la entrada leída del almacenamiento tiene nombre y puntuación válidos
function isValidEntry(entry) {
  return typeof entry?.name === 'string' && isValidCount(entry.score) && entry.score > 0;
}

// Convierte cualquier dato leído en unos récords válidos; lo que falte o esté mal queda vacío
function sanitizeRecords(data) {
  const entries = Array.isArray(data?.top) ? data.top : [];
  const top = entries
    .filter(isValidEntry)
    .map(entry => ({ name: normalizeName(entry.name), score: entry.score }))
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_RECORDS);
  return {
    top,
    bestCombo: isValidCount(data?.bestCombo) ? data.bestCombo : 0,
    maxLines: isValidCount(data?.maxLines) ? data.maxLines : 0,
  };
}

// Devuelve los récords guardados, o unos vacíos si no existen o no se pueden leer
function loadRecords() {
  try {
    return sanitizeRecords(JSON.parse(localStorage.getItem(RECORDS_KEY)));
  } catch {
    return sanitizeRecords(null);
  }
}

// Guarda los récords recibidos y devuelve true si se ha podido
function saveRecords(records) {
  try {
    localStorage.setItem(RECORDS_KEY, JSON.stringify(records));
    return true;
  } catch {
    // Sin almacenamiento (bloqueado o lleno) el juego sigue funcionando, solo que no recuerda
    return false;
  }
}

// Borra todos los récords guardados
function clearRecords() {
  saveRecords(sanitizeRecords(null));
}

// Devuelve true si la puntuación merece entrar en el top
function qualifiesForTop(score) {
  const { top } = loadRecords();
  if (score <= 0) return false;
  return top.length < MAX_RECORDS || score > top[MAX_RECORDS - 1].score;
}

// Devuelve el top con la entrada colocada y su posición (-1 si se queda fuera).
// En caso de empate, la puntuación más antigua queda por delante.
function addToTop(top, entry) {
  const lowerIndex = top.findIndex(other => other.score < entry.score);
  const position = lowerIndex === -1 ? top.length : lowerIndex;
  const newTop = [...top.slice(0, position), entry, ...top.slice(position)].slice(0, MAX_RECORDS);
  return { top: newTop, rank: position < MAX_RECORDS ? position : -1 };
}

// Guarda una puntuación en el top y devuelve su posición (-1 si no queda guardada)
function saveScore(name, score) {
  const records = loadRecords();
  const { top, rank } = addToTop(records.top, { name: normalizeName(name), score });
  return saveRecords({ ...records, top }) ? rank : -1;
}

// Actualiza el mejor combo y las líneas máximas si la partida recibida los supera
function saveBestStats(combo, lineCount) {
  const records = loadRecords();
  saveRecords({
    ...records,
    bestCombo: Math.max(records.bestCombo, combo),
    maxLines: Math.max(records.maxLines, lineCount),
  });
}

// Crea un elemento con texto; usa textContent para que un nombre nunca se interprete como HTML
function createTextElement(tag, className, text) {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

// Devuelve la lista ordenada del top, resaltando la fila highlightRank
function createTopList(top, highlightRank) {
  const list = document.createElement('ol');
  list.className = 'records-list';
  top.forEach((entry, index) => {
    const row = document.createElement('li');
    if (index === highlightRank) row.className = 'highlight';
    row.append(
      createTextElement('span', 'records-name', entry.name),
      createTextElement('span', 'records-score', entry.score.toLocaleString()),
    );
    list.append(row);
  });
  return list;
}

// Sustituye el contenido de container por la tabla de récords recibida
function renderRecords(container, records, highlightRank = -1) {
  const topContent = records.top.length
    ? createTopList(records.top, highlightRank)
    : createTextElement('p', 'records-empty', 'Todavía no hay récords');
  container.replaceChildren(
    createTextElement('p', 'records-title', 'TOP 5'),
    topContent,
    createTextElement('p', 'records-stats', `Mejor combo: ${records.bestCombo}`),
    createTextElement('p', 'records-stats', `Líneas máximas: ${records.maxLines}`),
  );
}
