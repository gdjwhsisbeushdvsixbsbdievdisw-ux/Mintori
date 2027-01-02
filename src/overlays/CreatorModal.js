import { APP_CONFIG } from "../config/appConfig";
import { escapeAttr, escapeHtml, formatNumberVi, getInitials, sanitizeUrl } from "../app/dom";
import { diamondIconSvg, iconSvg } from "../app/icons";
import {
  computeCreatorSummary,
  computeWeeklyReport,
  CREATOR_LEVELS,
  deleteCharacterDraft,
  getWeeklyReportOptions,
  listCharacterDrafts,
  MAX_CREATOR_DRAFTS
} from "../services/creatorAnalytics";
import { isModalDismissTarget, mountOrUpdateModalShell } from "./ModalShell";

function getLevelTierBracket(levelNum) {
  const lv = Number(levelNum) || 0;
  if (lv <= 0) return 0;
  if (lv <= 5) return 1;
  if (lv <= 10) return 2;
  if (lv <= 15) return 3;
  if (lv <= 20) return 4;
  if (lv <= 25) return 5;
  return 6;
}

function renderLevelCrestSvg(levelCode, levelNum, size = 34) {
  const palettes = {
    0: { fillA: "#e2e8f0", fillB: "#64748b", stroke: "#475569" },
    1: { fillA: "#bae6fd", fillB: "#0284c7", stroke: "#0369a1" },
    2: { fillA: "#99f6e4", fillB: "#0f766e", stroke: "#115e59" },
    3: { fillA: "#fde68a", fillB: "#d97706", stroke: "#b45309" },
    4: { fillA: "#c7d2fe", fillB: "#4f46e5", stroke: "#3730a3" },
    5: { fillA: "#fecdd3", fillB: "#e11d48", stroke: "#9f1239" },
    6: { fillA: "#f5d0fe", fillB: "#9333ea", stroke: "#6b21a8" }
  };
  const tier = getLevelTierBracket(levelNum);
  const p = palettes[tier] || palettes[0];
  const gradId = `crh-lv-grad-${tier}-${size}`;
  const isLongCode = String(levelCode).length >= 3;
  const fontSize = size >= 48 ? (isLongCode ? "10.5" : "12.5") : (isLongCode ? "9.2" : "11");
  return `<svg class="crh-crest-svg" width="${size}" height="${size}" viewBox="0 0 40 40" aria-hidden="true">
    <defs>
      <linearGradient id="${gradId}" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${p.fillA}" />
        <stop offset="100%" stop-color="${p.fillB}" />
      </linearGradient>
    </defs>
    <polygon points="20,2 37,14 31,35 9,35 3,14" fill="url(#${gradId})" stroke="${p.stroke}" stroke-width="1.6" stroke-linejoin="round" />
    <text x="20" y="23.5" text-anchor="middle" fill="#ffffff" font-size="${fontSize}" font-weight="800" font-family="Quicksand, sans-serif">${escapeHtml(levelCode)}</text>
  </svg>`;
}

function renderLaurelSvg(side = "left") {
  const transform = side === "right" ? 'transform="scale(-1, 1) translate(-32, 0)"' : "";
  return `<svg width="28" height="44" viewBox="0 0 32 48" class="crh-laurel-svg" aria-hidden="true">
    <g ${transform} fill="currentColor" opacity="0.55">
      <path d="M18 42C10 34 8 22 14 10" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
      <ellipse cx="11" cy="34" rx="4.5" ry="2.2" transform="rotate(-32 11 34)"/>
      <ellipse cx="9" cy="26" rx="4.5" ry="2.2" transform="rotate(-22 9 26)"/>
      <ellipse cx="9.5" cy="18" rx="4.2" ry="2.1" transform="rotate(-10 9.5 18)"/>
      <ellipse cx="12.5" cy="11" rx="3.8" ry="2" transform="rotate(10 12.5 11)"/>
      <ellipse cx="17" cy="29" rx="4" ry="2" transform="rotate(28 17 29)"/>
      <ellipse cx="16" cy="21" rx="4" ry="2" transform="rotate(26 16 21)"/>
    </g>
  </svg>`;
}

function renderRadarChartSvg(metrics, avatarText, levelCode) {
  const cx = 130;
  const cy = 120;
  const radius = 84;
  const rings = [0.33, 0.66, 1];

  const getPoint = (angleDeg, ratio) => {
    const rad = (angleDeg * Math.PI) / 180;
    return [
      Number((cx + Math.cos(rad) * radius * ratio).toFixed(1)),
      Number((cy + Math.sin(rad) * radius * ratio).toFixed(1))
    ];
  };

  const ringPolygons = rings
    .map((r) => {
      const pts = metrics.map((m) => getPoint(m.angleDeg, r).join(",")).join(" ");
      return `<polygon points="${pts}" fill="none" stroke="currentColor" stroke-opacity="0.18" stroke-dasharray="3 3" stroke-width="1" />`;
    })
    .join("");

  const axisLines = metrics
    .map((m) => {
      const [x, y] = getPoint(m.angleDeg, 1);
      return `<line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" stroke="currentColor" stroke-opacity="0.16" stroke-width="1" />`;
    })
    .join("");

  const avgPts = metrics.map((m) => getPoint(m.angleDeg, m.normAvg).join(",")).join(" ");
  const userPts = metrics.map((m) => getPoint(m.angleDeg, m.normUser).join(",")).join(" ");

  const avgDots = metrics
    .map((m) => {
      const [x, y] = getPoint(m.angleDeg, m.normAvg);
      return `<circle cx="${x}" cy="${y}" r="2.6" class="crh-radar-avg-dot" />`;
    })
    .join("");

  const userDots = metrics
    .map((m) => {
      const [x, y] = getPoint(m.angleDeg, m.normUser);
      return `<circle cx="${x}" cy="${y}" r="3.6" class="crh-radar-user-dot" />`;
    })
    .join("");

  const axisLabels = metrics
    .map((m) => {
      const [lx, ly] = getPoint(m.angleDeg, 1.18);
      const anchor = Math.abs(lx - cx) < 10 ? "middle" : lx > cx ? "start" : "end";
      const dy = ly < cy - 50 ? "-2" : ly > cy + 50 ? "8" : "3";
      return `<text x="${lx}" y="${ly}" dy="${dy}" text-anchor="${anchor}" class="crh-radar-axis-label">${escapeHtml(m.label)}</text>`;
    })
    .join("");

  return `<svg viewBox="0 0 260 240" class="crh-radar-svg" role="img" aria-label="Biểu đồ Radar tổng quan tuần">
    ${ringPolygons}
    ${axisLines}
    <polygon points="${avgPts}" class="crh-radar-avg-poly" />
    <polygon points="${userPts}" class="crh-radar-user-poly" />
    ${avgDots}
    ${userDots}
    ${axisLabels}
    <circle cx="${cx}" cy="${cy}" r="18" class="crh-radar-center-bg" />
    <text x="${cx}" y="${cy + 4}" text-anchor="middle" class="crh-radar-center-txt">${escapeHtml(avatarText)}</text>
    <rect x="${cx + 5}" y="${cy + 6}" width="${String(levelCode).length >= 3 ? 22 : 18}" height="12" rx="4" class="crh-radar-lv-bg" />
    <text x="${cx + (String(levelCode).length >= 3 ? 16 : 14)}" y="${cy + 15}" text-anchor="middle" class="crh-radar-lv-txt">${escapeHtml(levelCode)}</text>
  </svg>`;
}

