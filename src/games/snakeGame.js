import { getGameProgress, saveGameProgress } from "./gameProgress";
import { sfx } from "./soundFx";

const GRID = 16;
const CELL = 18;

export function mountSnakeGame(container, { onProgressChange }) {
  let progress = getGameProgress("snake");
  let snake = [];
  let dir = { x: 1, y: 0 };
  let pendingDir = { x: 1, y: 0 };
  let food = { x: 10, y: 8 };
  let obstacles = [];
  let score = 0;
  let eaten = 0;
  let level = 1;
  let state = "ready"; // ready | playing | over
  let timerId = null;

  container.innerHTML = `
    <div class="mg-panel stack-3">
      <div class="mg-hud">
        <div class="mg-hud-item"><span class="mg-hud-label">Cấp</span><strong class="mg-hud-val font-mono-num" data-s-level>1</strong></div>
        <div class="mg-hud-item"><span class="mg-hud-label">Điểm</span><strong class="mg-hud-val font-mono-num" data-s-score>0</strong></div>
        <div class="mg-hud-item"><span class="mg-hud-label">Tốc độ</span><strong class="mg-hud-val font-mono-num" data-s-speed>1×</strong></div>
        <div class="mg-hud-item"><span class="mg-hud-label">Kỷ lục</span><strong class="mg-hud-val font-mono-num" data-s-best>${progress.bestScore}</strong></div>
      </div>

      <div class="mg-canvas-center">
        <div class="mg-canvas-box">
          <canvas data-s-canvas width="${GRID * CELL}" height="${GRID * CELL}" aria-label="Bàn cờ con rắn"></canvas>
          <div class="mg-overlay-msg" data-s-overlay>
            <strong>Con rắn</strong>
            <span class="text-sm-muted">Mỗi cấp chạy nhanh hơn và thêm chướng ngại vật</span>
            <button type="button" class="btn btn-primary btn-sm" data-s-action="start">Bắt đầu</button>
          </div>
        </div>
      </div>

      <div class="mg-dpad" aria-label="Điều khiển hướng">
        <div></div>
        <button type="button" class="btn btn-outline mg-ctrl-btn" data-s-dir="up">▲</button>
        <div></div>
        <button type="button" class="btn btn-outline mg-ctrl-btn" data-s-dir="left">◄</button>
        <button type="button" class="btn btn-outline mg-ctrl-btn" data-s-dir="down">▼</button>
        <button type="button" class="btn btn-outline mg-ctrl-btn" data-s-dir="right">►</button>
      </div>
    </div>
  `;

  const canvas = container.querySelector("[data-s-canvas]");
  const ctx = canvas.getContext("2d");
  const overlay = container.querySelector("[data-s-overlay]");
  const levelEl = container.querySelector("[data-s-level]");
  const scoreEl = container.querySelector("[data-s-score]");
  const speedEl = container.querySelector("[data-s-speed]");
  const bestEl = container.querySelector("[data-s-best]");

  function clearLoop() {
    if (timerId) {
      window.clearInterval(timerId);
      timerId = null;
    }
  }

  function getSpeedMs() {
    return Math.max(70, Math.round(185 * Math.pow(0.89, level - 1)));
  }

  function startLoop() {
    clearLoop();
    timerId = window.setInterval(() => {
      if (!container.isConnected) {
        cleanup();
        return;
      }
      if (state === "playing") tick();
    }, getSpeedMs());
  }

  function isOccupied(x, y) {
    if (snake.some((s) => s.x === x && s.y === y)) return true;
    if (obstacles.some((o) => o.x === x && o.y === y)) return true;
    return false;
  }

  function spawnFood() {
    for (let i = 0; i < 200; i++) {
      const fx = Math.floor(Math.random() * GRID);
      const fy = Math.floor(Math.random() * GRID);
      if (!isOccupied(fx, fy)) {
        food = { x: fx, y: fy };
        return;
      }
    }
  }

  function addObstacle() {
    const head = snake[0];
    for (let i = 0; i < 120; i++) {
      const ox = 1 + Math.floor(Math.random() * (GRID - 2));
      const oy = 1 + Math.floor(Math.random() * (GRID - 2));
      if (isOccupied(ox, oy)) continue;
      if (food.x === ox && food.y === oy) continue;
      if (head && Math.abs(head.x - ox) + Math.abs(head.y - oy) < 4) continue;
      obstacles.push({ x: ox, y: oy });
      return;
    }
  }

  function updateHud() {
    levelEl.textContent = String(level);
    scoreEl.textContent = String(score);
    speedEl.textContent = `${(185 / getSpeedMs()).toFixed(1)}×`;
    bestEl.textContent = String(progress.bestScore);
  }

  function draw() {
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = "rgba(148, 163, 184, 0.08)";
    for (let i = 0; i <= GRID; i++) {
      ctx.beginPath();
      ctx.moveTo(i * CELL, 0);
      ctx.lineTo(i * CELL, GRID * CELL);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * CELL);
      ctx.lineTo(GRID * CELL, i * CELL);
      ctx.stroke();
    }

    // Obstacles
    for (const o of obstacles) {
      ctx.fillStyle = "#64748b";
      ctx.fillRect(o.x * CELL + 1, o.y * CELL + 1, CELL - 2, CELL - 2);
      ctx.fillStyle = "#475569";
      ctx.fillRect(o.x * CELL + 4, o.y * CELL + 4, CELL - 8, CELL - 8);
    }

    // Food
    ctx.fillStyle = "#f43f5e";
    ctx.beginPath();
    ctx.arc(food.x * CELL + CELL / 2, food.y * CELL + CELL / 2, CELL / 2 - 3, 0, Math.PI * 2);
    ctx.fill();

    // Snake
    snake.forEach((seg, idx) => {
      ctx.fillStyle = idx === 0 ? "#38bdf8" : "#0ea5e9";
      ctx.fillRect(seg.x * CELL + 1, seg.y * CELL + 1, CELL - 2, CELL - 2);
    });
  }

  function endGame() {
    state = "over";
    clearLoop();
    sfx.lose();
    progress = saveGameProgress("snake", {
      bestScore: Math.max(progress.bestScore, score),
      level: Math.max(progress.level, level),
      losses: progress.losses + 1
    });
    onProgressChange?.();
    overlay.innerHTML = `
      <strong>Rắn đụng rồi!</strong>
      <span class="text-sm-muted">Điểm: ${score} · Cấp: ${level} · Vật cản: ${obstacles.length}</span>
      <button type="button" class="btn btn-primary btn-sm" data-s-action="start">Chơi lại</button>
    `;
    overlay.hidden = false;
    updateHud();
  }

  function tick() {
    dir = pendingDir;
    const head = { x: snake[0].x + dir.x, y: snake[0].y + dir.y };
    if (head.x < 0 || head.x >= GRID || head.y < 0 || head.y >= GRID) {
      endGame();
      return;
    }
    if (obstacles.some((o) => o.x === head.x && o.y === head.y)) {
      endGame();
      return;
    }
    if (snake.some((s) => s.x === head.x && s.y === head.y)) {
      endGame();
      return;
    }
    snake.unshift(head);
    if (head.x === food.x && head.y === food.y) {
      eaten++;
      score += 10 * level;
      sfx.score();
      const nextLevel = 1 + Math.floor(eaten / 4);
      if (nextLevel > level) {
        level = nextLevel;
        sfx.levelUp();
        addObstacle();
        if (level >= 4) addObstacle();
        startLoop();
      }
      if (score > progress.bestScore || level > progress.level) {
        progress = saveGameProgress("snake", {
          bestScore: Math.max(progress.bestScore, score),
          level: Math.max(progress.level, level)
        });
        onProgressChange?.();
      }
      spawnFood();
    } else {
      snake.pop();
    }
    updateHud();
    draw();
  }

  function setDirection(name) {
    if (state !== "playing") return;
    const map = {
      up: { x: 0, y: -1 },
      down: { x: 0, y: 1 },
      left: { x: -1, y: 0 },
      right: { x: 1, y: 0 }
    };
    const next = map[name];
    if (!next) return;
    if (next.x === -dir.x && next.y === -dir.y) return;
    pendingDir = next;
  }

  function startGame() {
    snake = [
      { x: 5, y: 8 },
      { x: 4, y: 8 },
      { x: 3, y: 8 }
    ];
    dir = { x: 1, y: 0 };
    pendingDir = { x: 1, y: 0 };
    obstacles = [];
    score = 0;
    eaten = 0;
    level = 1;
    state = "playing";
    spawnFood();
    overlay.hidden = true;
    updateHud();
    draw();
    startLoop();
  }

  function onClick(e) {
    if (e.target.closest('[data-s-action="start"]')) {
      startGame();
      return;
    }
    const d = e.target.closest("[data-s-dir]")?.dataset.sDir;
    if (d) setDirection(d);
  }

  function onKeyDown(e) {
    if (state !== "playing") return;
    const keyMap = {
      ArrowUp: "up", w: "up", W: "up",
      ArrowDown: "down", s: "down", S: "down",
      ArrowLeft: "left", a: "left", A: "left",
      ArrowRight: "right", d: "right", D: "right"
    };
    const mapped = keyMap[e.key];
    if (mapped) {
      e.preventDefault();
      setDirection(mapped);
    }
  }

  snake = [{ x: 5, y: 8 }, { x: 4, y: 8 }, { x: 3, y: 8 }];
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
