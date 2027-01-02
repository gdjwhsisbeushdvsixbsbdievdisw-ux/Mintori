import { escapeAttr, escapeHtml, formatNumberVi, getInitials, sanitizeUrl } from "../app/dom";
import { goldCoinIconSvg, iconSvg } from "../app/icons";
import { COUPLE_LEVELS } from "../services/coupleConfig";
import { isModalDismissTarget, mountOrUpdateModalShell } from "./ModalShell";

function renderAvatarCircle(member, roleClass = "is-self") {
  const name = member?.name || "Mintori";
  const src = sanitizeUrl(member?.avatarUrl);
  if (src) {
    return `<div class="cp-avatar ${roleClass}"><img src="${escapeAttr(src)}" alt="${escapeAttr(name)}" referrerpolicy="no-referrer" /></div>`;
  }
  return `<div class="cp-avatar ${roleClass}"><span>${escapeHtml(getInitials(name))}</span></div>`;
}

class CoupleModalController {
  constructor() {
    this.container = null;
    this.props = null;
    this.wasOpen = false;
    this.activeArea = "overview"; // overview | tasks | achievements | history
    this.historyFilter = "all"; // all | task | milestone
    this.partnerName = "";
    this.partnerHandle = "";
    this.messageNote = "";
    this.confirmDisconnect = false;
    this.loadingKey = null; // e.g. 'invite' | 'accept:...' | 'decline:...' | 'cancel' | 'disconnect' | 'task:...' | 'refresh'
    this.feedback = null;
    this.bound = false;
  }

  render(container, props) {
    this.container = container;
    this.props = props;
    if (!props.open) {
      this.wasOpen = false;
      this.feedback = null;
      this.confirmDisconnect = false;
      this.loadingKey = null;
      container.innerHTML = "";
      return;
    }
    if (!this.bound) {
      this.bindEvents(container);
      this.bound = true;
    }
    if (!this.wasOpen) {
      this.wasOpen = true;
      this.activeArea = "overview";
      this.historyFilter = "all";
      this.confirmDisconnect = false;
      this.feedback = null;
    }

    const couple = props.couple || { status: "single" };
    const isPaired = couple.status === "paired";
    const feedbackHtml = this.feedback
      ? `<div class="alert ${this.feedback.ok ? "alert-success" : "alert-error"}" role="status">${escapeHtml(this.feedback.text)}</div>`
      : "";

    const contentHtml = isPaired
      ? this.renderPairedWorkspace(couple, props, feedbackHtml)
      : this.renderConnectWorkspace(couple, props, feedbackHtml);

    const rightActionHtml = isPaired || props.supabaseConfigured
      ? `<button type="button" class="icon-btn cp-head-btn" data-cp-refresh="1" ${this.loadingKey === "refresh" ? "disabled" : ""} aria-label="Làm mới dữ liệu Couple">
          ${iconSvg("refreshCw", 17)}
        </button>`
      : `<span class="modal-fs-spacer" aria-hidden="true"></span>`;

    const bodyHtml = `
      <div class="wv-shell cp-shell">
        <header class="wv-head cp-head">
          <button type="button" class="chat-icon-btn" data-cp-close="1" aria-label="Đóng Couple">
            ${iconSvg("chevronLeft", 20)}
          </button>
          <div class="cp-head-center">
            <h2 class="wv-head-title font-display">Couple Mintori</h2>
            <span class="cp-head-sub font-mono-num">Ví của bạn: ${formatNumberVi(props.wallet?.gold || 0)} Vàng</span>
          </div>
          <div class="wv-head-right">${rightActionHtml}</div>
        </header>

        ${isPaired ? this.renderAreaTabs() : ""}

        <div class="wv-scroll cp-scroll">
          <div class="cp-container">
            ${contentHtml}
          </div>
        </div>
      </div>
    `;

    mountOrUpdateModalShell(container, {
      title: "",
      hideHeader: true,
      fullscreen: true,
      bodyHtml
    });
  }

  renderAreaTabs() {
    const tabs = [
      { id: "overview", label: "Tổng quan", icon: "heart" },
      { id: "tasks", label: "Nhiệm vụ", icon: "checkCircle2" },
      { id: "achievements", label: "Thành tựu", icon: "trophy" },
      { id: "history", label: "Lịch sử", icon: "history" }
    ];
    return `
      <nav class="cp-tabs-bar" aria-label="Khu vực Couple">
        <div class="cp-tabs-inner">
          ${tabs
            .map(
              (t) => `<button type="button" class="cp-tab-btn ${this.activeArea === t.id ? "is-active" : ""}" data-cp-area="${t.id}">
                ${iconSvg(t.icon, 16, this.activeArea === t.id && t.icon === "heart")}
                <span>${t.label}</span>
              </button>`
            )
            .join("")}
        </div>
      </nav>
    `;
  }

