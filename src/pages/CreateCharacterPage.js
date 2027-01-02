import { PRESET_AVATARS } from "../data/mockSeed";
import { escapeAttr, escapeHtml, sanitizeUrl } from "../app/dom";
import { iconSvg } from "../app/icons";
import { parseTemplateBundle, renderTemplate } from "../app/template";
import { listCharacterDrafts, MAX_CREATOR_DRAFTS, saveCharacterDraft } from "../services/creatorAnalytics";
import { safeReadStorage, safeWriteStorage } from "../services/storageService";
import createBundle from "../templates/create-character.html?raw";

const {
  "create-character-page": createTemplate,
  "starter-character": starterHtmlTemplate,
  "cr-preset-weather-music": weatherMusicPresetTemplate,
  "cr-preset-status-card": statusCardPresetTemplate,
  "cr-sec-basic": secBasicTemplate,
  "cr-sec-public": secPublicTemplate,
  "cr-sec-personality": secPersonalityTemplate,
  "cr-sec-decorator": secDecoratorTemplate,
  "cr-sec-opening": secOpeningTemplate,
  "cr-sec-advanced": secAdvancedTemplate,
  "cr-preview-menu": previewMenuTemplate,
  "cr-preview-character": previewCharacterTemplate,
  "cr-preview-chat": previewChatTemplate
} = parseTemplateBundle(createBundle);

const DRAFT_STORAGE_KEY = "mintori_create_draft_v1";

const CATEGORIES = [
  "Bạn đồng hành",
  "Đời thường",
  "Giả tưởng",
  "Học tập",
  "Tương tác HTML"
];

const SUGGESTED_TAGS = [
  "Thân thiện",
  "Tích cực",
  "Lãng mạn",
  "Giả tưởng",
  "Học đường",
  "Chữa lành",
  "Hài hước",
  "Tương tác HTML"
];

const HTML_DECOR_PRESETS = [
  {
    id: "mintori_wish",
    name: "Thiệp Lời Chúc Mintori",
    html: starterHtmlTemplate
  },
  {
    id: "weather_music",
    name: "Hộp Nhạc Thời Tiết",
    html: weatherMusicPresetTemplate
  },
  {
    id: "status_card",
    name: "Thẻ Trạng Thái Nhân Vật",
    html: statusCardPresetTemplate
  }
];

function getDefaultDraft() {
  return {
    charType: "standard",
    name: "",
    avatarUrl: PRESET_AVATARS[0]?.url ?? "",
    gender: "Nữ",
    age: "",
    job: "",
    tags: ["Thân thiện", "Tích cực"],
    slogan: "",
    creatorNote: "",
    chatBgId: "bg_default",
    publicInfo: "",
    personality: "",
    personalityExpand: "off",
    htmlContent: starterHtmlTemplate,
    backstory: "",
    greeting: "Chào bạn! Rất vui được trò chuyện cùng bạn hôm nay.",
    statusBeforeOn: false,
    statusBeforeText: "Ngày: Hôm nay\nSuy nghĩ bên trong: Hồi hộp chờ xem bạn sẽ nói gì.\nTrang phục: Áo khoác nhẹ màu xanh nhạt",
    statusAfterOn: false,
    statusAfterText: "Ngày: Hôm nay\nSuy nghĩ bên trong: Cảm thấy cuộc trò chuyện rất thú vị.\nTrang phục: Áo khoác nhẹ màu xanh nhạt",
    category: "Bạn đồng hành",
    isPublic: true,
    shareLinkOnly: false,
    originType: "original",
    ageLimit: "all",
    notifyFollowers: true,
    allowComments: true,
    showLeaderboard: true,
    watermark: false
  };
}

class CreateCharacterPage {
  constructor() {
    const savedRes = safeReadStorage(DRAFT_STORAGE_KEY, null);
    const savedDraft = savedRes?.data && typeof savedRes.data === "object" ? savedRes.data : null;
    this.activeDraftId = savedDraft?.draftId ? String(savedDraft.draftId) : "";
    this.state = {
      ...getDefaultDraft(),
      ...(savedDraft || {})
    };
    if (!Array.isArray(this.state.tags)) {
      this.state.tags = ["Thân thiện", "Tích cực"];
    }
    this.openSections = {
      basic: true,
      public: false,
      personality: false,
      decorator: false,
      opening: false,
      advanced: false
    };
    this.showTagPicker = false;
    this.customTagDraft = "";
    this.showHtmlGuide = false;
    this.showHtmlPresets = false;
    this.previewMode = "none"; // none | menu | character | chat
    this.errorMsg = null;
    this.createdChar = null;
    this.uploading = false;
    this.submitting = false;
    this.htmlPreviewTimer = null;
    this.autosaveTimer = null;
    this.needsFullRehydrate = false;
    this.bound = false;
    this.props = null;
  }

  persistDraft() {
    safeWriteStorage(DRAFT_STORAGE_KEY, {
      ...this.state,
      draftId: this.activeDraftId || ""
    });
  }

