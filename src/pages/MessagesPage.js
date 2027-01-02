import { SAMPLE_GIFTS } from "../data/mockSeed";
import { escapeAttr, escapeHtml, getInitials, sanitizeUrl } from "../app/dom";
import { diamondIconSvg, goldCoinIconSvg, iconSvg } from "../app/icons";
import { renderTemplate } from "../app/template";
import { ensureInitialConversation } from "../services/dataRepository";
import { safeReadStorage, safeWriteStorage } from "../services/storageService";
import messagesTemplate from "../templates/messages-page.html?raw";
import messagesEmptyTemplate from "../templates/messages-empty.html?raw";

const CHAT_PREFS_STORAGE_KEY = "mintori_chat_prefs_v1";

const AFFINITY_TIERS = [
  { id: "burning", emoji: "👿", label: "Đang cháy", min: -9999, max: -100, rangeLabel: "<-100" },
  { id: "annoyed", emoji: "💢", label: "Khó chịu", min: -100, max: -20, rangeLabel: "-100~-20" },
  { id: "distant", emoji: "🙁", label: "Xa cách", min: -20, max: 0, rangeLabel: "-20~0" },
  { id: "known", emoji: "🙂", label: "Đã biết", min: 0, max: 20, rangeLabel: "0~20" },
  { id: "friends", emoji: "👫", label: "Bạn bè", min: 20, max: 100, rangeLabel: "20~100" },
  { id: "crush", emoji: "💓", label: "Cảm nắng", min: 100, max: 500, rangeLabel: "100~500" },
  { id: "lover", emoji: "🌹", label: "Người yêu", min: 500, max: 2000, rangeLabel: "500~2000" },
  { id: "partner", emoji: "💍", label: "Đối tác", min: 2000, max: 999999, rangeLabel: ">2000" }
];

const CHAT_MODELS = [
  {
    id: "pilsner_v1",
    group: "Bia",
    groupIcon: "🍺",
    name: "Pilsner V1",
    badge: "🍺 Pilsner V1",
    recommended: true,
    usersLabel: "117.8K",
    tags: ["Phản hồi nhanh", "Văn phong tinh tế", "Lối kể chuyện mở"]
  },
  {
    id: "flash_neo",
    group: "Flash",
    groupIcon: "⭐",
    name: "Flash Neo",
    badge: "✨ Flash Neo",
    recommended: true,
    usersLabel: "170.0K",
    tags: ["Phản hồi nhanh", "Đối thoại sinh động", "Mạch hội thoại tự nhiên", "Gemini Flash"]
  },
  {
    id: "flash_new",
    group: "Flash",
    groupIcon: "⭐",
    name: "Flash New",
    badge: "⭐ Flash New",
    recommended: true,
    usersLabel: "17.0K",
    tags: ["Phản hồi nhanh", "Miêu tả tinh tế", "Chủ động dẫn dắt"]
  },
  {
    id: "flash_classic",
    group: "Flash",
    groupIcon: "⭐",
    name: "Flash",
    badge: "⚡ Flash",
    recommended: false,
    usersLabel: "29.4K",
    tags: ["Trả lời nhanh", "Chủ động dẫn dắt", "Thông minh tinh tế"]
  },
  {
    id: "lite_airy",
    group: "Lite",
    groupIcon: "🍃",
    name: "Lite Airy",
    badge: "🍃 Lite Airy",
    recommended: false,
    usersLabel: "42.1K",
    tags: ["Nhẹ nhàng", "Ngắn gọn", "Tiết kiệm lượt"]
  }
];

const STARTER_PROMPTS = {
  "Bạn đồng hành": [
    "Hôm nay của mình hơi mệt, tâm sự chút nhé?",
    "Kể cho mình nghe một câu chuyện vui đi!",
    "Gợi ý giúp mình một hoạt động thư giãn tối nay."
  ],
  "Đời thường": [
    "Chào bạn! Bạn đang làm gì thế?",
    "Gợi ý món ngon dễ làm cho hôm nay nhé.",
    "Cuối tuần này bạn muốn đi đâu chơi?"
  ],
  "Giả tưởng": [
    "Vùng đất nơi bạn sống trông như thế nào?",
    "Hãy đưa mình vào một nhiệm vụ phiêu lưu nhỏ!",
    "Bí mật lớn nhất bạn đang giữ là gì?"
  ],
  "Học tập": [
    "Gợi ý lịch học hiệu quả trong 30 phút giúp mình.",
    "Giải thích một khái niệm thú vị thật dễ hiểu nhé.",
    "Kiểm tra nhanh mình 3 câu hỏi vui đi!"
  ],
  "Tương tác HTML": [
    "Hướng dẫn mình cách tương tác với bạn nhé!",
    "Bạn có hiệu ứng đặc biệt nào không?",
    "Chào bạn, bắt đầu trải nghiệm thôi!"
  ]
};

function getDefaultPrefs() {
  return {
    modelPreset: "pilsner_v1",
    includeThoughts: true,
    intimacyMode: true,
    fontSize: "md",
    personaName: "",
    affinityByChar: {},
    memoryByChar: {},
    journalByChar: {},
    likedMsgIds: []
  };
}

function getAffinityInfo(score) {
  let idx = AFFINITY_TIERS.findIndex((t) => score >= t.min && score < t.max);
  if (idx === -1) idx = score < -100 ? 0 : AFFINITY_TIERS.length - 1;
  const tier = AFFINITY_TIERS[idx];
  const minVal = tier.id === "burning" ? -200 : tier.min;
  const maxVal = tier.id === "partner" ? 5000 : tier.max;
  const span = Math.max(1, maxVal - minVal);
  const pct = Math.max(6, Math.min(100, Math.round(((score - minVal) / span) * 100)));
  return { idx, tier, maxVal, pct };
}

function getModelById(id) {
  return CHAT_MODELS.find((m) => m.id === id) ?? CHAT_MODELS[0];
}

function formatRichMessageHtml(rawText) {
  const raw = String(rawText ?? "").trim();
  if (!raw) return "";

  let thoughtText = "";
  let mainText = raw;

  const tagMatch = raw.match(/\[THOUGHT\]([\s\S]*?)\[\/THOUGHT\]/i);
  if (tagMatch) {
    thoughtText = tagMatch[1].trim();
    mainText = raw.replace(tagMatch[0], "").trim();
  } else {
    const emojiMatch = raw.match(/\n?\s*💭\s*:\s*([^\n]+)$/);
    if (emojiMatch) {
      thoughtText = emojiMatch[1].trim();
      mainText = raw.slice(0, emojiMatch.index).trim();
    }
  }

  const paragraphs = (mainText || raw).split(/\n{2,}/).filter((p) => p.trim());
  const parasHtml = paragraphs.map((p) => {
    const escaped = escapeHtml(p.trim());
    const withQuotes = escaped.replace(
      /&quot;([^&]+(?:&[^q][^u]*|[^&])*)&quot;|“([^”]+)”/g,
      (full, g1, g2) => {
        const inner = g1 !== undefined ? `&quot;${g1}&quot;` : `“${g2}”`;
        return `<strong class="msg-dialogue">${inner}</strong>`;
      }
    );
    return `<p class="msg-para">${withQuotes.replace(/\n/g, "<br />")}</p>`;
  }).join("");

  const thoughtHtml = thoughtText
    ? `<div class="msg-thought-block">💭: ${escapeHtml(thoughtText)}</div>`
    : "";

  return `<div class="msg-rich-card">${parasHtml}${thoughtHtml}</div>`;
}

