import { getGameProgress, recordGameResult } from "./gameProgress";
import { sfx } from "./soundFx";

// Board layout (12 pits, counter-clockwise order):
// Index 0: Left Mandarin (Quan Trái)
// Index 1..5: Player's small pits (bottom row, left to right)
// Index 6: Right Mandarin (Quan Phải)
// Index 7..11: AI's small pits (top row, right to left)
const PLAYER_PITS = [1, 2, 3, 4, 5];
const AI_PITS = [7, 8, 9, 10, 11];
const QUAN_VALUE = 5;

function initialState() {
  return {
    pits: [0, 5, 5, 5, 5, 5, 0, 5, 5, 5, 5, 5], // dân count in each pit
    quan: { 0: true, 6: true }, // whether the big Mandarin stone is still there (worth 5 pts)
    score: { you: 0, ai: 0 },
    turn: "you",
    ended: false
  };
}

function cloneState(st) {
  return {
    pits: [...st.pits],
    quan: { 0: st.quan[0], 6: st.quan[6] },
    score: { you: st.score.you, ai: st.score.ai },
    turn: st.turn,
    ended: st.ended
  };
}

function pitValue(st, idx) {
  return st.pits[idx] + (st.quan[idx] ? QUAN_VALUE : 0);
}

function isQuan(idx) {
  return idx === 0 || idx === 6;
}

function stepIdx(idx, dir) {
  // dir = 1 moves counter-clockwise (right on bottom), dir = -1 moves clockwise (left on bottom)
  return (idx + dir + 12) % 12;
}

function ensureRefill(st, side) {
  const sidePits = side === "you" ? PLAYER_PITS : AI_PITS;
  const total = sidePits.reduce((sum, i) => sum + st.pits[i], 0);
  if (total === 0 && !st.ended) {
    // Borrow/spend 5 dân to keep playing
    st.score[side] -= 5;
    for (const i of sidePits) st.pits[i] = 1;
    return true;
  }
  return false;
}

function simulateMove(orig, pitIndex, dir, side) {
  const st = cloneState(orig);
  let hand = st.pits[pitIndex];
  st.pits[pitIndex] = 0;
  let cur = pitIndex;
  let gained = 0;

  // Sow stones with relay chains
  while (true) {
    while (hand > 0) {
      cur = stepIdx(cur, dir);
      st.pits[cur]++;
      hand--;
    }
    const next = stepIdx(cur, dir);
    if (!isQuan(next) && st.pits[next] > 0) {
      hand = st.pits[next];
      st.pits[next] = 0;
      cur = next;
      continue;
    }
    // Check capture chain
    let checkEmpty = next;
    while (st.pits[checkEmpty] === 0 && !st.quan[checkEmpty]) {
      const target = stepIdx(checkEmpty, dir);
      if (pitValue(st, target) > 0) {
        gained += pitValue(st, target);
        st.pits[target] = 0;
        if (st.quan[target]) st.quan[target] = false;
        checkEmpty = stepIdx(target, dir);
      } else {
        break;
      }
    }
    break;
  }

  st.score[side] += gained;

  // End game when both Mandarin pits are completely empty
  if (pitValue(st, 0) === 0 && pitValue(st, 6) === 0) {
    st.ended = true;
    const youRem = PLAYER_PITS.reduce((s, i) => s + st.pits[i], 0);
    const aiRem = AI_PITS.reduce((s, i) => s + st.pits[i], 0);
    st.score.you += youRem;
    st.score.ai += aiRem;
    for (const i of PLAYER_PITS) st.pits[i] = 0;
    for (const i of AI_PITS) st.pits[i] = 0;
  } else {
    st.turn = side === "you" ? "ai" : "you";
    ensureRefill(st, st.turn);
  }
  return { state: st, gained };
}

function getAllMoves(st, side) {
  const pits = side === "you" ? PLAYER_PITS : AI_PITS;
  const moves = [];
  for (const p of pits) {
    if (st.pits[p] > 0) {
      moves.push({ pit: p, dir: -1 });
      moves.push({ pit: p, dir: 1 });
    }
  }
  return moves;
}

