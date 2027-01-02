import { getGameProgress, recordGameResult } from "./gameProgress";
import { sfx } from "./soundFx";

const GLYPHS = {
  wK: "♔", wQ: "♕", wR: "♖", wB: "♗", wN: "♘", wP: "♙",
  bK: "♚", bQ: "♛", bR: "♜", bB: "♝", bN: "♞", bP: "♟"
};

const VALS = { P: 100, N: 320, B: 330, R: 500, Q: 900, K: 20000 };

const CENTER_BONUS = [
  [0, 0, 0, 0, 0, 0, 0, 0],
  [5, 8, 8, 8, 8, 8, 8, 5],
  [4, 8, 14, 18, 18, 14, 8, 4],
  [4, 10, 18, 24, 24, 18, 10, 4],
  [4, 10, 18, 24, 24, 18, 10, 4],
  [4, 8, 14, 18, 18, 14, 8, 4],
  [5, 8, 8, 8, 8, 8, 8, 5],
  [0, 0, 0, 0, 0, 0, 0, 0]
];

function initialBoard() {
  return [
    ["bR", "bN", "bB", "bQ", "bK", "bB", "bN", "bR"],
    ["bP", "bP", "bP", "bP", "bP", "bP", "bP", "bP"],
    [null, null, null, null, null, null, null, null],
    [null, null, null, null, null, null, null, null],
    [null, null, null, null, null, null, null, null],
    [null, null, null, null, null, null, null, null],
    ["wP", "wP", "wP", "wP", "wP", "wP", "wP", "wP"],
    ["wR", "wN", "wB", "wQ", "wK", "wB", "wN", "wR"]
  ];
}

function cloneBoard(b) {
  return b.map((row) => [...row]);
}

function inBounds(r, c) {
  return r >= 0 && r < 8 && c >= 0 && c < 8;
}

function colorOf(piece) {
  return piece ? piece[0] : null;
}

function enemy(color) {
  return color === "w" ? "b" : "w";
}

function findKing(board, color) {
  const target = color + "K";
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (board[r][c] === target) return [r, c];
    }
  }
  return null;
}

function isAttacked(board, tr, tc, byColor) {
  // Pawn attacks
  const pr = byColor === "w" ? tr + 1 : tr - 1;
  if (inBounds(pr, tc - 1) && board[pr][tc - 1] === byColor + "P") return true;
  if (inBounds(pr, tc + 1) && board[pr][tc + 1] === byColor + "P") return true;

  // Knight attacks
  const kMoves = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
  for (const [dr, dc] of kMoves) {
    const r = tr + dr;
    const c = tc + dc;
    if (inBounds(r, c) && board[r][c] === byColor + "N") return true;
  }

  // King attacks
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const r = tr + dr;
      const c = tc + dc;
      if (inBounds(r, c) && board[r][c] === byColor + "K") return true;
    }
  }

  // Sliding rook/queen
  for (const [dr, dc] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
    let r = tr + dr;
    let c = tc + dc;
    while (inBounds(r, c)) {
      const p = board[r][c];
      if (p) {
        if (p === byColor + "R" || p === byColor + "Q") return true;
        break;
      }
      r += dr;
      c += dc;
    }
  }

  // Sliding bishop/queen
  for (const [dr, dc] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    let r = tr + dr;
    let c = tc + dc;
    while (inBounds(r, c)) {
      const p = board[r][c];
      if (p) {
        if (p === byColor + "B" || p === byColor + "Q") return true;
        break;
      }
      r += dr;
      c += dc;
    }
  }

  return false;
}

function inCheck(board, color) {
  const k = findKing(board, color);
  if (!k) return true;
  return isAttacked(board, k[0], k[1], enemy(color));
}

function applyMove(board, mv) {
  const next = cloneBoard(board);
  const piece = next[mv.fr][mv.fc];
  next[mv.fr][mv.fc] = null;
  if (mv.castle === "K") {
    next[mv.fr][5] = next[mv.fr][7];
    next[mv.fr][7] = null;
  } else if (mv.castle === "Q") {
    next[mv.fr][3] = next[mv.fr][0];
    next[mv.fr][0] = null;
  }
  next[mv.tr][mv.tc] = mv.promote ? piece[0] + mv.promote : piece;
  return next;
}