  loadDraft(draft) {
    if (!draft || typeof draft !== "object") return;
    this.activeDraftId = String(draft.draftId || "");
    this.state = {
      ...getDefaultDraft(),
      ...draft
    };
    if (!Array.isArray(this.state.tags)) {
      this.state.tags = ["Thân thiện", "Tích cực"];
    }
    this.createdChar = null;
    this.errorMsg = null;
    this.openSections.basic = true;
    this.openSections.decorator = this.state.charType === "html";
    this.needsFullRehydrate = true;
    this.persistDraft();
  }

  saveToDraftsLibrary(container) {
    const res = saveCharacterDraft(this.state, this.activeDraftId);
    this.activeDraftId = res.savedDraft.draftId;
    this.persistDraft();
    const countLabel = container?.querySelector("#cr-drafts-count-label");
    if (countLabel) {
      countLabel.textContent = `Bản nháp (${res.drafts.length}/${MAX_CREATOR_DRAFTS})`;
    }
    const badge = container?.querySelector("#cr-autosave-badge");
    if (badge) {
      badge.textContent = res.reachedLimit
        ? `Kho nháp đã đầy ${MAX_CREATOR_DRAFTS}/${MAX_CREATOR_DRAFTS}`
        : `Đã lưu vào Bản nháp (${res.drafts.length}/${MAX_CREATOR_DRAFTS})`;
      if (this.autosaveTimer) window.clearTimeout(this.autosaveTimer);
      this.autosaveTimer = window.setTimeout(() => {
        badge.textContent = "Tự động lưu: bật";
      }, 2200);
    }
    this.props?.onShowToast?.(
      res.reachedLimit
        ? `Đã đạt tối đa ${MAX_CREATOR_DRAFTS} bản nháp — hệ thống giữ 50 bản mới nhất.`
        : `Đã lưu "${this.state.name.trim() || "Nhân vật chưa đặt tên"}" vào Bản nháp (${res.drafts.length}/${MAX_CREATOR_DRAFTS})`
    );
  }

  scheduleDraftSave(container) {
    this.persistDraft();
    const badge = container?.querySelector("#cr-autosave-badge");
    if (badge) {
      badge.textContent = "Đã tự động lưu";
      if (this.autosaveTimer) window.clearTimeout(this.autosaveTimer);
      this.autosaveTimer = window.setTimeout(() => {
        badge.textContent = "Tự động lưu: bật";
      }, 1200);
    }
  }

  getSectionsMeta() {
    const list = [
      { id: "basic", title: "Cài đặt cơ bản", required: true },
      { id: "public", title: "Thông tin công khai", required: true },
      { id: "personality", title: "Tính cách", required: true }
    ];
    if (this.state.charType === "html") {
      list.push({ id: "decorator", title: "Trang trí mã", required: true });
    }
    list.push({ id: "opening", title: "Cuộc đối thoại mở đầu", required: true });
    list.push({ id: "advanced", title: "Cài đặt nâng cao", required: true });
    return list;
  }

  buildBannersHtml() {
    const parts = [];
    if (this.createdChar) {
      parts.push(`
        <div class="alert alert-success alert-wrap">
          <span>Đã tạo nhân vật "${escapeHtml(this.createdChar.name)}" thành công!</span>
          <div class="row-wrap">
            <button type="button" class="btn btn-primary btn-sm" data-cr-action="chat-created">Chat ngay</button>
            <button type="button" class="btn btn-outline btn-sm" data-cr-action="go-explore">Xem Khám phá</button>
          </div>
        </div>
      `);
    }
    if (this.errorMsg) {
      parts.push(`<div class="alert alert-error"><span>${escapeHtml(this.errorMsg)}</span></div>`);
    }
    return parts.join("");
  }

