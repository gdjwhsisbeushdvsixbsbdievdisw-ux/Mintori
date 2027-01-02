import { getGameProgress, recordGameResult } from "./gameProgress";
import { sfx } from "./soundFx";

const SIZE = 13;
const DIRS = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1]
];

function checkWin(board, r, c, player) {
  for (const [dr, dc] of DIRS) {
    const line = [[r, c]];
    for (let s = 1; s < 5; s++) {
      const nr = r + dr * s;
      const nc = c + dc * s;
      if (nr < 0 || nr >= SIZE || nc < 0 || nc >= SIZE || board[nr][nc] !== player) break;
      line.push([nr, nc]);
    }
    for (let s = 1; s < 5; s++) {
      const nr = r - dr * s;
      const nc = c - dc * s;
      if (nr < 0 || nr >= SIZE || nc < 0 || nc >= SIZE || board[nr][nc] !== player) break;
      line.unshift([nr, nc]);
    }
    if (line.length >= 5) return line;
  }
  return null;
}

function lineScore(count, openEnds) {
  if (count >= 5) return 1000000;
  if (count === 4 && openEnds === 2) return 100000;
  if (count === 4 && openEnds === 1) return 12000;
  if (count === 3 && openEnds === 2) return 8000;
  if (count === 3 && openEnds === 1) return 800;
  if (count === 2 && openEnds === 2) return 350;
  if (count === 2 && openEnds === 1) return 60;
  if (count === 1 && openEnds === 2) return 12;
  return 2;
}

function evalSpot(board, r, c, player) {
  let total = 0;
  for (const [dr, dc] of DIRS) {
    let count = 1;
    let openEnds = 0;
    let nr = r + dr;
    let nc = c + dc;
    while (nr >= 0 && nr < SIZE && nc >= 0 && nc < SIZE && board[nr][nc] === player) {
      count++;
      nr += dr;
      nc += dc;
    }
    if (nr >= 0 && nr < SIZE && nc >= 0 && nc < SIZE && board[nr][nc] === null) openEnds++;

    nr = r - dr;
    nc = c - dc;
    while (nr >= 0 && nr < SIZE && nc >= 0 && nc < SIZE && board[nr][nc] === player) {
      count++;
      nr -= dr;
      nc -= dc;
    }
    if (nr >= 0 && nr < SIZE && nc >= 0 && nc < SIZE && board[nr][nc] === null) openEnds++;
    total += lineScore(count, openEnds);
  }
  return total;
}

function getCandidateMoves(board) {
  const candidates = [];
  let hasAny = false;
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (board[r][c] !== null) {
        hasAny = true;
        continue;
      }
      let near = false;
      for (let dr = -2; dr <= 2 && !near; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr >= 0 && nr < SIZE && nc >= 0 && nc < SIZE && board[nr][nc] !== null) {
            near = true;
            break;
          }
        }
      }
      if (near) candidates.push([r, c]);
    }
  }
  if (!hasAny) return [[Math.floor(SIZE / 2), Math.floor(SIZE / 2)]];
  return candidates;
}

