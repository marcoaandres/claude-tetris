'use strict';

// Modo combo y multiplicadores: combo encadenado, T-spin, Back-to-Back y
// Perfect Clear, con efectos visuales (textos flotantes, panel, sacudida) y
// sonoros (Web Audio, sin archivos externos).
// Se carga ANTES de game.js. Las referencias al estado del juego (board, current,
// COLS, ROWS) solo se usan dentro de funciones llamadas desde game.js.
// Ojo: records.js ya declara las globales `combo` y `maxCombo`; aquí todo vive
// dentro del objeto `chain` para no chocar con ellas.

const SOUND_KEY = 'tetris.sound';

// Puntos base (se multiplican por el nivel en game.js)
const TSPIN_SCORES = [400, 800, 1200, 1600];      // T-spin con 0, 1, 2, 3 líneas
const TSPIN_MINI_SCORES = [100, 200, 400];        // T-spin mini con 0, 1, 2 líneas
const PERFECT_CLEAR_SCORES = [0, 800, 1200, 1800, 2000]; // por líneas
const PERFECT_CLEAR_B2B_TETRIS = 3200;
const B2B_FACTOR = 1.5;

// Esquinas de la caja 3×3 de la T y las dos "frontales" (hacia donde apunta)
// según la rotación (0 = arriba, 1 = derecha, 2 = abajo, 3 = izquierda).
const T_CORNERS = [[0, 0], [2, 0], [0, 2], [2, 2]]; // [col, fila]
const T_FRONT = [
  [[0, 0], [2, 0]],
  [[2, 0], [2, 2]],
  [[0, 2], [2, 2]],
  [[0, 0], [0, 2]],
];

const chain = {
  count: 0,          // piezas consecutivas que limpiaron líneas
  b2b: false,        // la última limpieza "difícil" sigue activa (Tetris o T-spin)
  lastWasRotate: false,
  sound: loadSoundPref(),
  audio: null,
};

const comboValueEl = document.getElementById('combo-value');
const comboSection = document.getElementById('combo-section');
const b2bBadge = document.getElementById('b2b-badge');
const fxLayer = document.getElementById('combo-fx');
const boardWrap = document.getElementById('board-wrap');

function loadSoundPref() {
  try { return localStorage.getItem(SOUND_KEY) !== 'off'; } catch (e) { return true; }
}

// ---- Seguimiento de movimientos (para T-spin) ----

function comboNoteRotate() { chain.lastWasRotate = true; }
function comboNoteMove() { chain.lastWasRotate = false; }

function isBlocked(x, y) {
  return x < 0 || x >= COLS || y >= ROWS || (y >= 0 && board[y][x] !== 0);
}

// Regla de las 3 esquinas. Debe llamarse ANTES de fijar la pieza en el tablero.
// Devuelve null, 'mini' o 'full'.
function comboDetectTSpin(piece) {
  if (piece.type !== 3 || !chain.lastWasRotate) return null;
  const filled = T_CORNERS.filter(([c, r]) => isBlocked(piece.x + c, piece.y + r)).length;
  if (filled < 3) return null;
  const front = T_FRONT[piece.rot % 4].every(([c, r]) => isBlocked(piece.x + c, piece.y + r));
  return front ? 'full' : 'mini';
}

// ---- Puntuación ----

// Se llama en cada pieza fijada. Devuelve los puntos base (sin multiplicar por nivel).
function comboOnLock(cleared, tspin, perfectClear) {
  let base;
  if (tspin === 'full') base = TSPIN_SCORES[cleared] || 0;
  else if (tspin === 'mini') base = TSPIN_MINI_SCORES[cleared] || 0;
  else base = LINE_SCORES[cleared] || 0;

  if (!cleared) {
    // Sin líneas: el combo se rompe; el B2B se conserva. Un T-spin sin líneas puntúa igual.
    chain.count = 0;
    renderComboPanel();
    if (tspin) {
      showFx([{ text: tspinLabel(tspin, 0), cls: 'fx-tspin' }]);
      playTone('tspin', 0);
    }
    return base;
  }

  const difficult = cleared === 4 || tspin !== null;
  const isB2B = difficult && chain.b2b;
  chain.b2b = difficult;
  chain.count++;
  const multiplier = chain.count; // x1, x2, x3, x4...

  let points = base;
  if (isB2B) points = Math.floor(points * B2B_FACTOR);
  points *= multiplier;

  if (perfectClear) {
    points += (isB2B && cleared === 4) ? PERFECT_CLEAR_B2B_TETRIS : PERFECT_CLEAR_SCORES[cleared];
  }

  // Efectos
  const msgs = [];
  if (tspin) msgs.push({ text: tspinLabel(tspin, cleared), cls: 'fx-tspin' });
  else if (cleared === 4) msgs.push({ text: 'TETRIS', cls: 'fx-tetris' });
  if (isB2B) msgs.push({ text: 'BACK-TO-BACK', cls: 'fx-b2b' });
  if (multiplier > 1) msgs.push({ text: `COMBO x${multiplier}`, cls: 'fx-combo' });
  if (perfectClear) msgs.push({ text: 'PERFECT CLEAR!', cls: 'fx-perfect' });
  if (msgs.length) showFx(msgs);

  if (perfectClear || isB2B || multiplier >= 4) shakeBoard(perfectClear ? 'big' : 'small');
  if (perfectClear) flashBoard();

  if (perfectClear) playTone('perfect', multiplier);
  else if (isB2B) playTone('b2b', multiplier);
  else if (tspin) playTone('tspin', multiplier);
  else if (multiplier > 1 || cleared === 4) playTone('combo', multiplier);
  else playTone('clear', multiplier);

  renderComboPanel(multiplier > 1);
  return points;
}

