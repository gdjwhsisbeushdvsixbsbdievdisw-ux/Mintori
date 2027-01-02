import { escapeHtml } from "../app/dom";
import { iconSvg } from "../app/icons";
import { renderTemplate } from "../app/template";
import gamesHubTemplate from "../templates/games-hub.html?raw";
import { mountCaroGame } from "./caroGame";
import { mountChessGame } from "./chessGame";
import { getGameProgress } from "./gameProgress";
import { mountOAnQuanGame } from "./oAnQuanGame";
import { mountRpsGame } from "./rpsGame";
import { mountSnakeGame } from "./snakeGame";
import { isSoundMuted, toggleSoundMuted } from "./soundFx";
import { mountTetrisGame } from "./tetrisGame";
import { mountWordChainGame } from "./wordChainGame";

const GAMES = [
  {
    id: "tetris",
    index: "01",
    title: "Xếp hình",
    symbol: "▦",
    orientation: "portrait",
    orientationLabel: "Màn dọc",
    desc: "Xếp khối rơi ghi điểm. Tốc độ tăng dần, từ cấp 3 thêm hàng cản.",
    mount: mountTetrisGame
  },
  {
    id: "rps",
    index: "02",
    title: "Kéo búa bao",
    symbol: "✊",
    orientation: "portrait",
    orientationLabel: "Màn dọc",
    desc: "Đấu với AI tự học thói quen và bắt bài chuỗi nước đi của bạn.",
    mount: mountRpsGame
  },
  {
    id: "snake",
    index: "03",
    title: "Con rắn",
    symbol: "〰",
    orientation: "portrait",
    orientationLabel: "Màn dọc",
    desc: "Ăn mồi dài ra. Mỗi cấp rắn nhanh hơn và mọc thêm chướng ngại.",
    mount: mountSnakeGame
  },
  {
    id: "wordchain",
    index: "04",
    title: "Nối từ",
    symbol: "Từ",
    orientation: "portrait",
    orientationLabel: "Màn dọc",
    desc: "Nối cụm 2 tiếng với kho hơn 2.800 từ tiếng Việt, 2 chế độ chơi và AI chọn từ thông minh.",
    mount: mountWordChainGame
  },
  {
    id: "chess",
    index: "05",
    title: "Cờ vua",
    symbol: "♔",
    orientation: "landscape",
    orientationLabel: "Màn ngang",
    desc: "Đủ luật chiếu, nhập thành, phong hậu. AI tính sâu hơn theo cấp.",
    mount: mountChessGame
  },
  {
    id: "oanquan",
    index: "06",
    title: "Ô ăn quan",
    symbol: "◉",
    orientation: "landscape",
    orientationLabel: "Màn ngang",
    desc: "Trò dân gian 10 dân 2 quan, rải liên hoàn và AI biết nhìn trước.",
    mount: mountOAnQuanGame
  },
  {
    id: "caro",
    index: "07",
    title: "Cờ ca rô",
    symbol: "✕○",
    orientation: "landscape",
    orientationLabel: "Màn ngang",
    desc: "Bàn 13×13 nối 5 quân liên tiếp. AI thủ chắc và săn nước đôi.",
    mount: mountCaroGame
  }
];

async function enterFullscreenWithOrientation(el, orientation) {
  try {
    if (!document.fullscreenElement && el?.requestFullscreen) {
      await el.requestFullscreen();
    }
  } catch {
    // Fullscreen API may be restricted in preview iframes or iOS Safari
  }
  try {
    if (screen?.orientation?.lock) {
      await screen.orientation.lock(orientation);
    }
  } catch {
    // Orientation lock requires supported mobile browser + fullscreen
  }
}

async function exitFullscreenAndUnlock() {
  try {
    if (screen?.orientation?.unlock) {
      screen.orientation.unlock();
    }
  } catch {
    // Ignore unsupported unlock
  }
  try {
    if (document.fullscreenElement && document.exitFullscreen) {
      await document.exitFullscreen();
    }
  } catch {
    // Ignore exit errors
  }
}