  buildSectionBodyHtml(secId) {
    const s = this.state;
    const avatarSrc = sanitizeUrl(s.avatarUrl);
    const canUpload = Boolean(this.props?.onUploadAvatar);

    if (secId === "basic") {
      return renderTemplate(secBasicTemplate, {
        nameAttr: escapeAttr(s.name),
        nameLen: String(s.name.length),
        avatarInnerHtml: avatarSrc
          ? `<img src="${escapeAttr(avatarSrc)}" alt="Avatar" referrerpolicy="no-referrer" />`
          : `<span class="text-muted">${iconSvg("camera", 28)}</span>`,
        uploadBadgeHtml: canUpload
          ? `<label class="cr-avatar-cam-badge" title="Tải ảnh lên">${iconSvg("camera", 14)}<input id="cr-avatar-file" type="file" accept="image/png,image/jpeg,image/webp" hidden ${this.uploading ? "disabled" : ""} /></label>`
          : "",
        presetsHtml: PRESET_AVATARS.map((preset) => `<button type="button" class="avatar-preset-btn ${s.avatarUrl === preset.url ? "is-selected" : ""}" data-cr-avatar="${escapeAttr(preset.url)}" title="${escapeAttr(preset.label)}"><img src="${escapeAttr(preset.url)}" alt="${escapeAttr(preset.label)}" referrerpolicy="no-referrer" /></button>`).join(""),
        avatarUrlAttr: escapeAttr(s.avatarUrl),
        gendersHtml: ["Nam", "Nữ", "Khác"].map((g) => `<button type="button" class="cr-choice-pill ${s.gender === g ? "is-selected" : ""}" data-cr-gender="${escapeAttr(g)}">${g}</button>`).join(""),
        ageAttr: escapeAttr(s.age),
        ageLen: String(s.age.length),
        jobAttr: escapeAttr(s.job),
        jobLen: String(s.job.length),
        tagsHtml: s.tags.map((tag) => `<button type="button" class="cr-tag-item" data-cr-removetag="${escapeAttr(tag)}" title="Bấm để gỡ thẻ"><span>${escapeHtml(tag)}</span><span aria-hidden="true">×</span></button>`).join(""),
        tagPickerHtml: this.showTagPicker
          ? `<div class="subtle-box stack-2"><div class="cr-tags-wrap">${SUGGESTED_TAGS.filter((t) => !s.tags.includes(t)).map((t) => `<button type="button" class="chat-starter-btn" data-cr-addtag="${escapeAttr(t)}">+ ${escapeHtml(t)}</button>`).join("")}</div><div class="inline-form-row"><input id="cr-custom-tag-input" class="input-field input-compact" placeholder="Nhập thẻ mới..." value="${escapeAttr(this.customTagDraft)}" /><button type="button" class="btn btn-outline btn-sm" data-cr-action="add-custom-tag">Thêm</button></div></div>`
          : "",
        slogan: escapeHtml(s.slogan),
        sloganLen: String(s.slogan.length),
        creatorNote: escapeHtml(s.creatorNote),
        creatorNoteLen: String(s.creatorNote.length),
        chatBgsHtml: [
          { id: "bg_default", label: "Mặc định" },
          { id: "bg_cloud", label: "Mây Sớm" },
          { id: "bg_mint_garden", label: "Vườn Bạc Hà" }
        ].map((bg) => `<button type="button" class="cr-choice-pill ${s.chatBgId === bg.id ? "is-selected" : ""}" data-cr-chatbg="${bg.id}">${bg.label}</button>`).join("")
      });
    }

    if (secId === "public") {
      return renderTemplate(secPublicTemplate, {
        fileTextIcon: iconSvg("fileText", 14),
        publicInfo: escapeHtml(s.publicInfo),
        publicInfoLen: String(s.publicInfo.length)
      });
    }

    if (secId === "personality") {
      return renderTemplate(secPersonalityTemplate, {
        fileTextIcon: iconSvg("fileText", 14),
        personality: escapeHtml(s.personality),
        personalityLen: String(s.personality.length),
        expandOffSelected: s.personalityExpand === "off" ? "selected" : "",
        expandBalancedSelected: s.personalityExpand === "balanced" ? "selected" : "",
        expandImmersiveSelected: s.personalityExpand === "immersive" ? "selected" : ""
      });
    }

    if (secId === "decorator") {
      return renderTemplate(secDecoratorTemplate, {
        guideActiveClass: this.showHtmlGuide ? "is-active" : "",
        bookOpenIcon: iconSvg("bookOpen", 16),
        presetsActiveClass: this.showHtmlPresets ? "is-active" : "",
        wandIcon: iconSvg("wand2", 16),
        guideHtml: this.showHtmlGuide
          ? `<div class="subtle-box stack-2"><strong class="admin-item-title-sm">Hướng dẫn Trang trí mã HTML</strong><p class="text-body-sm no-margin">Mã HTML chạy trong khung <code>iframe sandbox</code> riêng tư ở đầu cuộc trò chuyện. Bạn có thể dùng CSS và JavaScript nhẹ để tạo hiệu ứng thời tiết, thiệp chúc mừng hoặc bảng trạng thái tương tác.</p></div>`
          : "",
        presetsHtml: this.showHtmlPresets
          ? `<div class="subtle-box stack-2"><strong class="admin-item-title-sm">Chọn nhanh mẫu trang trí</strong><div class="row-wrap">${HTML_DECOR_PRESETS.map((p) => `<button type="button" class="btn btn-outline btn-sm" data-cr-htmlpreset="${escapeAttr(p.id)}">${escapeHtml(p.name)}</button>`).join("")}</div></div>`
          : "",
        htmlContent: escapeHtml(s.htmlContent),
        htmlContentLen: String(s.htmlContent.length),
        htmlContentAttr: escapeAttr(s.htmlContent)
      });
    }

    if (secId === "opening") {
      return renderTemplate(secOpeningTemplate, {
        backstory: escapeHtml(s.backstory),
        backstoryLen: String(s.backstory.length),
        greeting: escapeHtml(s.greeting),
        greetingLen: String(s.greeting.length),
        user: "{{user}}",
        userToken: "{{user}}",
        char: "{{char}}",
        charToken: "{{char}}",
        beforeOnClass: s.statusBeforeOn ? "is-on" : "",
        beforePressed: s.statusBeforeOn ? "true" : "false",
        statusBeforeText: escapeHtml(s.statusBeforeText),
        afterOnClass: s.statusAfterOn ? "is-on" : "",
        afterPressed: s.statusAfterOn ? "true" : "false",
        statusAfterText: escapeHtml(s.statusAfterText)
      });
    }

    // advanced
    return renderTemplate(secAdvancedTemplate, {
      categoriesHtml: CATEGORIES.map((cat) => `<option value="${escapeAttr(cat)}" ${s.category === cat ? "selected" : ""}>${escapeHtml(cat)}</option>`).join(""),
      publicSelected: s.isPublic ? "is-selected" : "",
      privateSelected: !s.isPublic ? "is-selected" : "",
      shareLinkOnClass: s.shareLinkOnly ? "is-on" : "",
      shareLinkPressed: s.shareLinkOnly ? "true" : "false",
      originRadiosHtml: [
        { id: "original", label: "Nguyên bản" },
        { id: "semi", label: "Phần nguyên bản" },
        { id: "derivative", label: "Tác phẩm phái sinh" }
      ].map((opt) => `<label class="cr-radio-row"><input type="radio" name="cr-origin" value="${opt.id}" ${s.originType === opt.id ? "checked" : ""} /><span>${opt.label}</span></label>`).join(""),
      ageAllSelected: s.ageLimit === "all" ? "is-selected" : "",
      ageAdultSelected: s.ageLimit === "adult" ? "is-selected" : "",
      notifyOnClass: s.notifyFollowers ? "is-on" : "",
      notifyPressed: s.notifyFollowers ? "true" : "false",
      commentsOnClass: s.allowComments ? "is-on" : "",
      commentsPressed: s.allowComments ? "true" : "false",
      leaderboardOnClass: s.showLeaderboard ? "is-on" : "",
      leaderboardPressed: s.showLeaderboard ? "true" : "false",
      watermarkOnClass: s.watermark ? "is-on" : "",
      watermarkPressed: s.watermark ? "true" : "false"
    });
  }

