import { PRESET_AVATARS, STARTER_HTML_TEMPLATE } from '../data/mockSeed';
import { escapeAttr, escapeHtml, sanitizeUrl } from '../app/dom';
import { iconSvg } from '../app/icons';
import type { CharacterCategory, CharacterItem, CharacterType } from '../types/mintori';

export interface CreateCharacterPageProps {
  creatorId: string;
  creatorName: string;
  onUploadAvatar?: (dataUrl: string) => Promise<string | null>;
  onCreateCharacter: (character: CharacterItem) => Promise<void> | void;
  onOpenExplore: () => void;
  onStartChat: (character: CharacterItem) => void;
}

const CATEGORIES: CharacterCategory[] = [
  'Bạn đồng hành',
  'Đời thường',
  'Giả tưởng',
  'Học tập',
  'Tương tác HTML',
];

export class CreateCharacterPage {
  private props!: CreateCharacterPageProps;
  private charType: CharacterType = 'standard';
  private name = '';
  private category: CharacterCategory = 'Bạn đồng hành';
  private avatarUrl = PRESET_AVATARS[0]?.url ?? '';
  private description = '';
  private personality = '';
  private greeting = 'Chào bạn! Rất vui được trò chuyện cùng bạn hôm nay.';
  private tagsInput = 'Thân thiện, Tích cực';
  private isPublic = true;
  private htmlContent = STARTER_HTML_TEMPLATE;
  private errorMsg: string | null = null;
  private createdChar: CharacterItem | null = null;
  private bound = false;