class CreatorModalController {
  constructor() {
    this.container = null;
    this.props = null;
    this.wasOpen = false;
    this.view = "home"; // home | achievements | income | weekly | drafts | guidelines
    this.inspectedLevel = 0;
    this.showTierCondition = false;
    this.selectedWeekIdx = 0;
    this.draftWeekIdx = 0;
    this.subModal = null; // null | level-rules | income-rules | weekly-rules | week-picker
    this.penName = "";
    this.specialty = "";
    this.bound = false;
  }

  openAt(viewName) {
    this.view = viewName || "home";
    this.subModal = null;
  }

  render(container, props) {
    this.container = container;
    this.props = props;
    if (!props.open) {
      this.wasOpen = false;
      this.subModal = null;
      this.view = "home";
      container.innerHTML = "";
      return;
    }
    if (!this.bound) {
      this.bindEvents(container);
      this.bound = true;
    }

    const summary = computeCreatorSummary(props.creator, props.createdCharacters);
    if (!this.wasOpen) {
      this.wasOpen = true;
      this.view = props.initialView || "home";
      this.inspectedLevel = summary.currentLevel.level;
      this.showTierCondition = false;
      this.subModal = null;
      this.penName = props.creator.penName || "";
      this.specialty = props.creator.specialty || "";
    }

    if (!this.penName && props.creator.penName) this.penName = props.creator.penName;
    if (!this.specialty && props.creator.specialty) this.specialty = props.creator.specialty;

    const drafts = listCharacterDrafts();
    const weekOptions = getWeeklyReportOptions();
    const activeWeek = weekOptions[this.selectedWeekIdx] || weekOptions[0];
    const weekly = computeWeeklyReport(summary, props.allCharacters, this.selectedWeekIdx);

    const headerMeta = this.getHeaderMeta(drafts.length);
    const viewHtml = this.renderActiveView(summary, drafts, weekly, activeWeek);
    const subModalHtml = this.renderSubModal(summary, weekOptions);

    const bodyHtml = `
      <div class="wv-shell crh-shell">
        <header class="wv-head crh-head">
          <button type="button" class="chat-icon-btn" data-crh-back="1" aria-label="${this.view === "home" ? "Đóng" : "Quay lại"}">
            ${iconSvg("chevronLeft", 20)}
          </button>
          <h2 class="wv-head-title font-display">${escapeHtml(headerMeta.title)}</h2>
          <div class="wv-head-right">${headerMeta.rightHtml}</div>
        </header>
        <div class="wv-scroll crh-scroll">
          <div class="crh-container">
            ${viewHtml}
          </div>
        </div>
        ${subModalHtml}
      </div>
    `;

    mountOrUpdateModalShell(container, {
      title: "",
      hideHeader: true,
      fullscreen: true,
      bodyHtml
    });
  }

  getHeaderMeta(draftsCount) {
    switch (this.view) {
      case "achievements":
        return {
          title: "Trung tâm Thành tựu",
          rightHtml: `<button type="button" class="icon-btn crh-head-icon-btn" data-crh-sub="level-rules" aria-label="Giải thích cấp độ">${iconSvg("helpCircle", 18)}</button>`
        };
      case "income":
        return {
          title: "Trung tâm thu nhập",
          rightHtml: `<button type="button" class="icon-btn crh-head-icon-btn" data-crh-sub="income-rules" aria-label="Quy tắc thu nhập">${iconSvg("helpCircle", 18)}</button>`
        };
      case "weekly":
        return {
          title: "Báo cáo tuần",
          rightHtml: `<button type="button" class="icon-btn crh-head-icon-btn" data-crh-sub="week-picker" aria-label="Chọn tuần">${iconSvg("calendar", 18)}</button>`
        };
      case "drafts":
        return {
          title: `Bản nháp (${draftsCount}/${MAX_CREATOR_DRAFTS})`,
          rightHtml: `<button type="button" class="wv-head-link" data-crh-go-create="1">+ Tạo mới</button>`
        };
      case "guidelines":
        return {
          title: "Nguyên tắc cộng đồng",
          rightHtml: `<span class="modal-fs-spacer" aria-hidden="true"></span>`
        };
      default:
        return {
          title: "Câu lạc bộ Nhà sáng tạo",
          rightHtml: `<span class="modal-fs-spacer" aria-hidden="true"></span>`
        };
    }
  }

  renderActiveView(summary, drafts, weekly, activeWeek) {
    switch (this.view) {
      case "achievements":
        return this.renderAchievementsView(summary);
      case "income":
        return this.renderIncomeView(summary);
      case "weekly":
        return this.renderWeeklyView(summary, weekly, activeWeek);
      case "drafts":
        return this.renderDraftsView(drafts);
      case "guidelines":
        return this.renderGuidelinesView();
      default:
        return this.renderHomeView(summary, drafts, weekly, activeWeek);
    }
  }

