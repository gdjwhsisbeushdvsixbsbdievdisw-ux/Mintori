import { escapeAttr, escapeHtml, getInitials } from '../app/dom';
import { iconSvg } from '../app/icons';
import { renderCharacterCardHtml } from '../components/CharacterCard';
import { formatVipExpiry, hasAdminAccess, isVipActive } from '../services/dataRepository';
import type { CharacterItem, NavTab, UserProfile } from '../types/mintori';

export interface ProfilePageProps {
  user: UserProfile;
  isAuthenticated: boolean;
  characters: CharacterItem[];
  favoriteIds: string[];
  likedIds: string[];
  avatarFrameId: string | null;
  onOpenAuth: () => void;
  onLogout: () => void;
  onUpdateProfile: (patch: Partial<UserProfile>) => Promise<void> | void;
  onToggleCharacterVisibility: (charId: string) => void;
  onDeleteCharacter: (charId: string) => void;
  onSelectCharacter: (c: CharacterItem) => void;
  onStartChat: (c: CharacterItem) => void;
  onToggleFavorite: (charId: string) => void;
  onToggleLike: (charId: string) => void;
  onOpenWallet: () => void;
  onOpenShop: () => void;
  onOpenVip: () => void;
  onOpenQuests: () => void;
  onOpenCreator: () => void;
  onOpenCouple: () => void;
  onOpenAdmin: () => void;
  onNavigate: (tab: NavTab) => void;
}

export class ProfilePage {
  private props!: ProfilePageProps;
  private subTab: 'mine' | 'favs' = 'mine';
  private editing = false;
  private editName = '';
  private editBio = '';
  private bound = false;

