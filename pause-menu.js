'use strict';

// Menú de pausa: muestra sus opciones (reanudar, reiniciar, controles y nivel inicial)
// y recuerda las teclas pulsadas mientras está abierto. Va aparte para no mezclar
// esta interfaz con la lógica de la partida de game.js.

const pauseMenu = document.getElementById('pause-menu');
const resumeBtn = document.getElementById('resume-btn');
const pauseRestartBtn = document.getElementById('pause-restart-btn');
const controlsBtn = document.getElementById('controls-btn');
const pauseControls = document.getElementById('pause-controls');
const startLevelSelect = document.getElementById('start-level');

const keysPressedInMenu = new Set();

// Muestra u oculta la lista de teclas del menú. Recibe un booleano.
function showPauseControls(visible) {
  pauseControls.classList.toggle('hidden', !visible);
  controlsBtn.setAttribute('aria-expanded', String(visible));
}

// Abre el menú, siempre con la lista de controles plegada.
function openPauseMenu() {
  showPauseControls(false);
  pauseMenu.classList.remove('hidden');
}

// Cierra el menú y le quita el foco, para que las teclas vuelvan al juego.
function closePauseMenu() {
  if (pauseMenu.contains(document.activeElement)) document.activeElement.blur();
  pauseMenu.classList.add('hidden');
}

// Devuelve el nivel (1–10) elegido para la próxima partida.
function getSelectedStartLevel() {
  return Number(startLevelSelect.value);
}

// Anota una tecla pulsada con el menú abierto. Recibe su `code`.
function rememberKeyPressedInMenu(code) {
  keysPressedInMenu.add(code);
}

// Recibe un evento keydown y devuelve true si la tecla sigue mantenida desde el menú.
function isKeyHeldSinceMenu(event) {
  // Sin `repeat` es una pulsación nueva: la tecla se soltó y vuelve a valer
  if (!event.repeat) keysPressedInMenu.delete(event.code);
  return keysPressedInMenu.has(event.code);
}

// togglePause() e init() son de game.js, que se carga después: se llaman al hacer clic
resumeBtn.addEventListener('click', () => togglePause());
pauseRestartBtn.addEventListener('click', () => init());
controlsBtn.addEventListener('click', () => {
  showPauseControls(pauseControls.classList.contains('hidden'));
});