  renderHomeView(summary, drafts, weekly, activeWeek) {
    const { user, creator } = this.props;
    const displayName = creator.penName || user.name || "Nhà sáng tạo Mintori";
    const initials = getInitials(displayName);
    const nextLvl = summary.nextLevel;
    const upgradeSub = nextLvl
      ? `Nâng cấp lên ${nextLvl.code} được nhận ${diamondIconSvg(14)} Lên đến ${formatNumberVi(nextLvl.rewardDiamonds)}`
      : `Bạn đã đạt cấp độ tối đa ${summary.currentLevel.code} · Mở khóa toàn bộ đặc quyền`;

    const statusHint = creator.status === "approved"
      ? "Đã duyệt · Sẵn sàng rút"
      : creator.status === "pending"
        ? "Đang chờ xét duyệt"
        : "Đăng ký để rút Kim Cương";

    return `
      <div class="crh-stack">
        <section class="crh-card crh-hero-card">
          <div class="crh-avatar-wrap">
            <div class="crh-avatar-circle">${escapeHtml(initials)}</div>
            <div class="crh-avatar-crest">${renderLevelCrestSvg(summary.currentLevel.code, summary.currentLevel.level, 30)}</div>
          </div>

          <h3 class="crh-creator-name font-display">${escapeHtml(displayName)}</h3>
          <div class="crh-rank-badge font-mono-num">
            ${iconSvg("barChart", 13)}
            <span>${escapeHtml(summary.rankLabel)}</span>
          </div>

          <button type="button" class="crh-level-banner" data-crh-go="achievements">
            <div class="crh-level-banner-text">
              <strong class="crh-level-title">Cấp độ Người tạo ${summary.currentLevel.code}</strong>
              <span class="crh-level-sub">${upgradeSub}</span>
            </div>
            <span class="crh-chevron">${iconSvg("chevronRight", 18)}</span>
          </button>

          <div class="crh-kpi-row-3">
            <div class="crh-kpi-item">
              <strong class="crh-kpi-val font-mono-num">${formatNumberVi(summary.followersCount)}</strong>
              <span class="crh-kpi-lbl">Người theo dõi</span>
            </div>
            <div class="crh-kpi-item">
              <strong class="crh-kpi-val font-mono-num">${formatNumberVi(summary.totalLikes)}</strong>
              <span class="crh-kpi-lbl">Thích</span>
            </div>
            <div class="crh-kpi-item">
              <strong class="crh-kpi-val font-mono-num">${formatNumberVi(summary.totalChats)}</strong>
              <span class="crh-kpi-lbl">Trò chuyện</span>
            </div>
          </div>
        </section>

        <section class="crh-card crh-income-banner">
          <div class="crh-income-banner-copy">
            <strong class="crh-card-title">Trung tâm thu nhập của nhà sáng tạo</strong>
            <span class="crh-card-sub">Theo dõi thu nhập kim cương hằng tháng · ${escapeHtml(statusHint)}</span>
          </div>
          <button type="button" class="btn btn-primary btn-sm crh-pill-action" data-crh-go="income">
            ${creator.status === "approved" ? "Xem" : "Thêm"}
          </button>
        </section>

        <section class="crh-card stack-3">
          <div class="crh-card-head">
            <div>
              <strong class="crh-card-title">Tổng quan</strong>
              <p class="crh-card-sub no-margin font-mono-num">${escapeHtml(activeWeek.shortLabel)}</p>
            </div>
            <button type="button" class="crh-link-btn" data-crh-go="weekly">
              <span>Thêm</span>
              ${iconSvg("chevronRight", 15)}
            </button>
          </div>
          <div class="crh-weekly-mini-grid">
            <div class="crh-mini-stat">
              <strong class="crh-mini-val font-mono-num">${weekly.wkFollowers > 0 ? `+${formatNumberVi(weekly.wkFollowers)}` : "0"}</strong>
              <span class="crh-mini-lbl">Người theo dõi</span>
            </div>
            <div class="crh-mini-stat">
              <strong class="crh-mini-val font-mono-num">${weekly.wkLikes > 0 ? `+${formatNumberVi(weekly.wkLikes)}` : "0"}</strong>
              <span class="crh-mini-lbl">Thích</span>
            </div>
            <div class="crh-mini-stat">
              <strong class="crh-mini-val font-mono-num">${weekly.wkChats > 0 ? `+${formatNumberVi(weekly.wkChats)}` : "0"}</strong>
              <span class="crh-mini-lbl">Trò chuyện</span>
            </div>
          </div>
        </section>

        <section class="crh-actions-grid" aria-label="Tác vụ nhanh Nhà Sáng Tạo">
          <button type="button" class="crh-action-tile" data-crh-go-create="1">
            <span class="crh-action-icon">${iconSvg("plus", 22)}</span>
            <strong class="crh-action-label">Tạo</strong>
          </button>
          <button type="button" class="crh-action-tile" data-crh-go="drafts">
            <span class="crh-action-icon">${iconSvg("folderOpen", 22)}</span>
            <strong class="crh-action-label">Bản nháp (${drafts.length})</strong>
          </button>
          <button type="button" class="crh-action-tile" data-crh-go="guidelines">
            <span class="crh-action-icon">${iconSvg("fileText", 22)}</span>
            <strong class="crh-action-label">Cộng đồng</strong>
          </button>
        </section>
      </div>
    `;
  }