  renderConnectWorkspace(couple, props, feedbackHtml) {
    const userHandle = props.user?.handle || "@mintori_user";
    const incomingInvites = Array.isArray(couple.incomingInvites) && couple.incomingInvites.length > 0
      ? couple.incomingInvites
      : couple.status === "incoming_pending" && couple.partnerName
        ? [{
            id: "legacy_incoming",
            senderName: couple.partnerName,
            senderHandle: couple.partnerHandle,
            createdAt: "Gần đây"
          }]
        : [];
    const outgoingInvite = couple.outgoingInvite || (couple.status === "outgoing_pending" && couple.partnerName
      ? { id: "legacy_outgoing", recipientName: couple.partnerName, recipientHandle: couple.partnerHandle, createdAt: "Đang chờ" }
      : null);

    const incomingHtml = incomingInvites.length > 0
      ? `<section class="cp-card cp-pink-surface stack-3">
          <div class="cp-card-head">
            <h3 class="cp-card-title font-display">Lời mời kết nối đến</h3>
            <span class="cp-meta-quiet font-mono-num">${incomingInvites.length} lời mời</span>
          </div>
          <div class="stack-2">
            ${incomingInvites
              .map((inv) => {
                const accepting = this.loadingKey === `accept:${inv.id}`;
                const declining = this.loadingKey === `decline:${inv.id}`;
                return `
                  <article class="cp-invite-row">
                    <div class="cp-invite-info">
                      <div class="cp-avatar is-partner"><span>${escapeHtml(getInitials(inv.senderName))}</span></div>
                      <div class="min-w-0">
                        <strong class="cp-row-title">${escapeHtml(inv.senderName)}</strong>
                        <p class="cp-meta-quiet no-margin">${escapeHtml(inv.senderHandle)} · ${escapeHtml(inv.createdAt || "Mới gửi")}</p>
                      </div>
                    </div>
                    <div class="cp-invite-actions">
                      <button type="button" class="btn btn-mint btn-sm" data-cp-accept="${escapeAttr(inv.id)}" ${accepting || declining ? "disabled" : ""}>
                        ${accepting ? "Đang xử lý..." : "Chấp nhận"}
                      </button>
                      <button type="button" class="btn btn-outline btn-sm" data-cp-decline="${escapeAttr(inv.id)}" ${accepting || declining ? "disabled" : ""}>
                        ${declining ? "Đang từ chối..." : "Từ chối"}
                      </button>
                    </div>
                  </article>
                `;
              })
              .join("")}
          </div>
        </section>`
      : "";

    const outgoingHtml = outgoingInvite
      ? `<section class="cp-card cp-pink-surface stack-3">
          <div class="cp-card-head">
            <h3 class="cp-card-title font-display">Đang chờ xác nhận từ đối phương</h3>
            <span class="cp-meta-quiet">${escapeHtml(outgoingInvite.createdAt || "Đang chờ")}</span>
          </div>
          <div class="cp-invite-row">
            <div class="cp-invite-info">
              <div class="cp-avatar is-partner"><span>${escapeHtml(getInitials(outgoingInvite.recipientName))}</span></div>
              <div class="min-w-0">
                <strong class="cp-row-title">${escapeHtml(outgoingInvite.recipientName)}</strong>
                <p class="cp-meta-quiet no-margin">${escapeHtml(outgoingInvite.recipientHandle)} · Chỉ kết nối khi cả hai đồng ý</p>
              </div>
            </div>
            <button type="button" class="btn btn-danger-outline btn-sm" data-cp-cancel-invite="${escapeAttr(outgoingInvite.id)}" ${this.loadingKey === "cancel" ? "disabled" : ""}>
              ${this.loadingKey === "cancel" ? "Đang hủy..." : "Hủy lời mời"}
            </button>
          </div>
        </section>`
      : "";

    const inviteFormHtml = !outgoingInvite
      ? `<section class="cp-card stack-3">
          <div class="cp-card-head">
            <div>
              <h3 class="cp-card-title font-display">Gửi lời mời kết nối Couple</h3>
              <p class="cp-meta-quiet no-margin">Mỗi tài khoản kết nối một Couple tại một thời điểm.</p>
            </div>
          </div>
          <form class="stack-3" data-cp-invite-form="1">
            <div class="cp-form-grid">
              <div>
                <label class="field-label-sm" for="cp-name">Tên người muốn kết nối</label>
                <input id="cp-name" class="input-field" maxlength="60" placeholder="VD: Minh Anh" value="${escapeAttr(this.partnerName)}" required />
              </div>
              <div>
                <label class="field-label-sm" for="cp-handle">Handle của người đó</label>
                <input id="cp-handle" class="input-field" maxlength="60" placeholder="VD: @minhanh.art" value="${escapeAttr(this.partnerHandle)}" required />
              </div>
            </div>
            <div class="cp-form-foot">
              <span class="cp-meta-quiet">Handle của bạn: <strong class="cp-strong-text">${escapeHtml(userHandle)}</strong></span>
              <button type="submit" class="btn cp-btn-pink" ${this.loadingKey === "invite" ? "disabled" : ""}>
                ${iconSvg("heart", 16, true)}
                <span>${this.loadingKey === "invite" ? "Đang gửi lời mời..." : "Gửi lời mời kết nối"}</span>
              </button>
            </div>
          </form>
        </section>`
      : "";

    return `
      <div class="cp-stack">
        <section class="cp-card cp-connect-hero">
          <div class="cp-connect-emblem">${iconSvg("heart", 28, true)}</div>
          <div class="stack-1">
            <h3 class="cp-hero-title font-display">Không gian gắn kết dành riêng cho hai bạn</h3>
            <p class="cp-hero-sub no-margin">
              Tích lũy điểm thân mật (XP), hoàn thành nhiệm vụ mỗi ngày, mở khóa 7 cấp độ Couple và lưu giữ kỷ niệm chung.
            </p>
          </div>
        </section>

        ${feedbackHtml}

        <div class="cp-connect-grid">
          <div class="cp-stack">
            ${incomingHtml}
            ${outgoingHtml}
            ${inviteFormHtml}
          </div>

          <aside class="cp-card stack-3">
            <h3 class="cp-card-title font-display">7 cấp độ gắn kết Couple</h3>
            <div class="cp-levels-list">
              ${COUPLE_LEVELS.map(
                (lvl) => `<div class="cp-level-preview-row">
                  <span class="cp-level-num font-mono-num">Cấp ${lvl.level}</span>
                  <strong class="cp-level-name">${escapeHtml(lvl.name)}</strong>
                  <span class="cp-meta-quiet font-mono-num">${formatNumberVi(lvl.minXp)} XP</span>
                </div>`
              ).join("")}
            </div>
          </aside>
        </div>
      </div>
    `;
  }

