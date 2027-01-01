import { escapeAttr, escapeHtml } from '../app/dom';
import { iconSvg } from '../app/icons';
import { renderCharacterCardHtml } from '../components/CharacterCard';
import type { CharacterCategory, CharacterItem, ForumPost } from '../types/mintori';

export interface ExplorePageProps {
  characters: CharacterItem[];
  favoriteIds: string[];
  likedIds: string[];
  forumPosts: ForumPost[];
  searchQuery: string;
  onSearchChange: (val: string) => void;
  onSelectCharacter: (c: CharacterItem) => void;
  onStartChat: (c: CharacterItem) => void;
  onToggleFavorite: (charId: string) => void;
  onToggleLike: (charId: string) => void;
  onOpenForum: () => void;
}

const CATEGORIES: ('Tất cả' | CharacterCategory)[] = [
  'Tất cả',
  'Bạn đồng hành',
  'Đời thường',
  'Giả tưởng',
  'Học tập',
  'Tương tác HTML',
];

export class ExplorePage {
  private props!: ExplorePageProps;
  private selectedCategory: 'Tất cả' | CharacterCategory = 'Tất cả';
  private sortBy: 'popular' | 'newest' = 'popular';
  private bound = false;

  render(container: HTMLElement, props: ExplorePageProps): void {
    this.props = props;
    if (!this.bound) {
      this.bindEvents(container);
      this.bound = true;
    }

    const q = props.searchQuery.trim().toLowerCase();
    const list = props.characters
      .filter((c) => c.isPublic)
      .filter((c) => this.selectedCategory === 'Tất cả' || c.category === this.selectedCategory)
      .filter(
        (c) =>
          !q ||
          c.name.toLowerCase().includes(q) ||
          c.description.toLowerCase().includes(q) ||
          c.creatorName.toLowerCase().includes(q) ||
          c.tags.some((t) => t.toLowerCase().includes(q))
      )
      .sort((a, b) =>
        this.sortBy === 'popular'
          ? b.likes - a.likes
          : new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );

    container.innerHTML = `
      <div class="stack-5">
        <div class="section-head">
          <div>
            <h1 class="section-title" style="font-size:1.5rem;">Khám phá cộng đồng</h1>
            <p class="section-sub">Tìm nhân vật theo chủ đề, thẻ HTML và thảo luận mới nhất</p>
          </div>
          <button type="button" class="btn btn-mint" data-exp-action="forum">
            ${iconSvg('users', 16)}
            <span>Diễn đàn (${props.forumPosts.length})</span>
          </button>
        </div>

        <div class="explore-toolbar">
          <div style="display:flex;flex-wrap:wrap;gap:10px;">
            <input
              id="explore-search-input"
              type="search"
              class="input-field"
              style="flex:1 1 220px;"
              placeholder="Tìm tên nhân vật, tag, tác giả..."
              value="${escapeAttr(props.searchQuery)}"
            />
            <select id="explore-sort" class="select-field" style="width:auto;min-width:165px;">
              <option value="popular" ${this.sortBy === 'popular' ? 'selected' : ''}>Phổ biến nhất</option>
              <option value="newest" ${this.sortBy === 'newest' ? 'selected' : ''}>Mới nhất</option>
            </select>
          </div>
          <div class="chip-row" role="tablist" aria-label="Danh mục nhân vật">
            ${CATEGORIES.map(
              (cat) => `
                <button
                  type="button"
                  role="tab"
                  aria-selected="${this.selectedCategory === cat ? 'true' : 'false'}"
                  class="filter-chip ${this.selectedCategory === cat ? 'is-active' : ''}"
                  data-exp-cat="${escapeAttr(cat)}"
                >
                  ${escapeHtml(cat)}
                </button>
              `
            ).join('')}
          </div>
        </div>

        ${
          list.length === 0
            ? `<div class="surface-box stack-3" style="padding:40px 24px;text-align:center;align-items:center;">
                <p style="color:var(--color-text-secondary);font-weight:600;">Không có nhân vật nào phù hợp với bộ lọc hiện tại.</p>
                <button type="button" class="btn btn-outline btn-sm" data-exp-reset="1">Xóa bộ lọc</button>
              </div>`
            : `<div class="char-grid">
                ${list
                  .map((character) =>
                    renderCharacterCardHtml({
                      character,
                      isFavorite: props.favoriteIds.includes(character.id),
                      isLiked: props.likedIds.includes(character.id),
                    })
                  )
                  .join('')}
              </div>`
        }

        ${
          props.forumPosts.length > 0
            ? `<section class="stack-3">
                <div class="section-head">
                  <div>
                    <h2 class="section-title">Thảo luận nổi bật</h2>
                    <p class="section-sub">Góc chia sẻ kinh nghiệm &amp; sáng tạo cùng cộng đồng</p>
                  </div>
                  <button type="button" class="btn btn-ghost btn-sm" data-exp-action="forum">
                    <span>Mở diễn đàn</span>
                    ${iconSvg('chevronRight', 15)}
                  </button>
                </div>
                <div class="grid-2-sm">
                  ${props.forumPosts
                    .slice(0, 2)
                    .map(
                      (p) => `
                        <button type="button" class="quick-tile" data-exp-action="forum">
                          <span class="meta-row" style="color:var(--color-mint);font-weight:600;">${escapeHtml(p.category)}</span>
                          <span class="quick-tile-title">${escapeHtml(p.title)}</span>
                          <span class="meta-row">
                            <span>${escapeHtml(p.authorName)}</span>
                            <span class="meta-sep" aria-hidden="true">·</span>
                            <span class="font-mono-num">${p.likes} thích</span>
                            <span class="meta-sep" aria-hidden="true">·</span>
                            <span class="font-mono-num">${p.comments.length} bình luận</span>
                          </span>
                        </button>
                      `
                    )
                    .join('')}
                </div>
              </section>`
            : ''
        }
      </div>
    `;
  }