  render(container: HTMLElement, props: ProfilePageProps): void {
    this.props = props;
    if (!this.bound) {
      this.bindEvents(container);
      this.bound = true;
    }

    const vipActive = isVipActive(props.user.vipExpiresAt) || props.user.role === 'VIP';
    const frameClass =
      props.avatarFrameId === 'frame_sky'
        ? 'frame-sky'
        : props.avatarFrameId === 'frame_mint'
          ? 'frame-mint'
          : props.avatarFrameId === 'frame_vip_gold'
            ? 'frame-gold'
            : '';

    const myChars = props.characters.filter((c) => c.creatorId === props.user.id);
    const favChars = props.characters.filter((c) => props.favoriteIds.includes(c.id));
    const shownChars = this.subTab === 'mine' ? myChars : favChars;

    container.innerHTML = `
      <div class="stack-5">
        <section class="profile-banner">
          <div style="display:flex;align-items:center;gap:16px;min-width:0;flex:1 1 260px;">
            <div class="profile-avatar ${frameClass}">
              ${escapeHtml(getInitials(props.user.name))}
            </div>
            <div class="stack-2" style="min-width:0;">
              <div class="row-wrap">
                <h1 class="font-display" style="font-size:1.35rem;font-weight:700;">${escapeHtml(props.user.name)}</h1>
                <span class="tag-chip">${escapeHtml(props.user.role)}</span>
                ${
                  vipActive
                    ? `<span class="tag-chip tag-chip-gold">${iconSvg('crown', 12)} VIP</span>`
                    : ''
                }
              </div>
              <p style="font-size:0.8rem;color:var(--color-text-muted);">
                ${escapeHtml(props.user.handle)} · VIP: ${escapeHtml(formatVipExpiry(props.user.vipExpiresAt))}
              </p>
              <p style="font-size:0.86rem;color:var(--color-text-secondary);">${escapeHtml(props.user.bio)}</p>
            </div>
          </div>

          <div class="row-wrap">
            ${
              props.isAuthenticated
                ? `<button type="button" class="btn btn-outline btn-sm" data-prof-action="edit">
                    ${iconSvg('edit3', 14)}
                    <span>Sửa hồ sơ</span>
                  </button>
                  <button type="button" class="btn btn-danger-outline btn-sm" data-prof-action="logout">
                    ${iconSvg('logOut', 14)}
                    <span>Đăng xuất</span>
                  </button>`
                : `<button type="button" class="btn btn-primary btn-sm" data-prof-action="auth">
                    ${iconSvg('logIn', 14)}
                    <span>Đăng nhập</span>
                  </button>`
            }
          </div>
        </section>

        ${
          this.editing
            ? `<form class="surface-box stack-3" data-prof-edit-form="1">
                <div class="grid-2-sm">
                  <div>
                    <label class="field-label-sm" for="prof-name">Tên hiển thị</label>
                    <input id="prof-name" class="input-field" value="${escapeAttr(this.editName)}" required />
                  </div>
                  <div>
                    <label class="field-label-sm" for="prof-bio">Tiểu sử</label>
                    <input id="prof-bio" class="input-field" value="${escapeAttr(this.editBio)}" />
                  </div>
                </div>
                <div class="row-wrap">
                  <button type="submit" class="btn btn-primary btn-sm">Lưu thay đổi</button>
                  <button type="button" class="btn btn-outline btn-sm" data-prof-action="cancel-edit">Hủy</button>
                </div>
              </form>`
            : ''
        }

        <section class="quick-grid">
          <button type="button" class="quick-tile" data-prof-open="wallet">
            <span class="quick-tile-icon">${iconSvg('wallet', 18)}</span>
            <strong style="font-size:0.88rem;">Ví Mintori</strong>
            <span style="font-size:0.74rem;color:var(--color-text-muted);">Nạp thử, đổi vàng &amp; lịch sử</span>
          </button>
          <button type="button" class="quick-tile" data-prof-open="shop">
            <span class="quick-tile-icon" style="background:var(--color-mint-soft);color:var(--color-mint);">${iconSvg('shoppingBag', 18)}</span>
            <strong style="font-size:0.88rem;">Cửa hàng</strong>
            <span style="font-size:0.74rem;color:var(--color-text-muted);">Khung, nền chat &amp; skin Mino</span>
          </button>
          <button type="button" class="quick-tile" data-prof-open="vip">
            <span class="quick-tile-icon" style="background:var(--color-gold-soft);color:var(--color-gold);">${iconSvg('crown', 18)}</span>
            <strong style="font-size:0.88rem;">Thành viên VIP</strong>
            <span style="font-size:0.74rem;color:var(--color-text-muted);">Ưu đãi &amp; mở giới hạn chat</span>
          </button>
          <button type="button" class="quick-tile" data-prof-open="quests">
            <span class="quick-tile-icon">${iconSvg('trophy', 18)}</span>
            <strong style="font-size:0.88rem;">Nhiệm vụ</strong>
            <span style="font-size:0.74rem;color:var(--color-text-muted);">Điểm danh &amp; nhận Vàng</span>
          </button>
          <button type="button" class="quick-tile" data-prof-open="creator">
            <span class="quick-tile-icon" style="background:var(--color-mint-soft);color:var(--color-mint);">${iconSvg('palette', 18)}</span>
            <strong style="font-size:0.88rem;">Nhà Sáng Tạo</strong>
            <span style="font-size:0.74rem;color:var(--color-text-muted);">Đăng ký &amp; rút thu nhập</span>
          </button>
          <button type="button" class="quick-tile" data-prof-open="couple">
            <span class="quick-tile-icon" style="background:rgba(244,63,94,0.12);color:#e11d48;">${iconSvg('heart', 18, true)}</span>
            <strong style="font-size:0.88rem;">Couple</strong>
            <span style="font-size:0.74rem;color:var(--color-text-muted);">Kết nối &amp; điểm thân mật</span>
          </button>
          ${
            props.isAuthenticated && hasAdminAccess(props.user.role)
              ? `<button type="button" class="quick-tile" data-prof-open="admin">
                  <span class="quick-tile-icon" style="background:var(--color-primary-soft);color:var(--color-primary);">${iconSvg('shield', 18)}</span>
                  <strong style="font-size:0.88rem;">Quản lý admin</strong>
                  <span style="font-size:0.74rem;color:var(--color-text-muted);">Kiểm duyệt nội dung, thành viên &amp; token</span>
                </button>`
              : ''
          }
        </section>

        <section class="stack-3">
          <div class="segmented segmented-2" style="max-width:340px;">
            <button type="button" class="seg-btn ${this.subTab === 'mine' ? 'is-active' : ''}" data-prof-tab="mine">
              Nhân vật của tôi (${myChars.length})
            </button>
            <button type="button" class="seg-btn ${this.subTab === 'favs' ? 'is-active' : ''}" data-prof-tab="favs">
              Yêu thích (${favChars.length})
            </button>
          </div>

          ${
            shownChars.length === 0
              ? `<div class="surface-box" style="padding:32px;text-align:center;" class="stack-3">
                  <p style="font-size:0.88rem;color:var(--color-text-muted);">
                    ${
                      this.subTab === 'mine'
                        ? 'Bạn chưa tạo nhân vật nào.'
                        : 'Bạn chưa lưu nhân vật yêu thích nào.'
                    }
                  </p>
                  <button type="button" class="btn btn-primary btn-sm" style="margin-top:10px;" data-prof-nav="${this.subTab === 'mine' ? 'create' : 'explore'}">
                    ${this.subTab === 'mine' ? 'Tạo nhân vật đầu tiên' : 'Đi tới Khám phá'}
                  </button>
                </div>`
              : `<div class="char-grid">
                  ${shownChars
                    .map((character) =>
                      renderCharacterCardHtml({
                        character,
                        isFavorite: props.favoriteIds.includes(character.id),
                        isLiked: props.likedIds.includes(character.id),
                        extraFooterHtml:
                          this.subTab === 'mine'
                            ? `<div class="grid-2" style="padding-top:6px;">
                                <button type="button" class="btn btn-outline btn-sm" data-prof-vis="${escapeAttr(character.id)}">
                                  ${iconSvg(character.isPublic ? 'eye' : 'eyeOff', 13)}
                                  <span>${character.isPublic ? 'Công khai' : 'Riêng tư'}</span>
                                </button>
                                <button type="button" class="btn btn-danger-outline btn-sm" data-prof-del="${escapeAttr(character.id)}">
                                  ${iconSvg('trash2', 13)}
                                  <span>Xóa</span>
                                </button>
                              </div>`
                            : undefined,
                      })
                    )
                    .join('')}
                </div>`
          }
        </section>
      </div>
    `;
  }