  buildSectionsHtml() {
    const sections = this.getSectionsMeta();
    const total = sections.length;
    return sections.map((sec, idx) => {
      const isOpen = Boolean(this.openSections[sec.id]);
      return `
        <section class="cr-acc-card ${isOpen ? "is-open" : ""}" data-cr-section="${sec.id}">
          <button type="button" class="cr-acc-head" data-cr-toggle-sec="${sec.id}" aria-expanded="${isOpen ? "true" : "false"}">
            <span class="cr-acc-title-wrap">
              <span>${escapeHtml(sec.title)}</span>
              ${sec.required ? `<span class="cr-req-star">*</span>` : ""}
              <span class="cr-acc-step font-mono-num">(${idx + 1}/${total})</span>
            </span>
            <span class="cr-acc-chevron">${iconSvg("chevronDown", 18)}</span>
          </button>
          <div class="cr-acc-body">
            ${this.buildSectionBodyHtml(sec.id)}
          </div>
        </section>
      `;
    }).join("");
  }

  buildOverlayHtml() {
    if (this.previewMode === "none") return "";
    const s = this.state;
    const displayName = s.name.trim() || "Nhân vật của bạn";
    const creatorName = this.props?.creatorName || "Bạn";
    const avatarSrc = sanitizeUrl(s.avatarUrl);
    const interpolatedGreeting = (s.greeting || `Chào bạn! Mình là ${displayName}.`)
      .replace(/\{\{char\}\}/gi, displayName)
      .replace(/\{\{user\}\}/gi, creatorName);

    if (this.previewMode === "menu") {
      return renderTemplate(previewMenuTemplate, {
        closeIcon: iconSvg("x", 18),
        fileTextIcon: iconSvg("fileText", 20),
        messageIcon: iconSvg("messageCircle", 20)
      });
    }

    if (this.previewMode === "character") {
      return renderTemplate(previewCharacterTemplate, {
        backIcon: iconSvg("chevronLeft", 19),
        heroImgHtml: avatarSrc ? `<img src="${escapeAttr(avatarSrc)}" alt="${escapeAttr(displayName)}" referrerpolicy="no-referrer" />` : "",
        displayName: escapeHtml(displayName),
        creatorName: escapeHtml(creatorName),
        gender: escapeHtml(s.gender),
        ageSuffix: s.age ? ` · ${escapeHtml(s.age)}` : "",
        sloganHtml: s.slogan ? `<p class="cd-greeting-text">${escapeHtml(s.slogan)}</p>` : "",
        tagsHtml: s.tags.map((t) => `<span class="tag-chip tag-chip-muted">#${escapeHtml(t)}</span>`).join(""),
        publicInfoText: escapeHtml(s.publicInfo.trim() || "Chưa có mô tả công khai.")
      });
    }

    // previewMode === 'chat'
    return renderTemplate(previewChatTemplate, {
      backIcon: iconSvg("chevronLeft", 19),
      bgClass: s.chatBgId === "bg_cloud" ? "bg-cloud" : s.chatBgId === "bg_mint_garden" ? "bg-mint" : "",
      htmlFrameHtml: s.charType === "html"
        ? `<iframe class="html-sandbox-frame" sandbox="allow-scripts" srcdoc="${escapeAttr(s.htmlContent)}" title="HTML Preview"></iframe>`
        : "",
      backstoryHtml: s.backstory ? `<div class="msg-row is-system"><div class="msg-bubble system">${escapeHtml(s.backstory)}</div></div>` : "",
      avatarHtml: avatarSrc ? `<img src="${escapeAttr(avatarSrc)}" alt="" class="img-cover-full" />` : escapeHtml(displayName[0] || "M"),
      greetingText: escapeHtml(interpolatedGreeting),
      plusIcon: iconSvg("plus", 17),
      sendIcon: iconSvg("send", 16)
    });
  }

