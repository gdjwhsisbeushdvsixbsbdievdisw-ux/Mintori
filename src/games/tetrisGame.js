import { getGameProgress, saveGameProgress } from "./gameProgress";
import { sfx } from "./soundFx";

const COLS = 10;
const ROWS = 20;
const CELL = 22;

const SHAPES = [
  { key: "I", color: "#0ea5e9", matrix: [[1, 1, 1, 1]] },
  { key: "O", color: "#f59e0b", matrix: [[1, 1], [1, 1]] },
  { key: "T", color: "#8b5cf6", matrix: [[0, 1, 0], [1, 1, 1]] },
  { key: "S", color: "#10b981", matrix: [[0, 1, 1], [1, 1, 0]] },
  { key: "Z", color: "#ef4444", matrix: [[1, 1, 0], [0, 1, 1]] },
  { key: "J", color: "#2563eb", matrix: [[1, 0, 0], [1, 1, 1]] },
  { key: "L", color: "#f97316", matrix: [[0, 0, 1], [1, 1, 1]] }
];

function rotateMatrix(matrix) {
  const rows = matrix.length;
  const cols = matrix[0].length;
  const out = Array.from({ length: cols }, () => Array(rows).fill(0));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      out[c][rows - 1 - r] = matrix[r][c];
    }
  }
  return out;
}

function randomPiece() {
  const spec = SHAPES[Math.floor(Math.random() * SHAPES.length)];
  return {
    key: spec.key,
    color: spec.color,
    matrix: spec.matrix.map((row) => [...row]),
    x: Math.floor((COLS - spec.matrix[0].length) / 2),
    y: 0
  };
}

