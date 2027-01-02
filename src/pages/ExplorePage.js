import { escapeAttr, escapeHtml } from "../app/dom";
import { iconSvg } from "../app/icons";
import { renderTemplate } from "../app/template";
import {
  CHAR_CATEGORIES,
  filterPublicCharacters,
  handleCharacterCardClick,
  renderCharacterCardHtml
} from "../components/CharacterCard";
import exploreTemplate from "../templates/explore-page.html?raw";
class ExplorePage {
  constructor() {
    this.selectedCategory = "Tất cả";
    this.sortBy = "popular";
    this.bound = false;
  }
  setCategory(cat) {
    this.selectedCategory = cat;
  }
  render(container, props) {
    this.props = props;
    if (!this.bound) {
      this.bindEvents(container);
      this.bound = true;
    }
    const isSearchFocused = document.activeElement?.id === "explore-search-input";
    const q = props.searchQuery.trim().toLowerCase();
    const list = this.getFilteredList(props);
    const categoryChipsHtml = CHAR_CATEGORIES.map(
      (cat) => `
        <button
          type="button"
          role="tab"
          aria-selected="${this.selectedCategory === cat ? "true" : "false"}"
          class="filter-chip ${this.selectedCategory === cat ? "is-active" : ""}"
          data-exp-cat="${escapeAttr(cat)}"
        >
          ${escapeHtml(cat)}
        </button>
      `
    ).join("");
    const resetButtonHtml = this.buildResetButtonHtml(q);
    const resultsBodyHtml = this.buildResultsBodyHtml(list, props);
    const forumSectionHtml = props.forumPosts.length > 0
      ? `<section class="stack-3">
          <div class="section-head">
            <div>
              <h2 class="section-title">Thảo luận nổi bật</h2>
              <p class="section-sub">Chia sẻ kinh nghiệm &amp; sáng tạo cùng cộng đồng</p>
            </div>
            <button type="button" class="btn btn-ghost btn-sm" data-exp-action="forum">
              <span>Mở diễn đàn</span>
              ${iconSvg("chevronRight", 15)}
            </button>
          </div>
          <div class="community-list">
            ${props.forumPosts.slice(0, 3).map(
              (p) => `
                <button type="button" class="community-row" data-exp-action="forum">
                  <span class="meta-row">
                    <span class="text-mint-semibold">${escapeHtml(p.category)}</span>
                    <span class="meta-sep" aria-hidden="true">·</span>
                    <span>${escapeHtml(p.authorName)}</span>
                  </span>
                  <span class="community-row-title">${escapeHtml(p.title)}</span>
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
    if (isSearchFocused && container.querySelector("#explore-results-wrap")) {
      this.patchResults(container, props);
      return;
    }
    container.innerHTML = renderTemplate(exploreTemplate, {
      usersIcon: iconSvg("users", 15),
      forumCount: String(props.forumPosts.length),
      searchIcon: iconSvg("search", 16),
      searchQueryAttr: escapeAttr(props.searchQuery),
      sortPopularSelected: this.sortBy === "popular" ? "selected" : "",
      sortNewestSelected: this.sortBy === "newest" ? "selected" : "",
      categoryChipsHtml,
      resultCount: String(list.length),
      resetButtonHtml,
      resultsBodyHtml,
      forumSectionHtml
    });
  }
  getFilteredList(props) {
    return filterPublicCharacters(props.characters, props.searchQuery, this.selectedCategory).sort(
      (a, b) => this.sortBy === "popular" ? b.likes - a.likes : new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }
  buildResetButtonHtml(q) {
    return q || this.selectedCategory !== "Tất cả"
      ? `<button type="button" class="btn btn-ghost btn-sm" data-exp-reset="1">Xóa bộ lọc</button>`
      : "";
  }
  buildResultsBodyHtml(list, props) {
    if (list.length === 0) {
      return `<div class="surface-box stack-3 empty-state-box empty-state-center">
        <p class="empty-state-title">Không có nhân vật nào phù hợp với bộ lọc hiện tại.</p>
        <button type="button" class="btn btn-outline btn-sm" data-exp-reset="1">Xóa bộ lọc</button>
      </div>`;
    }
    return `<div class="char-grid">${list.map(
      (character) => renderCharacterCardHtml({
        character,
        isFavorite: props.favoriteIds.includes(character.id),
        isLiked: props.likedIds.includes(character.id)
      })
    ).join("")}</div>`;
  }
  patchResults(container, props) {
    const q = props.searchQuery.trim().toLowerCase();
    const list = this.getFilteredList(props);
    const countEl = container.querySelector("#explore-result-count");
    if (countEl) countEl.textContent = `Hiển thị ${list.length} nhân vật`;
    const resetEl = container.querySelector("#explore-reset-wrap");
    if (resetEl) resetEl.innerHTML = this.buildResetButtonHtml(q);
    const wrapEl = container.querySelector("#explore-results-wrap");
    if (wrapEl) wrapEl.innerHTML = this.buildResultsBodyHtml(list, props);
  }
  bindEvents(container) {
    container.addEventListener("click", (e) => {
      const target = e.target;
      const catBtn = target.closest("[data-exp-cat]");
      if (catBtn?.dataset.expCat) {
        this.selectedCategory = catBtn.dataset.expCat;
        this.render(container, this.props);
        return;
      }
      if (target.closest("[data-exp-reset]")) {
        this.selectedCategory = "Tất cả";
        this.sortBy = "popular";
        this.props.onSearchChange("");
        return;
      }
      if (target.closest('[data-exp-action="forum"]')) {
        this.props.onOpenForum();
        return;
      }
      handleCharacterCardClick(target, this.props);
    });
    container.addEventListener("input", (e) => {
      const target = e.target;
      if (target.id === "explore-search-input") {
        this.props.onSearchChange(target.value);
      }
    });
    container.addEventListener("change", (e) => {
      const target = e.target;
      if (target.id === "explore-sort") {
        this.sortBy = target.value;
        this.render(container, this.props);
      }
    });
  }
}
export {
  ExplorePage
};