  refreshView(container, onlyTarget = "all") {
    const sectionsSlot = container.querySelector("#cr-sections-slot");
    const bannerSlot = container.querySelector("#cr-banner-slot");
    const overlaySlot = container.querySelector("#cr-overlay-slot");
    const submitBtn = container.querySelector("#cr-submit-btn");
    const modeBtns = container.querySelectorAll("[data-cr-type]");

    modeBtns.forEach((btn) => {
      const active = btn.dataset.crType === this.state.charType;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });

    if ((onlyTarget === "all" || onlyTarget === "banners") && bannerSlot) {
      bannerSlot.innerHTML = this.buildBannersHtml();
    }
    if ((onlyTarget === "all" || onlyTarget === "sections") && sectionsSlot) {
      sectionsSlot.innerHTML = this.buildSectionsHtml();
    }
    if ((onlyTarget === "all" || onlyTarget === "overlay") && overlaySlot) {
      overlaySlot.innerHTML = this.buildOverlayHtml();
    }
    if (submitBtn) {
      submitBtn.disabled = this.submitting || this.uploading;
      submitBtn.textContent = this.submitting ? "Đang tạo nhân vật..." : "Tạo";
    }
  }

  render(container, props) {
    this.props = props;
    if (!this.bound) {
      this.bindEvents(container);
      this.bound = true;
    }

    const draftsCount = listCharacterDrafts().length;

    if (container.querySelector("#cr-page-root")) {
      const countLabel = container.querySelector("#cr-drafts-count-label");
      if (countLabel) countLabel.textContent = `Bản nháp (${draftsCount}/${MAX_CREATOR_DRAFTS})`;
      if (this.needsFullRehydrate) {
        this.needsFullRehydrate = false;
        this.refreshView(container, "all");
      } else {
        this.refreshView(container, "banners");
      }
      return;
    }

    container.innerHTML = renderTemplate(createTemplate, {
      folderIcon: iconSvg("folderOpen", 14),
      draftsCount: String(draftsCount),
      refreshIcon: iconSvg("refreshCw", 14),
      standardSelectedAttr: this.state.charType === "standard" ? "true" : "false",
      htmlSelectedAttr: this.state.charType === "html" ? "true" : "false",
      standardActiveClass: this.state.charType === "standard" ? "is-active" : "",
      htmlActiveClass: this.state.charType === "html" ? "is-active" : "",
      sparklesIcon: iconSvg("sparkles", 15),
      codeIcon: iconSvg("code2", 15),
      bannersHtml: this.buildBannersHtml(),
      sectionsHtml: this.buildSectionsHtml(),
      eyeIcon: iconSvg("eye", 19),
      submitDisabledAttr: this.submitting || this.uploading ? "disabled" : "",
      submitLabel: this.submitting ? "Đang tạo nhân vật..." : "Tạo",
      bookmarkIcon: iconSvg("bookmark", 18),
      overlayHtml: this.buildOverlayHtml()
    });
  }

  scheduleHtmlPreview(container) {
    if (this.htmlPreviewTimer) window.clearTimeout(this.htmlPreviewTimer);
    this.htmlPreviewTimer = window.setTimeout(() => {
      const iframe = container.querySelector("#cr-html-preview-iframe");
      if (iframe) iframe.srcdoc = this.state.htmlContent;
    }, 280);
  }