  render(container: HTMLElement, props: CreateCharacterPageProps): void {
    this.props = props;
    if (!this.bound) {
      this.bindEvents(container);
      this.bound = true;
    }

    const previewImg = sanitizeUrl(this.avatarUrl);

    container.innerHTML = `
      <div class="stack-5">
        <div class="section-head">
          <div>
            <h1 class="section-title" style="font-size:1.5rem;">Tạo nhân vật mới</h1>
            <p class="section-sub">Hỗ trợ nhân vật AI tiêu chuẩn và thẻ HTML tương tác trong sandbox an toàn</p>
          </div>
        </div>

        ${
          this.createdChar
            ? `<div class="alert alert-success" style="flex-wrap:wrap;">
                <span>Đã lưu nhân vật "${escapeHtml(this.createdChar.name)}" thành công!</span>
                <div class="row-wrap">
                  <button type="button" class="btn btn-primary btn-sm" data-cr-action="chat-created">Chat ngay</button>
                  <button type="button" class="btn btn-outline btn-sm" data-cr-action="go-explore">Xem Khám phá</button>
                </div>
              </div>`
            : ''
        }

        ${
          this.errorMsg
            ? `<div class="alert alert-error"><span>${escapeHtml(this.errorMsg)}</span></div>`
            : ''
        }

        <div class="create-layout">
          <form class="surface-box stack-4" data-cr-form="1">
            <div class="segmented segmented-2">
              <button type="button" class="seg-btn ${this.charType === 'standard' ? 'is-active' : ''}" data-cr-type="standard">
                ${iconSvg('sparkles', 15)}
                <span>Nhân vật tiêu chuẩn</span>
              </button>
              <button type="button" class="seg-btn ${this.charType === 'html' ? 'is-active' : ''}" data-cr-type="html">
                ${iconSvg('code2', 15)}
                <span>Tương tác HTML</span>
              </button>
            </div>

            <div class="grid-2-sm">
              <div>
                <label class="field-label-sm" for="cr-name">Tên nhân vật *</label>
                <input id="cr-name" class="input-field" placeholder="VD: Hana — Bạn Học Bạc Hà" value="${escapeAttr(this.name)}" required />
              </div>
              <div>
                <label class="field-label-sm" for="cr-cat">Danh mục</label>
                <select id="cr-cat" class="select-field">
                  ${CATEGORIES.map(
                    (cat) => `<option value="${escapeAttr(cat)}" ${this.category === cat ? 'selected' : ''}>${escapeHtml(cat)}</option>`
                  ).join('')}
                </select>
              </div>
            </div>

            <div class="stack-2">
              <label class="field-label-sm">Ảnh đại diện mẫu</label>
              <div class="avatar-preset-grid">
                ${PRESET_AVATARS.map(
                  (preset) => `
                    <button
                      type="button"
                      class="avatar-preset-btn ${this.avatarUrl === preset.url ? 'is-selected' : ''}"
                      data-cr-avatar="${escapeAttr(preset.url)}"
                      title="${escapeAttr(preset.label)}"
                    >
                      <img src="${escapeAttr(preset.url)}" alt="${escapeAttr(preset.label)}" />
                    </button>
                  `
                ).join('')}
              </div>
              <input id="cr-avatar-url" class="input-field" placeholder="Hoặc dán URL ảnh (https://...)" value="${escapeAttr(this.avatarUrl)}" />
            </div>

            <div>
              <label class="field-label-sm" for="cr-desc">Giới thiệu ngắn *</label>
              <textarea id="cr-desc" class="textarea-field" style="min-height:76px;" placeholder="Mô tả bối cảnh và câu chuyện của nhân vật...">${escapeHtml(this.description)}</textarea>
            </div>

            <div>
              <label class="field-label-sm" for="cr-personality">Tính cách &amp; phong cách trò chuyện</label>
              <input id="cr-personality" class="input-field" placeholder="VD: Dịu dàng, lạc quan, hay đặt câu hỏi ấm áp" value="${escapeAttr(this.personality)}" />
            </div>

            <div>
              <label class="field-label-sm" for="cr-greeting">Lời chào mở đầu</label>
              <textarea id="cr-greeting" class="textarea-field" style="min-height:72px;">${escapeHtml(this.greeting)}</textarea>
            </div>

            <div>
              <label class="field-label-sm" for="cr-tags">Thẻ (cách nhau bởi dấu phẩy)</label>
              <input id="cr-tags" class="input-field" placeholder="Bầu trời, Đời thường, Học tập" value="${escapeAttr(this.tagsInput)}" />
            </div>

            ${
              this.charType === 'html'
                ? `<div>
                    <label class="field-label-sm" for="cr-html">Mã HTML Sandbox</label>
                    <textarea id="cr-html" class="textarea-field font-mono-num" style="min-height:190px;font-size:0.78rem;">${escapeHtml(this.htmlContent)}</textarea>
                  </div>`
                : ''
            }

            <label class="switch-row" style="cursor:pointer;">
              <span style="font-size:0.84rem;font-weight:600;">Công khai lên trang Khám phá</span>
              <input id="cr-public" type="checkbox" ${this.isPublic ? 'checked' : ''} style="width:18px;height:18px;accent-color:var(--color-primary);" />
            </label>

            <button type="submit" class="btn btn-primary btn-full">
              ${iconSvg('check', 16)}
              <span>Lưu nhân vật</span>
            </button>
          </form>

          <aside class="stack-4">
            <div class="surface-box stack-3">
              <p class="field-label-sm">Xem trước thẻ nhân vật</p>
              <div class="char-card" style="box-shadow:none;">
                <div class="char-card-media" style="cursor:default;">
                  ${
                    previewImg
                      ? `<img src="${escapeAttr(previewImg)}" alt="Preview" />`
                      : `<div class="char-card-fallback">${iconSvg(this.charType === 'html' ? 'code2' : 'sparkles', 30)}<span>${escapeHtml(this.category)}</span></div>`
                  }
                  <span class="char-card-badge">${escapeHtml(this.category)}</span>
                </div>
                <div class="char-card-body">
                  <h3 class="char-card-title" style="cursor:default;">${escapeHtml(this.name || 'Tên nhân vật của bạn')}</h3>
                  <p class="char-card-desc">${escapeHtml(this.description || 'Mô tả ngắn về nhân vật sẽ hiển thị ở đây.')}</p>
                </div>
              </div>
            </div>

            ${
              this.charType === 'html'
                ? `<div class="surface-box stack-2">
                    <p class="field-label-sm">Xem trước HTML Sandbox</p>
                    <iframe
                      class="html-sandbox-frame"
                      sandbox="allow-scripts"
                      srcdoc="${escapeAttr(this.htmlContent)}"
                      title="Xem trước HTML"
                    ></iframe>
                  </div>`
                : ''
            }
          </aside>
        </div>
      </div>
    `;
  }

