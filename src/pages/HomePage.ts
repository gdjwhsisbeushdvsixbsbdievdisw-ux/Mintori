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
          <img class="hero-banner-img" src="${escapeAttr(HERO_BANNER_IMAGE)}" alt="Mintori" />
          <div class="hero-banner-scrim"></div>
          <div class="hero-content">
            <h1 class="hero-title">Khám phá &amp; trò chuyện nhân vật trên ${escapeHtml(APP_CONFIG.brandName)}</h1>
            <p class="hero-desc">
              Tạo nhân vật của riêng bạn, nhúng thẻ HTML tương tác an toàn và đồng hành cùng cộng đồng ấm áp.
            </p>
            <div class="row-wrap">
              <button type="button" class="btn btn-primary" data-home-nav="explore">
                ${iconSvg('compass', 16)}
                <span>Khám phá ngay</span>
              </button>
              <button type="button" class="btn btn-outline" style="background:rgba(255,255,255,0.92);color:#0f293d;" data-home-nav="create">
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
              <p class="section-sub">Được cộng đồng yêu thích nhất tuần này</p>
            </div>
            <button type="button" class="btn btn-ghost btn-sm" data-home-nav="explore">
              <span>Xem tất cả</span>
              ${iconSvg('chevronRight', 15)}
            </button>
          </div>
          ${
            displayFeatured.length === 0
              ? `<div class="surface-box" style="text-align:center;padding:28px;color:var(--color-text-muted);">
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
            <h2 class="section-title">Bắt đầu nhanh</h2>
          </div>
          <div class="quick-grid">
            <button type="button" class="quick-tile" data-home-nav="explore">
              <span class="quick-tile-icon">${iconSvg('compass', 18)}</span>
              <strong style="font-size:0.9rem;">Khám phá</strong>
              <span style="font-size:0.76rem;color:var(--color-text-muted);">Lọc nhân vật &amp; diễn đàn</span>
            </button>
            <button type="button" class="quick-tile" data-home-nav="create">
              <span class="quick-tile-icon" style="background:var(--color-mint-soft);color:var(--color-mint);">${iconSvg('code2', 18)}</span>
              <strong style="font-size:0.9rem;">Tạo HTML Sandbox</strong>
              <span style="font-size:0.76rem;color:var(--color-text-muted);">Tự thiết kế nhân vật tương tác</span>
            </button>
            <button type="button" class="quick-tile" data-home-nav="messages">
              <span class="quick-tile-icon">${iconSvg('messageCircle', 18)}</span>
              <strong style="font-size:0.9rem;">Tin nhắn AI</strong>
              <span style="font-size:0.76rem;color:var(--color-text-muted);">Trò chuyện &amp; tặng quà</span>
            </button>
            <button type="button" class="quick-tile" data-home-nav="profile">
              <span class="quick-tile-icon" style="background:var(--color-gold-soft);color:var(--color-gold);">${iconSvg('user', 18)}</span>
              <strong style="font-size:0.9rem;">Hồ sơ &amp; VIP</strong>
              <span style="font-size:0.76rem;color:var(--color-text-muted);">Cửa hàng, nhiệm vụ &amp; ví</span>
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