  bindEvents(container) {
    container.addEventListener("click", (e) => {
      const target = e.target;

      const typeBtn = target.closest("[data-cr-type]");
      if (typeBtn?.dataset.crType) {
        const nextType = typeBtn.dataset.crType;
        if (this.state.charType !== nextType) {
          this.state.charType = nextType;
          if (nextType === "html") {
            this.state.category = "Tương tác HTML";
            this.openSections.decorator = true;
          } else {
            if (this.state.category === "Tương tác HTML") this.state.category = "Bạn đồng hành";
          }
          this.scheduleDraftSave(container);
          this.refreshView(container, "sections");
        }
        return;
      }

      const toggleSecBtn = target.closest("[data-cr-toggle-sec]");
      if (toggleSecBtn?.dataset.crToggleSec) {
        const secId = toggleSecBtn.dataset.crToggleSec;
        const nextOpen = !this.openSections[secId];
        this.openSections[secId] = nextOpen;
        const card = toggleSecBtn.closest("[data-cr-section]");
        if (card) {
          card.classList.toggle("is-open", nextOpen);
          toggleSecBtn.setAttribute("aria-expanded", nextOpen ? "true" : "false");
        }
        return;
      }

      const avatarBtn = target.closest("[data-cr-avatar]");
      if (avatarBtn?.dataset.crAvatar) {
        this.state.avatarUrl = avatarBtn.dataset.crAvatar;
        this.scheduleDraftSave(container);
        this.refreshView(container, "sections");
        return;
      }

      const genderBtn = target.closest("[data-cr-gender]");
      if (genderBtn?.dataset.crGender) {
        this.state.gender = genderBtn.dataset.crGender;
        this.scheduleDraftSave(container);
        this.refreshView(container, "sections");
        return;
      }

      const bgBtn = target.closest("[data-cr-chatbg]");
      if (bgBtn?.dataset.crChatbg) {
        this.state.chatBgId = bgBtn.dataset.crChatbg;
        this.scheduleDraftSave(container);
        this.refreshView(container, "sections");
        return;
      }

      const removeTagBtn = target.closest("[data-cr-removetag]");
      if (removeTagBtn?.dataset.crRemovetag) {
        this.state.tags = this.state.tags.filter((t) => t !== removeTagBtn.dataset.crRemovetag);
        this.scheduleDraftSave(container);
        this.refreshView(container, "sections");
        return;
      }

      const addTagBtn = target.closest("[data-cr-addtag]");
      if (addTagBtn?.dataset.crAddtag) {
        const t = addTagBtn.dataset.crAddtag;
        if (!this.state.tags.includes(t) && this.state.tags.length < 6) {
          this.state.tags = [...this.state.tags, t];
          this.scheduleDraftSave(container);
          this.refreshView(container, "sections");
        }
        return;
      }

      const htmlPresetBtn = target.closest("[data-cr-htmlpreset]");
      if (htmlPresetBtn?.dataset.crHtmlpreset) {
        const preset = HTML_DECOR_PRESETS.find((p) => p.id === htmlPresetBtn.dataset.crHtmlpreset);
        if (preset) {
          this.state.htmlContent = preset.html;
          this.showHtmlPresets = false;
          this.scheduleDraftSave(container);
          this.refreshView(container, "sections");
        }
        return;
      }

      const snippetBtn = target.closest("[data-cr-snippet]");
      if (snippetBtn?.dataset.crSnippet) {
        const snippet = snippetBtn.dataset.crSnippet;
        const ta = container.querySelector("#cr-greeting");
        if (ta) {
          const start = ta.selectionStart ?? ta.value.length;
          const end = ta.selectionEnd ?? ta.value.length;
          const nextVal = `${ta.value.slice(0, start)}${snippet}${ta.value.slice(end)}`;
          ta.value = nextVal.slice(0, 2000);
          this.state.greeting = ta.value;
          const cnt = container.querySelector("#cr-count-greeting");
          if (cnt) cnt.textContent = `${this.state.greeting.length}/2000`;
          ta.focus();
          ta.selectionStart = ta.selectionEnd = Math.min(start + snippet.length, ta.value.length);
          this.scheduleDraftSave(container);
        }
        return;
      }

      const flagBtn = target.closest("[data-cr-toggle-flag]");
      if (flagBtn?.dataset.crToggleFlag) {
        const key = flagBtn.dataset.crToggleFlag;
        this.state[key] = !this.state[key];
        this.scheduleDraftSave(container);
        this.refreshView(container, "sections");
        return;
      }

      const privacyBtn = target.closest("[data-cr-privacy]");
      if (privacyBtn?.dataset.crPrivacy) {
        this.state.isPublic = privacyBtn.dataset.crPrivacy === "public";
        this.scheduleDraftSave(container);
        this.refreshView(container, "sections");
        return;
      }

      const ageLimitBtn = target.closest("[data-cr-agelimit]");
      if (ageLimitBtn?.dataset.crAgelimit) {
        this.state.ageLimit = ageLimitBtn.dataset.crAgelimit;
        this.scheduleDraftSave(container);
        this.refreshView(container, "sections");
        return;
      }

      const previewBtn = target.closest("[data-cr-preview]");
      if (previewBtn?.dataset.crPreview) {
        this.previewMode = previewBtn.dataset.crPreview;
        this.refreshView(container, "overlay");
        return;
      }

      const actionBtn = target.closest("[data-cr-action]");
      if (actionBtn?.dataset.crAction) {
        const action = actionBtn.dataset.crAction;
        if (action === "close-preview" && target.closest("[data-cr-stop]") && actionBtn.classList.contains("cr-preview-backdrop")) {
          return;
        }
        switch (action) {
          case "chat-created":
            if (this.createdChar) this.props.onStartChat(this.createdChar);
            break;
          case "go-explore":
            this.props.onOpenExplore();
            break;
          case "toggle-tags":
            this.showTagPicker = !this.showTagPicker;
            this.refreshView(container, "sections");
            break;
          case "add-custom-tag": {
            const cleanTag = this.customTagDraft.trim();
            if (cleanTag && !this.state.tags.includes(cleanTag) && this.state.tags.length < 6) {
              this.state.tags = [...this.state.tags, cleanTag];
              this.customTagDraft = "";
              this.scheduleDraftSave(container);
              this.refreshView(container, "sections");
            }
            break;
          }
          case "fill-public-tpl":
            if (!this.state.publicInfo.trim()) {
              this.state.publicInfo = "✨ Bối cảnh:\n\n💬 Điểm nổi bật:\n\n🎯 Mối quan hệ với bạn:";
              this.scheduleDraftSave(container);
              this.refreshView(container, "sections");
            }
            break;
          case "fill-personality-tpl":
            if (!this.state.personality.trim()) {
              this.state.personality = "Tính cách cốt lõi:\nSở thích / Ghét:\nCách nói chuyện:\nBí mật nhỏ:";
              this.scheduleDraftSave(container);
              this.refreshView(container, "sections");
            }
            break;
          case "toggle-html-guide":
            this.showHtmlGuide = !this.showHtmlGuide;
            this.refreshView(container, "sections");
            break;
          case "toggle-html-presets":
            this.showHtmlPresets = !this.showHtmlPresets;
            this.refreshView(container, "sections");
            break;
          case "open-preview-menu":
            this.previewMode = "menu";
            this.refreshView(container, "overlay");
            break;
          case "close-preview":
            this.previewMode = "none";
            this.refreshView(container, "overlay");
            break;
          case "save-draft":
            this.saveToDraftsLibrary(container);
            break;
          case "open-drafts":
            this.props?.onOpenCreatorDrafts?.();
            break;
          case "reset-draft":
            this.activeDraftId = "";
            this.state = {
              ...getDefaultDraft(),
              charType: this.state.charType,
              category: this.state.charType === "html" ? "Tương tác HTML" : "Bạn đồng hành"
            };
            this.createdChar = null;
            this.errorMsg = null;
            this.persistDraft();
            this.refreshView(container, "all");
            break;
        }
      }
    });

    container.addEventListener("input", (e) => {
      const el = e.target;
      const counterMap = {
        "cr-name": ["#cr-count-name", 40, "name"],
        "cr-age": ["#cr-count-age", 10, "age"],
        "cr-job": ["#cr-count-job", 60, "job"],
        "cr-slogan": ["#cr-count-slogan", 100, "slogan"],
        "cr-creator-note": ["#cr-count-note", 500, "creatorNote"],
        "cr-public-info": ["#cr-count-public", 3000, "publicInfo"],
        "cr-personality": ["#cr-count-personality", 15000, "personality"],
        "cr-html": ["#cr-count-html", 25000, "htmlContent"],
        "cr-backstory": ["#cr-count-backstory", 1000, "backstory"],
        "cr-greeting": ["#cr-count-greeting", 2000, "greeting"]
      };
      const entry = counterMap[el.id];
      if (entry) {
        const [countSel, maxLen, field] = entry;
        this.state[field] = el.value;
        const cntEl = container.querySelector(countSel);
        if (cntEl) cntEl.textContent = `${el.value.length}/${maxLen}`;
        if (el.id === "cr-html") this.scheduleHtmlPreview(container);
        this.scheduleDraftSave(container);
        return;
      }
      if (el.id === "cr-avatar-url") {
        this.state.avatarUrl = el.value;
        this.scheduleDraftSave(container);
      } else if (el.id === "cr-custom-tag-input") {
        this.customTagDraft = el.value;
      } else if (el.id === "cr-status-before") {
        this.state.statusBeforeText = el.value;
        this.scheduleDraftSave(container);
      } else if (el.id === "cr-status-after") {
        this.state.statusAfterText = el.value;
        this.scheduleDraftSave(container);
      }
    });

    container.addEventListener("change", (e) => {
      const el = e.target;
      if (el.id === "cr-cat") {
        this.state.category = el.value;
        this.scheduleDraftSave(container);
      } else if (el.id === "cr-expand-select") {
        this.state.personalityExpand = el.value;
        this.scheduleDraftSave(container);
      } else if (el.name === "cr-origin") {
        this.state.originType = el.value;
        this.scheduleDraftSave(container);
      } else if (el.id === "cr-avatar-url") {
        this.state.avatarUrl = el.value;
        this.scheduleDraftSave(container);
        this.refreshView(container, "sections");
      } else if (el.id === "cr-avatar-file") {
        const file = el.files?.[0];
        if (!file || !this.props.onUploadAvatar) return;
        if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
          this.errorMsg = "Chỉ hỗ trợ ảnh PNG, JPG hoặc WEBP.";
          this.refreshView(container, "banners");
          return;
        }
        if (file.size > 2 * 1024 * 1024) {
          this.errorMsg = "Kích thước ảnh tối đa là 2MB.";
          this.refreshView(container, "banners");
          return;
        }
        this.errorMsg = null;
        this.uploading = true;
        this.refreshView(container, "banners");
        const reader = new FileReader();
        reader.onload = async () => {
          const dataUrl = typeof reader.result === "string" ? reader.result : "";
          const uploadedUrl = dataUrl ? await this.props.onUploadAvatar(dataUrl) : null;
          this.uploading = false;
          if (uploadedUrl) {
            this.state.avatarUrl = uploadedUrl;
            this.scheduleDraftSave(container);
          } else if (dataUrl) {
            this.errorMsg = "Không thể tải ảnh lên máy chủ. Vui lòng thử lại hoặc dán URL ảnh.";
          }
          this.refreshView(container, "all");
        };
        reader.onerror = () => {
          this.uploading = false;
          this.errorMsg = "Không thể đọc tệp ảnh.";
          this.refreshView(container, "banners");
        };
        reader.readAsDataURL(file);
      }
    });

