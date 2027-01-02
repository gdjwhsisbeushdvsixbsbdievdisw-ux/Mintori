import { escapeAttr, escapeHtml, formatNumberVi, sanitizeUrl } from '../app/dom';
import { iconSvg } from '../app/icons';
import { renderTemplate } from '../app/template';
import { isModalDismissTarget, mountOrUpdateModalShell } from '../overlays/ModalShell';
import type { CharacterItem } from '../types/mintori';
import detailTemplate from '../templates/character-detail-modal.html?raw';

export interface CharacterDetailModalProps {
  character: CharacterItem | null;
  isLiked: boolean;
  isFavorite: boolean;
  onClose: () => void;
  onStartChat: (character: CharacterItem) => void;
  onToggleLike: (id: string) => void;
  onToggleFavorite: (id: string) => void;
}

export class CharacterDetailModalController {
  private bound = false;
  private props!: CharacterDetailModalProps;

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
    const avatarHtml = imgSrc
      ? `<div class="img-wrap-fallback fill-full">
          <img src="${escapeAttr(imgSrc)}" alt="${escapeAttr(c.name)}" referrerpolicy="no-referrer" data-fallback-img="1" class="img-cover-full" />
          <div class="char-card-fallback">${iconSvg(c.type === 'html' ? 'code2' : 'sparkles', 30)}</div>
        </div>`
      : iconSvg(c.type === 'html' ? 'code2' : 'sparkles', 32);

    const typeBadgeHtml =
      c.type === 'html'
        ? `<span class="meta-sep" aria-hidden="true">·</span><span class="text-mint-semibold">HTML tương tác</span>`
        : '';
    const privacyBadgeHtml = !c.isPublic
      ? `<span class="meta-sep" aria-hidden="true">·</span><span>Riêng tư</span>`
      : '';
    const htmlSandboxHtml =
      c.type === 'html' && c.htmlContent
        ? `<div class="stack-2">
          <p class="field-label-sm">Xem trước thẻ HTML Sandbox</p>
          <iframe class="html-sandbox-frame" sandbox="allow-scripts" srcdoc="${escapeAttr(c.htmlContent)}" title="${escapeAttr(c.name)}"></iframe>
        </div>`
        : '';
    const tagsHtml =
      c.tags.length > 0
        ? `<div class="meta-row cd-meta-text">${c.tags.map((t) => `#${escapeHtml(t)}`).join(' · ')}</div>`
        : '';

    const bodyHtml = renderTemplate(detailTemplate, {
      avatarHtml,
      category: escapeHtml(c.category),
      typeBadgeHtml,
      privacyBadgeHtml,
      creatorName: escapeHtml(c.creatorName),
      likes: escapeHtml(formatNumberVi(c.likes)),
      chatsCount: escapeHtml(formatNumberVi(c.chatsCount)),
      giftsCount: escapeHtml(formatNumberVi(c.giftsCount)),
      description: escapeHtml(c.description),
      personality: escapeHtml(c.personality),
      greeting: escapeHtml(c.greeting),
      htmlSandboxHtml,
      tagsHtml,
      messageIcon: iconSvg('messageCircle', 16),
      likeBtnClass: props.isLiked ? 'btn-danger-outline' : 'btn-outline',
      heartIcon: iconSvg('heart', 15, props.isLiked),
      likeLabel: props.isLiked ? 'Đã thích' : 'Thích',
      favBtnClass: props.isFavorite ? 'btn-fav-active' : '',
      bookmarkIcon: iconSvg('bookmark', 15, props.isFavorite),
      favLabel: props.isFavorite ? 'Đã lưu' : 'Lưu',
    });

    mountOrUpdateModalShell(container, {
      title: c.name,
      subtitle: 'Hồ sơ nhân vật',
      bodyHtml,
      fullscreen: true,
    });
  }

  private bindEvents(container: HTMLElement): void {
    container.addEventListener('click', (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (isModalDismissTarget(target)) {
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
