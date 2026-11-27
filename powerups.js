'use strict';

// ---- Power-ups ----
// Cada POWERUP_EVERY líneas la siguiente pieza es un orbe especial de 1×1.
// El orbe cae y se controla como cualquier pieza, pero al fijarse no se queda
// en el tablero: dispara su efecto en la celda donde aterriza.
// Se carga ANTES de game.js; el estado del juego (board, score, level, lines,
// next, current...) solo se usa dentro de funciones, cuando game.js ya está cargado.

const POWERUP_EVERY = 5;     // líneas entre power-ups
const FREEZE_MS = 5000;      // duración de Congelar
const FLASH_MS = 450;        // destello de las celdas afectadas
const TOAST_MS = 1200;       // aviso con el nombre del power-up
const WILD = 20;             // valor de celda: comodín
const POWER_CELL = 21;       // valor de celda del orbe (solo en la pieza, nunca en el tablero)
const DESTROY_POINTS = 10;   // por bloque destruido con Bomba/Rayo (× nivel)
const WILD_POINTS = 50;      // por comodín en una línea completada (× nivel)

const POWERUPS = {
  bomb:    { name: 'Bomba',    icon: '💣', color: '#ff5252' },
  ray:     { name: 'Rayo',     icon: '⚡', color: '#ffd740' },
  tint:    { name: 'Tinte',    icon: '🎨', color: '#e040fb' },
  gravity: { name: 'Gravedad', icon: '🧲', color: '#69f0ae' },
  freeze:  { name: 'Congelar', icon: '❄️', color: '#40c4ff' },
};
const POWERUP_KINDS = Object.keys(POWERUPS);

const powerupStatusEl = document.getElementById('powerup-status');
const powerupFreezeEl = document.getElementById('powerup-freeze');

let nextPowerAt = POWERUP_EVERY;
let pendingPower = false;
let freezeLeft = 0;
let flashes = [];
let toast = null;
let lastStatusText = null;
let lastFreezeText = null;

function powerupsReset() {
  nextPowerAt = POWERUP_EVERY;
  pendingPower = false;
  freezeLeft = 0;
  flashes = [];
  toast = null;
  renderPowerupStatus();
}

// Llamada desde clearLines() con el total de líneas acumuladas
function powerupsOnLines(total) {
  while (total >= nextPowerAt) {
    pendingPower = true;
    nextPowerAt += POWERUP_EVERY;
  }
}

// Siguiente pieza de la cola: un orbe si hay un power-up pendiente
function nextPieceWithPowerups() {
  if (!pendingPower) return randomPiece();
  pendingPower = false;
  const power = POWERUP_KINDS[Math.floor(Math.random() * POWERUP_KINDS.length)];
  return { type: 0, power, shape: [[POWER_CELL]], x: Math.floor(COLS / 2), y: 0 };
}

function isFrozen() {
  return freezeLeft > 0;
}

// ---- Efectos ----

function inBoard(r, c) {
  return r >= 0 && r < ROWS && c >= 0 && c < COLS;
}

// Color a teñir: el del bloque sobre el que cae el orbe; si cae sobre el suelo
// o sobre un comodín, el color más abundante del tablero.
function tintTarget(x, y) {
  const below = inBoard(y + 1, x) ? board[y + 1][x] : 0;
  if (below && below !== WILD) return below;
  const counts = new Array(WILD).fill(0);
  for (const row of board) for (const v of row) if (v > 0 && v < WILD) counts[v]++;
  let best = 0;
  for (let i = 1; i < WILD; i++) if (counts[i] > counts[best]) best = i;
  return best;
}

// Hace caer todos los bloques de cada columna, eliminando los huecos
function compactBoard(hit) {
  for (let c = 0; c < COLS; c++) {
    const col = [];
    for (let r = ROWS - 1; r >= 0; r--) if (board[r][c]) col.push(board[r][c]);
    for (let r = ROWS - 1, i = 0; r >= 0; r--, i++) {
      const v = i < col.length ? col[i] : 0;
      if (board[r][c] !== v && v) hit.push([r, c]);
      board[r][c] = v;
    }
  }
}

// Ejecuta el efecto del orbe en su posición de aterrizaje (lo llama lockPiece)
function applyPowerUp(piece) {
  const def = POWERUPS[piece.power];
  const x = piece.x, y = piece.y;
  const hit = [];
  let destroyed = 0;
  const destroy = (r, c) => {
    if (!inBoard(r, c)) return;
    hit.push([r, c]);
    if (board[r][c]) { board[r][c] = 0; destroyed++; }
  };

  switch (piece.power) {
    case 'bomb':
      for (let dr = -1; dr <= 1; dr++)
        for (let dc = -1; dc <= 1; dc++) destroy(y + dr, x + dc);
      break;
    case 'ray':
      for (let c = 0; c < COLS; c++) destroy(y, c);
      for (let r = 0; r < ROWS; r++) if (r !== y) destroy(r, x);
      break;
    case 'tint': {
      const color = tintTarget(x, y);
      if (color) {
        for (let r = 0; r < ROWS; r++)
          for (let c = 0; c < COLS; c++)
            if (board[r][c] === color) { board[r][c] = WILD; hit.push([r, c]); }
      }
      break;
    }
    case 'gravity':
      compactBoard(hit);
      break;
    case 'freeze':
      freezeLeft = FREEZE_MS;
      break;
  }

  if (destroyed) {
    score += destroyed * DESTROY_POINTS * level;
    updateHUD();
  }
  if (hit.length) flashes.push({ cells: hit, color: def.color, t: FLASH_MS });
  toast = { text: `${def.icon} ${def.name.toUpperCase()}`, color: def.color, t: TOAST_MS };
  renderPowerupStatus();
}

