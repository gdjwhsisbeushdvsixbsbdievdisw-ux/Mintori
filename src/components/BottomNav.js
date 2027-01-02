import { iconSvg } from "../app/icons";

const NAV_ITEMS = [
  { id: "home", label: "Trang chủ", icon: "home" },
  { id: "explore", label: "Khám phá", icon: "compass" },
  { id: "create", label: "Tạo mới", icon: "plusCircle" },
  { id: "messages", label: "Tin nhắn", icon: "messageCircle" },
  { id: "profile", label: "Hồ sơ", icon: "user" }
];

export class BottomNavComponent {
  constructor() {
    this.onSelect = null;
    this.lastTab = null;
    this.bound = false;
  }

  render(container, activeTab, onSelect) {
    this.onSelect = onSelect;
    if (!this.bound) {
      container.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-nav-tab]");
        if (!btn?.dataset.navTab || !this.onSelect) return;
        this.onSelect(btn.dataset.navTab);
      });
      this.bound = true;
    }

    if (this.lastTab === activeTab && container.firstElementChild) return;
    this.lastTab = activeTab;

    container.innerHTML = `
      <nav class="bottom-nav" aria-label="Điều hướng chính trên di động">
        <div class="bottom-nav-inner">
          ${NAV_ITEMS.map(
            (item) => `
              <button
                type="button"
                class="nav-item ${activeTab === item.id ? "is-active" : ""}"
                data-nav-tab="${item.id}"
                aria-current="${activeTab === item.id ? "page" : "false"}"
              >
                ${iconSvg(item.icon, 20)}
                <span>${item.label}</span>
              </button>
            `
          ).join("")}
        </div>
      </nav>
    `;
  }
}
