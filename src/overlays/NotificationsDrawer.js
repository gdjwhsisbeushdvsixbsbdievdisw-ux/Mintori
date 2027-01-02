import { escapeAttr, escapeHtml, getInitials, sanitizeUrl } from "../app/dom";
import { iconSvg } from "../app/icons";
import { renderTemplate } from "../app/template";
import { isModalDismissTarget, mountOrUpdateModalShell } from "./ModalShell";
import notificationsTemplate from "../templates/notifications-drawer.html?raw";

const INTERACTION_SUBTABS = [
  { id: "likes", label: "Thích" },
  { id: "comments", label: "Bình luận" },
  { id: "saves", label: "Lưu" },
  { id: "followers", label: "Người theo dõi" }
];

const ANNOUNCEMENT_SUBTABS = [
  { id: "all", label: "Tất cả" },
  { id: "system", label: "Thông báo" },
  { id: "moderation", label: "Duyệt" },
  { id: "follow_update", label: "Theo dõi" }
];

function classifyNotification(item) {
  const cat = String(item?.category ?? "system");
  switch (cat) {
    case "like":
      return { primary: "interactions", sub: "likes" };
    case "comment":
      return { primary: "interactions", sub: "comments" };
    case "save":
      return { primary: "interactions", sub: "saves" };
    case "follower":
      return { primary: "interactions", sub: "followers" };
    case "moderation":
    case "report":
      return { primary: "announcements", sub: "moderation" };
    case "follow_update":
    case "community":
      return { primary: "announcements", sub: "follow_update" };
    default:
      return { primary: "announcements", sub: "system" };
  }
}

class NotificationsDrawerController {
  constructor() {
    this.bound = false;
    this.primaryTab = "announcements"; // interactions | announcements
    this.subTabByPrimary = {
      interactions: "likes",
      announcements: "all"
    };
    this.activeDetailId = null;
    this.slotKeys = {};
    this.props = null;
  }

  getActiveSubTab() {
    return this.subTabByPrimary[this.primaryTab] || (this.primaryTab === "interactions" ? "likes" : "all");
  }

  getUnreadBuckets(notifications) {
    const unread = {
      interactions: false,
      announcements: false,
      likes: false,
      comments: false,
      saves: false,
      followers: false,
      all: false,
      system: false,
      moderation: false,
      follow_update: false
    };
    for (const n of notifications) {
      if (n.read) continue;
      const cls = classifyNotification(n);
      unread[cls.primary] = true;
      unread[cls.sub] = true;
      if (cls.primary === "announcements") unread.all = true;
    }
    return unread;
  }

  filterItems(notifications) {
    const sub = this.getActiveSubTab();
    return notifications.filter((n) => {
      const cls = classifyNotification(n);
      if (cls.primary !== this.primaryTab) return false;
      if (this.primaryTab === "announcements" && sub === "all") return true;
      return cls.sub === sub;
    });
  }

  resolveDetailArticle(notifications) {
    if (!this.activeDetailId) return null;
    return notifications.find((n) => n.id === this.activeDetailId) ?? null;
  }

  renderAvatar(name, url) {
    const safe = sanitizeUrl(url);
    const initials = escapeHtml(getInitials(name || "M"));
    if (!safe) return `<span class="notif-actor-avatar">${initials}</span>`;
    return `<span class="notif-actor-avatar"><span class="img-wrap-fallback avatar-img-wrap"><img src="${escapeAttr(safe)}" alt="${escapeAttr(name || "")}" referrerpolicy="no-referrer" data-fallback-img="1" /><span class="char-card-fallback avatar-fallback-initials">${initials}</span></span></span>`;
  }

  renderCharThumb(charAvatarUrl, title) {
    const safe = sanitizeUrl(charAvatarUrl);
    if (!safe) return "";
    return `<span class="notif-char-thumb"><img src="${escapeAttr(safe)}" alt="${escapeAttr(title || "")}" referrerpolicy="no-referrer" data-fallback-img="1" /></span>`;
  }