class MessagesPage {
  constructor() {
    this.draft = "";
    this.searchQuery = "";
    this.historySearchQuery = "";
    this.sending = false;
    this.sendError = null;
    this.sendErrorCode = null;
    this.showGiftTray = false;
    this.showHtmlPanel = false;
    this.showToolsDrawer = false;
    this.showStarters = false;
    this.subView = "chat"; // chat | affinity | settings | models | memory | history
    this.mobilePane = "list"; // list | chat (used below 820px)
    this.modelFilterTab = "recommended";
    this.draftModelId = null;
    this.copiedMsgId = null;
    this.copiedTimer = null;
    this.bound = false;
    this.props = null;
    this.lastRenderedCharId = null;
    this.lastRenderedThreadLen = -1;
    this.slotKeys = {};
    this.prefs = safeReadStorage(CHAT_PREFS_STORAGE_KEY, getDefaultPrefs());
    if (this.prefs.affinityVersion !== 2) {
      this.prefs.affinityByChar = {};
      this.prefs.affinityVersion = 2;
      this.savePrefs();
    }
  }

  setMobilePane(pane) {
    this.mobilePane = pane === "chat" ? "chat" : "list";
  }

  savePrefs() {
    safeWriteStorage(CHAT_PREFS_STORAGE_KEY, this.prefs);
  }

  getActiveChar(props) {
    return props.characters.find((c) => c.id === props.activeCharacterId) ?? props.characters[0] ?? null;
  }

  getAffinityScore(charId, thread) {
    const map = this.prefs.affinityByChar || {};
    if (typeof map[charId] === "number") return map[charId];
    const userCount = thread.filter((m) => m.sender === "user").length;
    const seeded = userCount * 4;
    this.prefs.affinityByChar = { ...map, [charId]: seeded };
    this.savePrefs();
    return seeded;
  }

  bumpAffinity(charId, delta) {
    const current = typeof this.prefs.affinityByChar?.[charId] === "number"
      ? this.prefs.affinityByChar[charId]
      : 0;
    this.prefs.affinityByChar = {
      ...(this.prefs.affinityByChar || {}),
      [charId]: current + delta
    };
    this.savePrefs();
  }

  getChatOptionsFor(charId) {
    return {
      modelPreset: this.prefs.modelPreset || "pilsner_v1",
      includeThoughts: Boolean(this.prefs.includeThoughts),
      intimacyMode: Boolean(this.prefs.intimacyMode),
      personaName: (this.prefs.personaName || this.props?.user?.name || "").trim(),
      memoryNote: (this.prefs.memoryByChar?.[charId] || "").trim()
    };
  }

  getGiftCatalog() {
    const merged = [];
    const seen = new Set();
    for (const g of SAMPLE_GIFTS) {
      merged.push(g);
      seen.add(g.id);
    }
    for (const item of this.props?.shopItems ?? []) {
      if (item.category !== "gift" || seen.has(item.id)) continue;
      merged.push({
        id: item.id,
        name: item.name,
        currency: item.currency,
        price: item.price,
        description: item.description
      });
      seen.add(item.id);
    }
    return merged;
  }

  renderAvatarInner(name, imgUrl) {
    const initials = escapeHtml(getInitials(name));
    if (!imgUrl) return initials;
    return `
      <span class="img-wrap-fallback avatar-img-wrap">
        <img src="${escapeAttr(imgUrl)}" alt="${escapeAttr(name)}" referrerpolicy="no-referrer" data-fallback-img="1" class="img-cover-full" />
        <span class="char-card-fallback avatar-fallback-initials">${initials}</span>
      </span>
    `;
  }

  buildThreadsHtml(props, activeChar) {
    const q = this.searchQuery.trim().toLowerCase();
    const list = q
      ? props.characters.filter(
          (c) =>
            c.name.toLowerCase().includes(q) ||
            (c.category || "").toLowerCase().includes(q)
        )
      : props.characters;

    if (list.length === 0) {
      return `<div class="chat-thread-empty">Không tìm thấy nhân vật khớp "${escapeHtml(this.searchQuery)}".</div>`;
    }

    return list.map((c) => {
      const isActive = c.id === activeChar.id;
      const lastMsg = props.conversations[c.id]?.slice(-1)[0];
      const img = sanitizeUrl(c.avatarUrl);
      const shortName = c.name.split("—")[0].trim();
      const timeLabel = lastMsg?.createdAt ? escapeHtml(lastMsg.createdAt) : "";
      const previewText = (lastMsg?.text ?? c.greeting ?? "").replace(/\[THOUGHT\][\s\S]*?\[\/THOUGHT\]/gi, "").trim();
      return `
        <button
          type="button"
          class="chat-thread-btn ${isActive ? "is-active" : ""}"
          data-msg-select="${escapeAttr(c.id)}"
        >
          <span class="chat-avatar-sm">${this.renderAvatarInner(c.name, img)}</span>
          <div class="chat-thread-meta">
            <div class="chat-thread-top">
              <div class="chat-thread-name">${escapeHtml(shortName)}</div>
              ${timeLabel ? `<span class="chat-thread-time font-mono-num">${timeLabel}</span>` : ""}
            </div>
            <div class="chat-thread-preview">${escapeHtml(previewText)}</div>
          </div>
        </button>
      `;
    }).join("");
  }

  buildHeaderHtml(activeChar) {
    const activeImg = sanitizeUrl(activeChar.avatarUrl);
    const shortName = activeChar.name.split("—")[0].trim();
    const activeModel = getModelById(this.prefs.modelPreset);
    return `
      <div class="chat-active-meta">
        <button type="button" class="chat-icon-btn" data-msg-action="back" title="Danh sách trò chuyện" aria-label="Quay lại danh sách trò chuyện">
          ${iconSvg("chevronLeft", 18)}
        </button>
        <span class="chat-avatar-sm">${this.renderAvatarInner(activeChar.name, activeImg)}</span>
        <div class="min-w-0">
          <div class="chat-active-name">${escapeHtml(shortName)}</div>
          <div class="chat-active-sub">${escapeHtml(activeChar.category)}</div>
        </div>
      </div>
      <div class="chat-header-actions">
        <button type="button" class="chat-model-pill" data-msg-subview="models" title="Đổi mô hình & phong cách chat">
          <span>${escapeHtml(activeModel.badge)}</span>
        </button>
        <button
          type="button"
          class="chat-icon-btn ${this.showHtmlPanel ? "is-active" : ""}"
          data-msg-action="toggle-html"
          title="${activeChar.type === "html" ? "Mở thẻ HTML" : "Hồ sơ nhân vật"}"
          aria-label="Điện thoại / Hồ sơ"
        >${iconSvg("smartphone", 17)}</button>
        <button
          type="button"
          class="chat-icon-btn"
          data-msg-subview="settings"
          title="Cài đặt trò chuyện"
          aria-label="Cài đặt trò chuyện"
        >${iconSvg("moreVertical", 18)}</button>
      </div>
    `;
  }

  buildAffinityBarHtml(activeChar, thread) {
    const score = this.getAffinityScore(activeChar.id, thread, activeChar);
    const { tier, maxVal, pct } = getAffinityInfo(score);
    return `
      <span class="affinity-rank-label">
        <span>${tier.emoji}</span>
        <span>${escapeHtml(tier.label)}</span>
      </span>
      <span class="affinity-track">
        <span class="affinity-fill" style="width:${pct}%">
          <span class="affinity-fill-heart" aria-hidden="true">🩷</span>
        </span>
      </span>
      <span class="affinity-score-text font-mono-num">
        <span>${score}/${maxVal}</span>
        ${iconSvg("chevronRight", 13)}
      </span>
    `;
  }

  buildHtmlPanel(activeChar) {
    if (!this.showHtmlPanel) return "";
    if (activeChar.type === "html" && activeChar.htmlContent) {
      return `
        <div class="chat-html-panel stack-2">
          <div class="row-between">
            <span class="field-label-sm no-margin">Điện thoại · Thẻ HTML Sandbox</span>
            <button type="button" class="btn btn-ghost btn-sm" data-msg-action="toggle-html" aria-label="Đóng">
              ${iconSvg("x", 14)}
            </button>
          </div>
          <iframe
            class="html-sandbox-frame"
            sandbox="allow-scripts"
            srcdoc="${escapeAttr(activeChar.htmlContent)}"
            title="${escapeAttr(activeChar.name)}"
          ></iframe>
        </div>
      `;
    }
    return `
      <div class="chat-html-panel stack-2">
        <div class="row-between">
          <strong class="admin-section-title">Thẻ nhân vật · ${escapeHtml(activeChar.name)}</strong>
          <button type="button" class="btn btn-ghost btn-sm" data-msg-action="toggle-html" aria-label="Đóng">
            ${iconSvg("x", 14)}
          </button>
        </div>
        <p class="text-body-sm no-margin">${escapeHtml(activeChar.description)}</p>
        <div class="row-wrap">
          <button type="button" class="btn btn-outline btn-sm" data-msg-action="view-char">Xem chi tiết đầy đủ</button>
        </div>
      </div>
    `;
  }

