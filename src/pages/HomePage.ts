import { APP_CONFIG } from '../config/appConfig';
import { HERO_BANNER_IMAGE } from '../data/mockSeed';
import { escapeAttr, escapeHtml } from '../app/dom';
import { iconSvg } from '../app/icons';
import { renderCharacterCardHtml } from '../components/CharacterCard';
import type { CharacterItem, NavTab } from '../types/mintori';

export interface HomePageProps {
  characters: CharacterItem[];
  favoriteIds: string[];
  likedIds: string[];
  searchQuery: string;
  onSelectCharacter: (c: CharacterItem) => void;
  onStartChat: (c: CharacterItem) => void;
  onToggleFavorite: (charId: string) => void;
  onToggleLike: (charId: string) => void;
  onNavigate: (tab: NavTab) => void;
}

export class HomePage {
  private props!: HomePageProps;
  private bound = false;

  render(container: HTMLElement, props: HomePageProps): void {
    this.props = props;
    if (!this.bound) {
      this.bindEvents(container);
      this.bound = true;
    }

    const q = props.searchQuery.trim().toLowerCase();
    const publicChars = props.characters.filter((c) => c.isPublic);
    const filtered = q
      ? publicChars.filter(
          (c) =>
            c.name.toLowerCase().includes(q) ||
            c.description.toLowerCase().includes(q) ||
            c.tags.some((t) => t.toLowerCase().includes(q))
        )
      : publicChars;
    const featured = filtered.filter((c) => c.featured);
    const displayFeatured = featured.length > 0 ? featured : filtered.slice(0, 4);

    container.innerHTML = `
      <div class="stack-5">
        <section class="hero-banner">
          <img class="hero-banner-img" src="${escapeAttr(HERO_BANNER_IMAGE)}" alt="Mintori" referrerpolicy="no-referrer" />
          <div class="hero-banner-scrim"></div>
          <div class="hero-content">
            <span class="hero-kicker">Không gian sáng tạo &amp; trò chuyện nhân vật</span>
            <h1 class="hero-title">Khám phá &amp; trò chuyện nhân vật trên ${escapeHtml(APP_CONFIG.brandName)}</h1>
            <p class="hero-desc">
              Tạo nhân vật của riêng bạn, nhúng thẻ HTML tương tác an toàn và đồng hành cùng cộng đồng ấm áp.
            </p>
            <div class="row-wrap">
              <button type="button" class="btn btn-primary" data-home-nav="explore">
                ${iconSvg('compass', 16)}
                <span>Khám phá ngay</span>
              </button>
              <button type="button" class="btn btn-hero-glass" data-home-nav="create">
                ${iconSvg('plusCircle', 16)}
                <span>Tạo nhân vật</span>
              </button>
            </div>
          </div>
        </section>

        <section class="stack-3">
          <div class="section-head">
            <div>
              <h2 class="section-title">Nhân vật nổi bật</h2>
              <p class="section-sub">Được cộng đồng yêu thích nhất tuần này · ${displayFeatured.length} nhân vật</p>
            </div>
            <button type="button" class="btn btn-ghost btn-sm" data-home-nav="explore">
              <span>Xem tất cả</span>
              ${iconSvg('chevronRight', 15)}
            </button>
          </div>
          ${
            displayFeatured.length === 0
              ? `<div class="surface-box" style="text-align:center;padding:34px;color:var(--color-text-muted);">
                  Không tìm thấy nhân vật khớp từ khóa "${escapeHtml(props.searchQuery)}".
                </div>`
              : `<div class="char-grid">
                  ${displayFeatured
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
        </section>

        <section class="stack-3">
          <div class="section-head">
            <div>
              <h2 class="section-title">Bắt đầu nhanh</h2>
              <p class="section-sub">Truy cập ngay các khu vực chính của Mintori</p>
            </div>
          </div>
          <div class="quick-grid">
            <button type="button" class="quick-tile" data-home-nav="explore">
              <span class="quick-tile-icon">${iconSvg('compass', 19)}</span>
              <span class="quick-tile-title">Khám phá</span>
              <span class="quick-tile-sub">Lọc nhân vật theo chủ đề &amp; diễn đàn</span>
            </button>
            <button type="button" class="quick-tile" data-home-nav="create">
              <span class="quick-tile-icon is-mint">${iconSvg('code2', 19)}</span>
              <span class="quick-tile-title">Tạo HTML Sandbox</span>
              <span class="quick-tile-sub">Tự thiết kế thẻ nhân vật tương tác</span>
            </button>
            <button type="button" class="quick-tile" data-home-nav="messages">
              <span class="quick-tile-icon">${iconSvg('messageCircle', 19)}</span>
              <span class="quick-tile-title">Tin nhắn AI</span>
              <span class="quick-tile-sub">Trò chuyện mượt mà &amp; tặng quà</span>
            </button>
            <button type="button" class="quick-tile" data-home-nav="profile">
              <span class="quick-tile-icon is-gold">${iconSvg('user', 19)}</span>
              <span class="quick-tile-title">Hồ sơ &amp; VIP</span>
              <span class="quick-tile-sub">Cửa hàng, nhiệm vụ &amp; ví token</span>
            </button>
          </div>
        </section>
      </div>
    `;
  }

  private bindEvents(container: HTMLElement): void {
    container.addEventListener('click', (e) => {
      const target = e.target as HTMLElement;
      const navBtn = target.closest<HTMLElement>('[data-home-nav]');
      if (navBtn?.dataset.homeNav) {
        this.props.onNavigate(navBtn.dataset.homeNav as NavTab);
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
  }
}
