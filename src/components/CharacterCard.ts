import { escapeAttr, escapeHtml, formatNumberVi, sanitizeUrl } from '../app/dom';
import { iconSvg } from '../app/icons';
import type { CharacterItem } from '../types/mintori';

export interface CharacterCardRenderOptions {
  character: CharacterItem;
  isFavorite: boolean;
  isLiked: boolean;
  extraFooterHtml?: string;
}

export function renderCharacterCardHtml(opts: CharacterCardRenderOptions): string {
  const { character, isFavorite, isLiked, extraFooterHtml } = opts;
  const imgSrc = sanitizeUrl(character.avatarUrl);

  return `
    <article class="char-card">
      <div class="char-card-media" data-char-select="${escapeAttr(character.id)}">
        ${
          imgSrc
            ? `<img src="${escapeAttr(imgSrc)}" alt="${escapeAttr(character.name)}" loading="lazy" referrerpolicy="no-referrer" />`
            : `<div class="char-card-fallback">
                ${iconSvg(character.type === 'html' ? 'code2' : 'sparkles', 30)}
                <span>${character.type === 'html' ? 'HTML Sandbox' : escapeHtml(character.category)}</span>
              </div>`
        }
        <span class="char-card-badge">${escapeHtml(character.category)}</span>
      </div>

      <div class="char-card-body">
        <h3 class="char-card-title" data-char-select="${escapeAttr(character.id)}">${escapeHtml(character.name)}</h3>
        <p class="char-card-desc">${escapeHtml(character.description)}</p>
        ${
          character.tags.length > 0
            ? `<div class="char-card-tags">${character.tags
                .slice(0, 3)
                .map((t) => `#${escapeHtml(t)}`)
                .join(' · ')}</div>`
            : ''
        }

        <div class="char-card-footer">
          <div class="char-stats">
            <button
              type="button"
              class="stat-btn ${isLiked ? 'is-liked' : ''}"
              data-char-like="${escapeAttr(character.id)}"
              aria-label="Thích"
              aria-pressed="${isLiked ? 'true' : 'false'}"
            >
              ${iconSvg('heart', 15, isLiked)}
              <span class="font-mono-num">${escapeHtml(formatNumberVi(character.likes))}</span>
            </button>
            <button
              type="button"
              class="stat-btn ${isFavorite ? 'is-faved' : ''}"
              data-char-fav="${escapeAttr(character.id)}"
              aria-label="Lưu yêu thích"
              aria-pressed="${isFavorite ? 'true' : 'false'}"
            >
              ${iconSvg('bookmark', 15, isFavorite)}
            </button>
          </div>
          <button
            type="button"
            class="btn btn-primary btn-sm"
            data-char-chat="${escapeAttr(character.id)}"
          >
            ${iconSvg('messageCircle', 13)}
            <span>Chat</span>
          </button>
        </div>
        ${extraFooterHtml ?? ''}
      </div>
    </article>
  `;
}