  renderPairedWorkspace(couple, props, feedbackHtml) {
    switch (this.activeArea) {
      case "tasks":
        return this.renderTasksArea(couple, feedbackHtml);
      case "achievements":
        return this.renderAchievementsArea(couple, feedbackHtml);
      case "history":
        return this.renderHistoryArea(couple, feedbackHtml);
      default:
        return this.renderOverviewArea(couple, props, feedbackHtml);
    }
  }

  renderOverviewArea(couple, props, feedbackHtml) {
    const selfMember = couple.selfMember || {
      name: props.user?.name || "Bạn",
      handle: props.user?.handle || "@mintori"
    };
    const partnerMember = couple.partnerMember || {
      name: couple.partnerName || "Bạn đồng hành",
      handle: couple.partnerHandle || "@couple"
    };

    const tasks = Array.isArray(couple.tasks) ? couple.tasks : [];
    const doneTodayCount = tasks.filter((t) => t.completedByMeToday).length;
    const unlockedCount = (couple.achievements || []).filter((a) => a.unlocked).length;
    const nextLevel = couple.nextLevel;
    const progressText = nextLevel
      ? `Còn ${formatNumberVi(couple.xpToNext || 0)} XP lên Cấp ${nextLevel.level} (${nextLevel.name})`
      : "Đã đạt cấp độ cao nhất: Cấp 7 — Vĩnh kết";

    return `
      <div class="cp-stack">
        ${feedbackHtml}

        <section class="cp-card cp-pair-hero">
          <div class="cp-pair-members">
            <div class="cp-member-box">
              ${renderAvatarCircle(selfMember, "is-self")}
              <strong class="cp-member-name">${escapeHtml(selfMember.name)}</strong>
              <span class="cp-meta-quiet">${escapeHtml(selfMember.handle)}</span>
            </div>

            <div class="cp-heart-bridge" aria-hidden="true">
              <span class="cp-bridge-line"></span>
              <span class="cp-bridge-heart">${iconSvg("heart", 22, true)}</span>
              <span class="cp-bridge-line"></span>
            </div>

            <div class="cp-member-box">
              ${renderAvatarCircle(partnerMember, "is-partner")}
              <strong class="cp-member-name">${escapeHtml(partnerMember.name)}</strong>
              <span class="cp-meta-quiet">${escapeHtml(partnerMember.handle)}</span>
            </div>
          </div>

          <div class="cp-pair-meta-line">
            <span>Ngày kết nối: <strong class="cp-strong-text font-mono-num">${escapeHtml(couple.pairedAt || "Hôm nay")}</strong></span>
            <span aria-hidden="true">·</span>
            <span>Cấp độ hiện tại: <strong class="cp-pink-text">Cấp ${couple.level || 1} · ${escapeHtml(couple.levelName || "Khởi đầu")}</strong></span>
          </div>

          <div class="cp-kpi-strip">
            <div class="cp-kpi-item">
              <span class="cp-meta-quiet">Điểm thân mật chung</span>
              <strong class="cp-kpi-val font-mono-num">${formatNumberVi(couple.xp ?? couple.intimacyPoints ?? 0)} XP</strong>
            </div>
            <div class="cp-kpi-item">
              <span class="cp-meta-quiet">Chuỗi ngày tương tác</span>
              <strong class="cp-kpi-val is-mint font-mono-num">${formatNumberVi(couple.streakDays || 1)} ngày</strong>
            </div>
            <div class="cp-kpi-item">
              <span class="cp-meta-quiet">Nhiệm vụ hôm nay</span>
              <strong class="cp-kpi-val font-mono-num">${doneTodayCount}/${tasks.length || 4}</strong>
            </div>
          </div>

          <div class="cp-progress-block">
            <div class="row-between">
              <span class="cp-progress-label">Tiến trình lên cấp</span>
              <span class="cp-meta-quiet font-mono-num">${couple.progressPct ?? 0}%</span>
            </div>
            <div class="cp-progress-track">
              <span class="cp-progress-fill" style="width:${couple.progressPct ?? 0}%"></span>
            </div>
            <p class="cp-meta-quiet no-margin">${escapeHtml(progressText)}</p>
          </div>
        </section>

        <div class="cp-overview-grid">
          <section class="cp-card stack-3">
            <div class="cp-card-head">
              <h3 class="cp-card-title font-display">Lộ trình 7 cấp độ Couple</h3>
              <span class="cp-meta-quiet font-mono-num">Cấp ${couple.level || 1}/7</span>
            </div>
            <div class="cp-levels-list">
              ${COUPLE_LEVELS.map((lvl) => {
                const isReached = (couple.level || 1) >= lvl.level;
                const isCurrent = (couple.level || 1) === lvl.level;
                return `
                  <div class="cp-level-preview-row ${isCurrent ? "is-current" : isReached ? "is-reached" : ""}">
                    <span class="cp-level-num font-mono-num">Cấp ${lvl.level}</span>
                    <strong class="cp-level-name">${escapeHtml(lvl.name)}</strong>
                    <span class="cp-meta-quiet font-mono-num">${formatNumberVi(lvl.minXp)} XP</span>
                  </div>
                `;
              }).join("")}
            </div>
          </section>

          <section class="cp-card stack-3">
            <h3 class="cp-card-title font-display">Lối tắt &amp; Quản lý kết nối</h3>
            <div class="stack-2">
              <button type="button" class="cp-quick-row" data-cp-area="tasks">
                <div class="min-w-0">
                  <strong class="cp-row-title">Nhiệm vụ hằng ngày</strong>
                  <p class="cp-meta-quiet no-margin">Còn ${Math.max(0, (tasks.length || 4) - doneTodayCount)} nhiệm vụ để nhận XP và Vàng</p>
                </div>
                <span class="cp-chevron">${iconSvg("chevronRight", 18)}</span>
              </button>

              <button type="button" class="cp-quick-row" data-cp-area="achievements">
                <div class="min-w-0">
                  <strong class="cp-row-title">Cột mốc thành tựu</strong>
                  <p class="cp-meta-quiet no-margin">Đã mở khóa ${unlockedCount}/${(couple.achievements || []).length || 10} danh hiệu Couple</p>
                </div>
                <span class="cp-chevron">${iconSvg("chevronRight", 18)}</span>
              </button>

              <button type="button" class="cp-quick-row" data-cp-area="history">
                <div class="min-w-0">
                  <strong class="cp-row-title">Lịch sử hoạt động</strong>
                  <p class="cp-meta-quiet no-margin">Theo dõi XP, Vàng và các lần thăng cấp</p>
                </div>
                <span class="cp-chevron">${iconSvg("chevronRight", 18)}</span>
              </button>
            </div>

            <div class="cp-divider"></div>

            ${
              this.confirmDisconnect
                ? `<div class="cp-confirm-box stack-2">
                    <p class="cp-confirm-text no-margin">
                      Ngắt kết nối sẽ kết thúc Couple hiện tại giữa bạn và <strong>${escapeHtml(partnerMember.name)}</strong>. Bạn có chắc muốn tiếp tục?
                    </p>
                    <div class="cp-invite-actions">
                      <button type="button" class="btn btn-danger-outline btn-sm" data-cp-disconnect-confirm="1" ${this.loadingKey === "disconnect" ? "disabled" : ""}>
                        ${this.loadingKey === "disconnect" ? "Đang ngắt kết nối..." : "Xác nhận ngắt kết nối"}
                      </button>
                      <button type="button" class="btn btn-outline btn-sm" data-cp-disconnect-cancel="1" ${this.loadingKey === "disconnect" ? "disabled" : ""}>
                        Giữ lại
                      </button>
                    </div>
                  </div>`
                : `<button type="button" class="btn btn-danger-outline btn-sm" data-cp-disconnect-ask="1">
                    Ngắt kết nối Couple
                  </button>`
            }
          </section>
        </div>
      </div>
    `;
  }