export function mountTetrisGame(container, { onProgressChange }) {
  let progress = getGameProgress("tetris");
  let board = [];
  let current = null;
  let nextPiece = null;
  let score = 0;
  let lines = 0;
  let level = 1;
  let linesForNext = 6;
  let state = "ready"; // ready | playing | paused | over
  let timerId = null;

  container.innerHTML = `
    <div class="mg-panel stack-3">
      <div class="mg-hud">
        <div class="mg-hud-item"><span class="mg-hud-label">Cấp</span><strong class="mg-hud-val font-mono-num" data-t-level>1</strong></div>
        <div class="mg-hud-item"><span class="mg-hud-label">Điểm</span><strong class="mg-hud-val font-mono-num" data-t-score>0</strong></div>
        <div class="mg-hud-item"><span class="mg-hud-label">Hàng</span><strong class="mg-hud-val font-mono-num" data-t-lines>0</strong></div>
        <div class="mg-hud-item"><span class="mg-hud-label">Kỷ lục</span><strong class="mg-hud-val font-mono-num" data-t-best>${progress.bestScore}</strong></div>
      </div>

      <div class="mg-tetris-layout">
        <div class="mg-canvas-box">
          <canvas data-t-canvas width="${COLS * CELL}" height="${ROWS * CELL}" aria-label="Bàn xếp hình"></canvas>
          <div class="mg-overlay-msg" data-t-overlay>
            <strong>Xếp hình</strong>
            <span class="text-sm-muted">Mỗi cấp tốc độ rơi nhanh hơn, từ cấp 3 thêm hàng cản</span>
            <button type="button" class="btn btn-primary btn-sm" data-t-action="start">Bắt đầu</button>
          </div>
        </div>
        <div class="mg-side stack-3">
          <div class="mg-preview-box">
            <span class="mg-hud-label">Tiếp theo</span>
            <canvas data-t-next width="96" height="72" aria-label="Khối tiếp theo"></canvas>
          </div>
          <p class="text-xs-muted no-margin">Mũi tên / WASD để di chuyển, ↑ hoặc W xoay, Space thả nhanh.</p>
          <div class="row-wrap">
            <button type="button" class="btn btn-outline btn-sm" data-t-action="pause">Tạm dừng</button>
            <button type="button" class="btn btn-outline btn-sm" data-t-action="start">Chơi lại</button>
          </div>
        </div>
      </div>

      <div class="mg-controls-row" aria-label="Điều khiển cảm ứng">
        <button type="button" class="btn btn-outline mg-ctrl-btn" data-t-move="left">◄</button>
        <button type="button" class="btn btn-outline mg-ctrl-btn" data-t-move="rotate">↻</button>
        <button type="button" class="btn btn-outline mg-ctrl-btn" data-t-move="down">▼</button>
        <button type="button" class="btn btn-outline mg-ctrl-btn" data-t-move="right">►</button>
        <button type="button" class="btn btn-primary mg-ctrl-btn" data-t-move="drop">Thả</button>
      </div>
    </div>
  `;

  const canvas = container.querySelector("[data-t-canvas]");
  const nextCanvas = container.querySelector("[data-t-next]");
  const ctx = canvas.getContext("2d");
  const nctx = nextCanvas.getContext("2d");
  const overlay = container.querySelector("[data-t-overlay]");
  const levelEl = container.querySelector("[data-t-level]");
  const scoreEl = container.querySelector("[data-t-score]");
  const linesEl = container.querySelector("[data-t-lines]");
  const bestEl = container.querySelector("[data-t-best]");
  const pauseBtn = container.querySelector('[data-t-action="pause"]');

  function clearLoop() {
    if (timerId) {
      window.clearInterval(timerId);
      timerId = null;
    }
  }

  function getSpeedMs() {
    return Math.max(95, Math.round(680 * Math.pow(0.84, level - 1)));
  }

  function startLoop() {
    clearLoop();
    timerId = window.setInterval(() => {
      if (!container.isConnected) {
        cleanup();
        return;
      }
      if (state === "playing") stepDown();
    }, getSpeedMs());
  }

  function makeEmptyBoard() {
    return Array.from({ length: ROWS }, () => Array(COLS).fill(null));
  }

  function addGarbageRow() {
    const gap = Math.floor(Math.random() * COLS);
    const row = Array.from({ length: COLS }, (_, idx) => (idx === gap ? null : "#64748b"));
    board.shift();
    board.push(row);
  }

  function collides(piece, dx = 0, dy = 0, mat = piece.matrix) {
    for (let r = 0; r < mat.length; r++) {
      for (let c = 0; c < mat[r].length; c++) {
        if (!mat[r][c]) continue;
        const nx = piece.x + c + dx;
        const ny = piece.y + r + dy;
        if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
        if (ny >= 0 && board[ny][nx]) return true;
      }
    }
    return false;
  }

  function ghostY() {
    if (!current) return 0;
    let dy = 0;
    while (!collides(current, 0, dy + 1)) dy++;
    return current.y + dy;
  }

  function updateHud() {
    levelEl.textContent = String(level);
    scoreEl.textContent = String(score);
    linesEl.textContent = String(lines);
    bestEl.textContent = String(progress.bestScore);
    pauseBtn.textContent = state === "paused" ? "Tiếp tục" : "Tạm dừng";
  }

  function drawCell(context, x, y, color, size = CELL, alpha = 1) {
    context.save();
    context.globalAlpha = alpha;
    context.fillStyle = color;
    context.fillRect(x * size + 1, y * size + 1, size - 2, size - 2);
    context.fillStyle = "rgba(255,255,255,0.22)";
    context.fillRect(x * size + 1, y * size + 1, size - 2, 4);
    context.restore();
  }

  function draw() {
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = "rgba(148, 163, 184, 0.14)";
    ctx.lineWidth = 1;
    for (let x = 0; x <= COLS; x++) {
      ctx.beginPath();
      ctx.moveTo(x * CELL, 0);
      ctx.lineTo(x * CELL, ROWS * CELL);
      ctx.stroke();
    }
    for (let y = 0; y <= ROWS; y++) {
      ctx.beginPath();
      ctx.moveTo(0, y * CELL);
      ctx.lineTo(COLS * CELL, y * CELL);
      ctx.stroke();
    }

    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (board[r][c]) drawCell(ctx, c, r, board[r][c]);
      }
    }

    if (current) {
      const gy = ghostY();
      for (let r = 0; r < current.matrix.length; r++) {
        for (let c = 0; c < current.matrix[r].length; c++) {
          if (!current.matrix[r][c]) continue;
          drawCell(ctx, current.x + c, gy + r, current.color, CELL, 0.22);
          drawCell(ctx, current.x + c, current.y + r, current.color, CELL, 1);
        }
      }
    }

    nctx.fillStyle = "#0f172a";
    nctx.fillRect(0, 0, nextCanvas.width, nextCanvas.height);
    if (nextPiece) {
      const s = 18;
      const mat = nextPiece.matrix;
      const ox = (nextCanvas.width - mat[0].length * s) / 2;
      const oy = (nextCanvas.height - mat.length * s) / 2;
      for (let r = 0; r < mat.length; r++) {
        for (let c = 0; c < mat[r].length; c++) {
          if (!mat[r][c]) continue;
          nctx.fillStyle = nextPiece.color;
          nctx.fillRect(ox + c * s + 1, oy + r * s + 1, s - 2, s - 2);
        }
      }
    }
  }

  function persistIfBetter() {
    if (score > progress.bestScore || level > progress.level) {
      progress = saveGameProgress("tetris", {
        bestScore: Math.max(progress.bestScore, score),
        level: Math.max(progress.level, level)
      });
      onProgressChange?.();
    }
  }

  function lockPiece() {
    for (let r = 0; r < current.matrix.length; r++) {
      for (let c = 0; c < current.matrix[r].length; c++) {
        if (!current.matrix[r][c]) continue;
        const by = current.y + r;
        const bx = current.x + c;
        if (by >= 0 && by < ROWS && bx >= 0 && bx < COLS) {
          board[by][bx] = current.color;
        }
      }
    }

    let cleared = 0;
    for (let r = ROWS - 1; r >= 0; r--) {
      if (board[r].every(Boolean)) {
        board.splice(r, 1);
        board.unshift(Array(COLS).fill(null));
        cleared++;
        r++;
      }
    }

    if (cleared > 0) {
      const table = [0, 100, 300, 500, 800];
      score += (table[cleared] || 800) * level;
      lines += cleared;
      sfx.score();
      const targetLevel = 1 + Math.floor(lines / linesForNext);
      if (targetLevel > level) {
        level = targetLevel;
        sfx.levelUp();
        if (level >= 3) addGarbageRow();
        startLoop();
      }
    } else {
      score += 5;
      sfx.tap();
    }

    persistIfBetter();
    current = nextPiece || randomPiece();
    nextPiece = randomPiece();
    if (collides(current)) {
      gameOver();
    }
    updateHud();
    draw();
  }

  function stepDown() {
    if (!current || state !== "playing") return;
    if (!collides(current, 0, 1)) {
      current.y++;
      draw();
    } else {
      lockPiece();
    }
  }

  function hardDrop() {
    if (!current || state !== "playing") return;
    while (!collides(current, 0, 1)) {
      current.y++;
      score += 1;
    }
    lockPiece();
  }

  function move(dir) {
    if (!current || state !== "playing") return;
    if (dir === "left" && !collides(current, -1, 0)) {
      current.x--;
      sfx.move();
    } else if (dir === "right" && !collides(current, 1, 0)) {
      current.x++;
      sfx.move();
    } else if (dir === "down") {
      stepDown();
      return;
    } else if (dir === "rotate") {
      const rot = rotateMatrix(current.matrix);
      const kicks = [0, -1, 1, -2, 2];
      for (const k of kicks) {
        if (!collides(current, k, 0, rot)) {
          current.matrix = rot;
          current.x += k;
          sfx.move();
          break;
        }
      }
    } else if (dir === "drop") {
      hardDrop();
      return;
    }
    draw();
  }

  function startGame() {
    board = makeEmptyBoard();
    score = 0;
    lines = 0;
    level = 1;
    current = randomPiece();
    nextPiece = randomPiece();
    state = "playing";
    overlay.hidden = true;
    updateHud();
    draw();
    startLoop();
  }

  function togglePause() {
    if (state === "playing") {
      state = "paused";
      overlay.innerHTML = `<strong>Đang tạm dừng</strong><button type="button" class="btn btn-primary btn-sm" data-t-action="pause">Tiếp tục</button>`;
      overlay.hidden = false;
      updateHud();
    } else if (state === "paused") {
      state = "playing";
      overlay.hidden = true;
      updateHud();
    }
  }

  function gameOver() {
    state = "over";
    clearLoop();
    sfx.lose();
    progress = saveGameProgress("tetris", {
      bestScore: Math.max(progress.bestScore, score),
      level: Math.max(progress.level, level),
      losses: progress.losses + 1
    });
    onProgressChange?.();
    overlay.innerHTML = `
      <strong>Hết chỗ xếp!</strong>
      <span class="text-sm-muted">Điểm: ${score} · Cấp đạt: ${level}</span>
      <button type="button" class="btn btn-primary btn-sm" data-t-action="start">Chơi lại</button>
    `;
    overlay.hidden = false;
  }

  function onClick(e) {
    const act = e.target.closest("[data-t-action]")?.dataset.tAction;
    if (act === "start") {
      startGame();
      return;
    }
    if (act === "pause") {
      togglePause();
      return;
    }
    const mv = e.target.closest("[data-t-move]")?.dataset.tMove;
    if (mv) move(mv);
  }

  function onKeyDown(e) {
    if (state !== "playing" && state !== "paused") return;
    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") {
      e.preventDefault();
      move("left");
    } else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") {
      e.preventDefault();
      move("right");
    } else if (e.key === "ArrowDown" || e.key === "s" || e.key === "S") {
      e.preventDefault();
      move("down");
    } else if (e.key === "ArrowUp" || e.key === "w" || e.key === "W") {
      e.preventDefault();
      move("rotate");
    } else if (e.key === " ") {
      e.preventDefault();
      move("drop");
    } else if (e.key === "p" || e.key === "P") {
      togglePause();
    }
  }

  board = makeEmptyBoard();
  draw();
  container.addEventListener("click", onClick);
  window.addEventListener("keydown", onKeyDown);

  function cleanup() {
    clearLoop();
    container.removeEventListener("click", onClick);
    window.removeEventListener("keydown", onKeyDown);
  }

  return cleanup;
}