  renderAchievementsView(summary) {
    const maxLevel = CREATOR_LEVELS.length - 1;
    const clampedInspected = Math.max(0, Math.min(maxLevel, Number(this.inspectedLevel) || 0));
    const inspected = CREATOR_LEVELS.find((l) => l.level === clampedInspected) || CREATOR_LEVELS[0];
    const nextLvl = summary.nextLevel;
    const isUnlocked = summary.currentLevel.level >= inspected.level;
    const windowStart = Math.max(0, Math.min(maxLevel - 4, clampedInspected - 2));
    const windowLevels = CREATOR_LEVELS.slice(windowStart, windowStart + 5);
    const milestoneJumps = [0, 5, 10, 15, 20, 25, 30];

    return `
      <div class="crh-stack">
        <section class="crh-card crh-current-lvl-card">
          <span class="crh-ribbon-tag">Cấp hiện tại</span>
          <div class="crh-current-lvl-row">
            ${renderLevelCrestSvg(summary.currentLevel.code, summary.currentLevel.level, 46)}
            <div class="min-w-0">
              <strong class="crh-current-lvl-title font-display">Cấp độ Người tạo ${summary.currentLevel.code}</strong>
              <p class="crh-card-sub no-margin">${escapeHtml(summary.currentLevel.title)}</p>
            </div>
          </div>
          <div class="crh-divider"></div>
          <div class="stack-2">
            <strong class="crh-section-label">${nextLvl ? `Hoàn thành các nhiệm vụ sau để lên ${nextLvl.code}` : "Đã hoàn thành tất cả mốc cấp bậc"}</strong>
            <div class="crh-task-block">
              <div class="row-between">
                <span class="crh-task-name">Số lượt trò chuyện từ người khác</span>
                <span class="crh-task-count font-mono-num">
                  <strong>${formatNumberVi(summary.totalChats)}</strong> / ${formatNumberVi(summary.chatTarget)}
                </span>
              </div>
              <div class="crh-progress-track"><span class="crh-progress-fill" style="width:${summary.chatsProgressPct}%"></span></div>
            </div>
            <div class="crh-task-block">
              <div class="row-between">
                <span class="crh-task-name">Số người trò chuyện</span>
                <span class="crh-task-count font-mono-num">
                  <strong>${formatNumberVi(summary.estimatedChatters)}</strong> / ${formatNumberVi(summary.chatterTarget)}
                </span>
              </div>
              <div class="crh-progress-track"><span class="crh-progress-fill" style="width:${summary.chattersProgressPct}%"></span></div>
            </div>
          </div>
        </section>

        <nav class="wv-pager crh-level-pager" aria-label="Chọn cấp độ xem trước">
          <button type="button" class="wv-pager-arrow" data-crh-lvl-step="-1" ${clampedInspected <= 0 ? "disabled" : ""} aria-label="Cấp trước">
            ${iconSvg("chevronLeft", 16)}
          </button>
          <div class="wv-pager-nums">
            ${windowLevels
              .map(
                (l) => `<button type="button" class="wv-pager-num crh-pager-num ${l.level === clampedInspected ? "is-active" : ""}" data-crh-lvl="${l.level}">${l.level}</button>`
              )
              .join("")}
          </div>
          <button type="button" class="wv-pager-arrow" data-crh-lvl-step="1" ${clampedInspected >= maxLevel ? "disabled" : ""} aria-label="Cấp sau">
            ${iconSvg("chevronRight", 16)}
          </button>
        </nav>

        <div class="crh-lvl-jumps" role="group" aria-label="Nhảy nhanh tới mốc cấp độ">
          ${milestoneJumps
            .map(
              (lv) => `<button type="button" class="crh-jump-btn ${clampedInspected === lv ? "is-active" : ""}" data-crh-lvl="${lv}">L${lv}</button>`
            )
            .join("")}
        </div>

        <section class="crh-card crh-tier-showcase">
          <div class="crh-laurel-row">
            ${renderLaurelSvg("left")}
            <div class="crh-crest-hero">
              ${renderLevelCrestSvg(inspected.code, inspected.level, 64)}
            </div>
            ${renderLaurelSvg("right")}
          </div>

          <div class="wv-perks-divider"><span>Phần thưởng</span></div>

          <div class="crh-reward-box">
            <div class="crh-reward-diamond">${diamondIconSvg(28)}</div>
            <strong class="crh-reward-amount font-mono-num">${inspected.rewardDiamonds > 0 ? `Lên đến ${formatNumberVi(inspected.rewardDiamonds)}` : "Mốc khởi đầu"}</strong>
            <span class="crh-card-sub">${escapeHtml(inspected.rewardNote)}</span>
          </div>

          <div class="center-row">
            <button type="button" class="btn btn-primary btn-sm crh-pill-action" data-crh-toggle-tier-detail="1">
              ${this.showTierCondition ? "Thu gọn" : "Chi tiết"}
            </button>
          </div>

          ${
            this.showTierCondition
              ? `<div class="crh-tier-detail-box">
                  <span>Trạng thái: <strong>${isUnlocked ? "Đã mở khóa" : "Chưa đạt mốc"}</strong></span>
                  <span>Điều kiện ${inspected.code}: ${inspected.chatsLabel} lượt trò chuyện &amp; ${inspected.chattersLabel} người tương tác</span>
                </div>`
              : ""
          }

          <div class="crh-divider"></div>

          <div class="stack-2">
            <strong class="crh-section-label">Quyền lợi cấp bậc ${inspected.code}</strong>
            <div class="stack-2">
              ${inspected.perks
                .map(
                  (p) => `<div class="crh-perk-card ${isUnlocked ? "is-unlocked" : ""}">
                    <span class="crh-perk-check">${iconSvg("check", 13)}</span>
                    <div class="min-w-0">
                      <strong class="crh-perk-title">${escapeHtml(p.title)}</strong>
                      <p class="crh-perk-desc no-margin">${escapeHtml(p.desc)}</p>
                    </div>
                  </div>`
                )
                .join("")}
            </div>
          </div>
        </section>
      </div>
    `;
  }