  renderTasksArea(couple, feedbackHtml) {
    const tasks = Array.isArray(couple.tasks) ? couple.tasks : [];
    const doneCount = tasks.filter((t) => t.completedByMeToday).length;

    return `
      <div class="cp-stack">
        ${feedbackHtml}

        <section class="cp-card cp-pink-surface cp-summary-strip">
          <div>
            <h3 class="cp-card-title font-display">Nhiệm vụ hằng ngày</h3>
            <p class="cp-meta-quiet no-margin">Hoàn thành mỗi ngày để nhận XP chung cho Couple và Vàng về ví của bạn.</p>
          </div>
          <strong class="cp-pink-text font-mono-num">${doneCount}/${tasks.length} hoàn thành</strong>
        </section>

        <div class="cp-tasks-grid">
          ${tasks
            .map((t) => {
              const isLoading = this.loadingKey === `task:${t.id}`;
              const disabled = t.completedByMeToday || Boolean(this.loadingKey);
              return `
                <article class="cp-card cp-task-card ${t.completedByMeToday ? "is-done" : ""}">
                  <div class="cp-card-head">
                    <div class="min-w-0">
                      <strong class="cp-row-title">${escapeHtml(t.title)}</strong>
                      <p class="cp-task-desc no-margin">${escapeHtml(t.description)}</p>
                    </div>
                    <span class="cp-reward-line font-mono-num">
                      +${formatNumberVi(t.rewardXp)} XP · +${formatNumberVi(t.rewardGold)} ${goldCoinIconSvg(13)}
                    </span>
                  </div>

                  ${
                    t.dailyPrompt
                      ? `<div class="cp-prompt-box">
                          <span class="cp-meta-quiet">Chủ đề hôm nay:</span>
                          <p class="cp-prompt-text no-margin">${escapeHtml(t.dailyPrompt)}</p>
                        </div>`
                      : ""
                  }

                  ${
                    t.requiresNote && !t.completedByMeToday
                      ? `<input
                          id="cp-task-note"
                          class="input-field"
                          maxlength="240"
                          placeholder="${escapeAttr(t.notePlaceholder || "Nhập lời nhắn cho nửa kia...")}"
                          value="${escapeAttr(this.messageNote)}"
                        />`
                      : ""
                  }

                  <div class="cp-task-foot">
                    <span class="cp-meta-quiet">
                      ${
                        t.completedByPartnerToday
                          ? `${escapeHtml(couple.partnerName || "Đối phương")} đã hoàn thành hôm nay`
                          : `${escapeHtml(couple.partnerName || "Đối phương")} chưa hoàn thành hôm nay`
                      }
                    </span>
                    <button
                      type="button"
                      class="btn ${t.completedByMeToday ? "btn-outline" : "cp-btn-pink"} btn-sm"
                      data-cp-task="${escapeAttr(t.id)}"
                      ${disabled ? "disabled" : ""}
                    >
                      ${t.completedByMeToday ? iconSvg("check", 14) : ""}
                      <span>${isLoading ? "Đang ghi nhận..." : t.completedByMeToday ? t.doneLabel : t.actionLabel}</span>
                    </button>
                  </div>
                </article>
              `;
            })
            .join("")}
        </div>
      </div>
    `;
  }