  buildHeaderHtml(detailItem, notifications) {
    const hasUnread = notifications.some((n) => !n.read);
    if (detailItem) {
      return `
        <div class="notif-head-left">
          <button type="button" class="chat-icon-btn" data-notif-action="back" aria-label="Quay lại trung tâm thông báo" title="Quay lại">
            ${iconSvg("chevronLeft", 20)}
          </button>
        </div>
        <h3 class="notif-center-title font-display">Thông báo hệ thống</h3>
        <div class="notif-head-right"></div>
      `;
    }
    return `
      <div class="notif-head-left">
        <button type="button" class="chat-icon-btn" data-notif-action="close" aria-label="Đóng thông báo" title="Đóng">
          ${iconSvg("chevronLeft", 20)}
        </button>
      </div>
      <h3 class="notif-center-title font-display">Trung tâm thông báo</h3>
      <div class="notif-head-right">
        ${hasUnread ? `<button type="button" class="notif-mark-all-btn" data-notif-action="mark-all" title="Đánh dấu tất cả đã đọc">Đánh dấu tất cả đã đọc</button>` : `<button type="button" class="notif-mark-all-btn" data-notif-action="close">Đóng</button>`}
      </div>
    `;
  }

  buildTabsHtml(detailItem, notifications) {
    if (detailItem) return "";
    const unread = this.getUnreadBuckets(notifications);
    const activeSub = this.getActiveSubTab();
    const subTabs = this.primaryTab === "interactions" ? INTERACTION_SUBTABS : ANNOUNCEMENT_SUBTABS;
    return `
      <div class="notif-tabs-wrap">
        <div class="notif-primary-tabs" role="tablist">
          <button type="button" role="tab" aria-selected="${this.primaryTab === "interactions" ? "true" : "false"}" class="notif-primary-tab ${this.primaryTab === "interactions" ? "is-active" : ""}" data-notif-primary="interactions">
            <span class="notif-label-rel">Tương tác${unread.interactions ? `<span class="notif-dot" aria-label="Có tin chưa đọc"></span>` : ""}</span>
          </button>
          <button type="button" role="tab" aria-selected="${this.primaryTab === "announcements" ? "true" : "false"}" class="notif-primary-tab ${this.primaryTab === "announcements" ? "is-active" : ""}" data-notif-primary="announcements">
            <span class="notif-label-rel">Thông báo${unread.announcements ? `<span class="notif-dot" aria-label="Có tin chưa đọc"></span>` : ""}</span>
          </button>
        </div>
        <div class="notif-sub-tabs" role="tablist">
          ${subTabs.map((t) => `
            <button type="button" role="tab" aria-selected="${activeSub === t.id ? "true" : "false"}" class="notif-sub-tab ${activeSub === t.id ? "is-active" : ""}" data-notif-sub="${t.id}">
              <span class="notif-label-rel">${escapeHtml(t.label)}${unread[t.id] ? `<span class="notif-dot" aria-label="Có tin chưa đọc"></span>` : ""}</span>
            </button>
          `).join("")}
        </div>
      </div>
    `;
  }