  renderIncomeView(summary) {
    const { creator, serverMode } = this.props;
    const statusLabel = creator.status === "approved"
      ? "Đã duyệt đối tác"
      : creator.status === "pending"
        ? "Đang chờ xét duyệt"
        : creator.status === "rejected"
          ? "Hồ sơ cần cập nhật"
          : "Chưa đăng ký đối tác";

    const registrationCardHtml = creator.status === "approved"
      ? `<section class="crh-card crh-income-verified-bar">
          <div class="min-w-0">
            <strong class="crh-card-title">${escapeHtml(creator.penName || "Nhà Sáng Tạo Mintori")}</strong>
            <p class="crh-card-sub no-margin">Chuyên môn: ${escapeHtml(creator.specialty || "Sáng tạo nhân vật")} · Chia sẻ ${summary.sharePercent}%</p>
          </div>
          <span class="crh-status-text is-approved">${iconSvg("checkCircle2", 16)} Đã duyệt</span>
        </section>`
      : `<section class="crh-card stack-3">
          <div class="row-between flex-wrap-gap-sm">
            <div>
              <strong class="crh-card-title">Đăng ký xét duyệt thu nhập</strong>
              <p class="crh-card-sub no-margin">Trạng thái: <strong class="text-primary-semibold">${escapeHtml(statusLabel)}</strong></p>
            </div>
            <span class="crh-meta-inline font-mono-num">Chia sẻ ${summary.sharePercent}%</span>
          </div>
          <form class="stack-3" data-crh-apply-form="1">
            <div class="crh-grid-2">
              <div>
                <label class="field-label-sm" for="crh-penname">Bút danh tác giả</label>
                <input id="crh-penname" class="input-field" value="${escapeAttr(this.penName)}" placeholder="Ví dụ: Bạch Nhiên" required />
              </div>
              <div>
                <label class="field-label-sm" for="crh-specialty">Thế mạnh sáng tạo</label>
                <input id="crh-specialty" class="input-field" value="${escapeAttr(this.specialty)}" placeholder="Cổ phong, Đời thường, HTML..." required />
              </div>
            </div>
            <div class="row-wrap">
              <button type="submit" class="btn btn-primary btn-sm">
                ${iconSvg("sparkles", 15)}
                <span>${creator.status === "pending" ? "Cập nhật hồ sơ" : "Gửi đăng ký Nhà Sáng Tạo"}</span>
              </button>
              ${
                creator.status === "pending" && !serverMode
                  ? `<button type="button" class="btn btn-mint btn-sm" data-crh-approve-demo="1">Duyệt nhanh (Chế độ thử)</button>`
                  : ""
              }
            </div>
          </form>
        </section>`;

    const breakdownHtml = summary.characterBreakdown.length === 0
      ? `<div class="crh-empty-inline">
          <div class="crh-empty-thumb">${iconSvg("user", 28)}</div>
          <p class="crh-card-sub no-margin">Chưa có nhân vật nào đóng góp doanh thu.</p>
          <button type="button" class="btn btn-outline btn-sm" data-crh-go-create="1">Tạo nhân vật ngay</button>
        </div>`
      : `<div class="stack-2">
          ${summary.characterBreakdown
            .map((char) => {
              const avatarSrc = sanitizeUrl(char.avatarUrl);
              return `<div class="crh-char-earn-row">
                <div class="crh-char-thumb-sm">
                  ${avatarSrc ? `<img src="${escapeAttr(avatarSrc)}" alt="${escapeAttr(char.name)}" referrerpolicy="no-referrer" />` : `<span>${escapeHtml(getInitials(char.name))}</span>`}
                </div>
                <div class="min-w-0 crh-flex-1">
                  <strong class="crh-char-row-name">${escapeHtml(char.name)}</strong>
                  <div class="crh-char-row-meta font-mono-num">
                    <span>${formatNumberVi(char.chatsCount)} trò chuyện</span>
                    <span aria-hidden="true">·</span>
                    <span>${formatNumberVi(char.giftsCount)} quà</span>
                    <span aria-hidden="true">·</span>
                    <span>${formatNumberVi(char.likes)} thích</span>
                  </div>
                </div>
                <strong class="crh-char-earn-val font-mono-num">+${formatNumberVi(char.earnedDiamonds)} ${diamondIconSvg(14)}</strong>
              </div>`;
            })
            .join("")}
        </div>`;

    return `
      <div class="crh-stack">
        <section class="crh-card stack-3">
          <div class="crh-card-head">
            <div class="row-gap-xs">
              <strong class="crh-card-title">Tiến độ phần thưởng</strong>
              <button type="button" class="crh-inline-help" data-crh-sub="income-rules" aria-label="Xem công thức">${iconSvg("helpCircle", 15)}</button>
            </div>
            <span class="crh-meta-inline font-mono-num">Tỷ lệ ${summary.sharePercent}%</span>
          </div>

          <div class="crh-income-cols">
            <div class="crh-income-col">
              <strong class="crh-income-num font-mono-num">${formatNumberVi(summary.grossDiamonds)} ${diamondIconSvg(18)}</strong>
              <span class="crh-card-sub">Tổng giá trị tương tác &amp; quà từ nhân vật</span>
            </div>
            <div class="crh-income-col">
              <strong class="crh-income-num is-highlight font-mono-num">${formatNumberVi(summary.claimableDiamonds)} ${diamondIconSvg(18)}</strong>
              <span class="crh-card-sub">Thu nhập khả dụng tháng này</span>
            </div>
          </div>

          <div class="crh-divider"></div>

          <div class="row-between flex-wrap-gap-sm">
            <span class="crh-card-sub">Tổng phần thưởng đã nhận về ví</span>
            <strong class="font-mono-num crh-claimed-val">${formatNumberVi(summary.claimedDiamonds)} ${diamondIconSvg(15)}</strong>
          </div>

          ${
            creator.status === "approved"
              ? `<button type="button" class="btn btn-primary btn-full" data-crh-claim="${summary.claimableDiamonds}" ${summary.claimableDiamonds <= 0 ? "disabled" : ""}>
                  ${summary.claimableDiamonds > 0 ? `Rút ${formatNumberVi(summary.claimableDiamonds)} Kim Cương về Ví Mintori` : "Chưa có phần thưởng mới để rút"}
                </button>`
              : ""
          }
        </section>

        ${registrationCardHtml}

        <section class="crh-card stack-3">
          <div class="row-gap-xs">
            <strong class="crh-card-title">Chi tiết nhân vật</strong>
            <button type="button" class="crh-inline-help" data-crh-sub="income-rules" aria-label="Chi tiết tính thưởng">${iconSvg("helpCircle", 15)}</button>
          </div>
          ${breakdownHtml}
        </section>
      </div>
    `;
  }