  renderAchievementsArea(couple, feedbackHtml) {
    const achievements = Array.isArray(couple.achievements) ? couple.achievements : [];
    const unlocked = achievements.filter((a) => a.unlocked);
    const upcoming = achievements.filter((a) => !a.unlocked);

    return `
      <div class="cp-stack">
        ${feedbackHtml}

        <section class="cp-card cp-pink-surface cp-summary-strip">
          <div>
            <h3 class="cp-card-title font-display">Thành tựu &amp; Danh hiệu Couple</h3>
            <p class="cp-meta-quiet no-margin">Mở khóa cột mốc để nhận danh hiệu kỷ niệm riêng cho hai bạn.</p>
          </div>
          <strong class="cp-pink-text font-mono-num">${unlocked.length}/${achievements.length} đã mở khóa</strong>
        </section>

        ${
          unlocked.length > 0
            ? `<section class="stack-2">
                <h4 class="cp-section-heading">Thành tựu đã mở khóa</h4>
                <div class="cp-ach-grid">
                  ${unlocked
                    .map(
                      (a) => `<article class="cp-card cp-ach-card is-unlocked">
                        <div class="cp-ach-icon">${iconSvg("trophy", 20)}</div>
                        <div class="min-w-0 cp-flex-1 stack-1">
                          <div class="cp-card-head">
                            <strong class="cp-row-title">${escapeHtml(a.title)}</strong>
                            <span class="cp-meta-quiet font-mono-num">${escapeHtml(a.unlockedAt || "Đã đạt")}</span>
                          </div>
                          <span class="cp-pink-text cp-badge-line">Danh hiệu: ${escapeHtml(a.badgeTitle)}</span>
                          <p class="cp-meta-quiet no-margin">${escapeHtml(a.description)}</p>
                        </div>
                      </article>`
                    )
                    .join("")}
                </div>
              </section>`
            : ""
        }

        ${
          upcoming.length > 0
            ? `<section class="stack-2">
                <h4 class="cp-section-heading">Thành tựu tiếp theo</h4>
                <div class="cp-ach-grid">
                  ${upcoming
                    .map(
                      (a) => `<article class="cp-card cp-ach-card">
                        <div class="cp-ach-icon is-locked">${iconSvg("sparkles", 18)}</div>
                        <div class="min-w-0 cp-flex-1 stack-1">
                          <div class="cp-card-head">
                            <strong class="cp-row-title">${escapeHtml(a.title)}</strong>
                            <span class="cp-meta-quiet font-mono-num">${formatNumberVi(a.current)} / ${formatNumberVi(a.target)}</span>
                          </div>
                          <span class="cp-meta-quiet">Danh hiệu thưởng: ${escapeHtml(a.badgeTitle)}</span>
                          <p class="cp-meta-quiet no-margin">${escapeHtml(a.description)}</p>
                          <div class="cp-progress-track is-thin">
                            <span class="cp-progress-fill" style="width:${a.progressPct}%"></span>
                          </div>
                        </div>
                      </article>`
                    )
                    .join("")}
                </div>
              </section>`
            : ""
        }
      </div>
    `;
  }