function tspinLabel(tspin, cleared) {
  const names = ['', ' SINGLE', ' DOUBLE', ' TRIPLE'];
  return `T-SPIN${tspin === 'mini' ? ' MINI' : ''}${names[cleared] || ''}`;
}

// init(): reinicia el estado del combo
function comboReset() {
  chain.count = 0;
  chain.b2b = false;
  chain.lastWasRotate = false;
  fxLayer.replaceChildren();
  renderComboPanel();
}

// ---- Efectos visuales ----

function renderComboPanel(bump) {
  comboValueEl.textContent = chain.count > 1 ? `x${chain.count}` : '—';
  comboSection.classList.toggle('active', chain.count > 1);
  b2bBadge.classList.toggle('hidden', !chain.b2b);
  if (bump) restartAnimation(comboValueEl, 'bump');
}

function restartAnimation(el, cls) {
  el.classList.remove(cls);
  void el.offsetWidth; // fuerza reflow para reiniciar la animación CSS
  el.classList.add(cls);
}

function showFx(msgs) {
  const group = document.createElement('div');
  group.className = 'fx-group';
  for (const m of msgs) {
    const line = document.createElement('span');
    line.className = `fx-text ${m.cls}`;
    line.textContent = m.text;
    group.appendChild(line);
  }
  group.addEventListener('animationend', () => group.remove(), { once: true });
  // el mensaje nuevo sustituye al anterior para que no se solapen
  fxLayer.querySelectorAll('.fx-group').forEach(g => g.remove());
  fxLayer.appendChild(group);
}

function shakeBoard(size) {
  boardWrap.classList.remove('shake-small', 'shake-big');
  void boardWrap.offsetWidth;
  boardWrap.classList.add(`shake-${size}`);
}

function flashBoard() {
  restartAnimation(fxLayer, 'flash');
}

// ---- Sonido (Web Audio API) ----

function getAudio() {
  if (!chain.sound) return null;
  if (!chain.audio) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    try { chain.audio = new Ctx(); } catch (e) { return null; }
  }
  if (chain.audio.state === 'suspended') chain.audio.resume();
  return chain.audio;
}

function beep(ac, freq, start, dur, type = 'square', vol = 0.08) {
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ac.currentTime + start);
  gain.gain.setValueAtTime(vol, ac.currentTime + start);
  gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + start + dur);
  osc.connect(gain).connect(ac.destination);
  osc.start(ac.currentTime + start);
  osc.stop(ac.currentTime + start + dur);
}

// El tono sube con el multiplicador (un semitono por paso, tope de una octava)
function playTone(kind, multiplier) {
  const ac = getAudio();
  if (!ac) return;
  const root = 440 * Math.pow(2, Math.min(Math.max(multiplier - 1, 0), 12) / 12);
  switch (kind) {
    case 'clear':
      beep(ac, root, 0, 0.12);
      break;
    case 'combo':
      beep(ac, root, 0, 0.1);
      beep(ac, root * 1.26, 0.08, 0.1);
      beep(ac, root * 1.5, 0.16, 0.16);
      break;
    case 'tspin':
      beep(ac, root * 0.75, 0, 0.08, 'sawtooth');
      beep(ac, root * 1.5, 0.07, 0.18, 'sawtooth');
      break;
    case 'b2b':
      beep(ac, root, 0, 0.1, 'triangle', 0.15);
      beep(ac, root * 1.5, 0.09, 0.1, 'triangle', 0.15);
      beep(ac, root * 2, 0.18, 0.25, 'triangle', 0.15);
      break;
    case 'perfect':
      [1, 1.26, 1.5, 2, 2.52, 3].forEach((f, i) => beep(ac, root * f, i * 0.07, 0.3, 'triangle', 0.12));
      break;
  }
}

function comboToggleSound() {
  chain.sound = !chain.sound;
  try { localStorage.setItem(SOUND_KEY, chain.sound ? 'on' : 'off'); } catch (e) {}
  renderSoundState();
}

const soundStateEl = document.getElementById('sound-state');
function renderSoundState() {
  soundStateEl.textContent = chain.sound ? 'on' : 'off';
}
renderSoundState();