export class GamesArcadeController {
  constructor() {
    this.activeGameId = null;
    this.cleanupActive = null;
    this.boundContainer = null;
    this.fsOverlay = null;
    this.prevBodyOverflow = "";

    this.onFullscreenChange = () => {
      this.updateFullscreenButton();
    };

    this.onBoundClick = (e) => {
      const target = e.target;
      const soundBtn = target.closest('[data-mg-action="toggle-sound"]');
      if (soundBtn) {
        toggleSoundMuted();
        this.updateSoundButtons();
        return;
      }
      const openCard = target.closest("[data-mg-open]");
      if (openCard?.dataset.mgOpen) {
        this.openGameFullscreen(openCard.dataset.mgOpen);
      }
    };

    this.onOverlayClick = async (e) => {
      const target = e.target;
      const act = target.closest("[data-mg-action]")?.dataset.mgAction;
      if (act === "toggle-sound") {
        toggleSoundMuted();
        this.updateSoundButtons();
        return;
      }
      if (act === "back") {
        this.closeFullscreen();
        return;
      }
      if (act === "toggle-fs" || act === "rotate") {
        const game = GAMES.find((g) => g.id === this.activeGameId);
        if (!game || !this.fsOverlay) return;
        if (act === "toggle-fs" && document.fullscreenElement) {
          await exitFullscreenAndUnlock();
        } else {
          await enterFullscreenWithOrientation(this.fsOverlay, game.orientation);
        }
        this.updateFullscreenButton();
      }
    };
  }

  destroyActive() {
    if (this.cleanupActive) {
      this.cleanupActive();
      this.cleanupActive = null;
    }
  }

  closeFullscreen() {
    this.destroyActive();
    this.activeGameId = null;
    document.removeEventListener("fullscreenchange", this.onFullscreenChange);
    if (this.fsOverlay) {
      this.fsOverlay.removeEventListener("click", this.onOverlayClick);
      this.fsOverlay.remove();
      this.fsOverlay = null;
      document.body.style.overflow = this.prevBodyOverflow;
    }
    exitFullscreenAndUnlock();
    if (this.boundContainer?.isConnected) {
      this.render(this.boundContainer);
    }
  }

  destroy() {
    this.destroyActive();
    document.removeEventListener("fullscreenchange", this.onFullscreenChange);
    if (this.fsOverlay) {
      this.fsOverlay.removeEventListener("click", this.onOverlayClick);
      this.fsOverlay.remove();
      this.fsOverlay = null;
      document.body.style.overflow = this.prevBodyOverflow;
    }
    this.activeGameId = null;
    if (this.boundContainer) {
      this.boundContainer.removeEventListener("click", this.onBoundClick);
      this.boundContainer = null;
    }
  }

  updateSoundButtons() {
    const muted = isSoundMuted();
    const html = `${iconSvg(muted ? "volumeX" : "volume2", 14)}<span>${muted ? "Tắt tiếng" : "Âm thanh"}</span>`;
    [this.boundContainer, this.fsOverlay].forEach((root) => {
      if (!root) return;
      root.querySelectorAll('[data-mg-action="toggle-sound"]').forEach((btn) => {
        btn.innerHTML = html;
      });
    });
  }

  updateFullscreenButton() {
    if (!this.fsOverlay) return;
    const btn = this.fsOverlay.querySelector('[data-mg-action="toggle-fs"]');
    if (!btn) return;
    const isFs = Boolean(document.fullscreenElement);
    btn.innerHTML = `${iconSvg(isFs ? "minimize2" : "maximize2", 14)}<span>${isFs ? "Thu nhỏ" : "Toàn màn"}</span>`;
  }