  private bindEvents(container: HTMLElement): void {
    container.addEventListener('click', (e) => {
      const target = e.target as HTMLElement;
      const openBtn = target.closest<HTMLElement>('[data-prof-open]');
      if (openBtn?.dataset.profOpen) {
        switch (openBtn.dataset.profOpen) {
          case 'wallet': this.props.onOpenWallet(); break;
          case 'shop': this.props.onOpenShop(); break;
          case 'vip': this.props.onOpenVip(); break;
          case 'quests': this.props.onOpenQuests(); break;
          case 'creator': this.props.onOpenCreator(); break;
          case 'couple': this.props.onOpenCouple(); break;
          case 'admin': this.props.onOpenAdmin(); break;
        }
        return;
      }

      const tabBtn = target.closest<HTMLElement>('[data-prof-tab]');
      if (tabBtn?.dataset.profTab) {
        this.subTab = tabBtn.dataset.profTab as 'mine' | 'favs';
        this.render(container, this.props);
        return;
      }

      const navBtn = target.closest<HTMLElement>('[data-prof-nav]');
      if (navBtn?.dataset.profNav) {
        this.props.onNavigate(navBtn.dataset.profNav as NavTab);
        return;
      }

      const actionBtn = target.closest<HTMLElement>('[data-prof-action]');
      if (actionBtn?.dataset.profAction) {
        switch (actionBtn.dataset.profAction) {
          case 'edit':
            this.editing = true;
            this.editName = this.props.user.name;
            this.editBio = this.props.user.bio;
            this.render(container, this.props);
            break;
          case 'cancel-edit':
            this.editing = false;
            this.render(container, this.props);
            break;
          case 'auth':
            this.props.onOpenAuth();
            break;
          case 'logout':
            this.props.onLogout();
            break;
        }
        return;
      }

      const visBtn = target.closest<HTMLElement>('[data-prof-vis]');
      if (visBtn?.dataset.profVis) {
        this.props.onToggleCharacterVisibility(visBtn.dataset.profVis);
        return;
      }

      const delBtn = target.closest<HTMLElement>('[data-prof-del]');
      if (delBtn?.dataset.profDel) {
        this.props.onDeleteCharacter(delBtn.dataset.profDel);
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
      const el = e.target as HTMLInputElement;
      if (el.id === 'prof-name') this.editName = el.value;
      else if (el.id === 'prof-bio') this.editBio = el.value;
    });

    container.addEventListener('submit', async (e) => {
      const form = (e.target as HTMLElement).closest('form[data-prof-edit-form]');
      if (!form) return;
      e.preventDefault();
      await this.props.onUpdateProfile({
        name: this.editName.trim() || this.props.user.name,
        bio: this.editBio.trim(),
      });
      this.editing = false;
      this.render(container, this.props);
    });
  }
}
