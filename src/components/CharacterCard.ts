import { escapeAttr, escapeHtml, formatNumberVi, sanitizeUrl } from '../app/dom';
import { iconSvg } from '../app/icons';
import { renderTemplate } from '../app/template';
import type { CharacterCategory, CharacterItem } from '../types/mintori';
import cardTemplate from '../templates/character-card.html?raw';

export interface RenderCharacterCardOptions {
  character: CharacterItem;
  isFavorite: boolean;
  isLiked: boolean;
  extraFooterHtml?: string;
}

export interface CharacterCardClickHandlers {
  characters: CharacterItem[];
  onToggleLike: (id: string) => void;
  onToggleFavorite: (id: string) => void;
  onStartChat: (character: CharacterItem) => void;
  onSelectCharacter: (character: CharacterItem) => void;
}

export const CHAR_CATEGORIES: readonly ('Tất cả' | CharacterCategory)[] = [
  'Tất cả',
  'Bạn đồng hành',
  'Đời thường',
  'Giả tưởng',
  'Học tập',
  'Tương tác HTML',
];

export function renderCharacterCardHtml(opts: RenderCharacterCardOptions): string {
  const { character, isFavorite, isLiked, extraFooterHtml } = opts;
  const imgSrc = sanitizeUrl(character.avatarUrl);
  const fallbackInner = `
    ${iconSvg(character.type === 'html' ? 'code2' : 'sparkles', 28)}
    <span>${character.type === 'html' ? 'HTML' : escapeHtml(character.category)}</span>
  `;
  const mediaHtml = imgSrc
    ? `<div class="img-wrap-fallback">
        <img src="${escapeAttr(imgSrc)}" alt="${escapeAttr(character.name)}" loading="lazy" referrerpolicy="no-referrer" data-fallback-img="1" />
        <div class="char-card-fallback">${fallbackInner}</div>
      </div>`
    : `<div class="char-card-fallback">${fallbackInner}</div>`;
  const htmlBadgeHtml =
    character.type === 'html'
      ? `<span class="char-card-html-mark" title="Thẻ tương tác HTML">${iconSvg('code2', 13)} HTML</span>`
      : '';

  return renderTemplate(cardTemplate, {
    idAttr: escapeAttr(character.id),
    mediaHtml,
    htmlBadgeHtml,
    category: escapeHtml(character.category),
    creatorName: escapeHtml(character.creatorName),
    name: escapeHtml(character.name),
    description: escapeHtml(character.description),
    likeClass: isLiked ? 'is-liked' : '',
    isLikedAttr: isLiked ? 'true' : 'false',
    heartIcon: iconSvg('heart', 15, isLiked),
    likes: escapeHtml(formatNumberVi(character.likes)),
    favClass: isFavorite ? 'is-faved' : '',
    isFavedAttr: isFavorite ? 'true' : 'false',
    bookmarkIcon: iconSvg('bookmark', 15, isFavorite),
    chatsCount: escapeHtml(formatNumberVi(character.chatsCount)),
    extraFooterHtml: extraFooterHtml ?? '',
  });
}

export function filterPublicCharacters(
  characters: CharacterItem[],
  query = '',
  category: string = 'Tất cả',
): CharacterItem[] {
  const q = query.trim().toLowerCase();
  return characters
    .filter((c) => c.isPublic)
    .filter((c) => category === 'Tất cả' || c.category === category)
    .filter(
      (c) =>
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        c.creatorName.toLowerCase().includes(q) ||
        c.tags.some((t) => t.toLowerCase().includes(q)),
    );
}

export function handleCharacterCardClick(
  target: HTMLElement,
  props: CharacterCardClickHandlers,
): boolean {
  const likeBtn = target.closest<HTMLElement>('[data-char-like]');
  if (likeBtn?.dataset.charLike) {
    props.onToggleLike(likeBtn.dataset.charLike);
    return true;
  }
  const favBtn = target.closest<HTMLElement>('[data-char-fav]');
  if (favBtn?.dataset.charFav) {
    props.onToggleFavorite(favBtn.dataset.charFav);
    return true;
  }
  const chatBtn = target.closest<HTMLElement>('[data-char-chat]');
  if (chatBtn?.dataset.charChat) {
    const c = props.characters.find((item) => item.id === chatBtn.dataset.charChat);
    if (c) props.onStartChat(c);
    return true;
  }
  const selectEl = target.closest<HTMLElement>('[data-char-select]');
  if (selectEl?.dataset.charSelect) {
    const c = props.characters.find((item) => item.id === selectEl.dataset.charSelect);
    if (c) props.onSelectCharacter(c);
    return true;
  }
  return false;
}