  buildMessagesHtml(props, activeChar, thread) {
    const activeImg = sanitizeUrl(activeChar.avatarUrl);
    const userImg = sanitizeUrl(props.user?.avatarUrl);
    const userName = props.user?.name ?? "Bạn";
    const shortName = activeChar.name.split("—")[0].trim();
    const likedSet = new Set(this.prefs.likedMsgIds ?? []);
    let lastCharIndex = -1;
    for (let i = thread.length - 1; i >= 0; i--) {
      if (thread[i].sender === "character") {
        lastCharIndex = i;
        break;
      }
    }

    const rows = thread.map((msg, idx) => {
      if (msg.sender === "system") {
        return `<div class="msg-row is-system"><div class="msg-bubble system">${escapeHtml(msg.text)}</div></div>`;
      }
      if (msg.sender === "user") {
        const liked = likedSet.has(msg.id);
        return `<div class="msg-row is-user"><div class="stack-1"><div class="msg-user-wrap"><div class="msg-bubble user"><div class="msg-user-text">${escapeHtml(msg.text)}</div><div class="msg-meta"><span>${escapeHtml(msg.createdAt)}</span></div></div><span class="chat-avatar-xs">${this.renderAvatarInner(userName, userImg)}</span></div><button type="button" class="msg-user-heart-tag" data-msg-heart="${escapeAttr(msg.id)}" title="Thả tim tin nhắn">${liked ? "❤️" : "🤍"}</button></div></div>`;
      }

      const isCopied = this.copiedMsgId === msg.id;
      const isLastChar = idx === lastCharIndex;
      return `<div class="msg-row is-character"><span class="chat-avatar-xs">${this.renderAvatarInner(activeChar.name, activeImg)}</span><div class="msg-bubble character">${formatRichMessageHtml(msg.text)}<div class="msg-meta"><span>${escapeHtml(msg.createdAt)}</span><span class="msg-actions"><button type="button" class="msg-action-btn ${isCopied ? "is-copied" : ""}" data-msg-copy="${escapeAttr(msg.id)}" title="${isCopied ? "Đã sao chép" : "Sao chép"}" aria-label="Sao chép tin nhắn">${iconSvg(isCopied ? "check" : "copy", 12)}</button><button type="button" class="msg-action-btn is-danger" data-msg-report="${escapeAttr(msg.id)}" data-msg-excerpt="${escapeAttr(msg.text.slice(0, 120))}" title="Báo cáo nội dung" aria-label="Báo cáo nội dung">${iconSvg("flag", 12)}</button></span></div></div>${isLastChar ? `<div class="msg-char-side-actions"><button type="button" class="msg-action-btn" data-msg-action="regenerate" title="Tạo lại câu trả lời" aria-label="Tạo lại">${iconSvg("refreshCw", 14)}</button></div>` : ""}</div>`;
    }).join("");

    const hasUserTurn = thread.some((m) => m.sender === "user" || m.sender === "system");
    const heartbeatHtml = !this.sending && hasUserTurn && lastCharIndex >= 0
      ? `<div class="chat-heartbeat-banner">💗 Thình thình! Tim ${escapeHtml(shortName)} đập nhanh vì bạn.</div>`
      : "";

    const quickBarHtml = !this.sending && lastCharIndex >= 0
      ? `<div class="chat-quick-bar">
          <button type="button" class="chat-quick-btn" data-msg-action="regenerate" title="Tạo lại phản hồi gần nhất">
            ${iconSvg("refreshCw", 13)}
            <span>Tạo lại</span>
          </button>
          <button type="button" class="chat-quick-btn" data-msg-action="continue" title="Nhờ nhân vật tiếp tục câu chuyện">
            ${iconSvg("fastForward", 13)}
            <span>Tiếp tục</span>
          </button>
          <button type="button" class="chat-quick-btn ${this.prefs.includeThoughts ? "is-active" : ""}" data-msg-action="toggle-thoughts" title="Bật/tắt suy nghĩ nội tâm">
            ${iconSvg("thoughtCloud", 14)}
            <span>Suy nghĩ</span>
          </button>
        </div>`
      : "";

    const typingHtml = this.sending
      ? `<div class="msg-row is-character">
          <span class="chat-avatar-xs">${this.renderAvatarInner(activeChar.name, activeImg)}</span>
          <div class="msg-bubble character" aria-label="Đang nhập phản hồi">
            <span class="typing-dots"><span></span><span></span><span></span></span>
          </div>
        </div>`
      : "";

    return `${rows}${heartbeatHtml}${quickBarHtml}${typingHtml}`;
  }

  buildGiftTrayHtml(props) {
    if (!this.showGiftTray) return "";
    const giftCatalog = this.getGiftCatalog();
    return `
      <div class="chat-gift-tray stack-2">
        <div class="row-between">
          <span class="field-label-sm no-margin">Chọn quà tặng nhân vật</span>
          <div class="row-wrap">
            <button type="button" class="btn btn-ghost btn-sm" data-msg-action="wallet">
              ${diamondIconSvg(13)} ${props.wallet.diamonds} · ${goldCoinIconSvg(13)} ${props.wallet.gold}
            </button>
            <button type="button" class="btn btn-ghost btn-sm" data-msg-action="toggle-gift" aria-label="Đóng khay quà">
              ${iconSvg("x", 14)}
            </button>
          </div>
        </div>
        <div class="grid-2">
          ${giftCatalog.map((g) => {
            const owned = props.giftCounts[g.id] ?? 0;
            return `
              <button type="button" class="choice-card gift-choice-btn" data-msg-gift="${escapeAttr(g.id)}">
                <div>
                  <div class="gift-choice-name">${escapeHtml(g.name)}</div>
                  <div class="gift-choice-sub">${owned > 0 ? `Có sẵn: ${owned}` : `${g.price} ${g.currency === "diamonds" ? "Kim Cương" : "Vàng"}`}</div>
                </div>
                ${g.currency === "diamonds" ? diamondIconSvg(15) : goldCoinIconSvg(15)}
              </button>
            `;
          }).join("")}
        </div>
      </div>
    `;
  }

  buildStartersHtml(activeChar, thread) {
    const visible = this.showStarters || (thread.length <= 1 && !this.sending);
    if (!visible || this.sending) return "";
    const starters = STARTER_PROMPTS[activeChar.category] ?? STARTER_PROMPTS["Bạn đồng hành"];
    return `
      <div class="chat-starters" aria-label="Gợi ý bắt đầu trò chuyện">
        ${starters.map((s) => `<button type="button" class="chat-starter-btn" data-msg-starter="${escapeAttr(s)}">${escapeHtml(s)}</button>`).join("")}
      </div>
    `;
  }

