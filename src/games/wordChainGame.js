import { escapeHtml } from "../app/dom";
import { getGameProgress, recordGameResult } from "./gameProgress";
import { sfx } from "./soundFx";
import { WORD_CHAIN_PHRASES } from "./wordChainDict";

function normPhrase(str) {
  return String(str || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

function getSyllables(phrase) {
  const parts = normPhrase(phrase).split(" ").filter(Boolean);
  return { first: parts[0] || "", last: parts[parts.length - 1] || "", count: parts.length };
}

const VI_SYLLABLE_RE = /^[a-zàáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]{1,12}$/i;

function isValidVietnameseSyllable(syl) {
  if (!VI_SYLLABLE_RE.test(syl)) return false;
  // Reject spam like "aaa", "bbbb", "kkk"
  if (/(.)\1\1/i.test(syl)) return false;
  return true;
}

const DICT = Array.from(new Set(WORD_CHAIN_PHRASES.map(normPhrase))).filter((w) => {
  const { first, last, count } = getSyllables(w);
  return count === 2 && isValidVietnameseSyllable(first) && isValidVietnameseSyllable(last);
});

const DICT_SET = new Set(DICT);

const BY_FIRST = new Map();
for (const word of DICT) {
  const { first } = getSyllables(word);
  if (!BY_FIRST.has(first)) BY_FIRST.set(first, []);
  BY_FIRST.get(first).push(word);
}

export function mountWordChainGame(container, { onProgressChange }) {
  let progress = getGameProgress("wordchain");
  let level = progress.level;
  let used = new Set();
  let chain = [];
  let requiredStart = "";
  let timeLeft = 20;
  let maxTime = Math.max(8, 22 - level);
  let targetRounds = Math.min(5 + level, 15);
  let playerRounds = 0;
  let hintsLeft = 3;
  let rerollsLeft = 1;
  let mode = "open"; // "open" (Từ điển + tự nhập hợp lệ) | "strict" (Chỉ nhận từ trong từ điển)
  let status = "playing"; // playing | won | lost
  let feedback = "";
  let timerId = null;

  function clearTimer() {
    if (timerId) {
      window.clearInterval(timerId);
      timerId = null;
    }
  }

  function updateTimerDisplay() {
    const tEl = container.querySelector("[data-wc-timer]");
    if (tEl) tEl.textContent = `${Math.max(0, timeLeft)}s`;
    const barEl = container.querySelector("[data-wc-bar]");
    if (barEl) {
      const pct = Math.max(0, Math.min(100, Math.round((timeLeft / maxTime) * 100)));
      barEl.style.width = `${pct}%`;
      barEl.classList.toggle("is-low", timeLeft <= 5);
    }
  }

  function startTimer() {
    clearTimer();
    timeLeft = maxTime;
    updateTimerDisplay();
    timerId = window.setInterval(() => {
      if (!container.isConnected) {
        clearTimer();
        return;
      }
      if (status !== "playing") {
        clearTimer();
        return;
      }
      timeLeft -= 1;
      updateTimerDisplay();
      if (timeLeft <= 0) {
        clearTimer();
        loseRound(`Hết giờ mất rồi! Từ cần nối là “${requiredStart}”.`);
      }
    }, 1000);
  }

  function countUnusedReplies(syllable, excludeWord = "") {
    return (BY_FIRST.get(syllable) || []).filter((r) => !used.has(r) && r !== excludeWord).length;
  }

  function pickBotWord(startsWith) {
    const candidates = (BY_FIRST.get(startsWith) || []).filter((w) => !used.has(w));
    if (candidates.length === 0) return null;

    const scored = candidates.map((w) => {
      const end = getSyllables(w).last;
      return { word: w, replies: countUnusedReplies(end, w) };
    });

    if (level <= 2) {
      // Easy / medium-easy: avoid dead-end traps
      const friendly = scored.filter((s) => s.replies >= 2);
      const ok = friendly.length ? friendly : scored.filter((s) => s.replies >= 1);
      const pool = ok.length ? ok : scored;
      return pool[Math.floor(Math.random() * pool.length)].word;
    }

    // Higher levels: prefer tighter endings (1..3 replies) before full traps
    const playable = scored.filter((s) => s.replies >= 1);
    const pool = playable.length ? playable : scored;
    pool.sort((a, b) => a.replies - b.replies);
    const take = Math.max(1, Math.min(pool.length, Math.max(2, 7 - Math.floor(level / 2))));
    return pool[Math.floor(Math.random() * take)].word;
  }

  function winGame(msg) {
    status = "won";
    clearTimer();
    const modeBonus = mode === "strict" ? 1.3 : 1;
    const score = Math.round((playerRounds * 25 + level * 40 + hintsLeft * 10) * modeBonus);
    progress = recordGameResult("wordchain", { won: true, score });
    level = progress.level;
    feedback = msg;
    sfx.win();
    onProgressChange?.();
    render();
  }

  function loseRound(msg) {
    status = "lost";
    clearTimer();
    progress = recordGameResult("wordchain", { won: false, score: playerRounds * 15, advanceLevel: false });
    feedback = msg;
    sfx.lose();
    onProgressChange?.();
    render();
  }

  function pickOpener() {
    const openers = DICT.filter((w) => {
      const end = getSyllables(w).last;
      return (BY_FIRST.get(end) || []).length >= 3;
    });
    return openers[Math.floor(Math.random() * openers.length)] || "bầu trời";
  }

  function startMatch() {
    used = new Set();
    chain = [];
    playerRounds = 0;
    hintsLeft = 3;
    rerollsLeft = 1;
    status = "playing";
    maxTime = Math.max(8, 22 - level);
    targetRounds = Math.min(5 + level, 15);

    const firstWord = pickOpener();
    used.add(firstWord);
    chain.push({ by: "ai", word: firstWord });
    requiredStart = getSyllables(firstWord).last;
    feedback = `Mở màn với “${firstWord}”. Hãy nối tiếp bằng tiếng “${requiredStart}”.`;
    render();
    startTimer();
  }

  function submitWord(raw) {
    if (status !== "playing") return;
    const phrase = normPhrase(raw);
    const { first, last, count } = getSyllables(phrase);

    if (count !== 2) {
      feedback = "Cần nhập đúng cụm 2 tiếng cách nhau bằng dấu cách (ví dụ: trời xanh).";
      sfx.tap();
      updateFeedbackOnly();
      return;
    }
    if (!isValidVietnameseSyllable(first) || !isValidVietnameseSyllable(last)) {
      feedback = "Cụm từ chỉ gồm chữ cái tiếng Việt hợp lệ, không chứa số hay ký tự đặc biệt.";
      sfx.tap();
      updateFeedbackOnly();
      return;
    }
    if (first !== requiredStart) {
      feedback = `Từ phải bắt đầu bằng tiếng “${requiredStart}”.`;
      sfx.tap();
      updateFeedbackOnly();
      return;
    }
    if (used.has(phrase)) {
      feedback = `Cụm từ “${phrase}” đã được dùng trong ván này rồi!`;
      sfx.tap();
      updateFeedbackOnly();
      return;
    }
    if (mode === "strict" && !DICT_SET.has(phrase)) {
      feedback = `Chế độ Chuẩn từ điển: “${phrase}” chưa có trong kho ${DICT.length.toLocaleString("vi-VN")} từ.`;
      sfx.tap();
      updateFeedbackOnly();
      return;
    }

    used.add(phrase);
    chain.push({ by: "you", word: phrase, inDict: DICT_SET.has(phrase) });
    playerRounds++;
    sfx.score();

    if (playerRounds >= targetRounds) {
      winGame(`Xuất sắc! Hoàn thành ${targetRounds} lượt ở cấp ${level}. Đã lên cấp ${level + 1}!`);
      return;
    }

    const botWord = pickBotWord(last);
    if (!botWord) {
      winGame(`AI bí từ ở tiếng “${last}”! Bạn thắng và lên cấp ${level + 1}.`);
      return;
    }

    used.add(botWord);
    chain.push({ by: "ai", word: botWord, inDict: true });
    requiredStart = getSyllables(botWord).last;
    feedback = `AI đáp “${botWord}”. Tới lượt bạn nối tiếng “${requiredStart}”.`;
    render();
    startTimer();
  }

  function showHint() {
    if (status !== "playing") return;
    if (hintsLeft <= 0) {
      feedback = "Bạn đã dùng hết 3 lượt Gợi ý trong ván này rồi.";
      sfx.tap();
      updateFeedbackOnly();
      return;
    }
    const choices = (BY_FIRST.get(requiredStart) || []).filter((w) => !used.has(w));
    if (choices.length === 0) {
      feedback =
        mode === "strict"
          ? `Kho từ điển không còn từ cho “${requiredStart}” — hãy bấm Đổi từ nếu còn lượt!`
          : `Kho chưa có gợi ý cho “${requiredStart}” — bạn tự nghĩ cụm 2 tiếng hợp lệ nhé!`;
      sfx.tap();
      updateFeedbackOnly();
      return;
    }
    hintsLeft -= 1;
    const hint = choices[Math.floor(Math.random() * choices.length)];
    feedback = `Gợi ý (còn ${hintsLeft} lượt): thử “${hint}”.`;
    sfx.tap();
    render();
    const input = container.querySelector("[data-wc-input]");
    if (input) {
      input.value = hint;
      input.focus();
    }
  }

  function rerollPrompt() {
    if (status !== "playing" || rerollsLeft <= 0) return;
    rerollsLeft -= 1;
    const prevChainLast = chain[chain.length - 1];
    let replacement = null;

    if (chain.length <= 1) {
      replacement = pickOpener();
    } else {
      const prevPlayerWord = chain[chain.length - 2]?.word;
      const startFrom = prevPlayerWord ? getSyllables(prevPlayerWord).last : requiredStart;
      const candidates = (BY_FIRST.get(startFrom) || []).filter(
        (w) => !used.has(w) && countUnusedReplies(getSyllables(w).last, w) >= 2
      );
      replacement = candidates[Math.floor(Math.random() * candidates.length)] || pickOpener();
    }

    if (prevChainLast) {
      used.delete(prevChainLast.word);
      chain[chain.length - 1] = { by: "ai", word: replacement, inDict: true };
    } else {
      chain.push({ by: "ai", word: replacement, inDict: true });
    }
    used.add(replacement);
    requiredStart = getSyllables(replacement).last;
    feedback = `Đã đổi từ AI thành “${replacement}”. Hãy nối tiếp tiếng “${requiredStart}”.`;
    sfx.tap();
    render();
    startTimer();
  }

  function toggleMode(nextMode) {
    if (mode === nextMode) return;
    mode = nextMode;
    startMatch();
  }

  function updateFeedbackOnly() {
    const fb = container.querySelector("[data-wc-feedback]");
    if (fb) fb.textContent = feedback;
    const input = container.querySelector("[data-wc-input]");
    if (input) input.focus();
  }

  function formatWordChip(item) {
    const { first, last } = getSyllables(item.word);
    return item.by === "you"
      ? `<span class="mg-wc-syl-link">${escapeHtml(first)}</span> ${escapeHtml(last)}`
      : `${escapeHtml(first)} <span class="mg-wc-syl-link">${escapeHtml(last)}</span>`;
  }

  function render() {
    const availableCount = countUnusedReplies(requiredStart);
    const historyHtml = chain
      .slice(-14)
      .map(
        (item) => `<div class="mg-wc-item ${item.by === "you" ? "is-you" : "is-ai"}">
          <span class="mg-wc-by">${item.by === "you" ? "Bạn" : "AI"}</span>
          <strong>${formatWordChip(item)}</strong>
        </div>`
      )
      .join("");

    const timerPct = Math.max(0, Math.min(100, Math.round((timeLeft / maxTime) * 100)));

    container.innerHTML = `
      <div class="mg-panel stack-3">
        <div class="mg-wc-topbar">
          <span class="mg-wc-dict-badge">Kho từ: <strong>${DICT.length.toLocaleString("vi-VN")}</strong> cụm từ</span>
          <div class="mg-wc-mode-switch" role="group" aria-label="Chế độ nối từ">
            <button type="button" class="mg-wc-mode-btn ${mode === "open" ? "is-active" : ""}" data-wc-mode="open">Mở rộng</button>
            <button type="button" class="mg-wc-mode-btn ${mode === "strict" ? "is-active" : ""}" data-wc-mode="strict">Chuẩn từ điển (+30%)</button>
          </div>
        </div>

        <div class="mg-hud">
          <div class="mg-hud-item"><span class="mg-hud-label">Cấp</span><strong class="mg-hud-val font-mono-num">${level}</strong></div>
          <div class="mg-hud-item"><span class="mg-hud-label">Tiến độ</span><strong class="mg-hud-val font-mono-num">${playerRounds}/${targetRounds}</strong></div>
          <div class="mg-hud-item"><span class="mg-hud-label">Giờ</span><strong class="mg-hud-val font-mono-num" data-wc-timer>${Math.max(0, timeLeft)}s</strong></div>
          <div class="mg-hud-item"><span class="mg-hud-label">Từ đã dùng</span><strong class="mg-hud-val font-mono-num">${used.size}</strong></div>
        </div>

        <div class="mg-wc-timer-track" aria-hidden="true">
          <div class="mg-wc-timer-fill ${timeLeft <= 5 ? "is-low" : ""}" data-wc-bar style="width:${timerPct}%"></div>
        </div>

        ${
          status === "playing"
            ? `<div class="mg-wc-target-bar">
                <div class="mg-wc-target-main">
                  <span class="mg-wc-target-label">Tiếng cần nối:</span>
                  <strong class="mg-wc-target-word">${escapeHtml(requiredStart)}</strong>
                </div>
                <span class="mg-wc-target-count">${
                  availableCount > 0 ? `${availableCount} từ trong kho` : "Tự do sáng tạo"
                }</span>
              </div>`
            : ""
        }

        <div class="mg-wc-chain" data-wc-chain>${historyHtml}</div>

        <p class="mg-status-line ${status === "won" ? "text-success" : status === "lost" ? "text-danger" : ""}" data-wc-feedback>${escapeHtml(feedback)}</p>

        ${
          status === "playing"
            ? `<form class="mg-wc-form" data-wc-form>
                <input class="input-field" data-wc-input placeholder="Nhập cụm 2 tiếng bắt đầu bằng “${escapeHtml(requiredStart)}”..." autocomplete="off" />
                <button type="submit" class="btn btn-primary btn-sm">Gửi</button>
                <button type="button" class="btn btn-outline btn-sm" data-wc-action="hint" ${hintsLeft <= 0 ? "disabled" : ""}>Gợi ý (${hintsLeft})</button>
                <button type="button" class="btn btn-outline btn-sm" data-wc-action="reroll" ${rerollsLeft <= 0 ? "disabled" : ""}>Đổi từ (${rerollsLeft})</button>
              </form>`
            : `<div class="row-wrap" style="justify-content:center">
                <button type="button" class="btn btn-primary btn-sm" data-wc-action="restart">${
                  status === "won" ? `Chơi cấp ${level}` : "Chơi lại"
                }</button>
              </div>`
        }
      </div>
    `;

    const chainEl = container.querySelector("[data-wc-chain]");
    if (chainEl) chainEl.scrollTop = chainEl.scrollHeight;
    if (status === "playing") {
      const input = container.querySelector("[data-wc-input]");
      if (input) input.focus();
    }
  }

  function onSubmit(e) {
    if (!e.target.closest("[data-wc-form]")) return;
    e.preventDefault();
    const input = container.querySelector("[data-wc-input]");
    if (input) submitWord(input.value);
  }

  function onClick(e) {
    const modeBtn = e.target.closest("[data-wc-mode]");
    if (modeBtn?.dataset.wcMode) {
      toggleMode(modeBtn.dataset.wcMode);
      return;
    }
    const act = e.target.closest("[data-wc-action]")?.dataset.wcAction;
    if (act === "hint") showHint();
    else if (act === "reroll") rerollPrompt();
    else if (act === "restart") startMatch();
  }

  container.addEventListener("submit", onSubmit);
  container.addEventListener("click", onClick);
  startMatch();

  return () => {
    clearTimer();
    container.removeEventListener("submit", onSubmit);
    container.removeEventListener("click", onClick);
  };
}
