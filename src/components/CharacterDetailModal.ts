import { escapeAttr, escapeHtml, formatNumberVi, sanitizeUrl } from '../app/dom';
import { iconSvg } from '../app/icons';
import { renderModalShellHtml } from '../overlays/ModalShell';
import type { CharacterItem } from '../types/mintori';

export interface CharacterDetailModalProps {
  character: CharacterItem | null;
  isFavorite: boolean;
  isLiked: boolean;
  onClose: () => void;
  onStartChat: (character: CharacterItem) => void;
  onToggleFavorite: (charId: string) => void;
  onToggleLike: (charId: string) => void;
}

export class CharacterDetailModalController {
  private props!: CharacterDetailModalProps;
  private bound = false;

  render(container: HTMLElement, props: CharacterDetailModalProps): void {
    this.props = props;
    if (!props.character) {
      container.innerHTML = '';
      return;
    }

    if (!this.bound) {
      this.bindEvents(container);
      this.bound = true;
    }

    const c = props.character;
    const imgSrc = sanitizeUrl(c.avatarUrl);

    const bodyHtml = `
      <div class="stack-4">
        <div style="display:flex;flex-wrap:wrap;gap:16px;align-items:center;">
          <div style="width:116px;height:116px;border-radius:20px;overflow:hidden;flex-shrink:0;background:linear-gradient(135deg,#bae6fd,#99f6e4);display:flex;align-items:center;justify-content:center;color:#0369a1;">
            ${
              imgSrc
                ? `<img src="${escapeAttr(imgSrc)}" alt="${escapeAttr(c.name)}" style="width:100%;height:100%;object-fit:cover;" />`
                : iconSvg(c.type === 'html' ? 'code2' : 'sparkles', 38)
            }
          </div>
          <div class="stack-2" style="flex:1 1 200px;min-width:0;">
            <div class="row-wrap">
              <span class="tag-chip">${escapeHtml(c.category)}</span>
              ${c.type === 'html' ? '<span class="tag-chip tag-chip-mint">HTML Sandbox</span>' : ''}
              ${!c.isPublic ? '<span class="tag-chip tag-chip-muted">Riêng tư</span>' : ''}
            </div>
            <p style="font-size:0.82rem;color:var(--color-text-muted);">
              Tạo bởi <strong style="color:var(--color-text);">${escapeHtml(c.creatorName)}</strong>
            </p>
            <div class="row-wrap" style="font-size:0.8rem;color:var(--color-text-secondary);">
              <span class="font-mono-num">${escapeHtml(formatNumberVi(c.likes))} thích</span>
              <span>·</span>
              <span class="font-mono-num">${escapeHtml(formatNumberVi(c.chatsCount))} lượt chat</span>
              <span>·</span>
              <span class="font-mono-num">${escapeHtml(formatNumberVi(c.giftsCount))} quà</span>
            </div>
          </div>
        </div>

        <div class="subtle-box stack-2">
          <p class="field-label-sm">Giới thiệu</p>
          <p style="font-size:0.88rem;color:var(--color-text-secondary);">${escapeHtml(c.description)}</p>
        </div>

        <div class="subtle-box stack-2">
          <p class="field-label-sm">Tính cách</p>
          <p style="font-size:0.86rem;color:var(--color-text-secondary);">${escapeHtml(c.personality)}</p>
        </div>

        <div class="surface-box stack-2">
          <p class="field-label-sm">Lời chào mở đầu</p>
          <p style="font-size:0.88rem;font-style:italic;color:var(--color-text);">"${escapeHtml(c.greeting)}"</p>
        </div>

        ${
          c.type === 'html' && c.htmlContent
            ? `<div class="stack-2">
                <p class="field-label-sm">Xem trước thẻ HTML Sandbox</p>
                <iframe
                  class="html-sandbox-frame"
                  sandbox="allow-scripts"
                  srcdoc="${escapeAttr(c.htmlContent)}"
                  title="${escapeAttr(c.name)}"
                ></iframe>
              </div>`
            : ''
        }

        <div class="row-wrap">
          ${c.tags.map((t) => `<span class="tag-chip tag-chip-muted">#${escapeHtml(t)}</span>`).join('')}
        </div>

        <div class="grid-2-sm">
          <button type="button" class="btn btn-primary" data-cd-action="chat">
            ${iconSvg('messageCircle', 16)}
            <span>Bắt đầu trò chuyện</span>
          </button>
          <div class="grid-2">
            <button type="button" class="btn ${props.isLiked ? 'btn-danger-outline' : 'btn-outline'}" data-cd-action="like">
              ${iconSvg('heart', 15, props.isLiked)}
              <span>${props.isLiked ? 'Đã thích' : 'Thích'}</span>
            </button>
            <button type="button" class="btn ${props.isFavorite ? 'btn-gold' : 'btn-outline'}" data-cd-action="fav">
              ${iconSvg('bookmark', 15, props.isFavorite)}
              <span>${props.isFavorite ? 'Đã lưu' : 'Lưu'}</span>
            </button>
          </div>
        </div>
      </div>
    `;

    container.innerHTML = renderModalShellHtml({
      title: c.name,
      subtitle: 'Thông tin chi tiết nhân vật',
      bodyHtml,
      size: 'lg',
    });
  }

  private bindEvents(container: HTMLElement): void {
    container.addEventListener('click', (e) => {
      const target = e.target as HTMLElement;
      if (target.closest('[data-modal-close]') || target.dataset.modalBackdrop === '1') {
        this.props.onClose();
        return;
      }
      const btn = target.closest<HTMLElement>('[data-cd-action]');
      if (!btn || !this.props.character) return;
      const c = this.props.character;
      if (btn.dataset.cdAction === 'chat') {
        this.props.onClose();
        this.props.onStartChat(c);
      } else if (btn.dataset.cdAction === 'like') {
        this.props.onToggleLike(c.id);
      } else if (btn.dataset.cdAction === 'fav') {
        this.props.onToggleFavorite(c.id);
      }
    });
  }
}
