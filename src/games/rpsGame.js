import { getGameProgress, recordGameResult } from "./gameProgress";
import { sfx } from "./soundFx";

const CHOICES = [
  { id: "rock", label: "Búa", emoji: "✊" },
  { id: "paper", label: "Bao", emoji: "✋" },
  { id: "scissors", label: "Kéo", emoji: "✌️" }
];

const BEATS = { rock: "scissors", paper: "rock", scissors: "paper" };
const COUNTER = { rock: "paper", paper: "scissors", scissors: "rock" };

function aiLabel(level) {
  if (level <= 1) return "Ngẫu nhiên";
  if (level === 2) return "Đếm tần suất";
  if (level === 3) return "Đoán theo chuỗi";
  return `Phân tích sâu (bậc ${Math.min(level - 1, 6)})`;
}

export function mountRpsGame(container, { onProgressChange }) {
  let progress = getGameProgress("rps");
  let level = progress.level;
  let playerScore = 0;
  let botScore = 0;
  let targetWins = Math.min(3 + Math.floor((level - 1) / 2), 6);
  let history = []; // player moves
  let roundLog = [];
  let matchState = "playing"; // playing | won | lost
  let lastResult = null;

  function pickBotMove() {
    const ids = ["rock", "paper", "scissors"];
    if (level <= 1 || history.length < 2) {
      return ids[Math.floor(Math.random() * 3)];
    }

    // Probability AI uses smart counter grows with level
    const smartChance = Math.min(0.35 + level * 0.12, 0.88);
    if (Math.random() > smartChance) {
      return ids[Math.floor(Math.random() * 3)];
    }

    // Level 2: frequency counter
    if (level === 2) {
      const counts = { rock: 0, paper: 0, scissors: 0 };
      history.slice(-10).forEach((m) => counts[m]++);
      const predicted = ids.reduce((a, b) => (counts[b] > counts[a] ? b : a));
      return COUNTER[predicted];
    }

    // Level 3+: Markov transition predictor (checks last 1 or 2 moves)
    const last2 = history.slice(-2).join(",");
    const trans = { rock: 0, paper: 0, scissors: 0 };
    for (let i = 0; i < history.length - 2; i++) {
      if (`${history[i]},${history[i + 1]}` === last2) {
        trans[history[i + 2]] += 2;
      }
    }
    const last1 = history[history.length - 1];
    for (let i = 0; i < history.length - 1; i++) {
      if (history[i] === last1) trans[history[i + 1]] += 1;
    }
    const maxVal = Math.max(trans.rock, trans.paper, trans.scissors);
    if (maxVal === 0) {
      return COUNTER[last1];
    }
    const predicted = ids.reduce((a, b) => (trans[b] > trans[a] ? b : a));
    return COUNTER[predicted];
  }

  function render() {
    const botMeta = CHOICES.find((c) => c.id === lastResult?.bot);
    const youMeta = CHOICES.find((c) => c.id === lastResult?.you);
    const resultText =
      matchState === "won"
        ? `Thắng trận cấp ${level - 1}! Đã lên cấp ${level}.`
        : matchState === "lost"
          ? "Máy thắng trận này. Thử đánh lạc hướng AI nhé!"
          : lastResult
            ? lastResult.outcome === "win"
              ? "Bạn thắng lượt này!"
              : lastResult.outcome === "lose"
                ? "Máy bắt bài được bạn!"
                : "Hòa lượt này!"
            : `Chạm ${targetWins} điểm trước để thắng cấp ${level}.`;

    const logHtml = roundLog
      .slice(0, 6)
      .map(
        (item) => `<div class="mg-log-row">
          <span>${item.youEmoji} vs ${item.botEmoji}</span>
          <span class="${item.outcome === "win" ? "text-success" : item.outcome === "lose" ? "text-danger" : "text-muted"}">${
            item.outcome === "win" ? "Thắng" : item.outcome === "lose" ? "Thua" : "Hòa"
          }</span>
        </div>`
      )
      .join("");

    container.innerHTML = `
      <div class="mg-panel stack-4">
        <div class="mg-hud">
          <div class="mg-hud-item"><span class="mg-hud-label">Cấp</span><strong class="mg-hud-val font-mono-num">${level}</strong></div>
          <div class="mg-hud-item"><span class="mg-hud-label">Tỉ số</span><strong class="mg-hud-val font-mono-num">${playerScore} - ${botScore}</strong></div>
          <div class="mg-hud-item"><span class="mg-hud-label">Mục tiêu</span><strong class="mg-hud-val font-mono-num">${targetWins}</strong></div>
          <div class="mg-hud-item"><span class="mg-hud-label">Chuỗi thắng</span><strong class="mg-hud-val font-mono-num">${progress.streak}</strong></div>
        </div>

        <div class="mg-rps-arena">
          <div class="mg-rps-side">
            <span class="mg-hud-label">Bạn</span>
            <div class="mg-rps-hand">${youMeta ? youMeta.emoji : "❔"}</div>
          </div>
          <div class="mg-rps-vs">VS</div>
          <div class="mg-rps-side">
            <span class="mg-hud-label">AI · ${aiLabel(level)}</span>
            <div class="mg-rps-hand">${botMeta ? botMeta.emoji : "🤖"}</div>
          </div>
        </div>

        <p class="mg-status-line ${matchState === "won" ? "text-success" : matchState === "lost" ? "text-danger" : ""}">${resultText}</p>

        ${
          matchState === "playing"
            ? `<div class="mg-rps-buttons">
                ${CHOICES.map(
                  (c) => `<button type="button" class="btn btn-outline mg-rps-choice" data-rps-pick="${c.id}">
                    <span class="mg-rps-emoji">${c.emoji}</span>
                    <span>${c.label}</span>
                  </button>`
                ).join("")}
              </div>`
            : `<div class="row-wrap" style="justify-content:center">
                <button type="button" class="btn btn-primary btn-sm" data-rps-action="next">${
                  matchState === "won" ? `Chơi cấp ${level}` : "Đấu lại"
                }</button>
              </div>`
        }

        ${logHtml ? `<div class="mg-log-box stack-1">${logHtml}</div>` : ""}
      </div>
    `;
  }

  function playRound(you) {
    if (matchState !== "playing") return;
    const bot = pickBotMove();
    history.push(you);
    const outcome = you === bot ? "draw" : BEATS[you] === bot ? "win" : "lose";
    if (outcome === "win") {
      playerScore++;
      sfx.score();
    } else if (outcome === "lose") {
      botScore++;
      sfx.tap();
    } else {
      sfx.move();
    }
    const youMeta = CHOICES.find((c) => c.id === you);
    const botMeta = CHOICES.find((c) => c.id === bot);
    lastResult = { you, bot, outcome };
    roundLog.unshift({ youEmoji: youMeta.emoji, botEmoji: botMeta.emoji, outcome });

    if (playerScore >= targetWins) {
      matchState = "won";
      progress = recordGameResult("rps", { won: true, score: level * 100 });
      level = progress.level;
      sfx.win();
      onProgressChange?.();
    } else if (botScore >= targetWins) {
      matchState = "lost";
      progress = recordGameResult("rps", { won: false, score: playerScore * 10, advanceLevel: false });
      sfx.lose();
      onProgressChange?.();
    }
    render();
  }

  function resetMatch() {
    playerScore = 0;
    botScore = 0;
    targetWins = Math.min(3 + Math.floor((level - 1) / 2), 6);
    roundLog = [];
    lastResult = null;
    matchState = "playing";
    render();
  }

  function onClick(e) {
    const pick = e.target.closest("[data-rps-pick]")?.dataset.rpsPick;
    if (pick) {
      playRound(pick);
      return;
    }
    if (e.target.closest('[data-rps-action="next"]')) {
      resetMatch();
    }
  }

  render();
  container.addEventListener("click", onClick);
  return () => {
    container.removeEventListener("click", onClick);
  };
}