  renderWeeklyView(summary, weekly, activeWeek) {
    const { user, creator } = this.props;
    const displayName = creator.penName || user.name || "M";
    const radarSvg = renderRadarChartSvg(weekly.metrics, getInitials(displayName), summary.currentLevel.code);

    const top2 = weekly.top3[1] || null;
    const top1 = weekly.top3[0] || null;
    const top3 = weekly.top3[2] || null;

    const renderPodiumSlot = (char, rank) => {
      if (!char) {
        return `<div class="crh-podium-card is-empty ${rank === 1 ? "is-first" : ""}">
          <span class="crh-podium-tag">Top ${rank}</span>
          <div class="crh-podium-avatar is-placeholder">${iconSvg("user", 20)}</div>
          <span class="crh-card-sub">Chưa có</span>
        </div>`;
      }
      const avatarSrc = sanitizeUrl(char.avatarUrl);
      return `<button type="button" class="crh-podium-card ${rank === 1 ? "is-first" : ""}" data-crh-open-char="${escapeAttr(char.id)}">
        <span class="crh-podium-tag">Top ${rank}</span>
        <div class="crh-podium-avatar">
          ${avatarSrc ? `<img src="${escapeAttr(avatarSrc)}" alt="${escapeAttr(char.name)}" referrerpolicy="no-referrer" />` : `<span>${escapeHtml(getInitials(char.name))}</span>`}
        </div>
        <strong class="crh-podium-name">${escapeHtml(char.name)}</strong>
        <div class="crh-podium-stats font-mono-num">
          <span>${iconSvg("messageCircle", 11)} ${formatNumberVi(char.chatsCount)}</span>
          <span>${iconSvg("heart", 11)} ${formatNumberVi(char.likes)}</span>
          <span>${iconSvg("gift", 11)} ${formatNumberVi(char.giftsCount)}</span>
        </div>
      </button>`;
    };

    const trending = weekly.trendingChar;
    const trendingAvatar = trending ? sanitizeUrl(trending.avatarUrl) : "";

    return `
      <div class="crh-stack">
        <div class="crh-weekly-hero-title">
          <span class="crh-week-pill font-mono-num">✦ ${escapeHtml(activeWeek.shortLabel)} ✦</span>
          <h3 class="font-display no-margin">Báo cáo tuần</h3>
        </div>

        <section class="crh-card stack-3">
          <div class="crh-card-head">
            <div class="row-gap-xs">
              <strong class="crh-card-title">Tổng quan</strong>
              <button type="button" class="crh-inline-help" data-crh-sub="weekly-rules" aria-label="Giải thích báo cáo">${iconSvg("helpCircle", 15)}</button>
            </div>
            <div class="crh-radar-legend">
              <span><i class="crh-legend-dot is-user"></i> Dữ liệu của bạn</span>
              <span><i class="crh-legend-dot is-avg"></i> Trung bình</span>
            </div>
          </div>

          <div class="crh-radar-layout">
            <div class="crh-radar-wrap">${radarSvg}</div>
            <div class="crh-radar-metrics-grid">
              ${weekly.metrics
                .map(
                  (m) => `<div class="crh-radar-stat-box">
                    <div class="row-between">
                      <span class="crh-radar-stat-lbl">${escapeHtml(m.label)}</span>
                      <strong class="crh-radar-stat-val font-mono-num">+${formatNumberVi(m.value)}</strong>
                    </div>
                    <span class="crh-radar-stat-pct font-mono-num">Nhiều hơn ${m.percentile}% người dùng</span>
                  </div>`
                )
                .join("")}
            </div>
          </div>
        </section>

        <section class="crh-card stack-3">
          <div class="row-gap-xs">
            <strong class="crh-card-title">Top 3 Nhân vật của bạn</strong>
          </div>
          ${
            weekly.top3.length === 0
              ? `<div class="crh-empty-inline">
                  <p class="crh-card-sub no-margin">Hãy tạo nhân vật đầu tiên để xuất hiện trên bảng xếp hạng tuần!</p>
                  <button type="button" class="btn btn-primary btn-sm" data-crh-go-create="1">Tạo nhân vật</button>
                </div>`
              : `<div class="crh-podium-grid">
                  ${renderPodiumSlot(top2, 2)}
                  ${renderPodiumSlot(top1, 1)}
                  ${renderPodiumSlot(top3, 3)}
                </div>`
          }
        </section>

        <section class="crh-card stack-3">
          <strong class="crh-card-title">Nhân vật phổ biến</strong>
          ${
            trending
              ? `<button type="button" class="crh-trending-row" data-crh-open-char="${escapeAttr(trending.id)}">
                  <div class="crh-char-thumb-md">
                    ${trendingAvatar ? `<img src="${escapeAttr(trendingAvatar)}" alt="${escapeAttr(trending.name)}" referrerpolicy="no-referrer" />` : `<span>${escapeHtml(getInitials(trending.name))}</span>`}
                  </div>
                  <div class="min-w-0 crh-flex-1">
                    <strong class="crh-char-row-name">${escapeHtml(trending.name)}</strong>
                    <span class="crh-card-sub font-mono-num">Trò chuyện ${formatNumberVi(trending.chatsCount)}</span>
                  </div>
                  <span class="crh-top-pct font-mono-num">Top 3%</span>
                </button>`
              : `<p class="crh-card-sub no-margin">Chưa có dữ liệu nhân vật nổi bật tuần này.</p>`
          }
        </section>

        <p class="crh-brand-foot font-display">Mintori Creator Studio</p>
      </div>
    `;
  }

