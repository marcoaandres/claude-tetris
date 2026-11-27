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
];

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

let gridColor = '#22222e';
let board, current, next, score, lines, level, startLevel, paused, gameOver, lastTime, dropAccum, dropInterval, animId;

function createBoard() {
  return Array.from({ length: ROWS }, () => new Array(COLS).fill(0));
}

function randomPiece() {
  const type = Math.floor(Math.random() * 7) + 1;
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

function clearLines() {
  let cleared = 0;
  let bonus = 0;
  for (let r = ROWS - 1; r >= 0; r--) {
    if (board[r].every(v => v !== 0)) {
      bonus += wildBonus(board[r]); // powerups.js: puntos extra por comodines
      board.splice(r, 1);
      board.unshift(new Array(COLS).fill(0));
      cleared++;
      r++;
    }
  }
  recordsTrackClear(cleared);
  if (cleared) {
    lines += cleared;
    score += (LINE_SCORES[cleared] || 0) * level + bonus;
    level = Math.max(startLevel, Math.floor(lines / 10) + 1);
    powerupsOnLines(lines); // powerups.js
    dropInterval = dropIntervalFor(level);
    updateHUD();
  }
}

function dropIntervalFor(lvl) {
  return Math.max(100, 1000 - (lvl - 1) * 90);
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
  if (current.power) applyPowerUp(current); // powerups.js: el orbe no se queda en el tablero
  else merge();
  clearLines();
  spawn();
}

function spawn() {
  current = next;
  next = nextPieceWithPowerups(); // powerups.js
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

// Delega el dibujo del bloque en la skin activa (ver skins.js)
function drawBlock(context, x, y, colorIndex, size, alpha) {
  if (!colorIndex) return;
  const skin = getSkin();
  const px = x * size, py = y * size;
  const wild = colorIndex === WILD; // comodín (powerups.js)
  context.globalAlpha = alpha ?? 1;
  skin.drawBlock(context, px, py, size, wild ? wildFill(context, px, py, size) : skin.colors[colorIndex], alpha);
  context.globalAlpha = 1;
  if (wild) drawWildMark(context, px, py, size);
}

// Celda de una pieza en juego: orbe si es un power-up, bloque normal si no
function drawPieceBlock(context, piece, x, y, value, size, alpha) {
  if (!value) return;
  if (piece.power) drawPowerCell(context, x * size, y * size, size, piece.power, alpha);
  else drawBlock(context, x, y, value, size, alpha);
}

// Pinta el fondo de un canvas; si la skin no define color se usa el del tema (CSS)
function fillBackground(context, target, color) {
  context.clearRect(0, 0, target.width, target.height);
  if (!color) return;
  context.fillStyle = color;
  context.fillRect(0, 0, target.width, target.height);
}

function drawGrid() {
  ctx.strokeStyle = getSkin().gridColor || gridColor;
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
  fillBackground(ctx, canvas, getSkin().boardBg);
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
        drawPieceBlock(ctx, current, current.x + c, gy + r, current.shape[r][c], BLOCK, 0.2);

  // current piece
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      drawPieceBlock(ctx, current, current.x + c, current.y + r, current.shape[r][c], BLOCK);

  drawPowerupEffects(ctx, BLOCK); // powerups.js
}

function drawNext() {
  const NB = 30;
  fillBackground(nextCtx, nextCanvas, getSkin().nextBg);
  if (next.power) { // orbe centrado en la vista previa
    drawPowerCell(nextCtx, (nextCanvas.width - NB) / 2, (nextCanvas.height - NB) / 2, NB, next.power);
    return;
  }
  const shape = next.shape;
  const offX = Math.floor((4 - shape[0].length) / 2);
  const offY = Math.floor((4 - shape.length) / 2);
  for (let r = 0; r < shape.length; r++)
    for (let c = 0; c < shape[r].length; c++)
      drawBlock(nextCtx, offX + c, offY + r, shape[r][c], NB);
}

function endGame() {
  gameOver = true;
  cancelAnimationFrame(animId);
  overlayTitle.textContent = 'GAME OVER';
  overlayScore.textContent = `Puntuación: ${score.toLocaleString()}`;
  overlay.classList.remove('hidden');
  recordsOnGameOver();
}

function togglePause() {
  if (gameOver) return;
  paused = !paused;
  cancelAnimationFrame(animId);
  if (!paused) {
    closePauseMenu(); // pause.js
    // dt = 0 en el primer frame: sin caída por el tiempo en pausa. dropAccum se
    // conserva para que pausar/reanudar en bucle no congele la gravedad.
    lastTime = performance.now();
    loop(lastTime);
  } else {
    openPauseMenu(); // pause.js
  }
}

function loop(ts) {
  const dt = ts - lastTime;
  lastTime = ts;
  powerupsTick(dt); // powerups.js
  if (!isFrozen()) dropAccum += dt; // Congelar detiene la caída automática
  if (dropAccum >= dropInterval) {
    dropAccum = 0;
    if (!collide(current.shape, current.x, current.y + 1)) {
      current.y++;
    } else {
      lockPiece();
    }
  }
  draw();
  if (!gameOver) animId = requestAnimationFrame(loop); // endGame() ya canceló el frame
}

// lvl: nivel inicial (1–10); si no es válido se usa el elegido en el menú de pausa
function init(lvl) {
  recordsOnGameStart();
  startLevel = resolveStartLevel(lvl); // pause.js
  board = createBoard();
  score = 0;
  lines = 0;
  level = startLevel;
  paused = false;
  gameOver = false;
  dropInterval = dropIntervalFor(level);
  dropAccum = 0;
  lastTime = performance.now();
  powerupsReset(); // powerups.js
  next = randomPiece();
  spawn();
  updateHUD();
  overlay.classList.add('hidden');
  closePauseMenu(); // pause.js
  restartBtn.blur(); // evita que Enter vuelva a reiniciar durante la partida
  cancelAnimationFrame(animId);
  animId = requestAnimationFrame(loop);
}

document.addEventListener('keydown', e => {
  if (!current) return; // partida aún no iniciada (pantalla de inicio)
  if (e.code === 'KeyP' || e.code === 'Escape') { togglePause(); return; }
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

const themeToggle = document.getElementById('theme-toggle');

function setTheme(theme, persist = true) {
  document.documentElement.dataset.theme = theme;
  themeToggle.setAttribute('aria-checked', String(theme === 'light'));
  gridColor = getComputedStyle(document.documentElement).getPropertyValue('--grid').trim() || gridColor;
  if (persist) {
    try { localStorage.setItem('theme', theme); } catch (e) {}
  }
  if (current) { draw(); drawNext(); }
}

themeToggle.addEventListener('click', () => {
  setTheme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light');
  themeToggle.blur(); // evita que Space active el botón
});

// ---- Selector de skin ----
const skinSelect = document.getElementById('skin-select');
const SKIN_GAME_KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'KeyX', 'KeyP', 'Escape'];

for (const [id, skin] of Object.entries(SKINS)) {
  const opt = document.createElement('option');
  opt.value = id;
  opt.textContent = skin.name;
  skinSelect.appendChild(opt);
}

function applySkin(id) {
  setSkin(id);
  skinSelect.value = getSkinId();
  document.body.dataset.skin = getSkinId();
  // redibuja al instante (también en pausa o game over, cuando el loop no corre)
  if (current) { draw(); drawNext(); }
}

skinSelect.addEventListener('change', () => {
  applySkin(skinSelect.value);
  skinSelect.blur(); // las flechas/Espacio vuelven a controlar el juego
});

// Durante la partida, con el select enfocado, las teclas del juego no cambian
// la skin (devuelven el control al juego). En pausa o game over el select se
// puede usar con teclado normalmente.
skinSelect.addEventListener('keydown', e => {
  if (!paused && !gameOver && SKIN_GAME_KEYS.includes(e.code)) {
    e.preventDefault();
    skinSelect.blur();
  }
});

skinSelect.value = getSkinId();
document.body.dataset.skin = getSkinId();

let savedTheme = null;
try { savedTheme = localStorage.getItem('theme'); } catch (e) {}
setTheme(savedTheme === 'light' ? 'light' : 'dark', false);

showStartScreen();