  buildItemHtml(n, characters) {
    const cls = classifyNotification(n);
    const linkedChar = n.characterId ? (characters ?? []).find((c) => c.id === n.characterId) : null;
    const thumbUrl = n.characterAvatarUrl || linkedChar?.avatarUrl || "";
    const unreadDot = !n.read ? `<span class="notif-card-dot" aria-label="Chưa đọc"></span>` : "";

    // Actor-style rows (follow_update or interactions)
    if (cls.primary === "interactions" || cls.sub === "follow_update") {
      const actor = n.actorName || n.title || "Thành viên Mintori";
      let actionLine = n.message || "";
      let commentBody = "";
      if (cls.sub === "comments" && actionLine.includes(":")) {
        const colonIdx = actionLine.indexOf(":");
        commentBody = actionLine.slice(colonIdx + 1).trim();
        actionLine = actionLine.slice(0, colonIdx).trim();
      }
      const actorAvatar = n.actorAvatarUrl || (cls.sub === "follow_update" ? thumbUrl : "");
      return `
        <button type="button" class="notif-actor-card" data-notif-open="${escapeAttr(n.id)}">
          ${unreadDot}
          ${this.renderAvatar(actor, actorAvatar)}
          <div class="notif-actor-main">
            <div class="notif-actor-name">${escapeHtml(actor)}</div>
            <div class="notif-actor-action">${escapeHtml(actionLine)}</div>
            ${commentBody ? `<div class="notif-actor-comment">${escapeHtml(commentBody)}</div>` : ""}
            <div class="notif-sys-foot">
              <span class="notif-date-muted">${escapeHtml(n.createdAt)}</span>
            </div>
          </div>
          ${this.renderCharThumb(thumbUrl, actor)}
        </button>
      `;
    }

    // System / announcement / moderation cards
    return `
      <button type="button" class="notif-sys-card" data-notif-open="${escapeAttr(n.id)}">
        ${unreadDot}
        <div class="notif-sys-title">${escapeHtml(n.title)}</div>
        ${n.message && !n.fullContent ? `<div class="notif-actor-action">${escapeHtml(n.message)}</div>` : ""}
        <div class="notif-sys-foot">
          ${n.badge ? `<span class="notif-pill-badge">${escapeHtml(n.badge)}</span>` : "<span></span>"}
          <span class="notif-date-muted">${escapeHtml(n.createdAt)}</span>
        </div>
      </button>
    `;
  }

  buildBodyContentHtml(detailItem, notifications, characters) {
    if (detailItem) {
      const bodyText = detailItem.fullContent || detailItem.message || "";
      return `
        <article class="notif-detail-card">
          <div class="notif-detail-head">
            <h4 class="notif-detail-title">${escapeHtml(detailItem.title)}</h4>
            <div class="notif-sys-foot">
              ${detailItem.badge ? `<span class="notif-pill-badge">${escapeHtml(detailItem.badge)}</span>` : "<span></span>"}
              <span class="notif-date-muted">${escapeHtml(detailItem.createdAt)}</span>
            </div>
          </div>
          <div class="notif-detail-body">${escapeHtml(bodyText)}</div>
        </article>
      `;
    }

    const items = this.filterItems(notifications);
    if (items.length === 0) {
      return `
        <div class="notif-empty-state">
          <span class="notif-empty-icon">${iconSvg("messageSquareX", 46)}</span>
          <p class="empty-state-muted">Không có thông báo nào ở đây</p>
        </div>
      `;
    }

    const hasReadInList = items.some((n) => n.read);
    return `
      ${items.map((n) => this.buildItemHtml(n, characters)).join("")}
      <p class="notif-retention-note">Hệ thống chỉ lưu thông báo trong 14 ngày gần nhất.</p>
      ${hasReadInList ? `
        <div class="notif-footer-actions">
          <button type="button" class="btn btn-ghost btn-sm" data-notif-action="clear-read">Xóa thông báo đã đọc</button>
        </div>
      ` : ""}
    `;
  }

  updateSlotsInPlace(container, props, resetScroll = false) {
    const root = container.querySelector("#notif-center-root");
    if (!root) return false;
    const notifications = props.notifications ?? [];
    const detailItem = this.resolveDetailArticle(notifications);
    const activeSub = this.getActiveSubTab();

    const headEl = container.querySelector("#notif-center-head");
    if (headEl) {
      const hasUnread = notifications.some((n) => !n.read);
      const headKey = `${detailItem?.id || ""}:${hasUnread}`;
      if (this.slotKeys.head !== headKey) {
        headEl.innerHTML = this.buildHeaderHtml(detailItem, notifications);
        this.slotKeys.head = headKey;
      }
    }

    const tabsEl = container.querySelector("#notif-tabs-slot");
    if (tabsEl) {
      const unreadSig = notifications.filter((n) => !n.read).map((n) => `${n.id}:${n.category}`).join("|");
      const tabsKey = `${detailItem?.id || ""}:${this.primaryTab}:${activeSub}:${unreadSig}`;
      if (this.slotKeys.tabs !== tabsKey) {
        tabsEl.innerHTML = this.buildTabsHtml(detailItem, notifications);
        this.slotKeys.tabs = tabsKey;
      }
    }

    const scrollEl = container.querySelector("#notif-center-scroll");
    if (scrollEl) {
      const listSig = notifications.map((n) => `${n.id}:${n.read ? 1 : 0}`).join("|");
      const bodyKey = `${detailItem?.id || ""}:${this.primaryTab}:${activeSub}:${listSig}`;
      if (this.slotKeys.body !== bodyKey) {
        const prevScroll = scrollEl.scrollTop;
        scrollEl.innerHTML = this.buildBodyContentHtml(detailItem, notifications, props.characters);
        scrollEl.scrollTop = resetScroll ? 0 : prevScroll;
        this.slotKeys.body = bodyKey;
      }
    }
    return true;
  }