  renderHistoryArea(couple, feedbackHtml) {
    const rawHistory = Array.isArray(couple.history) ? couple.history : [];
    const filtered = rawHistory.filter((item) => {
      if (this.historyFilter === "task") return item.eventType === "task_completed";
      if (this.historyFilter === "milestone") {
        return item.eventType === "connected" || item.eventType === "level_up" || item.eventType === "achievement_unlocked" || item.eventType === "disconnected";
      }
      return true;
    });

    const eventIcon = (type) => {
      if (type === "connected") return iconSvg("heart", 16, true);
      if (type === "level_up") return iconSvg("sparkles", 16);
      if (type === "achievement_unlocked") return iconSvg("trophy", 16);
      if (type === "disconnected") return iconSvg("xCircle", 16);
      return iconSvg("checkCircle2", 16);
    };

    return `
      <div class="cp-stack">
        ${feedbackHtml}

        <section class="cp-card stack-3">
          <div class="cp-card-head cp-wrap-head">
            <div>
              <h3 class="cp-card-title font-display">Lịch sử hoạt động Couple</h3>
              <p class="cp-meta-quiet no-margin">Ghi nhận kết nối, nhiệm vụ, XP, Vàng, thăng cấp và thành tựu.</p>
            </div>
            <div class="cp-filter-bar" role="tablist" aria-label="Lọc lịch sử">
              <button type="button" class="cp-filter-btn ${this.historyFilter === "all" ? "is-active" : ""}" data-cp-hist-filter="all">Tất cả</button>
              <button type="button" class="cp-filter-btn ${this.historyFilter === "task" ? "is-active" : ""}" data-cp-hist-filter="task">Nhiệm vụ</button>
              <button type="button" class="cp-filter-btn ${this.historyFilter === "milestone" ? "is-active" : ""}" data-cp-hist-filter="milestone">Cột mốc</button>
            </div>
          </div>

          ${
            filtered.length === 0
              ? `<p class="cp-meta-quiet no-margin">Chưa có hoạt động nào trong mục này.</p>`
              : `<div class="cp-history-list">
                  ${filtered
                    .map((item) => {
                      const rewards = [];
                      if (item.xpDelta > 0) rewards.push(`+${formatNumberVi(item.xpDelta)} XP`);
                      if (item.goldDelta > 0) rewards.push(`+${formatNumberVi(item.goldDelta)} Vàng`);
                      return `
                        <article class="cp-history-row">
                          <div class="cp-history-icon is-${escapeAttr(item.eventType)}">${eventIcon(item.eventType)}</div>
                          <div class="min-w-0 cp-flex-1">
                            <div class="cp-card-head">
                              <strong class="cp-row-title">${escapeHtml(item.title)}</strong>
                              <span class="cp-meta-quiet font-mono-num">${escapeHtml(item.createdAt || "")}</span>
                            </div>
                            ${item.description ? `<p class="cp-meta-quiet no-margin">${escapeHtml(item.description)}</p>` : ""}
                            ${rewards.length > 0 ? `<span class="cp-pink-text cp-reward-inline font-mono-num">${escapeHtml(rewards.join(" · "))}</span>` : ""}
                          </div>
                        </article>
                      `;
                    })
                    .join("")}
                </div>`
          }
        </section>
      </div>
    `;
  }

