import { escapeAttr, escapeHtml, formatNumberVi, sanitizeUrl } from "../app/dom";
import { iconSvg } from "../app/icons";
import { renderTemplate } from "../app/template";
import { DEFAULT_CHARACTER_AVATARS } from "../data/mockSeed";
import cardTemplate from "../templates/character-card.html?raw";

function resolveBuiltinAvatarFallback(character) {
  if (!character) return "";
  if (DEFAULT_CHARACTER_AVATARS[character.id]) return DEFAULT_CHARACTER_AVATARS[character.id];
  const name = String(character.name || "").toLowerCase();
  if (name.includes("sora")) return DEFAULT_CHARACTER_AVATARS.char_sora;
  if (name.includes("kuro")) return DEFAULT_CHARACTER_AVATARS.char_kuro;
  if (name.includes("mei")) return DEFAULT_CHARACTER_AVATARS.char_mei;
  if (name.includes("lumina")) return DEFAULT_CHARACTER_AVATARS.char_lumina;
  if (name.includes("hộp nhạc") || name.includes("hop nhac") || name.includes("mino") || character.type === "html") {
    return DEFAULT_CHARACTER_AVATARS.char_mino_card;
  }
  return "";
}

export const CHAR_CATEGORIES = [
  "Tất cả",
  "Bạn đồng hành",
  "Đời thường",
  "Giả tưởng",
  "Học tập",
  "Tương tác HTML"
];

export function renderCharacterCardHtml(opts) {
  const { character, isFavorite, isLiked, extraFooterHtml } = opts;
  const fallbackSrc = resolveBuiltinAvatarFallback(character);
  const imgSrc = sanitizeUrl(character.avatarUrl) || fallbackSrc;
  const fallbackInner = `
    ${iconSvg(character.type === "html" ? "code2" : "sparkles", 28)}
    <span>${character.type === "html" ? "HTML" : escapeHtml(character.category)}</span>
  `;
  const fallbackAttr = fallbackSrc && imgSrc !== fallbackSrc ? ` data-fallback-src="${escapeAttr(fallbackSrc)}"` : "";
  const mediaHtml = imgSrc
    ? `<div class="img-wrap-fallback">
        <img src="${escapeAttr(imgSrc)}" alt="${escapeAttr(character.name)}" loading="lazy" referrerpolicy="no-referrer" data-fallback-img="1"${fallbackAttr} />
        <div class="char-card-fallback">${fallbackInner}</div>
      </div>`
    : `<div class="char-card-fallback">${fallbackInner}</div>`;
  const htmlBadgeHtml =
    character.type === "html"
      ? `<span class="char-card-html-mark" title="Thẻ tương tác HTML">${iconSvg("code2", 13)} HTML</span>`
      : "";

  return renderTemplate(cardTemplate, {
    idAttr: escapeAttr(character.id),
    mediaHtml,
    htmlBadgeHtml,
    category: escapeHtml(character.category),
    creatorName: escapeHtml(character.creatorName),
    name: escapeHtml(character.name),
    description: escapeHtml(character.description),
    likeClass: isLiked ? "is-liked" : "",
    isLikedAttr: isLiked ? "true" : "false",
    heartIcon: iconSvg("heart", 15, isLiked),
    likes: escapeHtml(formatNumberVi(character.likes)),
    favClass: isFavorite ? "is-faved" : "",
    isFavedAttr: isFavorite ? "true" : "false",
    bookmarkIcon: iconSvg("bookmark", 15, isFavorite),
    chatsCount: escapeHtml(formatNumberVi(character.chatsCount)),
    extraFooterHtml: extraFooterHtml ?? ""
  });
}

export function filterPublicCharacters(characters, query = "", category = "Tất cả") {
  const q = query.trim().toLowerCase();
  return characters
    .filter((c) => c.isPublic)
    .filter((c) => category === "Tất cả" || c.category === category)
    .filter(
      (c) =>
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        c.creatorName.toLowerCase().includes(q) ||
        c.tags.some((t) => t.toLowerCase().includes(q))
    );
}

export function handleCharacterCardClick(target, props) {
  const likeBtn = target.closest("[data-char-like]");
  if (likeBtn?.dataset.charLike) {
    props.onToggleLike(likeBtn.dataset.charLike);
    return true;
  }
  const favBtn = target.closest("[data-char-fav]");
  if (favBtn?.dataset.charFav) {
    props.onToggleFavorite(favBtn.dataset.charFav);
    return true;
  }
  const chatBtn = target.closest("[data-char-chat]");
  if (chatBtn?.dataset.charChat) {
    const c = props.characters.find((item) => item.id === chatBtn.dataset.charChat);
    if (c) props.onStartChat(c);
    return true;
  }
  const selectEl = target.closest("[data-char-select]");
  if (selectEl?.dataset.charSelect) {
    const c = props.characters.find((item) => item.id === selectEl.dataset.charSelect);
    if (c) props.onSelectCharacter(c);
    return true;
  }
  return false;
}