  openGameFullscreen(gameId) {
    const game = GAMES.find((g) => g.id === gameId);
    if (!game) return;

    this.destroyActive();
    if (this.fsOverlay) {
      this.fsOverlay.removeEventListener("click", this.onOverlayClick);
      this.fsOverlay.remove();
      this.fsOverlay = null;
    } else {
      this.prevBodyOverflow = document.body.style.overflow;
    }

    this.activeGameId = game.id;
    const muted = isSoundMuted();
    const soundIcon = iconSvg(muted ? "volumeX" : "volume2", 14);
    const soundLabel = muted ? "Tắt tiếng" : "Âm thanh";

    const overlay = document.createElement("div");
    overlay.className = `mg-fs-modal is-${game.orientation}`;
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-label", game.title);

    const rotateTipHtml =
      game.orientation === "landscape"
        ? `<div class="mg-rotate-tip">
            <span>Trò này chơi màn ngang sẽ rộng và rõ hơn.</span>
            <button type="button" class="btn btn-primary btn-sm" data-mg-action="rotate">
              ${iconSvg("rotateCw", 13)}
              <span>Xoay ngang</span>
            </button>
          </div>`
        : "";

    overlay.innerHTML = `
      <header class="mg-fs-header">
        <button type="button" class="btn btn-outline btn-sm" data-mg-action="back">
          ${iconSvg("chevronLeft", 15)}
          <span>Thoát</span>
        </button>
        <div class="mg-fs-title-wrap">
          <strong class="mg-active-title">${escapeHtml(game.title)}</strong>
          <span class="mg-fs-orient">${escapeHtml(game.orientationLabel)}</span>
        </div>
        <div class="mg-fs-actions">
          <button type="button" class="btn btn-outline btn-sm" data-mg-action="toggle-sound" aria-label="Bật/tắt âm thanh">
            ${soundIcon}
            <span>${soundLabel}</span>
          </button>
          <button type="button" class="btn btn-outline btn-sm" data-mg-action="toggle-fs" aria-label="Bật/tắt toàn màn hình">
            ${iconSvg("maximize2", 14)}
            <span>Toàn màn</span>
          </button>
        </div>
      </header>
      ${rotateTipHtml}
      <div class="mg-fs-body">
        <div class="mg-fs-stage" data-mg-stage></div>
      </div>
    `;

    document.body.style.overflow = "hidden";
    document.body.appendChild(overlay);
    this.fsOverlay = overlay;
    overlay.addEventListener("click", this.onOverlayClick);
    document.addEventListener("fullscreenchange", this.onFullscreenChange);

    // Attempt OS fullscreen + per-game orientation lock (non-blocking if browser restricts)
    enterFullscreenWithOrientation(overlay, game.orientation).then(() => {
      this.updateFullscreenButton();
    });

    const stage = overlay.querySelector("[data-mg-stage]");
    if (stage) {
      this.cleanupActive = game.mount(stage, {
        onProgressChange: () => {
          // Stats refresh cleanly on exit back to hub
        }
      });
    }
  }

  render(container) {
    if (this.boundContainer !== container) {
      if (this.boundContainer) {
        this.boundContainer.removeEventListener("click", this.onBoundClick);
      }
      this.boundContainer = container;
      container.addEventListener("click", this.onBoundClick);
    }

    const muted = isSoundMuted();
    const soundIcon = iconSvg(muted ? "volumeX" : "volume2", 14);
    const soundLabel = muted ? "Tắt tiếng" : "Âm thanh";

    const cardsHtml = GAMES.map((g) => {
      const p = getGameProgress(g.id);
      const bestLabel = g.id === "tetris" || g.id === "snake" ? `Kỷ lục ${p.bestScore}` : `Thắng ${p.wins}`;
      return `<button type="button" class="mg-card" data-mg-open="${g.id}">
        <div class="mg-card-top">
          <span class="mg-card-symbol" aria-hidden="true">${escapeHtml(g.symbol)}</span>
          <span class="mg-card-index font-mono-num">${g.index}</span>
        </div>
        <strong class="mg-card-title">${escapeHtml(g.title)}</strong>
        <p class="mg-card-desc">${escapeHtml(g.desc)}</p>
        <div class="mg-card-meta">
          <span>${escapeHtml(g.orientationLabel)}</span>
          <span aria-hidden="true">·</span>
          <span>Cấp ${p.level}</span>
          <span aria-hidden="true">·</span>
          <span>${bestLabel}</span>
        </div>
      </button>`;
    }).join("");

    container.innerHTML = renderTemplate(gamesHubTemplate, {
      soundIcon,
      soundLabel,
      cardsHtml
    });
  }
}
