import { APP_CONFIG } from "../config/appConfig";
import { escapeAttr, escapeHtml, formatNumberVi } from "../app/dom";
import { diamondIconSvg, goldCoinIconSvg, iconSvg } from "../app/icons";
import { renderTemplate } from "../app/template";
import topbarTemplate from "../templates/topbar.html?raw";
const DESKTOP_NAV = [
  { id: "home", label: "Trang chủ" },
  { id: "explore", label: "Khám phá" },
  { id: "create", label: "Tạo mới" },
  { id: "messages", label: "Tin nhắn" },
  { id: "profile", label: "Hồ sơ" }
];
class TopBarComponent {
  constructor() {
    this.bound = false;
    this.lastKey = "";
  }
  render(container, props) {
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
          class="topbar-nav-link ${props.activeTab === item.id ? "is-active" : ""}"
          data-tb-nav="${item.id}"
          aria-current="${props.activeTab === item.id ? "page" : "false"}"
        >
          ${escapeHtml(item.label)}
        </button>
      `
    ).join("");
    const notifBadgeHtml =
      props.unreadNotifications > 0
        ? `<span class="notif-badge">${props.unreadNotifications > 9 ? "9+" : props.unreadNotifications}</span>`
        : "";
    const adminButtonHtml = props.hasAdminPermission
      ? `<button type="button" class="icon-btn" data-tb-action="admin" aria-label="Quản lý admin (${escapeAttr(props.userRole)})" title="Quản lý admin (${escapeAttr(props.userRole)})">
            ${iconSvg("shield", 18)}
          </button>`
      : "";
    const authButtonHtml = !props.isAuthenticated
      ? `<button type="button" class="btn btn-primary btn-sm" data-tb-action="auth">
            <span>Đăng nhập</span>
          </button>`
      : "";
    container.innerHTML = renderTemplate(topbarTemplate, {
      brandNameAttr: escapeAttr(APP_CONFIG.brandName),
      brandName: escapeHtml(APP_CONFIG.brandName),
      brandIcon: iconSvg("feather", 17),
      navItemsHtml,
      diamondIcon: diamondIconSvg(14),
      diamonds: escapeHtml(formatNumberVi(props.wallet.diamonds)),
      goldIcon: goldCoinIconSvg(14),
      gold: escapeHtml(formatNumberVi(props.wallet.gold)),
      bellIcon: iconSvg("bell", 18),
      notifBadgeHtml,
      adminButtonHtml,
      settingsIcon: iconSvg("settings", 18),
      authButtonHtml
    });
  }
  bindEvents(container) {
    container.addEventListener("click", (e) => {
      const target = e.target;
      const navBtn = target.closest("[data-tb-nav]");
      if (navBtn?.dataset.tbNav) {
        this.props.onSelectTab(navBtn.dataset.tbNav);
        return;
      }
      const btn = target.closest("[data-tb-action]");
      if (!btn) return;
      switch (btn.dataset.tbAction) {
        case "logo":
          this.props.onLogoClick();
          break;
        case "wallet":
          this.props.onOpenWallet();
          break;
        case "notifications":
          this.props.onOpenNotifications();
          break;
        case "admin":
          this.props.onOpenAdmin();
          break;
        case "auth":
          this.props.onOpenAuth();
          break;
        case "settings":
          this.props.onOpenSettings();
          break;
      }
    });
  }
}
export {
  TopBarComponent
};