// Puntos extra por los comodines de una fila completada
function wildBonus(row) {
  return row.reduce((n, v) => n + (v === WILD ? 1 : 0), 0) * WILD_POINTS * level;
}

// Avanza temporizadores (solo corre dentro del loop: se detiene en pausa)
function powerupsTick(dt) {
  if (dt < 0) dt = 0;
  if (freezeLeft > 0) freezeLeft = Math.max(0, freezeLeft - dt);
  if (flashes.length) {
    for (const f of flashes) f.t -= dt;
    flashes = flashes.filter(f => f.t > 0);
  }
  if (toast && (toast.t -= dt) <= 0) toast = null;
  renderPowerupStatus();
}

// ---- Panel ----

function renderPowerupStatus() {
  let status;
  if (current && current.power) status = `${POWERUPS[current.power].icon} ${POWERUPS[current.power].name} en juego`;
  else if (next && next.power) status = `${POWERUPS[next.power].icon} ${POWERUPS[next.power].name} ¡ya viene!`;
  else {
    const left = Math.max(1, nextPowerAt - (lines || 0));
    status = `en ${left} ${left === 1 ? 'línea' : 'líneas'}`;
  }
  if (status !== lastStatusText) {
    powerupStatusEl.textContent = status;
    lastStatusText = status;
  }
  const freeze = freezeLeft > 0 ? `❄️ Congelado ${(freezeLeft / 1000).toFixed(1)}s` : '';
  if (freeze !== lastFreezeText) {
    powerupFreezeEl.textContent = freeze;
    powerupFreezeEl.hidden = !freeze;
    lastFreezeText = freeze;
  }
}

// ---- Dibujo ----

// Orbe del power-up; px/py = esquina superior izquierda de la celda en píxeles
function drawPowerCell(context, px, py, size, kind, alpha) {
  const def = POWERUPS[kind];
  const a = alpha ?? 1;
  const cx = px + size / 2, cy = py + size / 2;
  const pulse = a < 1 ? 1 : 0.92 + 0.08 * Math.sin(performance.now() / 150);
  const r = (size / 2 - 2) * pulse;
  context.save();
  context.globalAlpha = a;
  const g = context.createRadialGradient(cx - r / 3, cy - r / 3, r / 6, cx, cy, r);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.45, def.color);
  g.addColorStop(1, '#222');
  context.fillStyle = g;
  context.beginPath();
  context.arc(cx, cy, r, 0, Math.PI * 2);
  context.fill();
  context.strokeStyle = '#ffffff';
  context.lineWidth = 1.5;
  context.stroke();
  context.font = `${Math.floor(size * 0.55)}px sans-serif`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(def.icon, cx, cy + 1);
  context.restore();
}

// Relleno arcoíris de un comodín (se pasa como "color" al drawBlock de la skin)
function wildFill(context, px, py, size) {
  const g = context.createLinearGradient(px, py, px + size, py + size);
  g.addColorStop(0, '#ff5252');
  g.addColorStop(0.25, '#ffd740');
  g.addColorStop(0.5, '#69f0ae');
  g.addColorStop(0.75, '#40c4ff');
  g.addColorStop(1, '#e040fb');
  return g;
}

// Marca de estrella encima del bloque comodín
function drawWildMark(context, px, py, size) {
  context.save();
  context.fillStyle = 'rgba(255,255,255,0.9)';
  context.font = `bold ${Math.floor(size * 0.5)}px sans-serif`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText('★', px + size / 2, py + size / 2 + 1);
  context.restore();
}

// Capa de efectos sobre el tablero: tinte de congelación, destellos y aviso
function drawPowerupEffects(context, size) {
  const w = COLS * size, h = ROWS * size;
  context.save();
  if (freezeLeft > 0) {
    context.fillStyle = 'rgba(64,196,255,0.12)';
    context.fillRect(0, 0, w, h);
    context.strokeStyle = 'rgba(64,196,255,0.7)';
    context.lineWidth = 4;
    context.strokeRect(2, 2, w - 4, h - 4);
  }
  for (const f of flashes) {
    context.globalAlpha = 0.7 * (f.t / FLASH_MS);
    context.fillStyle = f.color;
    for (const [r, c] of f.cells) context.fillRect(c * size, r * size, size, size);
  }
  if (toast) {
    context.globalAlpha = Math.min(1, toast.t / 300);
    context.font = 'bold 28px sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.shadowColor = 'rgba(0,0,0,0.8)';
    context.shadowBlur = 8;
    context.fillStyle = toast.color;
    context.fillText(toast.text, w / 2, h / 3);
  }
  context.restore();
}