  renderDraftsView(drafts) {
    if (drafts.length === 0) {
      return `
        <div class="crh-empty-screen">
          <div class="crh-empty-folder">${iconSvg("folderOpen", 48)}</div>
          <strong class="crh-card-title">Không có bản nháp</strong>
          <p class="crh-card-sub no-margin">Khi bạn bấm biểu tượng Lưu nháp ở trang Tạo nhân vật, bản nháp sẽ được lưu tại đây (tối đa ${MAX_CREATOR_DRAFTS} bản).</p>
          <button type="button" class="btn btn-primary btn-sm" data-crh-go-create="1">
            ${iconSvg("plus", 15)}
            <span>Tạo nhân vật mới</span>
          </button>
        </div>
      `;
    }

    return `
      <div class="crh-stack">
        <div class="crh-drafts-grid">
          ${drafts
            .map((d) => {
              const avatarSrc = sanitizeUrl(d.avatarUrl);
              const name = String(d.name || "").trim() || "Nhân vật chưa đặt tên";
              const typeText = d.charType === "html" ? "Nhân vật HTML" : "Nhân vật thường";
              const desc = String(d.slogan || d.publicInfo || d.personality || "Chưa nhập mô tả").trim();
              return `<article class="crh-card crh-draft-card">
                <div class="crh-draft-top">
                  <div class="crh-char-thumb-md">
                    ${avatarSrc ? `<img src="${escapeAttr(avatarSrc)}" alt="${escapeAttr(name)}" referrerpolicy="no-referrer" />` : `<span>${escapeHtml(getInitials(name))}</span>`}
                  </div>
                  <div class="min-w-0 crh-flex-1">
                    <strong class="crh-char-row-name">${escapeHtml(name)}</strong>
                    <div class="crh-char-row-meta">
                      <span>${escapeHtml(typeText)}</span>
                      <span aria-hidden="true">·</span>
                      <span class="font-mono-num">${escapeHtml(d.updatedLabel || "Vừa lưu")}</span>
                    </div>
                  </div>
                </div>
                <p class="crh-draft-desc no-margin">${escapeHtml(desc)}</p>
                <div class="crh-draft-actions">
                  <button type="button" class="btn btn-primary btn-sm crh-flex-1" data-crh-edit-draft="${escapeAttr(d.draftId)}">
                    ${iconSvg("edit3", 14)}
                    <span>Tiếp tục sửa</span>
                  </button>
                  <button type="button" class="btn btn-danger-outline btn-sm" data-crh-del-draft="${escapeAttr(d.draftId)}" aria-label="Xóa bản nháp">
                    ${iconSvg("trash2", 14)}
                  </button>
                </div>
              </article>`;
            })
            .join("")}
        </div>
      </div>
    `;
  }

  renderGuidelinesView() {
    return `
      <article class="crh-card crh-guidelines stack-4">
        <p class="text-body-sm no-margin">
          Kính gửi các đối tác nhà sáng tạo Mintori,<br />
          Chúng tôi cam kết xây dựng một không gian sáng tạo tràn đầy trí tưởng tượng, tích cực và tôn trọng bản quyền, nơi mọi nhà sáng tạo có thể an toàn chia sẻ tác phẩm nguyên bản của mình.
        </p>

        <section class="stack-2">
          <h3 class="crh-guide-heading">I. Yêu cầu về nội dung nguyên bản</h3>
          <p class="text-body-sm no-margin">
            Nhà sáng tạo nên xây dựng nhân vật có bối cảnh, cốt truyện, tính cách và hình ảnh nguyên bản hoặc được cấp phép sử dụng hợp lệ. Hạn chế sao chép nguyên mẫu gây nhầm lẫn bản quyền hoặc sử dụng hình ảnh cá nhân người thật khi chưa có sự đồng ý.
          </p>
        </section>

        <section class="stack-2">
          <h3 class="crh-guide-heading">II. Bảo vệ quyền sở hữu trí tuệ</h3>
          <p class="text-body-sm no-margin">
            Mọi hành vi đạo văn, sao chép mã trang trí HTML của tác giả khác khi chưa được phép đều bị nghiêm cấm. Khi nhận được khiếu nại xác thực, Mintori sẽ tạm ẩn hoặc gỡ nội dung vi phạm theo chính sách cộng đồng.
          </p>
        </section>

        <section class="stack-2">
          <h3 class="crh-guide-heading">III. An toàn nội dung &amp; bảo vệ trẻ vị thành niên</h3>
          <p class="text-body-sm no-margin">
            Nội dung phản cảm, kích động bạo lực hoặc không phù hợp với lứa tuổi bị nghiêm cấm tuyệt đối. Mọi thiết lập nhân vật và lời chào mở đầu phải giữ sự lành mạnh, tôn trọng người trò chuyện.
          </p>
        </section>

        <section class="stack-2">
          <h3 class="crh-guide-heading">IV. Tôn trọng &amp; chống phân biệt đối xử</h3>
          <p class="text-body-sm no-margin">
            Không sử dụng ngôn từ thù hận, công kích cá nhân hay phân biệt vùng miền, văn hóa, dân tộc trong mô tả hoặc kịch bản của nhân vật.
          </p>
        </section>

        <div class="crh-divider"></div>

        <section class="stack-2">
          <h3 class="crh-guide-heading">Bạn có thể giúp như thế nào?</h3>
          <p class="text-body-sm no-margin">
            Nếu phát hiện nhân vật hoặc bài viết vi phạm nguyên tắc, hãy mở trang trò chuyện hoặc chi tiết nhân vật đó và nhấn nút <strong>Báo cáo</strong> để đội ngũ quản trị Mintori kiểm tra kịp thời.
          </p>
        </section>
      </article>
    `;
  }

  renderSubModal(summary, weekOptions) {
    if (!this.subModal) return "";

    if (this.subModal === "week-picker") {
      return `
        <div class="wv-sheet-backdrop" data-crh-close-sub="1">
          <div class="wv-sheet-card crh-picker-sheet" data-crh-stop="1">
            <div class="crh-picker-head">
              <button type="button" class="btn btn-ghost btn-sm" data-crh-close-sub="1">Hủy</button>
              <strong class="crh-card-title">Chọn tuần báo cáo</strong>
              <button type="button" class="wv-head-link" data-crh-confirm-week="1">Xác nhận</button>
            </div>
            <div class="stack-2">
              ${weekOptions
                .map(
                  (w) => `<button type="button" class="crh-week-option ${this.draftWeekIdx === w.index ? "is-selected" : ""}" data-crh-pick-week="${w.index}">
                    <strong class="font-mono-num">${escapeHtml(w.fullLabel)}</strong>
                    <span class="crh-card-sub">${escapeHtml(w.tag)}</span>
                  </button>`
                )
                .join("")}
            </div>
          </div>
        </div>
      `;
    }

    let title = "";
    let bodyHtml = "";
    if (this.subModal === "level-rules") {
      title = "Cấp độ Người tạo là gì?";
      bodyHtml = `
        <p class="text-body-sm no-margin">Cấp độ dựa trên tổng lượt trò chuyện và lượng người dùng tương tác thực tế với các nhân vật bạn đã tạo:</p>
        <div class="crh-rules-table">
          ${CREATOR_LEVELS.map(
            (l) => `<div class="crh-rule-row">
              <strong>${l.code}</strong>
              <span>Trò chuyện: ${l.chatsLabel} · Người chat: ${l.chattersLabel}</span>
            </div>`
          ).join("")}
        </div>
      `;
    } else if (this.subModal === "income-rules") {
      title = "Quy tắc thu nhập Nhà Sáng Tạo";
      bodyHtml = `
        <p class="text-body-sm no-margin">
          Thu nhập được tổng hợp từ quà tặng Kim Cương, mức độ tương tác trò chuyện và số nhân vật bạn đóng góp. Đối tác được duyệt nhận chia sẻ <strong>${summary.sharePercent}%</strong> giá trị quy đổi trực tiếp về Ví Mintori.
        </p>
      `;
    } else if (this.subModal === "weekly-rules") {
      title = "Cách đọc Báo cáo tuần";
      bodyHtml = `
        <p class="text-body-sm no-margin">
          Biểu đồ Radar so sánh 6 chỉ số hoạt động trong tuần của bạn với mức trung bình của cộng đồng sáng tạo Mintori, giúp bạn nhận ra thế mạnh (trò chuyện, lượt thích, lưu hay lượt xem).
        </p>
      `;
    }

    return `
      <div class="wv-sheet-backdrop crh-center-backdrop" data-crh-close-sub="1">
        <div class="crh-dialog-card stack-3" data-crh-stop="1">
          <h3 class="crh-dialog-title font-display">${escapeHtml(title)}</h3>
          ${bodyHtml}
          <button type="button" class="btn btn-primary btn-full" data-crh-close-sub="1">Đã hiểu</button>
        </div>
      </div>
    `;
  }