  bindEvents(container) {
    container.addEventListener("click", async (e) => {
      const target = e.target;

      if (target.closest("[data-cp-close]") || (isModalDismissTarget(target) && !target.closest(".modal-card"))) {
        this.props.onClose();
        return;
      }

      const areaBtn = target.closest("[data-cp-area]");
      if (areaBtn?.dataset.cpArea) {
        this.activeArea = areaBtn.dataset.cpArea;
        this.confirmDisconnect = false;
        this.render(container, this.props);
        return;
      }

      const histBtn = target.closest("[data-cp-hist-filter]");
      if (histBtn?.dataset.cpHistFilter) {
        this.historyFilter = histBtn.dataset.cpHistFilter;
        this.render(container, this.props);
        return;
      }

      if (target.closest("[data-cp-refresh]")) {
        this.loadingKey = "refresh";
        this.render(container, this.props);
        const res = await this.props.onRefreshCouple?.();
        this.loadingKey = null;
        if (!this.props?.open) return;
        if (res && !res.ok && res.error) {
          this.feedback = { ok: false, text: res.error };
        }
        this.render(container, this.props);
        return;
      }

      const acceptBtn = target.closest("[data-cp-accept]");
      if (acceptBtn?.dataset.cpAccept) {
        const inviteId = acceptBtn.dataset.cpAccept;
        this.loadingKey = `accept:${inviteId}`;
        this.feedback = null;
        this.render(container, this.props);
        const res = await this.props.onAcceptInvite(inviteId === "legacy_incoming" ? undefined : inviteId);
        this.loadingKey = null;
        if (!this.props?.open) return;
        this.feedback = res?.ok
          ? { ok: true, text: "Chúc mừng! Hai bạn đã chính thức kết nối Couple." }
          : { ok: false, text: res?.error || "Không thể chấp nhận lời mời." };
        this.render(container, this.props);
        return;
      }

      const declineBtn = target.closest("[data-cp-decline]");
      if (declineBtn?.dataset.cpDecline) {
        const inviteId = declineBtn.dataset.cpDecline;
        this.loadingKey = `decline:${inviteId}`;
        this.feedback = null;
        this.render(container, this.props);
        const res = await this.props.onDeclineInvite(inviteId === "legacy_incoming" ? undefined : inviteId);
        this.loadingKey = null;
        if (!this.props?.open) return;
        this.feedback = res?.ok
          ? { ok: true, text: "Đã từ chối lời mời kết nối." }
          : { ok: false, text: res?.error || "Không thể từ chối lời mời." };
        this.render(container, this.props);
        return;
      }

      const cancelBtn = target.closest("[data-cp-cancel-invite]");
      if (cancelBtn?.dataset.cpCancelInvite) {
        const inviteId = cancelBtn.dataset.cpCancelInvite;
        this.loadingKey = "cancel";
        this.feedback = null;
        this.render(container, this.props);
        const res = await this.props.onCancelInvite(inviteId === "legacy_outgoing" ? undefined : inviteId);
        this.loadingKey = null;
        if (!this.props?.open) return;
        this.feedback = res?.ok
          ? { ok: true, text: "Đã hủy lời mời kết nối Couple." }
          : { ok: false, text: res?.error || "Không thể hủy lời mời." };
        this.render(container, this.props);
        return;
      }

      if (target.closest("[data-cp-disconnect-ask]")) {
        this.confirmDisconnect = true;
        this.render(container, this.props);
        return;
      }

      if (target.closest("[data-cp-disconnect-cancel]")) {
        this.confirmDisconnect = false;
        this.render(container, this.props);
        return;
      }

      if (target.closest("[data-cp-disconnect-confirm]")) {
        this.loadingKey = "disconnect";
        this.feedback = null;
        this.render(container, this.props);
        const res = await this.props.onDisconnectCouple();
        this.loadingKey = null;
        this.confirmDisconnect = false;
        if (!this.props?.open) return;
        this.feedback = res?.ok
          ? { ok: true, text: "Đã ngắt kết nối Couple." }
          : { ok: false, text: res?.error || "Không thể ngắt kết nối Couple." };
        this.render(container, this.props);
        return;
      }

      const taskBtn = target.closest("[data-cp-task]");
      if (taskBtn?.dataset.cpTask) {
        const taskId = taskBtn.dataset.cpTask;
        const note = taskId === "daily_message" ? this.messageNote.trim() : "";
        if (taskId === "daily_message" && !note) {
          this.feedback = { ok: false, text: "Vui lòng nhập lời nhắn gửi người ấy trước khi hoàn thành." };
          this.render(container, this.props);
          return;
        }
        this.loadingKey = `task:${taskId}`;
        this.feedback = null;
        this.render(container, this.props);
        const res = await this.props.onCompleteCoupleTask(taskId, note);
        this.loadingKey = null;
        if (!this.props?.open) return;
        if (res?.ok) {
          if (taskId === "daily_message") this.messageNote = "";
          const rw = res.reward;
          const lvlMsg = rw?.leveledUp ? ` · Thăng cấp ${rw.newLevel?.level} (${rw.newLevel?.name})!` : "";
          this.feedback = {
            ok: true,
            text: `Hoàn thành "${rw?.title || "Nhiệm vụ"}" (+${rw?.xp || 0} XP, +${rw?.gold || 0} Vàng)${lvlMsg}`
          };
        } else {
          this.feedback = { ok: false, text: res?.error || "Không thể hoàn thành nhiệm vụ." };
        }
        this.render(container, this.props);
      }
    });

    container.addEventListener("input", (e) => {
      const el = e.target;
      if (el.id === "cp-name") this.partnerName = el.value;
      else if (el.id === "cp-handle") this.partnerHandle = el.value;
      else if (el.id === "cp-task-note") this.messageNote = el.value;
    });

    container.addEventListener("submit", async (e) => {
      const form = e.target.closest("form[data-cp-invite-form]");
      if (!form) return;
      e.preventDefault();
      const name = this.partnerName.trim();
      const handle = this.partnerHandle.trim();
      if (!name || !handle) {
        this.feedback = { ok: false, text: "Vui lòng nhập đầy đủ tên và Handle của người muốn kết nối." };
        this.render(container, this.props);
        return;
      }
      this.loadingKey = "invite";
      this.feedback = null;
      this.render(container, this.props);
      const res = await this.props.onSendInvite(name, handle);
      this.loadingKey = null;
      if (!this.props?.open) return;
      if (res?.ok) {
        this.partnerName = "";
        this.partnerHandle = "";
        this.feedback = { ok: true, text: `Đã gửi lời mời kết nối tới ${name}.` };
      } else {
        this.feedback = { ok: false, text: res?.error || "Không thể gửi lời mời kết nối." };
      }
      this.render(container, this.props);
    });
  }
}

export { CoupleModalController };
