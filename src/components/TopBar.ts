import { APP_CONFIG } from '../config/appConfig';
import { escapeAttr, escapeHtml, formatNumberVi } from '../app/dom';
import { diamondIconSvg, goldCoinIconSvg, iconSvg } from '../app/icons';
import type { UserRole, WalletBalance } from '../types/mintori';

export interface TopBarProps {
  wallet: WalletBalance;
  unreadNotifications: number;
  userRole: UserRole;
  hasAdminPermission: boolean;
  isAuthenticated: boolean;
  searchQuery: string;
  onSearchChange: (val: string) => void;
  onSearchSubmit: (val: string) => void;
  onLogoClick: () => void;
  onOpenWallet: () => void;
  onOpenNotifications: () => void;
  onOpenAdmin: () => void;
  onOpenAuth: () => void;
  onOpenSettings: () => void;
}

export class TopBarComponent {
  private props!: TopBarProps;
  private bound = false;

  render(container: HTMLElement, props: TopBarProps): void {
    this.props = props;
    if (!this.bound) {
      this.bindEvents(container);
      this.bound = true;
    }

    const activeEl = document.activeElement as HTMLInputElement | null;
    const isSearchFocused = activeEl?.id === 'topbar-search-input';
    const selStart = isSearchFocused ? activeEl.selectionStart : null;
    const selEnd = isSearchFocused ? activeEl.selectionEnd : null;

    container.innerHTML = `
      <header class="topbar">
        <button type="button" class="brand-btn" data-tb-action="logo" aria-label="${escapeAttr(APP_CONFIG.brandName)}">
          <span class="brand-mark">${iconSvg('feather', 19)}</span>
          <span class="brand-name">${escapeHtml(APP_CONFIG.brandName)}</span>
        </button>

        <form class="topbar-search" data-tb-search-form="1">
          <span class="topbar-search-icon">${iconSvg('search', 16)}</span>
          <input
            id="topbar-search-input"
            type="search"
            placeholder="Tìm nhân vật, thẻ, tác giả..."
            value="${escapeAttr(props.searchQuery)}"
            aria-label="Tìm kiếm nhân vật"
          />
        </form>

        <div class="topbar-actions">
          <button type="button" class="wallet-pill" data-tb-action="wallet" aria-label="Mở ví token">
            <span class="wallet-pill-item font-mono-num">
              ${diamondIconSvg(15)}
              <span>${escapeHtml(formatNumberVi(props.wallet.diamonds))}</span>
            </span>
            <span class="wallet-pill-sep"></span>
            <span class="wallet-pill-item wallet-pill-gold font-mono-num">
              ${goldCoinIconSvg(15)}
              <span>${escapeHtml(formatNumberVi(props.wallet.gold))}</span>
            </span>
          </button>

          <button type="button" class="icon-btn" data-tb-action="notifications" aria-label="Thông báo">
            ${iconSvg('bell', 18)}
            ${
              props.unreadNotifications > 0
                ? `<span class="notif-badge">${props.unreadNotifications > 9 ? '9+' : props.unreadNotifications}</span>`
                : ''
            }
          </button>

          ${
            props.hasAdminPermission
              ? `<button type="button" class="icon-btn" data-tb-action="admin" aria-label="Quản lý admin (${escapeAttr(props.userRole)})" title="Quản lý admin (${escapeAttr(props.userRole)})">
                  ${iconSvg('shield', 18)}
                </button>`
              : ''
          }

          ${
            !props.isAuthenticated
              ? `<button type="button" class="btn btn-primary btn-sm" data-tb-action="auth">
                  ${iconSvg('logIn', 14)}
                  <span>Đăng nhập</span>
                </button>`
              : ''
          }

          <button type="button" class="icon-btn" data-tb-action="settings" aria-label="Cài đặt">
            ${iconSvg('settings', 18)}
          </button>
        </div>
      </header>
    `;

    if (isSearchFocused) {
      const nextInput = container.querySelector<HTMLInputElement>('#topbar-search-input');
      if (nextInput) {
        nextInput.focus();
        if (selStart !== null && selEnd !== null) {
          nextInput.setSelectionRange(selStart, selEnd);
        }
      }
    }
  }

  private bindEvents(container: HTMLElement): void {
    container.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-tb-action]');
      if (!btn) return;
      switch (btn.dataset.tbAction) {
        case 'logo':
          this.props.onLogoClick();
          break;
        case 'wallet':
          this.props.onOpenWallet();
          break;
        case 'notifications':
          this.props.onOpenNotifications();
          break;
        case 'admin':
          this.props.onOpenAdmin();
          break;
        case 'auth':
          this.props.onOpenAuth();
          break;
        case 'settings':
          this.props.onOpenSettings();
          break;
      }
    });

    container.addEventListener('input', (e) => {
      const target = e.target as HTMLInputElement;
      if (target.id === 'topbar-search-input') {
        this.props.onSearchChange(target.value);
      }
    });

    container.addEventListener('submit', (e) => {
      const form = (e.target as HTMLElement).closest('form[data-tb-search-form]');
      if (!form) return;
      e.preventDefault();
      const input = form.querySelector<HTMLInputElement>('#topbar-search-input');
      this.props.onSearchSubmit(input?.value ?? '');
    });
  }
}