  bindEvents(container) {
    container.addEventListener("click", async (e) => {
      const target = e.target;

      const closeSubEl = target.closest("[data-crh-close-sub]");
      if (closeSubEl) {
        if (closeSubEl.classList.contains("wv-sheet-backdrop") && target.closest("[data-crh-stop]")) {
          return;
        }
        this.subModal = null;
        this.render(container, this.props);
        return;
      }

      const backBtn = target.closest("[data-crh-back]");
      if (backBtn) {
        if (this.view !== "home") {
          this.view = "home";
          this.subModal = null;
          this.render(container, this.props);
        } else {
          this.props.onClose();
        }
        return;
      }

      if (isModalDismissTarget(target) && !target.closest(".modal-card")) {
        this.props.onClose();
        return;
      }

      const goBtn = target.closest("[data-crh-go]");
      if (goBtn?.dataset.crhGo) {
        this.view = goBtn.dataset.crhGo;
        this.subModal = null;
        this.render(container, this.props);
        return;
      }

      if (target.closest("[data-crh-go-create]")) {
        this.props.onGoCreate?.();
        return;
      }

      const subBtn = target.closest("[data-crh-sub]");
      if (subBtn?.dataset.crhSub) {
        this.subModal = subBtn.dataset.crhSub;
        if (this.subModal === "week-picker") {
          this.draftWeekIdx = this.selectedWeekIdx;
        }
        this.render(container, this.props);
        return;
      }

      const lvlBtn = target.closest("[data-crh-lvl]");
      if (lvlBtn && lvlBtn.dataset.crhLvl !== undefined) {
        const parsed = Number(lvlBtn.dataset.crhLvl);
        if (Number.isFinite(parsed)) {
          this.inspectedLevel = Math.max(0, Math.min(CREATOR_LEVELS.length - 1, parsed));
          this.showTierCondition = false;
          this.render(container, this.props);
        }
        return;
      }

      const stepBtn = target.closest("[data-crh-lvl-step]");
      if (stepBtn?.dataset.crhLvlStep) {
        const delta = Number(stepBtn.dataset.crhLvlStep);
        this.inspectedLevel = Math.max(0, Math.min(CREATOR_LEVELS.length - 1, this.inspectedLevel + delta));
        this.showTierCondition = false;
        this.render(container, this.props);
        return;
      }

      if (target.closest("[data-crh-toggle-tier-detail]")) {
        this.showTierCondition = !this.showTierCondition;
        this.render(container, this.props);
        return;
      }

      const pickWeekBtn = target.closest("[data-crh-pick-week]");
      if (pickWeekBtn?.dataset.crhPickWeek !== undefined) {
        this.draftWeekIdx = Number(pickWeekBtn.dataset.crhPickWeek) || 0;
        this.render(container, this.props);
        return;
      }

      if (target.closest("[data-crh-confirm-week]")) {
        this.selectedWeekIdx = this.draftWeekIdx;
        this.subModal = null;
        this.render(container, this.props);
        return;
      }

      const editDraftBtn = target.closest("[data-crh-edit-draft]");
      if (editDraftBtn?.dataset.crhEditDraft) {
        const drafts = listCharacterDrafts();
        const found = drafts.find((d) => d.draftId === editDraftBtn.dataset.crhEditDraft);
        if (found) {
          this.props.onOpenDraftInCreate?.(found);
        }
        return;
      }

      const delDraftBtn = target.closest("[data-crh-del-draft]");
      if (delDraftBtn?.dataset.crhDelDraft) {
        deleteCharacterDraft(delDraftBtn.dataset.crhDelDraft);
        this.render(container, this.props);
        return;
      }

      const openCharBtn = target.closest("[data-crh-open-char]");
      if (openCharBtn?.dataset.crhOpenChar) {
        this.props.onOpenCharacterDetail?.(openCharBtn.dataset.crhOpenChar);
        return;
      }

      if (target.closest("[data-crh-approve-demo]")) {
        this.props.onApproveCreatorDemo?.();
        return;
      }

      const claimBtn = target.closest("[data-crh-claim]");
      if (claimBtn?.dataset.crhClaim) {
        const amt = Number(claimBtn.dataset.crhClaim);
        if (amt > 0) await this.props.onClaimCreatorEarnings?.(amt);
      }
    });

    container.addEventListener("input", (e) => {
      const el = e.target;
      if (el.id === "crh-penname") this.penName = el.value;
      else if (el.id === "crh-specialty") this.specialty = el.value;
    });

    container.addEventListener("submit", async (e) => {
      const form = e.target.closest("form[data-crh-apply-form]");
      if (!form) return;
      e.preventDefault();
      await this.props.onApplyCreator?.(this.penName.trim(), this.specialty.trim());
    });
  }
}

export {
  CreatorModalController
};