    container.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && e.target?.id === "cr-custom-tag-input") {
        e.preventDefault();
        const cleanTag = this.customTagDraft.trim();
        if (cleanTag && !this.state.tags.includes(cleanTag) && this.state.tags.length < 6) {
          this.state.tags = [...this.state.tags, cleanTag];
          this.customTagDraft = "";
          this.scheduleDraftSave(container);
          this.refreshView(container, "sections");
        }
      }
    });

    container.addEventListener("submit", async (e) => {
      const form = e.target.closest("form[data-cr-form]");
      if (!form) return;
      e.preventDefault();
      if (this.submitting || this.uploading) return;

      const s = this.state;
      const cleanName = s.name.trim();
      const combinedDesc = [s.slogan.trim(), s.publicInfo.trim()].filter(Boolean).join("\n\n");
      const cleanGreeting = s.greeting.trim();

      if (!cleanName || !combinedDesc) {
        this.errorMsg = "Vui lòng nhập Tên nhân vật và Câu slogan hoặc Thông tin công khai.";
        this.openSections.basic = true;
        this.openSections.public = true;
        this.refreshView(container, "all");
        container.scrollIntoView({ behavior: "smooth", block: "start" });
        return;
      }

      const personalityExtras = [
        s.personality.trim(),
        s.gender ? `Giới tính: ${s.gender}` : "",
        s.age.trim() ? `Tuổi: ${s.age.trim()}` : "",
        s.job.trim() ? `Nghề nghiệp: ${s.job.trim()}` : "",
        s.backstory.trim() ? `Bối cảnh mở đầu: ${s.backstory.trim()}` : "",
        s.statusBeforeOn && s.statusBeforeText.trim() ? `Trạng thái trước tin nhắn:\n${s.statusBeforeText.trim()}` : "",
        s.statusAfterOn && s.statusAfterText.trim() ? `Trạng thái sau tin nhắn:\n${s.statusAfterText.trim()}` : ""
      ].filter(Boolean).join("\n");

      this.errorMsg = null;
      this.submitting = true;
      this.refreshView(container, "banners");

      const newChar = {
        id: `char_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: cleanName,
        type: s.charType,
        avatarUrl: sanitizeUrl(s.avatarUrl),
        category: s.category,
        description: combinedDesc,
        personality: personalityExtras || "Thân thiện, dễ gần và giàu cảm hứng",
        greeting: cleanGreeting || `Chào bạn! Mình là ${cleanName}.`,
        tags: s.tags.length > 0 ? s.tags.slice(0, 6) : ["Sáng tạo"],
        isPublic: s.isPublic,
        htmlContent: s.charType === "html" ? s.htmlContent : void 0,
        creatorId: this.props.creatorId,
        creatorName: this.props.creatorName,
        likes: 0,
        chatsCount: 0,
        giftsCount: 0,
        createdAt: (/* @__PURE__ */ new Date()).toISOString()
      };

      const saved = await this.props.onCreateCharacter(newChar);
      this.submitting = false;
      if (saved) {
        this.createdChar = saved;
        this.activeDraftId = "";
        this.state = {
          ...getDefaultDraft(),
          charType: s.charType,
          category: s.charType === "html" ? "Tương tác HTML" : "Bạn đồng hành"
        };
        this.persistDraft();
      } else {
        this.errorMsg = "Không thể lưu nhân vật. Hãy kiểm tra đăng nhập hoặc thử lại.";
      }
      this.refreshView(container, "all");
    });
  }
}

export {
  CreateCharacterPage
};