  private bindEvents(container: HTMLElement): void {
    container.addEventListener('click', (e) => {
      const target = e.target as HTMLElement;
      const catBtn = target.closest<HTMLElement>('[data-exp-cat]');
      if (catBtn?.dataset.expCat) {
        this.selectedCategory = catBtn.dataset.expCat as 'Tất cả' | CharacterCategory;
        this.render(container, this.props);
        return;
      }

      if (target.closest('[data-exp-reset]')) {
        this.selectedCategory = 'Tất cả';
        this.sortBy = 'popular';
        this.props.onSearchChange('');
        this.render(container, { ...this.props, searchQuery: '' });
        return;
      }

      if (target.closest('[data-exp-action="forum"]')) {
        this.props.onOpenForum();
        return;
      }

      const likeBtn = target.closest<HTMLElement>('[data-char-like]');
      if (likeBtn?.dataset.charLike) {
        this.props.onToggleLike(likeBtn.dataset.charLike);
        return;
      }

      const favBtn = target.closest<HTMLElement>('[data-char-fav]');
      if (favBtn?.dataset.charFav) {
        this.props.onToggleFavorite(favBtn.dataset.charFav);
        return;
      }

      const chatBtn = target.closest<HTMLElement>('[data-char-chat]');
      if (chatBtn?.dataset.charChat) {
        const c = this.props.characters.find((item) => item.id === chatBtn.dataset.charChat);
        if (c) this.props.onStartChat(c);
        return;
      }

      const selectEl = target.closest<HTMLElement>('[data-char-select]');
      if (selectEl?.dataset.charSelect) {
        const c = this.props.characters.find((item) => item.id === selectEl.dataset.charSelect);
        if (c) this.props.onSelectCharacter(c);
      }
    });

    container.addEventListener('input', (e) => {
      const target = e.target as HTMLInputElement;
      if (target.id === 'explore-search-input') {
        this.props.onSearchChange(target.value);
      }
    });

    container.addEventListener('change', (e) => {
      const target = e.target as HTMLSelectElement;
      if (target.id === 'explore-sort') {
        this.sortBy = target.value as 'popular' | 'newest';
        this.render(container, this.props);
      }
    });
  }
}
