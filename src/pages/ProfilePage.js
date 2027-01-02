import { escapeAttr, escapeHtml, getInitials } from "../app/dom";
import { diamondIconSvg, goldCoinIconSvg, iconSvg } from "../app/icons";
import { renderTemplate } from "../app/template";
import { handleCharacterCardClick, renderCharacterCardHtml } from "../components/CharacterCard";
import { GamesArcadeController } from "../games/GamesArcade";
import { formatVipExpiry, hasAdminAccess, isVipActive } from "../services/dataRepository";
import profileTemplate from "../templates/profile-page.html?raw";
class ProfilePage {
  constructor() {
    this.subTab = "mine";
    this.editing = false;
    this.editName = "";
    this.editBio = "";
    this.bound = false;
    this.gamesArcade = new GamesArcadeController();
  }
  render(container, props) {
    this.props = props;
    if (!this.bound) {
      this.bindEvents(container);
      this.bound = true;
    }
    const vipActive = isVipActive(props.user.vipExpiresAt) || props.user.role === "VIP";
    const frameClass = props.avatarFrameId === "frame_sky" ? "frame-sky" : props.avatarFrameId === "frame_mint" ? "frame-mint" : props.avatarFrameId === "frame_vip_gold" ? "frame-gold" : "";
    const myChars = props.characters.filter((c) => c.creatorId === props.user.id);
    const favChars = props.characters.filter((c) => props.favoriteIds.includes(c.id));
    const shownChars = this.subTab === "mine" ? myChars : favChars;
    const vipBadgeHtml = vipActive
      ? `<span class="meta-sep" aria-hidden="true">·</span><span class="text-gold-semibold">VIP (${escapeHtml(formatVipExpiry(props.user.vipExpiresAt))})</span>`
      : "";
    const authActionsHtml = props.isAuthenticated
      ? `<button type="button" class="btn btn-outline btn-sm" data-prof-action="edit">${iconSvg("edit3", 14)}<span>Sửa hồ sơ</span></button>
         <button type="button" class="btn btn-danger-outline btn-sm" data-prof-action="logout">${iconSvg("logOut", 14)}<span>Đăng xuất</span></button>`
      : `<button type="button" class="btn btn-primary btn-sm" data-prof-action="auth">${iconSvg("logIn", 14)}<span>Đăng nhập</span></button>`;
    const editFormHtml = this.editing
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
      : "";
    const adminRowHtml = props.isAuthenticated && hasAdminAccess(props.user.role)
      ? `<button type="button" class="menu-row" data-prof-open="admin">
          <span class="menu-row-icon">${iconSvg("shield", 18)}</span>
          <span class="menu-row-text">
            <strong class="menu-row-title">Quản lý admin</strong>
            <span class="menu-row-sub">Kiểm duyệt nội dung, thành viên &amp; token</span>
          </span>
          <span class="menu-row-arrow">${iconSvg("chevronRight", 16)}</span>
        </button>`
      : "";
    const tabBodyHtml = this.subTab === "games"
      ? `<div id="prof-games-slot"></div>`
      : shownChars.length === 0
        ? `<div class="surface-box stack-3 empty-state-box empty-state-center">
            <p class="empty-state-muted">${this.subTab === "mine" ? "Bạn chưa tạo nhân vật nào." : "Bạn chưa lưu nhân vật yêu thích nào."}</p>
            <button type="button" class="btn btn-primary btn-sm" data-prof-nav="${this.subTab === "mine" ? "create" : "explore"}">
              ${this.subTab === "mine" ? "Tạo nhân vật đầu tiên" : "Đi tới Khám phá"}
            </button>
          </div>`
        : `<div class="char-grid">${shownChars.map(
            (character) => renderCharacterCardHtml({
              character,
              isFavorite: props.favoriteIds.includes(character.id),
              isLiked: props.likedIds.includes(character.id),
              extraFooterHtml: this.subTab === "mine"
                ? `<div class="grid-2 card-owner-actions">
                    <button type="button" class="btn btn-outline btn-sm" data-prof-vis="${escapeAttr(character.id)}">
                      ${iconSvg(character.isPublic ? "eye" : "eyeOff", 13)}
                      <span>${character.isPublic ? "Công khai" : "Riêng tư"}</span>
                    </button>
                    <button type="button" class="btn btn-danger-outline btn-sm" data-prof-del="${escapeAttr(character.id)}">
                      ${iconSvg("trash2", 13)}
                      <span>Xóa</span>
                    </button>
                  </div>`
                : void 0
            })
          ).join("")}</div>`;
    if (this.subTab !== "games") {
      this.gamesArcade.destroy();
    }
    container.innerHTML = renderTemplate(profileTemplate, {
      frameClass,
      initials: escapeHtml(getInitials(props.user.name)),
      userName: escapeHtml(props.user.name),
      userHandle: escapeHtml(props.user.handle),
      userRole: escapeHtml(props.user.role),
      vipBadgeHtml,
      userBio: escapeHtml(props.user.bio),
      authActionsHtml,
      myCharsCount: myChars.length.toLocaleString("vi-VN"),
      favCharsCount: favChars.length.toLocaleString("vi-VN"),
      diamondIcon: diamondIconSvg(17),
      diamonds: props.wallet.diamonds.toLocaleString("vi-VN"),
      goldIcon: goldCoinIconSvg(17),
      gold: props.wallet.gold.toLocaleString("vi-VN"),
      editFormHtml,
      walletIcon: iconSvg("wallet", 18),
      shopIcon: iconSvg("shoppingBag", 18),
      crownIcon: iconSvg("crown", 18),
      trophyIcon: iconSvg("trophy", 18),
      paletteIcon: iconSvg("palette", 18),
      heartIcon: iconSvg("heart", 18, true),
      gamepadIcon: iconSvg("gamepad", 18),
      chevronRightIcon: iconSvg("chevronRight", 16),
      adminRowHtml,
      mineActiveClass: this.subTab === "mine" ? "is-active" : "",
      favsActiveClass: this.subTab === "favs" ? "is-active" : "",
      gamesActiveClass: this.subTab === "games" ? "is-active" : "",
      myCharsRawCount: String(myChars.length),
      favCharsRawCount: String(favChars.length),
      tabBodyHtml
    });
    if (this.subTab === "games") {
      const gamesSlot = container.querySelector("#prof-games-slot");
      if (gamesSlot) this.gamesArcade.render(gamesSlot);
    }
  }
  bindEvents(container) {
    container.addEventListener("click", (e) => {
      const target = e.target;
      const openBtn = target.closest("[data-prof-open]");
      if (openBtn?.dataset.profOpen) {
        switch (openBtn.dataset.profOpen) {
          case "wallet":
            this.props.onOpenWallet();
            break;
          case "shop":
            this.props.onOpenShop();
            break;
          case "vip":
            this.props.onOpenVip();
            break;
          case "quests":
            this.props.onOpenQuests();
            break;
          case "creator":
            this.props.onOpenCreator();
            break;
          case "couple":
            this.props.onOpenCouple();
            break;
          case "games":
            this.subTab = "games";
            this.render(container, this.props);
            container.querySelector("#prof-tabs-section")?.scrollIntoView({ behavior: "smooth", block: "start" });
            break;
          case "admin":
            this.props.onOpenAdmin();
            break;
        }
        return;
      }
      const tabBtn = target.closest("[data-prof-tab]");
      if (tabBtn?.dataset.profTab) {
        this.subTab = tabBtn.dataset.profTab;
        this.render(container, this.props);
        return;
      }
      const navBtn = target.closest("[data-prof-nav]");
      if (navBtn?.dataset.profNav) {
        this.props.onNavigate(navBtn.dataset.profNav);
        return;
      }
      const actionBtn = target.closest("[data-prof-action]");
      if (actionBtn?.dataset.profAction) {
        switch (actionBtn.dataset.profAction) {
          case "edit":
            this.editing = true;
            this.editName = this.props.user.name;
            this.editBio = this.props.user.bio;
            this.render(container, this.props);
            break;
          case "cancel-edit":
            this.editing = false;
            this.render(container, this.props);
            break;
          case "auth":
            this.props.onOpenAuth();
            break;
          case "logout":
            this.props.onLogout();
            break;
        }
        return;
      }
      const visBtn = target.closest("[data-prof-vis]");
      if (visBtn?.dataset.profVis) {
        this.props.onToggleCharacterVisibility(visBtn.dataset.profVis);
        return;
      }
      const delBtn = target.closest("[data-prof-del]");
      if (delBtn?.dataset.profDel) {
        this.props.onDeleteCharacter(delBtn.dataset.profDel);
        return;
      }
      handleCharacterCardClick(target, this.props);
    });
    container.addEventListener("input", (e) => {
      const el = e.target;
      if (el.id === "prof-name") this.editName = el.value;
      else if (el.id === "prof-bio") this.editBio = el.value;
    });
    container.addEventListener("submit", async (e) => {
      const form = e.target.closest("form[data-prof-edit-form]");
      if (!form) return;
      e.preventDefault();
      this.editing = false;
      await this.props.onUpdateProfile({
        name: this.editName.trim() || this.props.user.name,
        bio: this.editBio.trim()
      });
    });
  }
}
export {
  ProfilePage
};
