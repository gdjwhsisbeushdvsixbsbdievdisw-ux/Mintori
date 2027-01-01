import { iconSvg, type IconName } from '../app/icons';
import type { NavTab } from '../types/mintori';

const NAV_ITEMS: { id: NavTab; label: string; icon: IconName }[] = [
  { id: 'home', label: 'Trang chủ', icon: 'home' },
  { id: 'explore', label: 'Khám phá', icon: 'compass' },
  { id: 'create', label: 'Tạo mới', icon: 'plusCircle' },
  { id: 'messages', label: 'Tin nhắn', icon: 'messageCircle' },
  { id: 'profile', label: 'Hồ sơ', icon: 'user' },
];

export class BottomNavComponent {
  private onSelect: ((tab: NavTab) => void) | null = null;
  private bound = false;

  render(container: HTMLElement, activeTab: NavTab, onSelect: (tab: NavTab) => void): void {
    this.onSelect = onSelect;
    if (!this.bound) {
      container.addEventListener('click', (e) => {
        const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-nav-tab]');
        if (!btn?.dataset.navTab || !this.onSelect) return;
        this.onSelect(btn.dataset.navTab as NavTab);
      });
      this.bound = true;
    }

    container.innerHTML = `
      <nav class="bottom-nav" aria-label="Điều hướng chính">
        <div class="bottom-nav-inner">
          ${NAV_ITEMS.map(
            (item) => `
              <button
                type="button"
                class="nav-item ${activeTab === item.id ? 'is-active' : ''}"
                data-nav-tab="${item.id}"
                aria-current="${activeTab === item.id ? 'page' : 'false'}"
              >
                ${iconSvg(item.icon, 20)}
                <span>${item.label}</span>
                <span class="nav-indicator" aria-hidden="true"></span>
              </button>
            `
          ).join('')}
        </div>
      </nav>
    `;
  }
}
