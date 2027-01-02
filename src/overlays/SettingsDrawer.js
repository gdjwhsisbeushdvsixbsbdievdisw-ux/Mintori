import { escapeHtml } from "../app/dom";
import { iconSvg } from "../app/icons";
import { renderTemplate } from "../app/template";
import { hasAdminAccess } from "../services/dataRepository";
import { isModalDismissTarget, mountOrUpdateModalShell } from "./ModalShell";
import settingsTemplate from "../templates/settings-drawer.html?raw";
class SettingsDrawerController {
  constructor() {
    this.bound = false;
  }
  render(container, props) {
    this.props = props;
    if (!props.open) {
      container.innerHTML = "";
      return;
    }
    if (!this.bound) {
      this.bindEvents(container);
      this.bound = true;
    }
    const s = props.settings;
    const accountActionsHtml = props.isAuthenticated
      ? `<div class="row-wrap">
          ${hasAdminAccess(props.currentRole) ? `<button type="button" class="btn btn-primary btn-sm" data-set-action="admin">${iconSvg("shield", 14)} Quản lý admin</button>` : ""}
          <button type="button" class="btn btn-danger-outline btn-sm" data-set-action="logout">${iconSvg("logOut", 14)} Đăng xuất</button>
        </div>`
      : `<button type="button" class="btn btn-primary btn-sm" data-set-action="auth">${iconSvg("logIn", 14)} Đăng nhập / Đăng ký</button>`;
    const seasonOptionsHtml = [
      ["auto", "Tự động theo tháng"],
      ["spring", "Mùa Xuân (Hoa đào)"],
      ["summer", "Mùa Hạ (Nắng sớm)"],
      ["autumn", "Mùa Thu (Lá vàng)"],
      ["winter", "Mùa Đông (Tuyết nhẹ)"]
    ].map(([v, l]) => `<option value="${v}" ${s.season === v ? "selected" : ""}>${l}</option>`).join("");
    const densityOptionsHtml = [
      ["low", "Nhẹ nhàng"],
      ["medium", "Vừa phải"],
      ["high", "Dày đặc"]
    ].map(([v, l]) => `<option value="${v}" ${s.particleDensity === v ? "selected" : ""}>${l}</option>`).join("");
    const poseOptionsHtml = [
      ["perching", "Đang đậu nhẹ"],
      ["flying", "Đang bay lượn"],
      ["standing", "Đứng yên"],
      ["sleeping", "Đang ngủ"]
    ].map(([v, l]) => `<option value="${v}" ${s.mascotPose === v ? "selected" : ""}>${l}</option>`).join("");
    const bodyHtml = renderTemplate(settingsTemplate, {
      currentRole: escapeHtml(props.currentRole),
      accountLine: props.isAuthenticated ? escapeHtml(props.userEmail || "Đã đăng nhập") : "Chưa đăng nhập",
      accountActionsHtml,
      lightActiveClass: s.theme === "light" ? "is-active" : "",
      darkActiveClass: s.theme === "dark" ? "is-active" : "",
      sunIcon: iconSvg("sun", 15),
      moonIcon: iconSvg("moon", 15),
      seasonOptionsHtml,
      effectsCheckedAttr: s.seasonEffectsEnabled ? "checked" : "",
      densityOptionsHtml,
      mascotCheckedAttr: s.mascotEnabled ? "checked" : "",
      poseOptionsHtml
    });
    mountOrUpdateModalShell(container, {
      title: "Cài đặt",
      subtitle: "Tùy chỉnh giao diện, hiệu ứng mùa và linh vật Mino",
      bodyHtml,
      fullscreen: true
    });
  }
  bindEvents(container) {
    container.addEventListener("click", (e) => {
      const target = e.target;
      if (isModalDismissTarget(target)) {
        this.props.onClose();
        return;
      }
      const themeBtn = target.closest("[data-set-theme]");
      if (themeBtn?.dataset.setTheme) {
        this.props.onUpdateSettings({ theme: themeBtn.dataset.setTheme });
        return;
      }
      const actionBtn = target.closest("[data-set-action]");
      if (actionBtn?.dataset.setAction === "auth") {
        this.props.onClose();
        this.props.onOpenAuth();
      } else if (actionBtn?.dataset.setAction === "admin") {
        this.props.onClose();
        this.props.onOpenAdmin();
      } else if (actionBtn?.dataset.setAction === "logout") {
        this.props.onLogout();
      }
    });
    container.addEventListener("change", (e) => {
      const el = e.target;
      if (el.id === "set-season") {
        this.props.onUpdateSettings({ season: el.value });
      } else if (el.id === "set-effects-on") {
        this.props.onUpdateSettings({ seasonEffectsEnabled: el.checked });
      } else if (el.id === "set-density") {
        this.props.onUpdateSettings({ particleDensity: el.value });
      } else if (el.id === "set-mascot-on") {
        this.props.onUpdateSettings({ mascotEnabled: el.checked });
      } else if (el.id === "set-mascot-pose") {
        this.props.onUpdateSettings({ mascotPose: el.value });
      }
    });
  }
}
export {
  SettingsDrawerController
};