  buildToolsDrawerHtml(props, activeChar) {
    if (!this.showToolsDrawer) return "";
    const isFav = (props.favoriteIds ?? []).includes(activeChar.id);
    return `
      <div class="chat-tools-drawer">
        <div class="chat-tools-grid">
          <button type="button" class="chat-tool-tile" data-msg-subview="memory">
            <span class="chat-tool-icon">${iconSvg("bookOpen", 19)}</span>
            <span class="chat-tool-label">Nhật ký</span>
          </button>
          <button type="button" class="chat-tool-tile ${this.showHtmlPanel ? "is-active" : ""}" data-msg-action="toggle-html">
            <span class="chat-tool-icon">${iconSvg("smartphone", 19)}</span>
            <span class="chat-tool-label">Điện thoại</span>
          </button>
          <button type="button" class="chat-tool-tile" data-msg-subview="memory">
            <span class="chat-tool-icon">${iconSvg("lightbulb", 19)}</span>
            <span class="chat-tool-label">Bộ nhớ</span>
          </button>
          <button type="button" class="chat-tool-tile" data-msg-subview="history">
            <span class="chat-tool-icon">${iconSvg("fileText", 19)}</span>
            <span class="chat-tool-label">Tóm tắt</span>
          </button>
          <button type="button" class="chat-tool-tile ${this.prefs.includeThoughts ? "is-active" : ""}" data-msg-action="toggle-thoughts">
            <span class="chat-tool-icon">${iconSvg("thoughtCloud", 19)}</span>
            <span class="chat-tool-label">Suy nghĩ bên trong</span>
          </button>
          <button type="button" class="chat-tool-tile ${this.showGiftTray ? "is-active" : ""}" data-msg-action="toggle-gift">
            <span class="chat-tool-icon">${iconSvg("gift", 19)}</span>
            <span class="chat-tool-label">Quà tặng</span>
          </button>
          <button type="button" class="chat-tool-tile" data-msg-subview="history">
            <span class="chat-tool-icon">${iconSvg("history", 19)}</span>
            <span class="chat-tool-label">Lịch sử trò chuyện</span>
          </button>
          <button type="button" class="chat-tool-tile ${isFav ? "is-active" : ""}" data-msg-action="toggle-fav">
            <span class="chat-tool-icon">${iconSvg("star", 19, isFav)}</span>
            <span class="chat-tool-label">${isFav ? "Đã yêu thích" : "Yêu thích"}</span>
          </button>
        </div>
      </div>
    `;
  }

  buildErrorBannerHtml() {
    if (!this.sendError) return "";
    return `
      <div class="alert alert-error chat-error-bar">
        <span>${escapeHtml(this.sendError)}</span>
        <div class="chat-error-actions">
          ${this.sendErrorCode === "DAILY_LIMIT_REACHED"
            ? `<button type="button" class="btn btn-outline btn-sm" data-msg-action="vip">Nâng VIP</button>`
            : this.sendErrorCode === "INSUFFICIENT_BALANCE"
              ? `<button type="button" class="btn btn-outline btn-sm" data-msg-action="wallet">Mở ví</button>`
              : ""}
          <button type="button" class="btn btn-ghost btn-sm" data-msg-action="dismiss-error" aria-label="Đóng thông báo lỗi">${iconSvg("x", 14)}</button>
        </div>
      </div>
    `;
  }