export function mountOAnQuanGame(container, { onProgressChange }) {
  let progress = getGameProgress("oanquan");
  let level = progress.level;
  let st = initialState();
  let selectedPit = null;
  let note = "Chọn 1 ô dân hàng dưới của bạn, rồi chọn hướng rải.";
  let aiTimer = null;

  function clearTimer() {
    if (aiTimer) {
      window.clearTimeout(aiTimer);
      aiTimer = null;
    }
  }

  function pickAiMove() {
    const moves = getAllMoves(st, "ai");
    if (moves.length === 0) return null;

    if (level <= 1) {
      // Easy: pick random or mildly prefer positive gain
      const scored = moves.map((m) => ({ m, g: simulateMove(st, m.pit, m.dir, "ai").gained }));
      scored.sort((a, b) => b.g - a.g);
      return Math.random() < 0.5 ? scored[0].m : moves[Math.floor(Math.random() * moves.length)];
    }

    // Higher levels look ahead 1 ply (subtracting player's best reply!)
    let bestScore = -Infinity;
    let bestMove = moves[0];
    for (const m of moves) {
      const res = simulateMove(st, m.pit, m.dir, "ai");
      let val = res.gained + (res.state.score.ai - res.state.score.you) * 0.5;
      if (level >= 3 && !res.state.ended) {
        const replies = getAllMoves(res.state, "you");
        let maxReply = 0;
        for (const r of replies) {
          const rRes = simulateMove(res.state, r.pit, r.dir, "you");
          if (rRes.gained > maxReply) maxReply = rRes.gained;
        }
        val -= maxReply * (level >= 4 ? 0.95 : 0.7);
      }
      if (val > bestScore) {
        bestScore = val;
        bestMove = m;
      }
    }
    return bestMove;
  }

  function finishIfEnded() {
    if (!st.ended) return false;
    if (st.score.you > st.score.ai) {
      progress = recordGameResult("oanquan", { won: true, score: st.score.you * 10 + level * 50 });
      level = progress.level;
      note = `Bạn thắng ${st.score.you} – ${st.score.ai}! Đã lên cấp ${level}.`;
      sfx.win();
    } else if (st.score.you < st.score.ai) {
      progress = recordGameResult("oanquan", { won: false, score: Math.max(0, st.score.you * 10), advanceLevel: false });
      note = `AI thắng ${st.score.ai} – ${st.score.you}. Thử lại nhé!`;
      sfx.lose();
    } else {
      note = `Hòa ${st.score.you} – ${st.score.ai}!`;
      sfx.tap();
    }
    onProgressChange?.();
    return true;
  }

  function runMove(pit, dir, side) {
    const res = simulateMove(st, pit, dir, side);
    st = res.state;
    selectedPit = null;
    if (res.gained > 0) sfx.capture();
    else sfx.move();
    if (side === "you") {
      note = res.gained > 0 ? `Bạn ăn được ${res.gained} điểm!` : `Đã rải quân. Tới lượt AI.`;
    } else {
      note = res.gained > 0 ? `AI ăn được ${res.gained} điểm! Tới lượt bạn.` : `AI đã đi xong. Tới lượt bạn.`;
    }
    if (finishIfEnded()) {
      render();
      return;
    }
    render();
    if (st.turn === "ai" && !st.ended) {
      aiTimer = window.setTimeout(() => {
        if (!container.isConnected || st.ended || st.turn !== "ai") return;
        const mv = pickAiMove();
        if (mv) runMove(mv.pit, mv.dir, "ai");
      }, 580);
    }
  }

  function reset() {
    clearTimer();
    st = initialState();
    selectedPit = null;
    note = "Chọn 1 ô dân hàng dưới của bạn, rồi chọn hướng rải.";
    render();
  }

  function renderPit(idx, owner) {
    const count = st.pits[idx];
    const isSel = selectedPit === idx;
    const clickable = owner === "you" && st.turn === "you" && !st.ended && count > 0;
    const dots = Math.min(count, 10);
    const dotHtml = Array.from({ length: dots }, () => `<span class="mg-oaq-stone"></span>`).join("");
    return `<button type="button" class="mg-oaq-pit ${isSel ? "is-selected" : ""}" data-oaq-pit="${idx}" ${clickable ? "" : "disabled"} aria-label="Ô ${idx}: ${count} dân">
      <div class="mg-oaq-stones">${dotHtml}</div>
      <strong class="mg-oaq-num font-mono-num">${count}</strong>
    </button>`;
  }

  function renderQuan(idx, label) {
    const total = pitValue(st, idx);
    return `<div class="mg-oaq-quan" aria-label="${label}: ${total} điểm">
      ${st.quan[idx] ? `<span class="mg-oaq-bigquan" title="Quan (5 điểm)"></span>` : ""}
      <strong class="mg-oaq-num font-mono-num">${total}</strong>
      <span class="mg-hud-label">${label}</span>
    </div>`;
  }

  function render() {
    // Top row displays AI pits 11, 10, 9, 8, 7 (left -> right)
    const aiRow = [11, 10, 9, 8, 7].map((i) => renderPit(i, "ai")).join("");
    // Bottom row displays Player pits 1, 2, 3, 4, 5 (left -> right)
    const youRow = [1, 2, 3, 4, 5].map((i) => renderPit(i, "you")).join("");

    container.innerHTML = `
      <div class="mg-panel stack-3">
        <div class="mg-hud">
          <div class="mg-hud-item"><span class="mg-hud-label">Cấp</span><strong class="mg-hud-val font-mono-num">${level}</strong></div>
          <div class="mg-hud-item"><span class="mg-hud-label">Bạn</span><strong class="mg-hud-val font-mono-num">${st.score.you}</strong></div>
          <div class="mg-hud-item"><span class="mg-hud-label">AI</span><strong class="mg-hud-val font-mono-num">${st.score.ai}</strong></div>
          <div class="mg-hud-item"><span class="mg-hud-label">Độ khó</span><strong class="mg-hud-val">${level <= 1 ? "Cơ bản" : level === 2 ? "Tính 1 nước" : `Sâu Lv.${level}`}</strong></div>
        </div>

        <p class="mg-status-line ${st.ended ? (st.score.you > st.score.ai ? "text-success" : "text-danger") : ""}">${note}</p>

        <div class="mg-oaq-board">
          ${renderQuan(0, "Quan trái")}
          <div class="mg-oaq-rows">
            <div class="mg-oaq-row">${aiRow}</div>
            <div class="mg-oaq-row">${youRow}</div>
          </div>
          ${renderQuan(6, "Quan phải")}
        </div>

        ${
          selectedPit !== null && st.turn === "you" && !st.ended
            ? `<div class="mg-oaq-dir-bar">
                <button type="button" class="btn btn-primary btn-sm" data-oaq-dir="-1">◄ Rải sang trái</button>
                <button type="button" class="btn btn-primary btn-sm" data-oaq-dir="1">Rải sang phải ►</button>
                <button type="button" class="btn btn-outline btn-sm" data-oaq-action="cancel">Hủy</button>
              </div>`
            : ""
        }

        <div class="row-wrap" style="justify-content:center">
          <button type="button" class="btn ${st.ended ? "btn-primary" : "btn-outline"} btn-sm" data-oaq-action="reset">${
            st.ended && st.score.you > st.score.ai ? `Chơi cấp ${level}` : "Ván mới"
          }</button>
        </div>
      </div>
    `;
  }

  function onClick(e) {
    const act = e.target.closest("[data-oaq-action]")?.dataset.oaqAction;
    if (act === "reset") {
      reset();
      return;
    }
    if (act === "cancel") {
      selectedPit = null;
      render();
      return;
    }
    const dirBtn = e.target.closest("[data-oaq-dir]");
    if (dirBtn && selectedPit !== null && st.turn === "you" && !st.ended) {
      runMove(selectedPit, Number(dirBtn.dataset.oaqDir), "you");
      return;
    }
    const pitBtn = e.target.closest("[data-oaq-pit]");
    if (pitBtn && st.turn === "you" && !st.ended) {
      const idx = Number(pitBtn.dataset.oaqPit);
      if (PLAYER_PITS.includes(idx) && st.pits[idx] > 0) {
        selectedPit = idx;
        sfx.tap();
        note = `Đã chọn ô ${idx} (${st.pits[idx]} dân). Chọn hướng rải bên dưới.`;
        render();
      }
    }
  }

  container.addEventListener("click", onClick);
  reset();

  return () => {
    clearTimer();
    container.removeEventListener("click", onClick);
  };
}