function genPseudoMoves(board, r, c, castling) {
  const piece = board[r][c];
  if (!piece) return [];
  const color = piece[0];
  const type = piece[1];
  const moves = [];

  if (type === "P") {
    const dir = color === "w" ? -1 : 1;
    const startRow = color === "w" ? 6 : 1;
    const promoRow = color === "w" ? 0 : 7;
    if (inBounds(r + dir, c) && !board[r + dir][c]) {
      moves.push({ fr: r, fc: c, tr: r + dir, tc: c, promote: r + dir === promoRow ? "Q" : null });
      if (r === startRow && !board[r + dir * 2][c]) {
        moves.push({ fr: r, fc: c, tr: r + dir * 2, tc: c });
      }
    }
    for (const dc of [-1, 1]) {
      const nr = r + dir;
      const nc = c + dc;
      if (inBounds(nr, nc) && board[nr][nc] && colorOf(board[nr][nc]) === enemy(color)) {
        moves.push({ fr: r, fc: c, tr: nr, tc: nc, promote: nr === promoRow ? "Q" : null });
      }
    }
  } else if (type === "N") {
    for (const [dr, dc] of [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]]) {
      const nr = r + dr;
      const nc = c + dc;
      if (inBounds(nr, nc) && colorOf(board[nr][nc]) !== color) {
        moves.push({ fr: r, fc: c, tr: nr, tc: nc });
      }
    }
  } else if (type === "B" || type === "R" || type === "Q") {
    const dirs = [];
    if (type === "B" || type === "Q") dirs.push([1, 1], [1, -1], [-1, 1], [-1, -1]);
    if (type === "R" || type === "Q") dirs.push([0, 1], [0, -1], [1, 0], [-1, 0]);
    for (const [dr, dc] of dirs) {
      let nr = r + dr;
      let nc = c + dc;
      while (inBounds(nr, nc)) {
        const occ = board[nr][nc];
        if (!occ) {
          moves.push({ fr: r, fc: c, tr: nr, tc: nc });
        } else {
          if (colorOf(occ) !== color) moves.push({ fr: r, fc: c, tr: nr, tc: nc });
          break;
        }
        nr += dr;
        nc += dc;
      }
    }
  } else if (type === "K") {
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const nr = r + dr;
        const nc = c + dc;
        if (inBounds(nr, nc) && colorOf(board[nr][nc]) !== color) {
          moves.push({ fr: r, fc: c, tr: nr, tc: nc });
        }
      }
    }
    if (castling && !inCheck(board, color)) {
      const home = color === "w" ? 7 : 0;
      if (r === home && c === 4) {
        if (
          castling[color + "K"] &&
          board[home][7] === color + "R" &&
          !board[home][5] &&
          !board[home][6] &&
          !isAttacked(board, home, 5, enemy(color)) &&
          !isAttacked(board, home, 6, enemy(color))
        ) {
          moves.push({ fr: home, fc: 4, tr: home, tc: 6, castle: "K" });
        }
        if (
          castling[color + "Q"] &&
          board[home][0] === color + "R" &&
          !board[home][1] &&
          !board[home][2] &&
          !board[home][3] &&
          !isAttacked(board, home, 3, enemy(color)) &&
          !isAttacked(board, home, 2, enemy(color))
        ) {
          moves.push({ fr: home, fc: 4, tr: home, tc: 2, castle: "Q" });
        }
      }
    }
  }
  return moves;
}

function genLegalMoves(board, color, castling) {
  const legal = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (colorOf(board[r][c]) !== color) continue;
      for (const mv of genPseudoMoves(board, r, c, castling)) {
        const next = applyMove(board, mv);
        if (!inCheck(next, color)) legal.push(mv);
      }
    }
  }
  return legal;
}

function evalBoard(board) {
  let score = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p) continue;
      const val = VALS[p[1]] || 0;
      const pos = p[1] === "K" ? 0 : CENTER_BONUS[r][c];
      const pawnPush = p[1] === "P" ? (p[0] === "w" ? (6 - r) * 8 : (r - 1) * 8) : 0;
      const total = val + pos + pawnPush;
      score += p[0] === "b" ? total : -total;
    }
  }
  return score;
}

