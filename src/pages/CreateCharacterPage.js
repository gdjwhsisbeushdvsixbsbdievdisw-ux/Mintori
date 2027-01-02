import { PRESET_AVATARS } from "../data/mockSeed";
import { escapeAttr, escapeHtml, sanitizeUrl } from "../app/dom";
import { iconSvg } from "../app/icons";
import { renderTemplate } from "../app/template";
import { safeReadStorage, safeWriteStorage } from "../services/storageService";
import createTemplate from "../templates/create-character-page.html?raw";
import starterHtmlTemplate from "../templates/starter-character.html?raw";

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
    html: `<!doctype html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <style>
    body { margin:0; font-family:system-ui,sans-serif; background:linear-gradient(135deg,#0f172a,#1e3a5f); color:#f8fafc; display:flex; align-items:center; justify-content:center; min-height:100vh; padding:16px; box-sizing:border-box; }
    .box { width:100%; max-width:340px; border-radius:20px; padding:18px; background:rgba(255,255,255,0.08); border:1px solid rgba(255,255,255,0.18); text-align:center; }
    .row { display:flex; gap:8px; justify-content:center; margin-top:12px; flex-wrap:wrap; }
    button { border:0; border-radius:999px; padding:8px 14px; background:#f472b6; color:#fff; font-weight:700; cursor:pointer; }
  </style>
</head>
<body>
  <div class="box">
    <h3 id="title" style="margin:0 0 6px;">🎵 Mưa Đầu Mùa</h3>
    <p id="desc" style="margin:0;color:#cbd5e1;font-size:13px;">Chạm để đổi bầu không khí hiện tại trong phòng.</p>
    <div class="row">
      <button onclick="setMood('🎵 Mưa Đầu Mùa','Tiếng mưa rơi tí tách bên cửa sổ quán cà phê.')">Mưa nhẹ</button>
      <button onclick="setMood('☀️ Nắng Bạc Hà','Ánh nắng chiều dịu dàng xuyên qua rèm cửa.')">Nắng ấm</button>
      <button onclick="setMood('🌙 Đêm Đầy Sao','Bầu trời đêm tĩnh lặng và dải ngân hà sáng nhẹ.')">Đêm sao</button>
    </div>
  </div>
  <script>
    function setMood(t, d) {
      document.getElementById('title').textContent = t;
      document.getElementById('desc').textContent = d;
    }
  </script>
</body>
</html>`
  },
  {
    id: "status_card",
    name: "Thẻ Trạng Thái Nhân Vật",
    html: `<!doctype html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <style>
    body { margin:0; font-family:system-ui,sans-serif; background:#fff1f2; color:#1f2937; display:flex; align-items:center; justify-content:center; min-height:100vh; padding:14px; box-sizing:border-box; }
    .hud { width:100%; max-width:340px; background:#fff; border:1px solid #fecdd3; border-radius:18px; padding:16px; box-shadow:0 8px 24px rgba(236,72,153,0.12); }
    .stat { display:flex; justify-content:space-between; font-size:13px; padding:6px 0; border-bottom:1px dashed #ffe4e6; }
    .stat:last-child { border-bottom:0; }
    .badge { display:inline-block; background:#fce7f3; color:#db2777; padding:3px 10px; border-radius:999px; font-size:12px; font-weight:700; margin-bottom:8px; }
  </style>
</head>
<body>
  <div class="hud">
    <span class="badge">✨ Trạng thái mở đầu</span>
    <div class="stat"><span>Tâm trạng</span><strong>Hào hứng</strong></div>
    <div class="stat"><span>Địa điểm</span><strong>Quán trà góc phố</strong></div>
    <div class="stat"><span>Ghi chú</span><strong>Đang chờ bạn bắt chuyện</strong></div>
  </div>
</body>
</html>`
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
    const savedDraft = safeReadStorage(DRAFT_STORAGE_KEY, null);
    this.state = {
      ...getDefaultDraft(),
      ...(savedDraft && typeof savedDraft === "object" ? savedDraft : {})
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
    this.bound = false;
    this.props = null;
  }

  persistDraft() {
    safeWriteStorage(DRAFT_STORAGE_KEY, this.state);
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
      return `
        <div class="cr-field-block">
          <div class="cr-field-head">
            <label class="cr-field-label" for="cr-name">Tên <span class="cr-req-star">*</span></label>
          </div>
          <input id="cr-name" class="input-field" maxlength="40" placeholder="Nhập tên nhân vật" value="${escapeAttr(s.name)}" />
          <div class="cr-char-count font-mono-num" id="cr-count-name">${s.name.length}/40</div>
        </div>

        <div class="cr-field-block">
          <div class="cr-field-head">
            <span class="cr-field-label">Ảnh đại diện <span class="cr-req-star">*</span></span>
          </div>
          <div class="cr-avatar-picker-center">
            <div class="cr-avatar-circle">
              ${avatarSrc
                ? `<img src="${escapeAttr(avatarSrc)}" alt="Avatar" referrerpolicy="no-referrer" />`
                : `<span class="text-muted">${iconSvg("camera", 28)}</span>`}
              ${canUpload
                ? `<label class="cr-avatar-cam-badge" title="Tải ảnh lên">
                    ${iconSvg("camera", 14)}
                    <input id="cr-avatar-file" type="file" accept="image/png,image/jpeg,image/webp" hidden ${this.uploading ? "disabled" : ""} />
                  </label>`
                : ""}
            </div>
            <div class="avatar-preset-grid fill-w">
              ${PRESET_AVATARS.map((preset) => `
                <button
                  type="button"
                  class="avatar-preset-btn ${s.avatarUrl === preset.url ? "is-selected" : ""}"
                  data-cr-avatar="${escapeAttr(preset.url)}"
                  title="${escapeAttr(preset.label)}"
                >
                  <img src="${escapeAttr(preset.url)}" alt="${escapeAttr(preset.label)}" referrerpolicy="no-referrer" />
                </button>
              `).join("")}
            </div>
            <input id="cr-avatar-url" class="input-field input-compact" placeholder="Hoặc dán URL ảnh đại diện (https://...)" value="${escapeAttr(s.avatarUrl)}" />
          </div>
        </div>

        <div class="cr-field-block">
          <span class="cr-field-label">Giới tính <span class="cr-req-star">*</span></span>
          <div class="cr-gender-grid">
            ${["Nam", "Nữ", "Khác"].map((g) => `
              <button type="button" class="cr-choice-pill ${s.gender === g ? "is-selected" : ""}" data-cr-gender="${escapeAttr(g)}">${g}</button>
            `).join("")}
          </div>
        </div>

        <div class="cr-field-block">
          <label class="cr-field-label" for="cr-age">Tuổi</label>
          <input id="cr-age" class="input-field" maxlength="10" placeholder="Vui lòng nhập tuổi của nhân vật" value="${escapeAttr(s.age)}" />
          <div class="cr-char-count font-mono-num" id="cr-count-age">${s.age.length}/10</div>
        </div>

        <div class="cr-field-block">
          <label class="cr-field-label" for="cr-job">Nghề nghiệp</label>
          <input id="cr-job" class="input-field" maxlength="60" placeholder="Vui lòng nhập nghề nghiệp của nhân vật" value="${escapeAttr(s.job)}" />
          <div class="cr-char-count font-mono-num" id="cr-count-job">${s.job.length}/60</div>
        </div>

        <div class="cr-field-block">
          <span class="cr-field-label">Thẻ <span class="cr-req-star">*</span></span>
          <div class="cr-tags-wrap">
            ${s.tags.map((tag) => `
              <button type="button" class="cr-tag-item" data-cr-removetag="${escapeAttr(tag)}" title="Bấm để gỡ thẻ">
                <span>${escapeHtml(tag)}</span>
                <span aria-hidden="true">×</span>
              </button>
            `).join("")}
            <button type="button" class="cr-add-tag-btn" data-cr-action="toggle-tags">+ Thêm Thẻ</button>
          </div>
          ${this.showTagPicker ? `
            <div class="subtle-box stack-2">
              <div class="cr-tags-wrap">
                ${SUGGESTED_TAGS.filter((t) => !s.tags.includes(t)).map((t) => `
                  <button type="button" class="chat-starter-btn" data-cr-addtag="${escapeAttr(t)}">+ ${escapeHtml(t)}</button>
                `).join("")}
              </div>
              <div class="inline-form-row">
                <input id="cr-custom-tag-input" class="input-field input-compact" placeholder="Nhập thẻ mới..." value="${escapeAttr(this.customTagDraft)}" />
                <button type="button" class="btn btn-outline btn-sm" data-cr-action="add-custom-tag">Thêm</button>
              </div>
            </div>
          ` : ""}
        </div>

        <div class="cr-field-block">
          <label class="cr-field-label" for="cr-slogan">Câu slogan <span class="cr-req-star">*</span></label>
          <textarea id="cr-slogan" class="textarea-field textarea-xs" maxlength="100" placeholder="Viết một câu ngắn gói gọn bản chất của nhân vật hoặc một khoảnh khắc làm tim rung động.">${escapeHtml(s.slogan)}</textarea>
          <div class="cr-char-count font-mono-num" id="cr-count-slogan">${s.slogan.length}/100</div>
        </div>

        <div class="cr-field-block">
          <label class="cr-field-label" for="cr-creator-note">Ghi chú của người tạo</label>
          <textarea id="cr-creator-note" class="textarea-field textarea-sm" maxlength="500" placeholder="Chia sẻ cảm hứng hoặc các mô hình AI được khuyên dùng và mẹo tương tác với nhân vật này.">${escapeHtml(s.creatorNote)}</textarea>
          <div class="cr-char-count font-mono-num" id="cr-count-note">${s.creatorNote.length}/500</div>
        </div>

        <div class="cr-field-block">
          <span class="cr-field-label">Cài đặt hình nền trò chuyện</span>
          <div class="cr-gender-grid">
            ${[
              { id: "bg_default", label: "Mặc định" },
              { id: "bg_cloud", label: "Mây Sớm" },
              { id: "bg_mint_garden", label: "Vườn Bạc Hà" }
            ].map((bg) => `
              <button type="button" class="cr-choice-pill ${s.chatBgId === bg.id ? "is-selected" : ""}" data-cr-chatbg="${bg.id}">${bg.label}</button>
            `).join("")}
          </div>
        </div>
      `;
    }

    if (secId === "public") {
      return `
        <div class="cr-field-block">
          <div class="cr-field-head">
            <button type="button" class="cr-template-link-btn" data-cr-action="fill-public-tpl">
              <span>Mẫu</span>
              ${iconSvg("fileText", 14)}
            </button>
          </div>
          <textarea id="cr-public-info" class="textarea-field" maxlength="3000" placeholder="Viết giới thiệu hấp dẫn để người khác biết nhân vật này là ai.">${escapeHtml(s.publicInfo)}</textarea>
          <div class="cr-char-count font-mono-num" id="cr-count-public">${s.publicInfo.length}/3000</div>
        </div>
      `;
    }

    if (secId === "personality") {
      return `
        <div class="cr-field-block">
          <div class="cr-field-head">
            <button type="button" class="cr-template-link-btn" data-cr-action="fill-personality-tpl">
              <span>Mẫu</span>
              ${iconSvg("fileText", 14)}
            </button>
          </div>
          <textarea id="cr-personality" class="textarea-field" maxlength="15000" placeholder="Mô tả tính cách của nhân vật. Ví dụ: sở thích/ghét, quan hệ với người dùng, bí mật ẩn... Tính cách là linh hồn của nhân vật.">${escapeHtml(s.personality)}</textarea>
          <div class="cr-char-count font-mono-num" id="cr-count-personality">${s.personality.length}/15000</div>
        </div>

        <div class="cr-field-block">
          <label class="cr-field-label" for="cr-expand-select">Mở rộng tính cách nhân vật</label>
          <select id="cr-expand-select" class="select-field">
            <option value="off" ${s.personalityExpand === "off" ? "selected" : ""}>Tắt</option>
            <option value="balanced" ${s.personalityExpand === "balanced" ? "selected" : ""}>Cân bằng (gợi ý biểu cảm &amp; cử chỉ)</option>
            <option value="immersive" ${s.personalityExpand === "immersive" ? "selected" : ""}>Nhập vai sâu (ưu tiên giữ thiết lập &amp; suy nghĩ)</option>
          </select>
        </div>
      `;
    }

    if (secId === "decorator") {
      return `
        <div class="cr-decorator-actions">
          <button type="button" class="cr-tool-outline-btn ${this.showHtmlGuide ? "is-active" : ""}" data-cr-action="toggle-html-guide">
            ${iconSvg("bookOpen", 16)}
            <span>Hướng dẫn</span>
          </button>
          <button type="button" class="cr-tool-outline-btn ${this.showHtmlPresets ? "is-active" : ""}" data-cr-action="toggle-html-presets">
            ${iconSvg("wand2", 16)}
            <span>Mẫu trang trí</span>
          </button>
        </div>

        ${this.showHtmlGuide ? `
          <div class="subtle-box stack-2">
            <strong class="admin-item-title-sm">Hướng dẫn Trang trí mã HTML</strong>
            <p class="text-body-sm no-margin">Mã HTML chạy trong khung <code>iframe sandbox</code> riêng tư ở đầu cuộc trò chuyện. Bạn có thể dùng CSS và JavaScript nhẹ để tạo hiệu ứng thời tiết, thiệp chúc mừng hoặc bảng trạng thái tương tác.</p>
          </div>
        ` : ""}

        ${this.showHtmlPresets ? `
          <div class="subtle-box stack-2">
            <strong class="admin-item-title-sm">Chọn nhanh mẫu trang trí</strong>
            <div class="row-wrap">
              ${HTML_DECOR_PRESETS.map((p) => `
                <button type="button" class="btn btn-outline btn-sm" data-cr-htmlpreset="${escapeAttr(p.id)}">${escapeHtml(p.name)}</button>
              `).join("")}
            </div>
          </div>
        ` : ""}

        <div class="cr-field-block">
          <textarea id="cr-html" class="textarea-field font-mono-num html-code-input" maxlength="25000" placeholder="Thêm mã HTML để tạo hiệu ứng hiển thị độc đáo cho phần mở đầu của nhân vật. Nội dung này chỉ dùng để hiển thị và không được AI đọc.">${escapeHtml(s.htmlContent)}</textarea>
          <div class="cr-char-count font-mono-num" id="cr-count-html">${s.htmlContent.length}/25000</div>
        </div>

        <div class="cr-field-block">
          <span class="field-label-sm no-margin">Xem trước HTML Sandbox</span>
          <iframe
            id="cr-html-preview-iframe"
            class="html-sandbox-frame"
            sandbox="allow-scripts"
            srcdoc="${escapeAttr(s.htmlContent)}"
            title="Xem trước HTML Sandbox"
          ></iframe>
        </div>
      `;
    }

    if (secId === "opening") {
      return `
        <div class="cr-field-block">
          <label class="cr-field-label" for="cr-backstory">Tiểu sử / Bối cảnh</label>
          <textarea id="cr-backstory" class="textarea-field textarea-sm" maxlength="1000" placeholder="Thiết lập bối cảnh hoặc câu chuyện hiện tại để tạo không khí cho cuộc đối thoại. Chỉ rõ thời gian, địa điểm và cảm xúc.">${escapeHtml(s.backstory)}</textarea>
          <div class="cr-char-count font-mono-num" id="cr-count-backstory">${s.backstory.length}/1000</div>
        </div>

        <div class="cr-field-block">
          <label class="cr-field-label" for="cr-greeting">Tin nhắn đầu tiên <span class="cr-req-star">*</span></label>
          <textarea id="cr-greeting" class="textarea-field textarea-sm" maxlength="2000" placeholder="Nói dòng đầu tiên theo nhân vật, thể hiện giọng nói độc đáo của họ.">${escapeHtml(s.greeting)}</textarea>
          <div class="cr-snippet-row">
            <button type="button" class="cr-snippet-btn" data-cr-snippet="*action*">*action*</button>
            <button type="button" class="cr-snippet-btn" data-cr-snippet="{{user}}">{{user}}</button>
            <button type="button" class="cr-snippet-btn" data-cr-snippet="{{char}}">{{char}}</button>
          </div>
          <div class="cr-char-count font-mono-num" id="cr-count-greeting">${s.greeting.length}/2000</div>
        </div>

        <div class="cr-field-block">
          <span class="cr-field-label">Trạng thái</span>
          <div class="cr-status-card">
            <div class="row-between">
              <span class="switch-label">↑ Trước tin nhắn</span>
              <button type="button" class="chat-toggle-switch ${s.statusBeforeOn ? "is-on" : ""}" data-cr-toggle-flag="statusBeforeOn" aria-pressed="${s.statusBeforeOn ? "true" : "false"}"></button>
            </div>
            <textarea id="cr-status-before" class="textarea-field textarea-xs" placeholder="Ngày: YYYY/MM/DD&#10;Suy nghĩ bên trong: ...&#10;Trang phục: ...">${escapeHtml(s.statusBeforeText)}</textarea>
          </div>

          <div class="cr-status-card">
            <div class="row-between">
              <span class="switch-label">↓ Sau tin nhắn</span>
              <button type="button" class="chat-toggle-switch ${s.statusAfterOn ? "is-on" : ""}" data-cr-toggle-flag="statusAfterOn" aria-pressed="${s.statusAfterOn ? "true" : "false"}"></button>
            </div>
            <textarea id="cr-status-after" class="textarea-field textarea-xs" placeholder="Ngày: YYYY/MM/DD&#10;Suy nghĩ bên trong: ...&#10;Trang phục: ...">${escapeHtml(s.statusAfterText)}</textarea>
          </div>
        </div>
      `;
    }

    // advanced
    return `
      <div class="cr-field-block">
        <label class="cr-field-label" for="cr-cat">Danh mục nhân vật</label>
        <select id="cr-cat" class="select-field">
          ${CATEGORIES.map((cat) => `<option value="${escapeAttr(cat)}" ${s.category === cat ? "selected" : ""}>${escapeHtml(cat)}</option>`).join("")}
        </select>
      </div>

      <div class="cr-field-block">
        <span class="cr-field-label">Cài đặt quyền riêng tư <span class="cr-req-star">*</span></span>
        <div class="cr-decorator-actions">
          <button type="button" class="cr-choice-pill ${s.isPublic ? "is-selected" : ""}" data-cr-privacy="public">Công khai</button>
          <button type="button" class="cr-choice-pill ${!s.isPublic ? "is-selected" : ""}" data-cr-privacy="private">Riêng tư</button>
        </div>
        <p class="cr-privacy-note">Khi nhân vật được đặt ở chế độ công khai, nhân vật đó sẽ hiển thị và mọi người đều có thể trò chuyện. Nếu bạn đặt riêng tư, chỉ mình bạn có thể nhìn thấy.</p>
        <div class="switch-row">
          <span class="switch-label">Chỉ hiển thị qua liên kết chia sẻ</span>
          <button type="button" class="chat-toggle-switch ${s.shareLinkOnly ? "is-on" : ""}" data-cr-toggle-flag="shareLinkOnly" aria-pressed="${s.shareLinkOnly ? "true" : "false"}"></button>
        </div>
      </div>

      <div class="cr-field-block">
        <span class="cr-field-label">Cài đặt gốc <span class="cr-req-star">*</span></span>
        <div class="cr-radio-group">
          ${[
            { id: "original", label: "Nguyên bản" },
            { id: "semi", label: "Phần nguyên bản" },
            { id: "derivative", label: "Tác phẩm phái sinh" }
          ].map((opt) => `
            <label class="cr-radio-row">
              <input type="radio" name="cr-origin" value="${opt.id}" ${s.originType === opt.id ? "checked" : ""} />
              <span>${opt.label}</span>
            </label>
          `).join("")}
        </div>
      </div>

      <div class="cr-field-block">
        <span class="cr-field-label">Cài đặt giới hạn độ tuổi <span class="cr-req-star">*</span></span>
        <div class="cr-decorator-actions">
          <button type="button" class="cr-choice-pill ${s.ageLimit === "all" ? "is-selected" : ""}" data-cr-agelimit="all">Mọi lứa tuổi</button>
          <button type="button" class="cr-choice-pill ${s.ageLimit === "adult" ? "is-selected" : ""}" data-cr-agelimit="adult">Chỉ dành cho người lớn</button>
        </div>
      </div>

      <div class="cr-field-block">
        <div class="switch-row">
          <span class="switch-label">Thông báo cho người theo dõi của tôi</span>
          <button type="button" class="chat-toggle-switch ${s.notifyFollowers ? "is-on" : ""}" data-cr-toggle-flag="notifyFollowers" aria-pressed="${s.notifyFollowers ? "true" : "false"}"></button>
        </div>
        <div class="switch-row">
          <span class="switch-label">Khu vực bình luận nhân vật</span>
          <button type="button" class="chat-toggle-switch ${s.allowComments ? "is-on" : ""}" data-cr-toggle-flag="allowComments" aria-pressed="${s.allowComments ? "true" : "false"}"></button>
        </div>
        <div class="switch-row">
          <span class="switch-label">Bảng xếp hạng ủng hộ</span>
          <button type="button" class="chat-toggle-switch ${s.showLeaderboard ? "is-on" : ""}" data-cr-toggle-flag="showLeaderboard" aria-pressed="${s.showLeaderboard ? "true" : "false"}"></button>
        </div>
        <div class="switch-row">
          <span class="switch-label">Hình mờ trên ảnh nhân vật</span>
          <button type="button" class="chat-toggle-switch ${s.watermark ? "is-on" : ""}" data-cr-toggle-flag="watermark" aria-pressed="${s.watermark ? "true" : "false"}"></button>
        </div>
      </div>
    `;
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
      return `
        <div class="cr-preview-backdrop" data-cr-action="close-preview">
          <div class="cr-preview-sheet" data-cr-stop="1">
            <div class="row-between">
              <strong class="admin-section-title">Chế độ xem trước</strong>
              <button type="button" class="icon-btn" data-cr-action="close-preview" aria-label="Đóng">${iconSvg("x", 18)}</button>
            </div>
            <button type="button" class="cr-sheet-option" data-cr-preview="character">
              <span>${iconSvg("fileText", 20)}</span>
              <div class="stack-1">
                <strong>Xem trước nhân vật</strong>
                <span class="text-sm-muted">Hỗ trợ xem trước avatar, slogan, thẻ và thông tin công khai</span>
              </div>
            </button>
            <button type="button" class="cr-sheet-option" data-cr-preview="chat">
              <span>${iconSvg("messageCircle", 20)}</span>
              <div class="stack-1">
                <strong>Xem trước chat</strong>
                <span class="text-sm-muted">Hỗ trợ xem trước thanh thân thiết, khung HTML và câu mở đầu</span>
              </div>
            </button>
          </div>
        </div>
      `;
    }

    if (this.previewMode === "character") {
      return `
        <div class="cr-preview-backdrop is-center" data-cr-action="close-preview">
          <div class="cr-preview-screen" data-cr-stop="1">
            <div class="chat-subview-head">
              <button type="button" class="chat-icon-btn" data-cr-action="close-preview" aria-label="Đóng">${iconSvg("chevronLeft", 19)}</button>
              <h3 class="chat-subview-title font-display">Xem trước nhân vật</h3>
              <button type="button" class="btn btn-ghost btn-sm" data-cr-preview="chat">⇄ Trò chuyện</button>
            </div>
            <div class="cr-preview-hero">
              ${avatarSrc ? `<img src="${escapeAttr(avatarSrc)}" alt="${escapeAttr(displayName)}" referrerpolicy="no-referrer" />` : ""}
            </div>
            <div class="chat-subview-body">
              <h2 class="profile-display-name">${escapeHtml(displayName)}</h2>
              <p class="profile-meta">@ ${escapeHtml(creatorName)} · ${escapeHtml(s.gender)}${s.age ? ` · ${escapeHtml(s.age)}` : ""}</p>
              ${s.slogan ? `<p class="cd-greeting-text">${escapeHtml(s.slogan)}</p>` : ""}
              <div class="cr-tags-wrap">
                ${s.tags.map((t) => `<span class="tag-chip tag-chip-muted">#${escapeHtml(t)}</span>`).join("")}
              </div>
              <div class="subtle-box stack-2">
                <strong class="admin-item-title-sm">Thông tin công khai</strong>
                <p class="text-body-sm no-margin">${escapeHtml(s.publicInfo.trim() || "Chưa có mô tả công khai.")}</p>
              </div>
            </div>
          </div>
        </div>
      `;
    }

    // previewMode === 'chat'
    return `
      <div class="cr-preview-backdrop is-center" data-cr-action="close-preview">
        <div class="cr-preview-screen" data-cr-stop="1">
          <div class="chat-subview-head">
            <button type="button" class="chat-icon-btn" data-cr-action="close-preview" aria-label="Đóng">${iconSvg("chevronLeft", 19)}</button>
            <h3 class="chat-subview-title font-display">Xem trước chat</h3>
            <button type="button" class="btn btn-ghost btn-sm" data-cr-preview="character">⇄ Nhân vật</button>
          </div>
          <div class="chat-affinity-bar">
            <span class="affinity-rank-label"><span>🙂</span><span>Đã biết</span></span>
            <span class="affinity-track"><span class="affinity-fill" style="width:6%"><span class="affinity-fill-heart">🩷</span></span></span>
            <span class="affinity-score-text font-mono-num">0/20</span>
          </div>
          <div class="chat-messages ${s.chatBgId === "bg_cloud" ? "bg-cloud" : s.chatBgId === "bg_mint_garden" ? "bg-mint" : ""}">
            ${s.charType === "html" ? `
              <iframe class="html-sandbox-frame" sandbox="allow-scripts" srcdoc="${escapeAttr(s.htmlContent)}" title="HTML Preview"></iframe>
            ` : ""}
            ${s.backstory ? `<div class="msg-row is-system"><div class="msg-bubble system">${escapeHtml(s.backstory)}</div></div>` : ""}
            <div class="msg-row is-character">
              <span class="chat-avatar-xs">${avatarSrc ? `<img src="${escapeAttr(avatarSrc)}" alt="" class="img-cover-full" />` : escapeHtml(displayName[0] || "M")}</span>
              <div class="msg-bubble character"><div class="msg-rich-card"><p class="msg-para">${escapeHtml(interpolatedGreeting)}</p></div></div>
            </div>
          </div>
          <div class="chat-composer">
            <button type="button" class="chat-plus-btn" disabled>${iconSvg("plus", 17)}</button>
            <div class="chat-input-pill"><input class="chat-composer-input" placeholder="Xem trước khung nhập..." readonly /></div>
            <button type="button" class="btn btn-primary chat-send-btn" disabled>${iconSvg("send", 16)}</button>
          </div>
        </div>
      </div>
    `;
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

    if (container.querySelector("#cr-page-root")) {
      this.refreshView(container, "banners");
      return;
    }

    container.innerHTML = renderTemplate(createTemplate, {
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
            this.scheduleDraftSave(container);
            break;
          case "reset-draft":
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
