import { APP_CONFIG } from "../config/appConfig";
import { HERO_BANNER_IMAGE } from "../data/mockSeed";
import { escapeAttr, escapeHtml } from "../app/dom";
import { iconSvg } from "../app/icons";
import { renderTemplate } from "../app/template";
import {
  CHAR_CATEGORIES,
  filterPublicCharacters,
  handleCharacterCardClick,
  renderCharacterCardHtml
} from "../components/CharacterCard";
import homeTemplate from "../templates/home-page.html?raw";
class HomePage {
  constructor() {
    this.bound = false;
  }
  render(container, props) {
    this.props = props;
    if (!this.bound) {
      this.bindEvents(container);
      this.bound = true;
    }
    const filtered = filterPublicCharacters(props.characters, props.searchQuery);
    const featured = filtered.filter((c) => c.featured);
    const displayFeatured = featured.length > 0 ? featured : filtered.slice(0, 6);
    const latestPosts = props.forumPosts.slice(0, 2);
    const heroImageHtml = HERO_BANNER_IMAGE
      ? `<img class="hero-banner-img" src="${escapeAttr(HERO_BANNER_IMAGE)}" alt="Mintori" referrerpolicy="no-referrer" />`
      : "";
    const categoryButtonsHtml = CHAR_CATEGORIES.map(
      (cat) => `
        <button type="button" class="cat-pill-btn" data-home-cat="${escapeAttr(cat)}">
          <span>${escapeHtml(cat)}</span>
        </button>
      `
    ).join("");
    const featuredBodyHtml = displayFeatured.length === 0
      ? `<div class="surface-box empty-state-box">Không tìm thấy nhân vật khớp từ khóa "${escapeHtml(props.searchQuery)}".</div>`
      : `<div class="char-grid">${displayFeatured.map(
          (character) => renderCharacterCardHtml({
            character,
            isFavorite: props.favoriteIds.includes(character.id),
            isLiked: props.likedIds.includes(character.id)
          })
        ).join("")}</div>`;
    const forumSectionHtml = latestPosts.length > 0
      ? `<section class="stack-3">
          <div class="section-head">
            <div>
              <h2 class="section-title">Thảo luận cộng đồng</h2>
              <p class="section-sub">Chia sẻ kinh nghiệm tạo nhân vật &amp; thẻ HTML</p>
            </div>
            <button type="button" class="btn btn-ghost btn-sm" data-home-forum="1">
              <span>Mở diễn đàn</span>
              ${iconSvg("chevronRight", 15)}
            </button>
          </div>
          <div class="community-list">
            ${latestPosts.map(
              (p) => `
                <button type="button" class="community-row" data-home-forum="1">
                  <span class="meta-row">
                    <span class="text-mint-semibold">${escapeHtml(p.category)}</span>
                    <span class="meta-sep" aria-hidden="true">·</span>
                    <span>${escapeHtml(p.authorName)}</span>
                  </span>
                  <strong class="community-row-title">${escapeHtml(p.title)}</strong>
                  <span class="community-card-excerpt">${escapeHtml(p.content)}</span>
                  <span class="meta-row font-mono-num">
                    <span>${p.likes} lượt thích</span>
                    <span class="meta-sep" aria-hidden="true">·</span>
                    <span>${p.comments.length} bình luận</span>
                  </span>
                </button>
              `
            ).join("")}
          </div>
        </section>`
      : "";
    container.innerHTML = renderTemplate(homeTemplate, {
      heroImageHtml,
      brandName: escapeHtml(APP_CONFIG.brandName),
      compassIcon: iconSvg("compass", 16),
      plusIcon: iconSvg("plusCircle", 16),
      categoryButtonsHtml,
      featuredCount: String(displayFeatured.length),
      chevronRightIcon: iconSvg("chevronRight", 15),
      featuredBodyHtml,
      forumSectionHtml
    });
  }
  bindEvents(container) {
    container.addEventListener("click", (e) => {
      const target = e.target;
      const catBtn = target.closest("[data-home-cat]");
      if (catBtn?.dataset.homeCat) {
        this.props.onSelectCategory(catBtn.dataset.homeCat);
        return;
      }
      if (target.closest("[data-home-forum]")) {
        this.props.onOpenForum();
        return;
      }
      const navBtn = target.closest("[data-home-nav]");
      if (navBtn?.dataset.homeNav) {
        this.props.onNavigate(navBtn.dataset.homeNav);
        return;
      }
      handleCharacterCardClick(target, this.props);
    });
  }
}
export {
  HomePage
};