  buildSubviewHtml(props, activeChar) {
    if (this.subView === "chat") return "";
    const thread = ensureInitialConversation(props.conversations, activeChar);
    const shortName = activeChar.name.split("—")[0].trim();

    if (this.subView === "affinity") {
      const score = this.getAffinityScore(activeChar.id, thread, activeChar);
      const { idx: currentIdx } = getAffinityInfo(score);
      return `
        <div class="chat-subview-head">
          <button type="button" class="chat-icon-btn" data-msg-subview="chat" aria-label="Quay lại">
            ${iconSvg("chevronLeft", 19)}
          </button>
          <h3 class="chat-subview-title font-display">Mức độ thân thiết</h3>
          <span class="affinity-score-text font-mono-num">${score} điểm</span>
        </div>
        <div class="chat-subview-body">
          ${AFFINITY_TIERS.map((tier, idx) => {
            const isCurrent = idx === currentIdx;
            const isLocked = idx > currentIdx;
            return `
              <div class="affinity-tier-card ${isCurrent ? "is-current" : ""} ${isLocked ? "is-locked" : ""}">
                <span>${tier.emoji} ${escapeHtml(tier.label)}</span>
                <span class="affinity-tier-lock">${isLocked ? iconSvg("lock", 15) : ""}</span>
                <span class="font-mono-num affinity-tier-range">${escapeHtml(tier.rangeLabel)}</span>
              </div>
            `;
          }).join("")}
        </div>
      `;
    }

    if (this.subView === "models") {
      const selectedId = this.draftModelId ?? this.prefs.modelPreset;
      const shownModels = this.modelFilterTab === "recommended"
        ? CHAT_MODELS.filter((m) => m.recommended)
        : CHAT_MODELS;
      const groups = [];
      for (const m of shownModels) {
        let g = groups.find((item) => item.group === m.group);
        if (!g) {
          g = { group: m.group, icon: m.groupIcon, items: [] };
          groups.push(g);
        }
        g.items.push(m);
      }
      return `
        <div class="chat-subview-head">
          <button type="button" class="chat-icon-btn" data-msg-subview="chat" aria-label="Quay lại">
            ${iconSvg("chevronLeft", 19)}
          </button>
          <div class="row-wrap">
            <button type="button" class="filter-chip ${this.modelFilterTab === "recommended" ? "is-active" : ""}" data-msg-modeltab="recommended">Đề xuất</button>
            <button type="button" class="filter-chip ${this.modelFilterTab === "all" ? "is-active" : ""}" data-msg-modeltab="all">Tất cả</button>
          </div>
          <button type="button" class="btn btn-ghost btn-sm" data-msg-action="wallet">
            ${diamondIconSvg(14)} ${props.wallet.diamonds}
          </button>
        </div>
        <div class="chat-subview-body">
          ${groups.map((g) => `
            <div class="stack-2">
              <div class="admin-subhead">${g.icon} ${escapeHtml(g.group)}</div>
              ${g.items.map((m) => `
                <button type="button" class="model-card ${selectedId === m.id ? "is-selected" : ""}" data-msg-pickmodel="${escapeAttr(m.id)}">
                  <div class="row-between">
                    <strong class="admin-section-title">${escapeHtml(m.name)}</strong>
                    <span class="admin-meta-text font-mono-num">${iconSvg("users", 13)} ${escapeHtml(m.usersLabel)}</span>
                  </div>
                  <div class="model-tag-row">
                    ${m.tags.map((t) => `<span class="model-tag-chip">${escapeHtml(t)}</span>`).join("")}
                  </div>
                </button>
              `).join("")}
            </div>
          `).join("")}
        </div>
        <div class="chat-subview-footer">
          <button type="button" class="btn-pink-cta" data-msg-action="apply-model">Bắt đầu trò chuyện</button>
        </div>
      `;
    }

    if (this.subView === "settings") {
      const currentModel = getModelById(this.prefs.modelPreset);
      const persona = this.prefs.personaName || props.user?.name || "Bạn";
      const bgLabel = props.chatBgId === "bg_cloud"
        ? "Mây Sớm"
        : props.chatBgId === "bg_mint_garden"
          ? "Vườn Bạc Hà"
          : props.chatBgId === "bg_starlight"
            ? "Đêm Đầy Sao"
            : "Mặc định";
      const fsLabel = this.prefs.fontSize === "sm" ? "Nhỏ" : this.prefs.fontSize === "lg" ? "Lớn" : "Vừa";
      return `
        <div class="chat-subview-head">
          <button type="button" class="chat-icon-btn" data-msg-subview="chat" aria-label="Quay lại">
            ${iconSvg("chevronLeft", 19)}
          </button>
          <h3 class="chat-subview-title font-display">Cài đặt Trò chuyện</h3>
          <button type="button" class="chat-icon-btn" data-msg-subview="chat" aria-label="Đóng">
            ${iconSvg("x", 18)}
          </button>
        </div>
        <div class="chat-subview-body">
          <div class="subtle-box row-between">
            <div class="row-wrap">
              <span>${diamondIconSvg(16)} <strong class="font-mono-num">${props.wallet.diamonds}</strong></span>
              <span class="sep-muted">|</span>
              <span>${goldCoinIconSvg(16)} <strong class="font-mono-num">${props.wallet.gold}</strong></span>
            </div>
            <button type="button" class="btn btn-outline btn-sm" data-msg-action="wallet">Mở ví</button>
          </div>

          <div class="chat-settings-group">
            <button type="button" class="chat-settings-row" data-msg-action="view-char">
              <span>Xem Nhân vật (${escapeHtml(shortName)})</span>
              <span class="chat-settings-val">${iconSvg("chevronRight", 15)}</span>
            </button>
          </div>

          <div class="chat-settings-group">
            <div class="chat-settings-row">
              <span>Tên vai trò của bạn</span>
              <input
                id="chat-persona-input"
                class="input-field input-compact select-auto"
                value="${escapeAttr(persona)}"
                placeholder="Tên xưng hô..."
              />
            </div>
            <button type="button" class="chat-settings-row" data-msg-subview="models">
              <span>Mô hình chat</span>
              <span class="chat-settings-val">${escapeHtml(currentModel.badge)} ${iconSvg("chevronRight", 15)}</span>
            </button>
            <button type="button" class="chat-settings-row" data-msg-action="toggle-thoughts">
              <span>Suy nghĩ bên trong (💭)</span>
              <span class="chat-toggle-switch ${this.prefs.includeThoughts ? "is-on" : ""}"></span>
            </button>
            <button type="button" class="chat-settings-row" data-msg-action="toggle-intimacy">
              <span>Chế độ Thân thiết</span>
              <span class="chat-toggle-switch ${this.prefs.intimacyMode ? "is-on" : ""}"></span>
            </button>
          </div>

          <div class="chat-settings-group">
            <button type="button" class="chat-settings-row" data-msg-action="cycle-bg">
              <span>Cài đặt hình nền trò chuyện</span>
              <span class="chat-settings-val">${escapeHtml(bgLabel)} ${iconSvg("chevronRight", 15)}</span>
            </button>
            <button type="button" class="chat-settings-row" data-msg-action="cycle-font">
              <span>Phông chữ khung chat</span>
              <span class="chat-settings-val">${escapeHtml(fsLabel)} ${iconSvg("chevronRight", 15)}</span>
            </button>
            <button type="button" class="chat-settings-row" data-msg-subview="memory">
              <span>Nhật ký &amp; Bộ nhớ ngữ cảnh</span>
              <span class="chat-settings-val">${iconSvg("chevronRight", 15)}</span>
            </button>
          </div>

          <div class="chat-settings-group">
            <button type="button" class="chat-settings-row" data-msg-subview="history">
              <span>Tìm kiếm &amp; Lịch sử trò chuyện</span>
              <span class="chat-settings-val">${thread.length} tin ${iconSvg("chevronRight", 15)}</span>
            </button>
            <button type="button" class="chat-settings-row text-danger" data-msg-action="reset-chat">
              <span>Bắt đầu Trò chuyện Mới</span>
              <span class="chat-settings-val">${iconSvg("refreshCw", 15)}</span>
            </button>
          </div>
        </div>
      `;
    }

    if (this.subView === "memory") {
      const memText = this.prefs.memoryByChar?.[activeChar.id] ?? "";
      const journalText = this.prefs.journalByChar?.[activeChar.id] ?? "";
      return `
        <div class="chat-subview-head">
          <button type="button" class="chat-icon-btn" data-msg-subview="chat" aria-label="Quay lại">
            ${iconSvg("chevronLeft", 19)}
          </button>
          <h3 class="chat-subview-title font-display">Nhật ký &amp; Bộ nhớ (${escapeHtml(shortName)})</h3>
          <span class="admin-meta-text">Tự động lưu</span>
        </div>
        <div class="chat-subview-body">
          <div class="subtle-box stack-2">
            <label class="field-label-sm no-margin" for="chat-memory-input">Bộ nhớ ngữ cảnh gửi kèm AI</label>
            <p class="admin-meta-text no-margin">Ghi bối cảnh, mối quan hệ hoặc chi tiết bạn muốn ${escapeHtml(shortName)} luôn nhớ khi trả lời.</p>
            <textarea id="chat-memory-input" class="textarea-field textarea-sm" placeholder="VD: Hôm nay là sinh nhật của nhân vật, hai người đang ở quán cà phê...">${escapeHtml(memText)}</textarea>
          </div>
          <div class="subtle-box stack-2">
            <label class="field-label-sm no-margin" for="chat-journal-input">Nhật ký riêng của bạn</label>
            <textarea id="chat-journal-input" class="textarea-field textarea-sm" placeholder="Ghi lại những khoảnh khắc đáng nhớ trong câu chuyện...">${escapeHtml(journalText)}</textarea>
          </div>
        </div>
      `;
    }

    // history subview
    const hq = this.historySearchQuery.trim().toLowerCase();
    const matched = hq
      ? thread.filter((m) => m.text.toLowerCase().includes(hq))
      : thread;
    const totalUser = thread.filter((m) => m.sender === "user").length;
    const totalChar = thread.filter((m) => m.sender === "character").length;
    return `
      <div class="chat-subview-head">
        <button type="button" class="chat-icon-btn" data-msg-subview="chat" aria-label="Quay lại">
          ${iconSvg("chevronLeft", 19)}
        </button>
        <h3 class="chat-subview-title font-display">Lịch sử &amp; Tóm tắt</h3>
        <button type="button" class="btn btn-outline btn-sm" data-msg-action="reset-chat">Làm mới</button>
      </div>
      <div class="chat-subview-body">
        <div class="subtle-box row-between flex-wrap-gap-sm">
          <span class="text-body-sm">Tổng: <strong>${thread.length}</strong> dòng (${totalUser} bạn · ${totalChar} ${escapeHtml(shortName)})</span>
        </div>
        <input
          id="chat-history-search"
          type="search"
          class="input-field input-compact"
          placeholder="Tìm từ khóa trong cuộc trò chuyện..."
          value="${escapeAttr(this.historySearchQuery)}"
        />
        <ul class="divider-list">
          ${matched.length === 0
            ? `<li class="admin-list-item empty-state-muted">Không có tin nhắn khớp từ khóa.</li>`
            : matched.slice().reverse().map((m) => `
                <li class="admin-list-item stack-1">
                  <div class="row-between">
                    <strong class="admin-item-title-sm">${m.sender === "user" ? "Bạn" : m.sender === "system" ? "Hệ thống" : escapeHtml(shortName)}</strong>
                    <span class="admin-item-meta font-mono-num">${escapeHtml(m.createdAt)}</span>
                  </div>
                  <div class="text-body-sm">${escapeHtml(m.text.replace(/\[THOUGHT\][\s\S]*?\[\/THOUGHT\]/gi, "").slice(0, 220))}</div>
                </li>
              `).join("")}
        </ul>
      </div>
    `;
  }

  syncComposer(container, activeChar) {
    const inputEl = container.querySelector("#chat-draft-input");
    const sendBtn = container.querySelector("#chat-send-btn");
    const toolsBtn = container.querySelector("#chat-tools-toggle-btn");
    const ideaBtn = container.querySelector("#chat-starters-toggle-btn");
    if (inputEl) {
      const shortName = activeChar.name.split("—")[0].trim();
      const nextPlaceholder = `Nhắn tin với ${shortName}...`;
      if (inputEl.placeholder !== nextPlaceholder) inputEl.placeholder = nextPlaceholder;
      if (inputEl.value !== this.draft) inputEl.value = this.draft;
      inputEl.disabled = this.sending;
      this.autoResizeInput(inputEl);
    }
    if (sendBtn) {
      sendBtn.disabled = this.sending || !this.draft.trim();
    }
    if (toolsBtn) {
      toolsBtn.classList.toggle("is-active", this.showToolsDrawer);
      toolsBtn.setAttribute("aria-expanded", this.showToolsDrawer ? "true" : "false");
      toolsBtn.innerHTML = iconSvg(this.showToolsDrawer ? "x" : "plus", 18);
    }
    if (ideaBtn) {
      ideaBtn.classList.toggle("is-active", this.showStarters);
      ideaBtn.setAttribute("aria-pressed", this.showStarters ? "true" : "false");
    }
  }