function minimax(board, depth, alpha, beta, maximizing) {
  const color = maximizing ? "b" : "w";
  const moves = genLegalMoves(board, color, null);
  if (moves.length === 0) {
    if (inCheck(board, color)) return maximizing ? -99999 - depth : 99999 + depth;
    return 0;
  }
  if (depth === 0) return evalBoard(board);

  // Order captures first for better alpha-beta pruning
  moves.sort((a, b) => (board[b.tr][b.tc] ? 1 : 0) - (board[a.tr][a.tc] ? 1 : 0));

  if (maximizing) {
    let best = -Infinity;
    for (const mv of moves) {
      const val = minimax(applyMove(board, mv), depth - 1, alpha, beta, false);
      if (val > best) best = val;
      if (best > alpha) alpha = best;
      if (beta <= alpha) break;
    }
    return best;
  } else {
    let best = Infinity;
    for (const mv of moves) {
      const val = minimax(applyMove(board, mv), depth - 1, alpha, beta, true);
      if (val < best) best = val;
      if (best < beta) beta = best;
      if (beta <= alpha) break;
    }
    return best;
  }
}

export function mountChessGame(container, { onProgressChange }) {
  let progress = getGameProgress("chess");
  let level = progress.level;
  let board = initialBoard();
  let castling = { wK: true, wQ: true, bK: true, bQ: true };
  let turn = "w";
  let selected = null;
  let legalForSelected = [];
  let lastMove = null;
  let status = "playing"; // playing | win | lose | draw
  let statusText = "";
  let aiTimer = null;

  function clearTimer() {
    if (aiTimer) {
      window.clearTimeout(aiTimer);
      aiTimer = null;
    }
  }

  function updateCastlingRights(mv, piece) {
    if (piece === "wK") { castling.wK = false; castling.wQ = false; }
    if (piece === "bK") { castling.bK = false; castling.bQ = false; }
    if (mv.fr === 7 && mv.fc === 7) castling.wK = false;
    if (mv.fr === 7 && mv.fc === 0) castling.wQ = false;
    if (mv.fr === 0 && mv.fc === 7) castling.bK = false;
    if (mv.fr === 0 && mv.fc === 0) castling.bQ = false;
  }

  function checkEndState() {
    const moves = genLegalMoves(board, turn, castling);
    if (moves.length > 0) {
      const checked = inCheck(board, turn);
      statusText = turn === "w"
        ? (checked ? "Vua bạn đang bị chiếu! Hãy bảo vệ Vua." : "Lượt của bạn (Trắng).")
        : (checked ? "AI đang bị chiếu!" : "AI (Đen) đang suy nghĩ...");
      return false;
    }
    if (inCheck(board, turn)) {
      if (turn === "b") {
        status = "win";
        progress = recordGameResult("chess", { won: true, score: level * 200 });
        level = progress.level;
        statusText = `Chiếu bí! Bạn thắng và lên cấp ${level}.`;
        sfx.win();
      } else {
        status = "lose";
        progress = recordGameResult("chess", { won: false, score: 0, advanceLevel: false });
        statusText = "Chiếu bí! AI thắng ván này.";
        sfx.lose();
      }
      onProgressChange?.();
    } else {
      status = "draw";
      statusText = "Hòa cờ (hết nước đi).";
      sfx.tap();
    }
    return true;
  }

  function makeMove(mv) {
    const piece = board[mv.fr][mv.fc];
    const captured = Boolean(board[mv.tr][mv.tc]);
    board = applyMove(board, mv);
    updateCastlingRights(mv, piece);
    lastMove = mv;
    selected = null;
    legalForSelected = [];
    turn = enemy(turn);
    if (captured) sfx.capture();
    else sfx.move();
    const ended = checkEndState();
    render();
    if (!ended && turn === "b") {
      aiTimer = window.setTimeout(() => {
        if (!container.isConnected || status !== "playing") return;
        const aiMove = pickAiMove();
        if (aiMove) makeMove(aiMove);
      }, 360);
    }
  }

  function pickAiMove() {
    const moves = genLegalMoves(board, "b", castling);
    if (moves.length === 0) return null;

    if (level <= 1) {
      // Easy: prefer captures 50% of time, else random
      const captures = moves.filter((m) => board[m.tr][m.tc]);
      if (captures.length && Math.random() < 0.55) {
        return captures[Math.floor(Math.random() * captures.length)];
      }
      return moves[Math.floor(Math.random() * moves.length)];
    }

    const depth = level === 2 ? 1 : level === 3 ? 2 : 2;
    let bestScore = -Infinity;
    const scored = [];
    for (const mv of moves) {
      const score = minimax(applyMove(board, mv), depth - 1, -Infinity, Infinity, false) + (Math.random() * (level >= 4 ? 4 : 18));
      scored.push({ mv, score });
      if (score > bestScore) bestScore = score;
    }
    scored.sort((a, b) => b.score - a.score);
    return scored[0].mv;
  }

  function reset() {
    clearTimer();
    board = initialBoard();
    castling = { wK: true, wQ: true, bK: true, bQ: true };
    turn = "w";
    selected = null;
    legalForSelected = [];
    lastMove = null;
    status = "playing";
    statusText = "Lượt của bạn (Trắng).";
    render();
  }

  function render() {
    const legalTargets = new Set(legalForSelected.map((m) => `${m.tr},${m.tc}`));
    const squares = [];
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const light = (r + c) % 2 === 0;
        const piece = board[r][c];
        const isSel = selected && selected[0] === r && selected[1] === c;
        const isTarget = legalTargets.has(`${r},${c}`);
        const isLast = lastMove && ((lastMove.fr === r && lastMove.fc === c) || (lastMove.tr === r && lastMove.tc === c));
        const cls = [
          "mg-chess-sq",
          light ? "is-light" : "is-dark",
          isSel ? "is-selected" : "",
          isLast ? "is-last" : "",
          isTarget ? (piece ? "is-capture" : "is-target") : ""
        ]
          .filter(Boolean)
          .join(" ");
        squares.push(
          `<button type="button" class="${cls}" data-ch-r="${r}" data-ch-c="${c}" aria-label="Ô ${String.fromCharCode(97 + c)}${8 - r}">
            ${piece ? `<span class="mg-chess-piece ${piece[0] === "w" ? "is-white" : "is-black"}">${GLYPHS[piece]}</span>` : ""}
          </button>`
        );
      }
    }

    container.innerHTML = `
      <div class="mg-panel stack-3">
        <div class="mg-hud">
          <div class="mg-hud-item"><span class="mg-hud-label">Cấp</span><strong class="mg-hud-val font-mono-num">${level}</strong></div>
          <div class="mg-hud-item"><span class="mg-hud-label">Thắng</span><strong class="mg-hud-val font-mono-num">${progress.wins}</strong></div>
          <div class="mg-hud-item"><span class="mg-hud-label">AI</span><strong class="mg-hud-val">${level <= 1 ? "Mới tập" : level === 2 ? "Trung bình" : `Khó Lv.${level}`}</strong></div>
        </div>

        <p class="mg-status-line ${status === "win" ? "text-success" : status === "lose" ? "text-danger" : ""}">${statusText}</p>

        <div class="mg-chess-board">${squares.join("")}</div>

        <div class="row-wrap" style="justify-content:center">
          <button type="button" class="btn ${status !== "playing" ? "btn-primary" : "btn-outline"} btn-sm" data-ch-action="reset">${
            status === "win" ? `Chơi cấp ${level}` : "Ván mới"
          }</button>
        </div>
      </div>
    `;
  }

  function onClick(e) {
    if (e.target.closest('[data-ch-action="reset"]')) {
      reset();
      return;
    }
    const sq = e.target.closest("[data-ch-r]");
    if (!sq || status !== "playing" || turn !== "w") return;
    const r = Number(sq.dataset.chR);
    const c = Number(sq.dataset.chC);

    if (selected) {
      const mv = legalForSelected.find((m) => m.tr === r && m.tc === c);
      if (mv) {
        makeMove(mv);
        return;
      }
    }

    if (colorOf(board[r][c]) === "w") {
      selected = [r, c];
      legalForSelected = genLegalMoves(board, "w", castling).filter((m) => m.fr === r && m.fc === c);
      sfx.tap();
      render();
    } else {
      selected = null;
      legalForSelected = [];
      render();
    }
  }

  container.addEventListener("click", onClick);
  reset();

  return () => {
    clearTimer();
    container.removeEventListener("click", onClick);
  };
}