  render(container, props) {
    this.props = props;
    if (!props.open) {
      this.activeDetailId = null;
      this.slotKeys = {};
      container.innerHTML = "";
      return;
    }
    if (!this.bound) {
      this.bindEvents(container);
      this.bound = true;
    }

    if (this.updateSlotsInPlace(container, props, false)) {
      return;
    }

    const notifications = props.notifications ?? [];
    const detailItem = this.resolveDetailArticle(notifications);
    this.slotKeys = {};

    const bodyHtml = renderTemplate(notificationsTemplate, {
      headerHtml: this.buildHeaderHtml(detailItem, notifications),
      tabsHtml: this.buildTabsHtml(detailItem, notifications),
      bodyContentHtml: this.buildBodyContentHtml(detailItem, notifications, props.characters)
    });

    mountOrUpdateModalShell(container, {
      title: "Trung tâm thông báo",
      bodyHtml,
      fullscreen: true,
      hideHeader: true
    });
  }

  bindEvents(container) {
    container.addEventListener("click", (e) => {
      const target = e.target;
      if (!this.props?.open) return;

      if (isModalDismissTarget(target)) {
        this.activeDetailId = null;
        this.props.onClose();
        return;
      }

      const primaryBtn = target.closest("[data-notif-primary]");
      if (primaryBtn?.dataset.notifPrimary) {
        this.primaryTab = primaryBtn.dataset.notifPrimary;
        this.activeDetailId = null;
        this.updateSlotsInPlace(container, this.props, true);
        return;
      }

      const subBtn = target.closest("[data-notif-sub]");
      if (subBtn?.dataset.notifSub) {
        this.subTabByPrimary[this.primaryTab] = subBtn.dataset.notifSub;
        this.activeDetailId = null;
        this.updateSlotsInPlace(container, this.props, true);
        return;
      }

      const actionBtn = target.closest("[data-notif-action]");
      if (actionBtn?.dataset.notifAction) {
        switch (actionBtn.dataset.notifAction) {
          case "close":
            this.activeDetailId = null;
            this.props.onClose();
            break;
          case "back":
            this.activeDetailId = null;
            this.updateSlotsInPlace(container, this.props, true);
            break;
          case "mark-all":
            this.props.onMarkAllRead();
            break;
          case "clear-read":
            this.props.onClearRead();
            break;
        }
        return;
      }

      const openBtn = target.closest("[data-notif-open]");
      if (openBtn?.dataset.notifOpen) {
        const id = openBtn.dataset.notifOpen;
        const item = (this.props.notifications ?? []).find((n) => n.id === id);
        if (!item) return;
        if (!item.read) {
          this.props.onMarkRead(id);
        }
        const cls = classifyNotification(item);
        const linkedChar = item.characterId
          ? (this.props.characters ?? []).find((c) => c.id === item.characterId)
          : null;
        if ((cls.primary === "interactions" || cls.sub === "follow_update") && linkedChar && this.props.onSelectCharacter) {
          this.activeDetailId = null;
          this.props.onSelectCharacter(linkedChar);
          return;
        }
        if (item.fullContent || cls.primary === "announcements") {
          this.activeDetailId = item.id;
          this.updateSlotsInPlace(container, this.props, true);
        }
      }
    });
  }
}

export {
  NotificationsDrawerController
};