export function mountCaroGame(container, { onProgressChange }) {
  let progress = getGameProgress("caro");
  let level = progress.level;
  let board = [];
  let turn = "X"; // player X, AI O
  let winner = null;
  let winLine = [];
  let lastMove = null;
  let aiTimer = null;

  function clearTimer() {
    if (aiTimer) {
      window.clearTimeout(aiTimer);
      aiTimer = null;
    }
  }

  function reset() {
    clearTimer();
    board = Array.from({ length: SIZE }, () => Array(SIZE).fill(null));
    turn = "X";
    winner = null;
    winLine = [];
    lastMove = null;
    render();
  }

  function chooseAiMove() {
    const cands = getCandidateMoves(board);
    if (cands.length === 0) return null;

    // Higher levels value defense/blocking and forks much more accurately
    const defWeight = level <= 1 ? 0.65 : level === 2 ? 0.95 : 1.08;
    const randomness = level <= 1 ? 0.35 : level === 2 ? 0.14 : 0.03;

    const scored = cands.map(([r, c]) => {
      const atk = evalSpot(board, r, c, "O");
      const def = evalSpot(board, r, c, "X");
      const centerBonus = Math.max(0, 6 - (Math.abs(r - 6) + Math.abs(c - 6))) * 2;
      return { r, c, score: atk + def * defWeight + centerBonus + (atk >= 1000000 ? 5000000 : 0) + (def >= 1000000 ? 2000000 : 0) };
    });

    scored.sort((a, b) => b.score - a.score);
    if (scored[0].score >= 90000 || Math.random() > randomness) {
      return [scored[0].r, scored[0].c];
    }
    const pool = scored.slice(0, Math.min(4, scored.length));
    const pick = pool[Math.floor(Math.random() * pool.length)];
    return [pick.r, pick.c];
  }

  function placeMove(r, c, player) {
    board[r][c] = player;
    lastMove = `${r},${c}`;
    const line = checkWin(board, r, c, player);
    if (line) {
      winner = player;
      winLine = line.map(([lr, lc]) => `${lr},${lc}`);
      if (player === "X") {
        progress = recordGameResult("caro", { won: true, score: level * 150 });
        level = progress.level;
        sfx.win();
      } else {
        progress = recordGameResult("caro", { won: false, score: 0, advanceLevel: false });
        sfx.lose();
      }
      onProgressChange?.();
      render();
      return true;
    }
    if (board.every((row) => row.every(Boolean))) {
      winner = "draw";
      sfx.tap();
      render();
      return true;
    }
    return false;
  }

  function render() {
    const winSet = new Set(winLine);
    const cellsHtml = [];
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        const val = board[r][c];
        const key = `${r},${c}`;
        const cls = [
          "mg-caro-cell",
          val === "X" ? "is-x" : val === "O" ? "is-o" : "",
          key === lastMove ? "is-last" : "",
          winSet.has(key) ? "is-win" : ""
        ]
          .filter(Boolean)
          .join(" ");
        cellsHtml.push(
          `<button type="button" class="${cls}" data-caro-r="${r}" data-caro-c="${c}" ${winner ? "disabled" : ""} aria-label="Ô ${r + 1},${c + 1}">${
            val || ""
          }</button>`
        );
      }
    }

    const statusText =
      winner === "X"
        ? `Bạn thắng! Đã lên cấp ${level}.`
        : winner === "O"
          ? "AI đã nối đủ 5 quân!"
          : winner === "draw"
            ? "Hòa rồi!"
            : turn === "X"
              ? "Lượt của bạn (X) — nối 5 quân liên tiếp."
              : "AI (O) đang tính nước...";

    container.innerHTML = `
      <div class="mg-panel stack-3">
        <div class="mg-hud">
          <div class="mg-hud-item"><span class="mg-hud-label">Cấp</span><strong class="mg-hud-val font-mono-num">${level}</strong></div>
          <div class="mg-hud-item"><span class="mg-hud-label">Thắng</span><strong class="mg-hud-val font-mono-num">${progress.wins}</strong></div>
          <div class="mg-hud-item"><span class="mg-hud-label">Chuỗi</span><strong class="mg-hud-val font-mono-num">${progress.streak}</strong></div>
          <div class="mg-hud-item"><span class="mg-hud-label">AI</span><strong class="mg-hud-val">${level <= 1 ? "Cơ bản" : level === 2 ? "Phòng thủ" : `Sắc bén Lv.${level}`}</strong></div>
        </div>

        <p class="mg-status-line ${winner === "X" ? "text-success" : winner === "O" ? "text-danger" : ""}">${statusText}</p>

        <div class="mg-caro-scroll">
          <div class="mg-caro-board">${cellsHtml.join("")}</div>
        </div>

        <div class="row-wrap" style="justify-content:center">
          <button type="button" class="btn ${winner ? "btn-primary" : "btn-outline"} btn-sm" data-caro-action="reset">${
            winner === "X" ? `Chơi cấp ${level}` : "Ván mới"
          }</button>
        </div>
      </div>
    `;
  }

  function onClick(e) {
    if (e.target.closest('[data-caro-action="reset"]')) {
      reset();
      return;
    }
    const cell = e.target.closest("[data-caro-r]");
    if (!cell || winner || turn !== "X") return;
    const r = Number(cell.dataset.caroR);
    const c = Number(cell.dataset.caroC);
    if (board[r][c] !== null) return;
    sfx.move();
    if (placeMove(r, c, "X")) return;
    turn = "O";
    render();
    aiTimer = window.setTimeout(() => {
      if (!container.isConnected || winner) return;
      const move = chooseAiMove();
      if (!move) return;
      sfx.tap();
      if (!placeMove(move[0], move[1], "O")) {
        turn = "X";
        render();
      }
    }, 320);
  }

  container.addEventListener("click", onClick);
  reset();

  return () => {
    clearTimer();
    container.removeEventListener("click", onClick);
  };
}
