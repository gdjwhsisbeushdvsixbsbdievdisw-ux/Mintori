import { APP_CONFIG } from '../config/appConfig';
import { escapeAttr, escapeHtml, formatNumberVi } from '../app/dom';
import { diamondIconSvg, goldCoinIconSvg, iconSvg } from '../app/icons';
import { renderTemplate } from '../app/template';
import type { NavTab, UserRole, WalletBalance } from '../types/mintori';
import topbarTemplate from '../templates/topbar.html?raw';

interface NavEntry {
  id: NavTab;
  label: string;
}

export interface TopBarProps {
  activeTab: NavTab;
  wallet: WalletBalance;
  unreadNotifications: number;
  hasAdminPermission: boolean;
  userRole: UserRole;
  isAuthenticated: boolean;
  onSelectTab: (tab: NavTab) => void;
  onLogoClick: () => void;
  onOpenWallet: () => void;
  onOpenNotifications: () => void;
  onOpenAdmin: () => void;
  onOpenAuth: () => void;
  onOpenSettings: () => void;
}

const DESKTOP_NAV: readonly NavEntry[] = [
  { id: 'home', label: 'Trang chủ' },
  { id: 'explore', label: 'Khám phá' },
  { id: 'create', label: 'Tạo mới' },
  { id: 'messages', label: 'Tin nhắn' },
  { id: 'profile', label: 'Hồ sơ' },
];

export class TopBarComponent {
  private bound = false;
  private lastKey = '';
  private props!: TopBarProps;

  render(container: HTMLElement, props: TopBarProps): void {
    this.props = props;
    if (!this.bound) {
      this.bindEvents(container);
      this.bound = true;
    }

    const nextKey = `${props.activeTab}|${props.wallet.diamonds}|${props.wallet.gold}|${props.unreadNotifications}|${props.hasAdminPermission}|${props.userRole}|${props.isAuthenticated}`;
    if (this.lastKey === nextKey && container.firstElementChild) return;
    this.lastKey = nextKey;

    const navItemsHtml = DESKTOP_NAV.map(
      (item) => `
        <button
          type="button"
          class="topbar-nav-link ${props.activeTab === item.id ? 'is-active' : ''}"
          data-tb-nav="${item.id}"
          aria-current="${props.activeTab === item.id ? 'page' : 'false'}"
        >
          ${escapeHtml(item.label)}
        </button>
      `,
    ).join('');

    const notifBadgeHtml =
      props.unreadNotifications > 0
        ? `<span class="notif-badge">${props.unreadNotifications > 9 ? '9+' : props.unreadNotifications}</span>`
        : '';

    const adminButtonHtml = props.hasAdminPermission
      ? `<button type="button" class="icon-btn" data-tb-action="admin" aria-label="Quản lý admin (${escapeAttr(props.userRole)})" title="Quản lý admin (${escapeAttr(props.userRole)})">
            ${iconSvg('shield', 18)}
          </button>`
      : '';

    const authButtonHtml = !props.isAuthenticated
      ? `<button type="button" class="btn btn-primary btn-sm" data-tb-action="auth">
            <span>Đăng nhập</span>
          </button>`
      : '';

    container.innerHTML = renderTemplate(topbarTemplate, {
      brandNameAttr: escapeAttr(APP_CONFIG.brandName),
      brandName: escapeHtml(APP_CONFIG.brandName),
      brandIcon: iconSvg('feather', 17),
      navItemsHtml,
      diamondIcon: diamondIconSvg(14),
      diamonds: escapeHtml(formatNumberVi(props.wallet.diamonds)),
      goldIcon: goldCoinIconSvg(14),
      gold: escapeHtml(formatNumberVi(props.wallet.gold)),
      bellIcon: iconSvg('bell', 18),
      notifBadgeHtml,
      adminButtonHtml,
      settingsIcon: iconSvg('settings', 18),
      authButtonHtml,
    });
  }

  private bindEvents(container: HTMLElement): void {
    container.addEventListener('click', (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;

      const navBtn = target.closest<HTMLElement>('[data-tb-nav]');
      if (navBtn?.dataset.tbNav) {
        this.props.onSelectTab(navBtn.dataset.tbNav as NavTab);
        return;
      }

      const btn = target.closest<HTMLElement>('[data-tb-action]');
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
  }
}