  autoResizeInput(el) {
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 112)}px`;
  }

  getBgClass(props) {
    return props.chatBgId === "bg_cloud"
      ? "bg-cloud"
      : props.chatBgId === "bg_mint_garden"
        ? "bg-mint"
        : props.chatBgId === "bg_starlight"
          ? "bg-starlight"
          : "";
  }

  getFontSizeClass() {
    if (this.prefs.fontSize === "sm") return "fs-sm";
    if (this.prefs.fontSize === "lg") return "fs-lg";
    return "fs-md";
  }

  updateSlotsInPlace(container, props, activeChar) {
    const root = container.querySelector("#chat-layout-root");
    if (!root) return false;

    if (root.dataset.mobilePane !== this.mobilePane) {
      root.dataset.mobilePane = this.mobilePane;
    }

    const thread = ensureInitialConversation(props.conversations, activeChar);
    const bgClass = this.getBgClass(props);
    const fsClass = this.getFontSizeClass();

    const chromeEl = container.querySelector("#chat-main-chrome");
    const subviewEl = container.querySelector("#chat-subview-slot");
    if (chromeEl && subviewEl) {
      const inChat = this.subView === "chat";
      chromeEl.classList.toggle("is-hidden", !inChat);
      subviewEl.classList.toggle("is-hidden", inChat);
      if (!inChat) {
        const subKey = `${this.subView}:${activeChar.id}:${this.draftModelId || ""}:${this.modelFilterTab}:${this.prefs.modelPreset}:${this.prefs.includeThoughts}:${this.prefs.intimacyMode}:${this.prefs.fontSize}:${props.chatBgId || ""}:${props.wallet.diamonds}:${thread.length}:${this.historySearchQuery}:${this.prefs.affinityByChar?.[activeChar.id] ?? ""}`;
        if (this.slotKeys.subview !== subKey) {
          const prevSubScroll = subviewEl.querySelector(".chat-subview-body")?.scrollTop ?? 0;
          subviewEl.innerHTML = this.buildSubviewHtml(props, activeChar);
          const nextBody = subviewEl.querySelector(".chat-subview-body");
          if (nextBody && prevSubScroll > 0) nextBody.scrollTop = prevSubScroll;
          this.slotKeys.subview = subKey;
        }
      }
    }

    const quotaEl = container.querySelector("#chat-quota-label");
    if (quotaEl) {
      quotaEl.textContent = `${props.dailyChatCount}/${props.dailyChatLimit} lượt`;
      quotaEl.classList.toggle("is-limit", props.dailyChatCount >= props.dailyChatLimit);
    }

    const listEl = container.querySelector("#chat-sidebar-list");
    if (listEl) {
      const threadsKey = [
        activeChar.id,
        this.searchQuery,
        props.characters.map((c) => {
          const last = props.conversations[c.id]?.slice(-1)[0];
          return `${c.id}:${c.avatarUrl || ""}:${last?.id || ""}:${last?.text?.length || 0}`;
        }).join("|")
      ].join("#");
      if (this.slotKeys.threads !== threadsKey) {
        const prevListScroll = listEl.scrollTop;
        listEl.innerHTML = this.buildThreadsHtml(props, activeChar);
        listEl.scrollTop = prevListScroll;
        this.slotKeys.threads = threadsKey;
      }
    }

    const headerEl = container.querySelector("#chat-main-header");
    if (headerEl) {
      const headerKey = `${activeChar.id}:${activeChar.avatarUrl || ""}:${this.prefs.modelPreset}:${this.showHtmlPanel}`;
      if (this.slotKeys.header !== headerKey) {
        headerEl.innerHTML = this.buildHeaderHtml(activeChar);
        this.slotKeys.header = headerKey;
      }
    }

    const affBarEl = container.querySelector("#chat-affinity-bar");
    if (affBarEl) {
      const score = this.getAffinityScore(activeChar.id, thread, activeChar);
      const affKey = `${activeChar.id}:${score}`;
      if (this.slotKeys.affinity !== affKey) {
        affBarEl.innerHTML = this.buildAffinityBarHtml(activeChar, thread);
        this.slotKeys.affinity = affKey;
      }
    }

    const htmlSlot = container.querySelector("#chat-html-panel-slot");
    if (htmlSlot) {
      const htmlKey = `${activeChar.id}:${this.showHtmlPanel}:${activeChar.htmlContent?.length || 0}`;
      if (this.slotKeys.html !== htmlKey) {
        htmlSlot.innerHTML = this.buildHtmlPanel(activeChar);
        this.slotKeys.html = htmlKey;
      }
    }

    const msgBox = container.querySelector("#chat-messages-scroll");
    if (msgBox) {
      const nextMsgClass = `chat-messages ${bgClass} ${fsClass}`.trim();
      if (msgBox.className !== nextMsgClass) msgBox.className = nextMsgClass;

      const lastMsg = thread[thread.length - 1];
      const msgKey = `${activeChar.id}:${thread.length}:${lastMsg?.id || ""}:${this.sending}:${this.copiedMsgId || ""}:${this.prefs.includeThoughts}:${(this.prefs.likedMsgIds ?? []).length}:${activeChar.avatarUrl || ""}`;
      const shouldScrollBottom =
        this.lastRenderedCharId !== activeChar.id ||
        thread.length > (this.lastRenderedThreadLen ?? -1) ||
        this.sending;

      if (this.slotKeys.messages !== msgKey) {
        const prevScrollTop = msgBox.scrollTop;
        msgBox.innerHTML = this.buildMessagesHtml(props, activeChar, thread);
        msgBox.scrollTop = shouldScrollBottom ? msgBox.scrollHeight : prevScrollTop;
        this.slotKeys.messages = msgKey;
      }
      this.lastRenderedCharId = activeChar.id;
      this.lastRenderedThreadLen = thread.length;
    }

    const giftSlot = container.querySelector("#chat-gift-tray-slot");
    if (giftSlot) {
      const giftKey = `${this.showGiftTray}:${props.wallet.diamonds}:${props.wallet.gold}:${JSON.stringify(props.giftCounts)}`;
      if (this.slotKeys.gift !== giftKey) {
        giftSlot.innerHTML = this.buildGiftTrayHtml(props);
        this.slotKeys.gift = giftKey;
      }
    }

    const starterSlot = container.querySelector("#chat-starters-slot");
    if (starterSlot) {
      const starterKey = `${activeChar.id}:${this.showStarters}:${thread.length <= 1}:${this.sending}`;
      if (this.slotKeys.starters !== starterKey) {
        starterSlot.innerHTML = this.buildStartersHtml(activeChar, thread);
        this.slotKeys.starters = starterKey;
      }
    }

    const toolsSlot = container.querySelector("#chat-tools-drawer-slot");
    if (toolsSlot) {
      const isFav = (props.favoriteIds ?? []).includes(activeChar.id);
      const toolsKey = `${activeChar.id}:${this.showToolsDrawer}:${this.showHtmlPanel}:${this.showGiftTray}:${this.prefs.includeThoughts}:${isFav}`;
      if (this.slotKeys.tools !== toolsKey) {
        toolsSlot.innerHTML = this.buildToolsDrawerHtml(props, activeChar);
        this.slotKeys.tools = toolsKey;
      }
    }

    const errorSlot = container.querySelector("#chat-error-slot");
    if (errorSlot) {
      const errorKey = `${this.sendError || ""}:${this.sendErrorCode || ""}`;
      if (this.slotKeys.error !== errorKey) {
        errorSlot.innerHTML = this.buildErrorBannerHtml();
        this.slotKeys.error = errorKey;
      }
    }

    this.syncComposer(container, activeChar);
    return true;
  }

  render(container, props) {
    this.props = props;
    if (!this.bound) {
      this.bindEvents(container);
      this.bound = true;
    }

    const activeChar = this.getActiveChar(props);
    if (!activeChar) {
      this.slotKeys = {};
      container.innerHTML = messagesEmptyTemplate;
      return;
    }

    if (this.lastRenderedCharId && this.lastRenderedCharId !== activeChar.id) {
      this.mobilePane = "chat";
      this.subView = "chat";
    }

    if (this.updateSlotsInPlace(container, props, activeChar)) {
      return;
    }

    const thread = ensureInitialConversation(props.conversations, activeChar);
    const bgClass = this.getBgClass(props);
    const fsClass = this.getFontSizeClass();
    const shortName = activeChar.name.split("—")[0].trim();
    const inChat = this.subView === "chat";

    this.slotKeys = {};
    container.innerHTML = renderTemplate(messagesTemplate, {
      mobilePane: this.mobilePane,
      dailyChatCount: String(props.dailyChatCount),
      dailyChatLimit: String(props.dailyChatLimit),
      searchIcon: iconSvg("search", 15),
      searchAttr: escapeAttr(this.searchQuery),
      threadsHtml: this.buildThreadsHtml(props, activeChar),
      chromeHiddenClass: inChat ? "" : "is-hidden",
      subviewHiddenClass: inChat ? "is-hidden" : "",
      subviewHtml: this.buildSubviewHtml(props, activeChar),
      mainHeaderHtml: this.buildHeaderHtml(activeChar),
      affinityBarHtml: this.buildAffinityBarHtml(activeChar, thread),
      htmlPanelHtml: this.buildHtmlPanel(activeChar),
      bgClass,
      fontSizeClass: fsClass,
      messagesHtml: this.buildMessagesHtml(props, activeChar, thread),
      giftTrayHtml: this.buildGiftTrayHtml(props),
      startersHtml: this.buildStartersHtml(activeChar, thread),
      errorBannerHtml: this.buildErrorBannerHtml(),
      toolsBtnActiveClass: this.showToolsDrawer ? "is-active" : "",
      toolsExpandedAttr: this.showToolsDrawer ? "true" : "false",
      toolsToggleIcon: iconSvg(this.showToolsDrawer ? "x" : "plus", 18),
      shortNameAttr: escapeAttr(shortName),
      draftText: escapeHtml(this.draft),
      disabledAttr: this.sending ? "disabled" : "",
      startersBtnActiveClass: this.showStarters ? "is-active" : "",
      startersExpandedAttr: this.showStarters ? "true" : "false",
      ideaIcon: iconSvg("lightbulb", 17),
      sendDisabledAttr: this.sending || !this.draft.trim() ? "disabled" : "",
      sendIcon: iconSvg("send", 16),
      toolsDrawerHtml: this.buildToolsDrawerHtml(props, activeChar)
    });

    const quotaEl = container.querySelector("#chat-quota-label");
    if (quotaEl) {
      quotaEl.classList.toggle("is-limit", props.dailyChatCount >= props.dailyChatLimit);
    }

    const msgBox = container.querySelector("#chat-messages-scroll");
    if (msgBox) {
      msgBox.scrollTop = msgBox.scrollHeight;
    }
    this.lastRenderedCharId = activeChar.id;
    this.lastRenderedThreadLen = thread.length;
    this.autoResizeInput(container.querySelector("#chat-draft-input"));
  }

  async submitText(container, text, preserveDraft = false) {
    const activeChar = this.getActiveChar(this.props);
    const clean = text.trim();
    if (!activeChar || !clean || this.sending) return;
    this.sending = true;
    this.sendError = null;
    this.sendErrorCode = null;
    this.showToolsDrawer = false;
    this.showStarters = false;
    if (!preserveDraft) this.draft = "";
    this.updateSlotsInPlace(container, this.props, activeChar);
    const res = await this.props.onSendMessage(
      activeChar.id,
      clean,
      this.getChatOptionsFor(activeChar.id)
    );
    this.sending = false;
    if (!res.ok) {
      this.sendError = res.error ?? "Không thể gửi tin nhắn.";
      this.sendErrorCode = res.code ?? null;
      if (!preserveDraft) this.draft = clean;
    } else {
      this.bumpAffinity(activeChar.id, 4);
    }
    const latestActive = this.getActiveChar(this.props);
    if (latestActive) {
      this.updateSlotsInPlace(container, this.props, latestActive);
      container.querySelector("#chat-draft-input")?.focus();
    }
  }

  bindEvents(container) {
    container.addEventListener("click", async (e) => {
      const target = e.target;
      const activeChar = this.getActiveChar(this.props);

      const selectBtn = target.closest("[data-msg-select]");
      if (selectBtn?.dataset.msgSelect) {
        this.sendError = null;
        this.sendErrorCode = null;
        this.showHtmlPanel = false;
        this.showToolsDrawer = false;
        this.subView = "chat";
        this.mobilePane = "chat";
        const root = container.querySelector("#chat-layout-root");
        if (root) root.dataset.mobilePane = "chat";
        this.props.onSelectConversation(selectBtn.dataset.msgSelect);
        return;
      }

      const subviewBtn = target.closest("[data-msg-subview]");
      if (subviewBtn?.dataset.msgSubview && activeChar) {
        const nextView = subviewBtn.dataset.msgSubview;
        if (nextView === "models") {
          this.draftModelId = this.prefs.modelPreset;
        }
        this.subView = nextView;
        this.showToolsDrawer = false;
        this.slotKeys.subview = "";
        this.updateSlotsInPlace(container, this.props, activeChar);
        return;
      }

      const modelTabBtn = target.closest("[data-msg-modeltab]");
      if (modelTabBtn?.dataset.msgModeltab && activeChar) {
        this.modelFilterTab = modelTabBtn.dataset.msgModeltab;
        this.updateSlotsInPlace(container, this.props, activeChar);
        return;
      }

      const pickModelBtn = target.closest("[data-msg-pickmodel]");
      if (pickModelBtn?.dataset.msgPickmodel && activeChar) {
        this.draftModelId = pickModelBtn.dataset.msgPickmodel;
        this.updateSlotsInPlace(container, this.props, activeChar);
        return;
      }

      const heartBtn = target.closest("[data-msg-heart]");
      if (heartBtn?.dataset.msgHeart && activeChar) {
        const msgId = heartBtn.dataset.msgHeart;
        const liked = new Set(this.prefs.likedMsgIds ?? []);
        if (liked.has(msgId)) liked.delete(msgId);
        else liked.add(msgId);
        this.prefs.likedMsgIds = Array.from(liked);
        this.savePrefs();
        this.updateSlotsInPlace(container, this.props, activeChar);
        return;
      }

      const starterBtn = target.closest("[data-msg-starter]");
      if (starterBtn?.dataset.msgStarter) {
        await this.submitText(container, starterBtn.dataset.msgStarter);
        return;
      }

      const copyBtn = target.closest("[data-msg-copy]");
      if (copyBtn?.dataset.msgCopy && activeChar) {
        const thread = ensureInitialConversation(this.props.conversations, activeChar);
        const msg = thread.find((m) => m.id === copyBtn.dataset.msgCopy);
        const cleanCopy = (msg?.text ?? "").replace(/\[THOUGHT\][\s\S]*?\[\/THOUGHT\]/gi, "").trim();
        let copied = false;
        if (cleanCopy && navigator.clipboard?.writeText) {
          try {
            await navigator.clipboard.writeText(cleanCopy);
            copied = true;
          } catch {
            copied = false;
          }
        }
        if (!copied && cleanCopy) {
          try {
            const ta = document.createElement("textarea");
            ta.value = cleanCopy;
            ta.setAttribute("readonly", "");
            ta.style.position = "fixed";
            ta.style.opacity = "0";
            document.body.appendChild(ta);
            ta.select();
            copied = document.execCommand("copy");
            document.body.removeChild(ta);
          } catch {
            copied = false;
          }
        }
        if (!copied) return;
        this.copiedMsgId = copyBtn.dataset.msgCopy;
        this.updateSlotsInPlace(container, this.props, activeChar);
        if (this.copiedTimer) window.clearTimeout(this.copiedTimer);
        this.copiedTimer = window.setTimeout(() => {
          this.copiedMsgId = null;
          const cur = this.getActiveChar(this.props);
          if (cur) this.updateSlotsInPlace(container, this.props, cur);
        }, 1400);
        return;
      }

      const actionBtn = target.closest("[data-msg-action]");
      if (actionBtn?.dataset.msgAction && activeChar) {
        const thread = ensureInitialConversation(this.props.conversations, activeChar);
        switch (actionBtn.dataset.msgAction) {
          case "back":
            if (window.innerWidth < 820) {
              this.mobilePane = "list";
              this.showToolsDrawer = false;
              this.updateSlotsInPlace(container, this.props, activeChar);
            } else {
              this.props.onGoExplore();
            }
            break;
          case "explore":
            this.props.onGoExplore();
            break;
          case "wallet":
            this.props.onOpenWallet();
            break;
          case "vip":
            this.props.onOpenVip();
            break;
          case "view-char":
            if (this.props.onSelectCharacter) this.props.onSelectCharacter(activeChar);
            break;
          case "dismiss-error":
            this.sendError = null;
            this.sendErrorCode = null;
            this.updateSlotsInPlace(container, this.props, activeChar);
            break;
          case "toggle-gift":
            this.showGiftTray = !this.showGiftTray;
            this.showToolsDrawer = false;
            this.updateSlotsInPlace(container, this.props, activeChar);
            break;
          case "toggle-html":
            this.showHtmlPanel = !this.showHtmlPanel;
            this.showToolsDrawer = false;
            this.updateSlotsInPlace(container, this.props, activeChar);
            break;
          case "toggle-tools":
            this.showToolsDrawer = !this.showToolsDrawer;
            if (this.showToolsDrawer) this.showGiftTray = false;
            this.updateSlotsInPlace(container, this.props, activeChar);
            break;
          case "toggle-starters":
            this.showStarters = !this.showStarters;
            this.updateSlotsInPlace(container, this.props, activeChar);
            break;
          case "toggle-thoughts":
            this.prefs.includeThoughts = !this.prefs.includeThoughts;
            this.savePrefs();
            this.updateSlotsInPlace(container, this.props, activeChar);
            break;
          case "toggle-intimacy":
            this.prefs.intimacyMode = !this.prefs.intimacyMode;
            this.savePrefs();
            this.updateSlotsInPlace(container, this.props, activeChar);
            break;
          case "toggle-fav":
            if (this.props.onToggleFavorite) this.props.onToggleFavorite(activeChar.id);
            break;
          case "apply-model":
            if (this.draftModelId) {
              this.prefs.modelPreset = this.draftModelId;
              this.savePrefs();
            }
            this.subView = "chat";
            this.slotKeys.subview = "";
            this.updateSlotsInPlace(container, this.props, activeChar);
            break;
          case "cycle-font": {
            const order = ["sm", "md", "lg"];
            const next = order[(order.indexOf(this.prefs.fontSize || "md") + 1) % order.length];
            this.prefs.fontSize = next;
            this.savePrefs();
            this.updateSlotsInPlace(container, this.props, activeChar);
            break;
          }
          case "cycle-bg": {
            const bgIds = ["bg_cloud", "bg_mint_garden", "bg_starlight"];
            const ownedBgs = (this.props.shopItems ?? []).filter(
              (i) => i.category === "chat_bg" && ((this.props.inventoryItemIds ?? []).includes(i.id) || i.price === 0)
            );
            if (ownedBgs.length === 0) {
              if (this.props.onOpenShop) this.props.onOpenShop();
              break;
            }
            const curIdx = ownedBgs.findIndex((b) => b.id === this.props.chatBgId);
            const nextBg = ownedBgs[(curIdx + 1) % ownedBgs.length];
            if (nextBg && this.props.onEquipItem && bgIds.includes(nextBg.id)) {
              await this.props.onEquipItem(nextBg);
              this.updateSlotsInPlace(container, this.props, activeChar);
            }
            break;
          }
          case "continue":
            await this.submitText(container, "(Tiếp tục diễn biến vừa rồi một cách tự nhiên)", true);
            break;
          case "regenerate": {
            const lastUser = [...thread].reverse().find((m) => m.sender === "user");
            await this.submitText(
              container,
              lastUser?.text ?? "Hãy trả lời lại lời chào mở đầu theo cách mới thú vị hơn nhé!",
              true
            );
            break;
          }
          case "reset-chat":
            if (this.props.onResetConversation) {
              await this.props.onResetConversation(activeChar.id);
              this.subView = "chat";
              this.slotKeys.subview = "";
              this.updateSlotsInPlace(container, this.props, activeChar);
            }
            break;
        }
        return;
      }

      const giftBtn = target.closest("[data-msg-gift]");
      if (giftBtn?.dataset.msgGift && activeChar) {
        const gift = this.getGiftCatalog().find((g) => g.id === giftBtn.dataset.msgGift);
        if (!gift) return;
        const res = await this.props.onSendGift(activeChar.id, gift);
        if (!res.ok) {
          const reason = res.reason ?? "Không thể tặng quà.";
          this.sendError = reason;
          this.sendErrorCode = /không đủ|số dư|vàng|kim cương/i.test(reason) ? "INSUFFICIENT_BALANCE" : null;
        } else {
          this.sendError = null;
          this.sendErrorCode = null;
          this.showGiftTray = false;
          this.bumpAffinity(activeChar.id, 20);
        }
        this.updateSlotsInPlace(container, this.props, activeChar);
        return;
      }

      const reportBtn = target.closest("[data-msg-report]");
      if (reportBtn?.dataset.msgReport && activeChar) {
        const res = await this.props.onReportChat(
          activeChar.id,
          "Nội dung chưa phù hợp",
          reportBtn.dataset.msgReport,
          reportBtn.dataset.msgExcerpt
        );
        if (!res.ok) {
          this.sendError = res.error ?? "Không thể gửi báo cáo.";
          this.sendErrorCode = null;
          this.updateSlotsInPlace(container, this.props, activeChar);
        }
      }
    });

    container.addEventListener("input", (e) => {
      const target = e.target;
      const activeChar = this.getActiveChar(this.props);
      if (target.id === "chat-draft-input") {
        this.draft = target.value;
        this.autoResizeInput(target);
        const sendBtn = container.querySelector("#chat-send-btn");
        if (sendBtn) sendBtn.disabled = this.sending || !this.draft.trim();
        return;
      }
      if (target.id === "chat-thread-search" && activeChar) {
        this.searchQuery = target.value;
        this.updateSlotsInPlace(container, this.props, activeChar);
        return;
      }
      if (target.id === "chat-history-search" && activeChar) {
        this.historySearchQuery = target.value;
        this.updateSlotsInPlace(container, this.props, activeChar);
        return;
      }
      if (target.id === "chat-persona-input") {
        this.prefs.personaName = target.value;
        this.savePrefs();
        return;
      }
      if (target.id === "chat-memory-input" && activeChar) {
        this.prefs.memoryByChar = {
          ...(this.prefs.memoryByChar || {}),
          [activeChar.id]: target.value
        };
        this.savePrefs();
        return;
      }
      if (target.id === "chat-journal-input" && activeChar) {
        this.prefs.journalByChar = {
          ...(this.prefs.journalByChar || {}),
          [activeChar.id]: target.value
        };
        this.savePrefs();
      }
    });

    container.addEventListener("keydown", (e) => {
      const target = e.target;
      if (target.id === "chat-draft-input" && e.key === "Enter" && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        this.submitText(container, this.draft);
      }
    });

    container.addEventListener("submit", async (e) => {
      const form = e.target.closest("form[data-msg-form]");
      if (!form) return;
      e.preventDefault();
      await this.submitText(container, this.draft);
    });
  }
}

export {
  MessagesPage
};