  private bindEvents(container: HTMLElement): void {
    container.addEventListener('click', (e) => {
      const target = e.target as HTMLElement;
      const typeBtn = target.closest<HTMLElement>('[data-cr-type]');
      if (typeBtn?.dataset.crType) {
        this.charType = typeBtn.dataset.crType as CharacterType;
        if (this.charType === 'html') this.category = 'Tương tác HTML';
        this.render(container, this.props);
        return;
      }

      const avatarBtn = target.closest<HTMLElement>('[data-cr-avatar]');
      if (avatarBtn?.dataset.crAvatar) {
        this.avatarUrl = avatarBtn.dataset.crAvatar;
        this.render(container, this.props);
        return;
      }

      const actionBtn = target.closest<HTMLElement>('[data-cr-action]');
      if (actionBtn?.dataset.crAction === 'chat-created' && this.createdChar) {
        this.props.onStartChat(this.createdChar);
      } else if (actionBtn?.dataset.crAction === 'go-explore') {
        this.props.onOpenExplore();
      }
    });

    container.addEventListener('input', (e) => {
      const el = e.target as HTMLInputElement | HTMLTextAreaElement;
      if (el.id === 'cr-name') this.name = el.value;
      else if (el.id === 'cr-avatar-url') this.avatarUrl = el.value;
      else if (el.id === 'cr-desc') this.description = el.value;
      else if (el.id === 'cr-personality') this.personality = el.value;
      else if (el.id === 'cr-greeting') this.greeting = el.value;
      else if (el.id === 'cr-tags') this.tagsInput = el.value;
      else if (el.id === 'cr-html') this.htmlContent = el.value;
    });

    container.addEventListener('change', (e) => {
      const el = e.target as HTMLInputElement | HTMLSelectElement;
      if (el.id === 'cr-cat') this.category = el.value as CharacterCategory;
      else if (el.id === 'cr-public') this.isPublic = (el as HTMLInputElement).checked;
    });

    container.addEventListener('submit', async (e) => {
      const form = (e.target as HTMLElement).closest('form[data-cr-form]');
      if (!form) return;
      e.preventDefault();

      const cleanName = this.name.trim();
      const cleanDesc = this.description.trim();
      if (!cleanName || !cleanDesc) {
        this.errorMsg = 'Vui lòng nhập đầy đủ Tên nhân vật và Giới thiệu ngắn.';
        this.render(container, this.props);
        return;
      }

      this.errorMsg = null;
      const tags = this.tagsInput
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 6);

      const newChar: CharacterItem = {
        id: `char_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: cleanName,
        type: this.charType,
        avatarUrl: sanitizeUrl(this.avatarUrl),
        category: this.category,
        description: cleanDesc,
        personality: this.personality.trim() || 'Thân thiện, dễ gần và giàu cảm hứng',
        greeting: this.greeting.trim() || `Chào bạn! Mình là ${cleanName}.`,
        tags: tags.length > 0 ? tags : ['Sáng tạo'],
        isPublic: this.isPublic,
        htmlContent: this.charType === 'html' ? this.htmlContent : undefined,
        creatorId: this.props.creatorId,
        creatorName: this.props.creatorName,
        likes: 0,
        chatsCount: 0,
        giftsCount: 0,
        createdAt: new Date().toISOString(),
      };

      await this.props.onCreateCharacter(newChar);
      this.createdChar = newChar;
      this.name = '';
      this.description = '';
      this.render(container, this.props);
    });
  }
}
