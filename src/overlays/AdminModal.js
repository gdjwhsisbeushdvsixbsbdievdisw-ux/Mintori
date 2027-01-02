import { APP_CONFIG } from "../config/appConfig";
import { escapeAttr, escapeHtml, formatNumberVi, getInitials, sanitizeUrl } from "../app/dom";
import { renderTemplate } from "../app/template";
import { isModalDismissTarget, mountOrUpdateModalShell } from "./ModalShell";
import adminModalTemplate from "../templates/admin-modal.html?raw";
import adminOverviewTemplate from "../templates/admin-overview-tab.html?raw";
import adminContentTemplate from "../templates/admin-content-tab.html?raw";
import adminReportsTemplate from "../templates/admin-reports-tab.html?raw";
import adminUsersTemplate from "../templates/admin-users-tab.html?raw";
import adminCatalogTemplate from "../templates/admin-catalog-tab.html?raw";
import adminTokensTemplate from "../templates/admin-tokens-tab.html?raw";
import adminNotificationsTemplate from "../templates/admin-notifications-tab.html?raw";
import adminCouponsTemplate from "../templates/admin-coupons-tab.html?raw";

const VALID_TABS = new Set(["overview", "content", "reports", "users", "catalog", "tokens", "notifications", "coupons"]);
const ADMIN_PLUS_ROLES = new Set(["Owner", "Super Admin", "Admin"]);
const SUPER_ADMIN_PLUS_ROLES = new Set(["Owner", "Super Admin"]);

const SHOP_CATEGORIES = [
  { value: "avatar_frame", label: "Khung avatar", previewKey: "sky" },
  { value: "chat_bg", label: "Nền chat", previewKey: "cloud" },
  { value: "bird_skin", label: "Skin chim", previewKey: "snow" },
  { value: "season_effect", label: "Hiệu ứng mùa", previewKey: "sparkle" },
  { value: "gift", label: "Quà tặng", previewKey: "gift_tea" }
];

const CREATOR_STATUS_LABELS = {
  none: "Chưa gửi hồ sơ",
  pending: "Chờ duyệt",
  approved: "Đã duyệt",
  rejected: "Từ chối"
};

function getRoleScopeText(role) {
  if (role === "Owner") return "Toàn quyền: kiểm duyệt, thành viên, phân quyền, cửa hàng và token.";
  if (role === "Super Admin") return "Quản lý kiểm duyệt, thành viên, gói nạp, cửa hàng và điều chỉnh token.";
  if (role === "Admin") return "Kiểm duyệt nội dung, xử lý báo cáo, duyệt Nhà Sáng Tạo và thêm thành viên.";
  return "Kiểm duyệt nội dung (nhân vật, bài viết) và xử lý báo cáo vi phạm.";
}

function getCategoryLabel(value) {
  return SHOP_CATEGORIES.find((c) => c.value === value)?.label ?? value;
}

function getDefaultPreviewKey(category) {
  return SHOP_CATEGORIES.find((c) => c.value === category)?.previewKey ?? "sky";
}

function renderFeedbackAlert(feedback) {
  if (!feedback) return "";
  return `<div class="alert ${feedback.ok ? "alert-success" : "alert-error"}">${escapeHtml(feedback.text)}</div>`;
}

class AdminModalController {
  constructor() {
    this.tab = "overview";
    this.tabScrollTop = {};
    this.adjustFeedback = null;
    this.userFeedback = null;
    this.notifFeedback = null;
    this.couponFeedback = null;
    this.editingPackageId = null;
    this.editingItemId = null;
    this.bound = false;
    this.props = null;
  }

  getPermissions(props) {
    const role = props?.userRole ?? "User";
    return {
      role,
      isAdminPlus: ADMIN_PLUS_ROLES.has(role),
      isSuperAdminPlus: SUPER_ADMIN_PLUS_ROLES.has(role),
      isOwner: role === "Owner"
    };
  }

  getReportCounts(props) {
    const forumReports = props.forumReports ?? [];
    const chatReports = props.chatReports ?? [];
    const forumPending = forumReports.filter((r) => !r.resolved).length;
    const chatPending = chatReports.filter((r) => !r.resolved).length;
    return {
      forumReports,
      chatReports,
      forumPending,
      chatPending,
      totalPending: forumPending + chatPending
    };
  }

  buildTabBody(props) {
    const perm = this.getPermissions(props);
    const reports = this.getReportCounts(props);
    const characters = props.characters ?? [];
    const forumPosts = props.forumPosts ?? [];
    const managedUsers = props.managedUsers ?? [];
    const transactions = props.transactions ?? [];
    const topUpPackages = props.topUpPackages ?? [];
    const shopItems = props.shopItems ?? [];

    if (this.tab === "overview") {
      const charPublic = characters.filter((c) => c.isPublic).length;
      const charHidden = characters.length - charPublic;
      return renderTemplate(adminOverviewTemplate, {
        userRole: escapeHtml(perm.role),
        roleScopeText: escapeHtml(getRoleScopeText(perm.role)),
        modeLabel: props.serverMode ? "Máy chủ trực tuyến" : "Chế độ cục bộ",
        charTotal: String(characters.length),
        charPublic: String(charPublic),
        charHidden: String(charHidden),
        postTotal: String(forumPosts.length),
        reportsKpiClass: reports.totalPending > 0 ? "is-alert" : "",
        pendingReports: String(reports.totalPending),
        forumPending: String(reports.forumPending),
        chatPending: String(reports.chatPending),
        userTotal: String(managedUsers.length),
        catalogTotal: String(topUpPackages.length + shopItems.length),
        packTotal: String(topUpPackages.length),
        itemTotal: String(shopItems.length),
        diamonds: formatNumberVi(props.wallet?.diamonds ?? 0),
        gold: formatNumberVi(props.wallet?.gold ?? 0),
        txTotal: String(transactions.length)
      });
    }

    if (this.tab === "notifications") {
      return renderTemplate(adminNotificationsTemplate, {
        notifFeedbackHtml: renderFeedbackAlert(this.notifFeedback)
      });
    }

    if (this.tab === "coupons") {
      const coupons = props.coupons ?? [
        { code: "MINTORI2027", currency: "diamonds", amount: 50, remaining: 84 },
        { code: "WELCOMEGOLD", currency: "gold", amount: 500, remaining: 230 }
      ];
      const couponsListHtml = coupons.length === 0
        ? `<div class="surface-box admin-empty-box">Chưa có mã quà tặng nào.</div>`
        : `<ul class="divider-list">${coupons.map((cp) => `
            <li class="admin-list-item row-between flex-wrap-gap-sm">
              <div class="stack-1 min-w-0">
                <strong class="font-mono-num text-main-strong">${escapeHtml(cp.code)}</strong>
                <span class="admin-item-meta">${cp.currency === "diamonds" ? "💎 50 Kim Cương" : "🪙 500 Vàng"} · Còn lại: ${cp.remaining} lượt</span>
              </div>
              <button type="button" class="btn btn-danger-outline btn-sm" data-adm-cp-del="${escapeAttr(cp.code)}">Xóa mã</button>
            </li>
          `).join("")}</ul>`;
      return renderTemplate(adminCouponsTemplate, {
        couponFeedbackHtml: renderFeedbackAlert(this.couponFeedback),
        couponsListHtml
      });
    }

    if (this.tab === "content") {
      const creatorStatus = props.creator?.status ?? "none";
      const charactersHtml = characters.length === 0
        ? `<div class="surface-box admin-empty-box">Chưa có nhân vật nào.</div>`
        : `<ul class="divider-list">${characters.map(
            (c) => {
              const imgSrc = sanitizeUrl(c.avatarUrl);
              const thumb = imgSrc
                ? `<span class="admin-char-thumb"><img src="${escapeAttr(imgSrc)}" alt="${escapeAttr(c.name)}" loading="lazy" referrerpolicy="no-referrer" /></span>`
                : `<span class="admin-char-thumb">${escapeHtml(getInitials(c.name))}</span>`;
              return `<li class="admin-list-item row-between flex-wrap-gap-sm">
                        <div class="admin-char-row min-w-0">
                          ${thumb}
                          <div class="min-w-0">
                            <div class="admin-item-title">${escapeHtml(c.name)}</div>
                            <div class="admin-item-meta">${c.isPublic ? "Công khai" : "Đang ẩn"} · ${formatNumberVi(c.likes ?? 0)} thích</div>
                          </div>
                        </div>
                        <div class="row-wrap">
                          <button type="button" class="btn btn-outline btn-sm" data-adm-char-vis="${escapeAttr(c.id)}">${c.isPublic ? "Ẩn" : "Hiện"}</button>
                          <button type="button" class="btn btn-danger-outline btn-sm" data-adm-char-del="${escapeAttr(c.id)}">Xóa</button>
                        </div>
                      </li>`;
            }
          ).join("")}</ul>`;

      const forumPostsHtml = forumPosts.length === 0
        ? `<div class="surface-box admin-empty-box">Chưa có bài viết diễn đàn nào.</div>`
        : `<ul class="divider-list">${forumPosts.map(
            (p) => `<li class="admin-list-item row-between flex-wrap-gap-sm">
                      <div class="min-w-0">
                        <div class="admin-item-title-sm">${escapeHtml(p.title)}</div>
                        <div class="admin-item-meta">${escapeHtml(p.authorName || "Thành viên")} · ${escapeHtml(p.category || "Chung")} · ${formatNumberVi(p.likes ?? 0)} thích</div>
                      </div>
                      <button type="button" class="btn btn-danger-outline btn-sm" data-adm-post-del="${escapeAttr(p.id)}">Gỡ bài</button>
                    </li>`
          ).join("")}</ul>`;

      return renderTemplate(adminContentTemplate, {
        creatorPenName: escapeHtml(props.creator?.penName ?? "—"),
        creatorStatusLabel: escapeHtml(CREATOR_STATUS_LABELS[creatorStatus] ?? creatorStatus),
        creatorPermNote: perm.isAdminPlus ? "" : " · Yêu cầu Admin+",
        creatorBtnDisabled: perm.isAdminPlus ? "" : "disabled",
        charCount: String(characters.length),
        charactersHtml,
        postCount: String(forumPosts.length),
        forumPostsHtml
      });
    }

    if (this.tab === "reports") {
      const forumReportsHtml = reports.forumReports.length === 0
        ? `<div class="surface-box admin-empty-box">Chưa có báo cáo bài viết nào.</div>`
        : `<ul class="divider-list">${reports.forumReports.map(
            (r) => `<li class="admin-list-item-lg row-between flex-wrap-gap-sm">
                      <div class="min-w-0">
                        <div class="admin-item-title-sm">${escapeHtml(r.postTitle)}</div>
                        <div class="admin-item-meta">${escapeHtml(r.reason)} · ${r.resolved ? "Đã xử lý" : "Chờ xử lý"}</div>
                      </div>
                      ${!r.resolved ? `<div class="row-wrap">
                              <button type="button" class="btn btn-danger-outline btn-sm" data-adm-rep-del="${escapeAttr(r.id)}">Gỡ bài</button>
                              <button type="button" class="btn btn-outline btn-sm" data-adm-rep-close="${escapeAttr(r.id)}">Đóng</button>
                            </div>` : `<span class="tag-chip tag-chip-mint">Xong</span>`}
                    </li>`
          ).join("")}</ul>`;

      const chatReportsHtml = reports.chatReports.length === 0
        ? `<div class="surface-box admin-empty-box">Chưa có báo cáo chat nào.</div>`
        : `<ul class="divider-list">${reports.chatReports.map(
            (r) => `<li class="admin-list-item-lg row-between flex-wrap-gap-sm">
                      <div class="min-w-0">
                        <div class="admin-item-title-sm">${escapeHtml(r.characterName)}</div>
                        <div class="admin-item-meta">${escapeHtml(r.messageExcerpt)} · ${r.resolved ? "Đã xử lý" : "Chờ xử lý"}</div>
                      </div>
                      ${!r.resolved && props.onResolveChatReport
                        ? `<button type="button" class="btn btn-outline btn-sm" data-adm-chatrep="${escapeAttr(r.id)}">Đã xử lý</button>`
                        : `<span class="tag-chip tag-chip-mint">Xong</span>`}
                    </li>`
          ).join("")}</ul>`;

      return renderTemplate(adminReportsTemplate, {
        forumPending: String(reports.forumPending),
        forumCount: String(reports.forumReports.length),
        forumReportsHtml,
        chatPending: String(reports.chatPending),
        chatCount: String(reports.chatReports.length),
        chatReportsHtml
      });
    }

    if (this.tab === "users") {
      const allowedAddRoles = perm.isOwner
        ? APP_CONFIG.allRoles
        : APP_CONFIG.allRoles.filter((r) => !ADMIN_PLUS_ROLES.has(r));

      const usersHtml = managedUsers.length === 0
        ? `<div class="surface-box admin-empty-box">Chưa có thành viên nào.</div>`
        : `<ul class="divider-list">${managedUsers.map(
            (u) => {
              const isSelf = u.id === props.currentUserId;
              const selectDisabled = !perm.isOwner || isSelf ? "disabled" : "";
              return `<li class="admin-list-item row-between flex-wrap-gap-sm">
                        <div class="min-w-0">
                          <div class="admin-item-title">${escapeHtml(u.name)}${isSelf ? " (Bạn)" : ""}</div>
                          <div class="admin-item-meta">${escapeHtml(u.handle)}${u.createdAt ? ` · ${escapeHtml(u.createdAt)}` : ""}</div>
                        </div>
                        <select class="select-field select-field-sm select-auto" data-adm-role="${escapeAttr(u.id)}" ${selectDisabled}>
                          ${APP_CONFIG.allRoles.map(
                            (role) => `<option value="${escapeAttr(role)}" ${u.role === role ? "selected" : ""}>${escapeHtml(role)}</option>`
                          ).join("")}
                        </select>
                      </li>`;
            }
          ).join("")}</ul>`;

      return renderTemplate(adminUsersTemplate, {
        addUserPermNote: perm.isAdminPlus ? "Bạn có quyền thêm tài khoản mới" : "Yêu cầu Admin+",
        addUserDisabled: perm.isAdminPlus ? "" : "disabled",
        addUserHandleRequired: props.serverMode ? "" : "required",
        addUserEmailRequired: props.serverMode ? "required" : "",
        emailPlaceholder: props.serverMode ? "Email đăng nhập *" : "Email (tùy chọn)",
        addUserRoleOptions: allowedAddRoles.map(
          (role) => `<option value="${escapeAttr(role)}" ${role === "User" ? "selected" : ""}>${escapeHtml(role)}</option>`
        ).join(""),
        userFeedbackHtml: renderFeedbackAlert(this.userFeedback),
        userCount: String(managedUsers.length),
        roleChangeNote: perm.isOwner ? "Bạn có thể đổi vai trò" : "Chỉ Owner được đổi vai trò",
        usersHtml
      });
    }

    if (this.tab === "catalog") {
      const editPkg = this.editingPackageId
        ? topUpPackages.find((p) => p.id === this.editingPackageId) ?? null
        : null;
      const editItem = this.editingItemId
        ? shopItems.find((i) => i.id === this.editingItemId) ?? null
        : null;
      const disabledAttr = perm.isSuperAdminPlus ? "" : "disabled";

      const packagesHtml = topUpPackages.length === 0
        ? `<div class="surface-box admin-empty-box">Chưa có gói nạp nào.</div>`
        : `<ul class="divider-list">${topUpPackages.map(
            (p) => `<li class="admin-list-item row-between flex-wrap-gap-sm">
                      <div class="min-w-0">
                        <div class="admin-item-title-sm">${escapeHtml(p.label)}</div>
                        <div class="admin-item-meta font-mono-num">${formatNumberVi(p.diamonds)} 💎${p.bonusDiamonds > 0 ? ` + ${formatNumberVi(p.bonusDiamonds)} tặng` : ""} · ${formatNumberVi(p.priceVnd)}đ</div>
                      </div>
                      <button type="button" class="btn btn-outline btn-sm" data-adm-pack-edit="${escapeAttr(p.id)}" ${disabledAttr}>Sửa</button>
                    </li>`
          ).join("")}</ul>`;

      const shopItemsHtml = shopItems.length === 0
        ? `<div class="surface-box admin-empty-box">Chưa có vật phẩm nào.</div>`
        : `<ul class="divider-list">${shopItems.map(
            (item) => `<li class="admin-list-item row-between flex-wrap-gap-sm">
                         <div class="min-w-0">
                           <div class="admin-item-title-sm">${escapeHtml(item.name)}</div>
                           <div class="admin-item-meta">${escapeHtml(getCategoryLabel(item.category))} · <span class="font-mono-num">${formatNumberVi(item.price)} ${item.currency === "diamonds" ? "💎" : "🪙"}</span></div>
                         </div>
                         <button type="button" class="btn btn-outline btn-sm" data-adm-item-edit="${escapeAttr(item.id)}" ${disabledAttr}>Sửa</button>
                       </li>`
          ).join("")}</ul>`;

      return renderTemplate(adminCatalogTemplate, {
        catalogPermNote: perm.isSuperAdminPlus
          ? "Chọn Sửa để cập nhật nhanh hoặc điền mới để thêm gói/vật phẩm."
          : "Yêu cầu quyền Super Admin hoặc Owner để chỉnh sửa cửa hàng.",
        catalogDisabled: disabledAttr,
        packCount: String(topUpPackages.length),
        packEditId: escapeAttr(editPkg?.id ?? ""),
        packEditLabel: escapeAttr(editPkg?.label ?? ""),
        packEditDiamonds: editPkg ? String(editPkg.diamonds) : "",
        packEditBonus: editPkg ? String(editPkg.bonusDiamonds ?? 0) : "0",
        packEditPrice: editPkg ? String(editPkg.priceVnd) : "",
        packSubmitLabel: editPkg ? "Cập nhật gói nạp" : "Thêm gói nạp",
        packCancelBtn: editPkg ? `<button type="button" class="btn btn-outline btn-sm" data-adm-pack-cancel="1">Hủy sửa</button>` : "",
        packagesHtml,
        itemCount: String(shopItems.length),
        itemEditId: escapeAttr(editItem?.id ?? ""),
        itemEditName: escapeAttr(editItem?.name ?? ""),
        itemCategoryOptions: SHOP_CATEGORIES.map(
          (c) => `<option value="${escapeAttr(c.value)}" ${(editItem?.category ?? "avatar_frame") === c.value ? "selected" : ""}>${escapeHtml(c.label)}</option>`
        ).join(""),
        itemCurrencyOptions: [
          `<option value="gold" ${(editItem?.currency ?? "gold") === "gold" ? "selected" : ""}>Vàng</option>`,
          `<option value="diamonds" ${editItem?.currency === "diamonds" ? "selected" : ""}>Kim Cương</option>`
        ].join(""),
        itemEditPrice: editItem ? String(editItem.price) : "",
        itemEditDesc: escapeAttr(editItem?.description ?? ""),
        itemSubmitLabel: editItem ? "Cập nhật vật phẩm" : "Thêm vật phẩm",
        itemCancelBtn: editItem ? `<button type="button" class="btn btn-outline btn-sm" data-adm-item-cancel="1">Hủy sửa</button>` : "",
        shopItemsHtml
      });
    }

    // tokens tab
    const currentId = props.currentUserId ?? "";
    const targetOptions = [
      `<option value="${escapeAttr(currentId)}">Tài khoản của bạn</option>`,
      ...managedUsers
        .filter((u) => u.id !== currentId)
        .map((u) => `<option value="${escapeAttr(u.id)}">${escapeHtml(u.name)} (${escapeHtml(u.handle)})</option>`)
    ].join("");

    const transactionsHtml = transactions.length === 0
      ? `<div class="surface-box admin-empty-box">Chưa có giao dịch nào.</div>`
      : `<ul class="divider-list">${transactions.slice(0, 15).map(
          (tx) => `<li class="admin-tx-item row-between flex-wrap-gap-sm">
                    <div class="min-w-0">
                      <strong class="font-mono-num">${escapeHtml(tx.code)}</strong> · ${escapeHtml(tx.description)}
                    </div>
                    <span class="font-mono-num admin-tx-delta">
                      ${tx.amountDelta > 0 ? `+${formatNumberVi(tx.amountDelta)}` : formatNumberVi(tx.amountDelta)} ${tx.currency === "diamonds" ? "💎" : "🪙"}
                    </span>
                  </li>`
        ).join("")}</ul>`;

    return renderTemplate(adminTokensTemplate, {
      adjustPermNote: perm.isSuperAdminPlus ? "Bắt buộc ghi rõ lý do" : "Yêu cầu Super Admin / Owner",
      adjustDisabled: perm.isSuperAdminPlus ? "" : "disabled",
      targetUserOptions: targetOptions,
      adjustFeedbackHtml: renderFeedbackAlert(this.adjustFeedback),
      txCount: String(transactions.length),
      transactionsHtml,
      diamonds: formatNumberVi(props.wallet?.diamonds ?? 0),
      gold: formatNumberVi(props.wallet?.gold ?? 0)
    });
  }

  syncTabBar(container, pendingReports) {
    const tabButtons = container.querySelectorAll("[data-adm-tab]");
    tabButtons.forEach((btn) => {
      if (!btn.closest("#adm-tab-bar")) return;
      const isActive = btn.dataset.admTab === this.tab;
      btn.classList.toggle("is-active", isActive);
      btn.setAttribute("aria-selected", isActive ? "true" : "false");
    });

    const badge = container.querySelector("#adm-reports-badge");
    if (badge) {
      badge.textContent = String(pendingReports);
      badge.classList.toggle("is-empty", pendingReports <= 0);
    }
  }

  updatePanelOnly(container, props, resetScroll = false) {
    const tabPanel = container.querySelector("#adm-tab-panel");
    const scrollBody = container.querySelector("#modal-scroll-body");
    if (!tabPanel) return false;

    const titleEl = container.querySelector(".modal-title");
    const expectedTitle = `Bảng Quản Trị (${props.userRole})`;
    if (titleEl && titleEl.textContent !== expectedTitle) {
      titleEl.textContent = expectedTitle;
    }

    const { totalPending } = this.getReportCounts(props);
    this.syncTabBar(container, totalPending);

    const prevScroll = scrollBody ? scrollBody.scrollTop : 0;
    tabPanel.innerHTML = this.buildTabBody(props);
    if (scrollBody) {
      scrollBody.scrollTop = resetScroll ? (this.tabScrollTop[this.tab] ?? 0) : prevScroll;
    }
    return true;
  }

  switchTab(container, nextTab) {
    if (!VALID_TABS.has(nextTab) || nextTab === this.tab || !this.props?.open) return;
    const scrollBody = container.querySelector("#modal-scroll-body");
    if (scrollBody) {
      this.tabScrollTop[this.tab] = scrollBody.scrollTop;
    }
    this.tab = nextTab;
    this.updatePanelOnly(container, this.props, true);
  }

  render(container, props) {
    this.props = props;
    if (!props.open) {
      this.adjustFeedback = null;
      this.userFeedback = null;
      this.editingPackageId = null;
      this.editingItemId = null;
      this.tabScrollTop = {};
      container.innerHTML = "";
      return;
    }
    if (!this.bound) {
      this.bindEvents(container);
      this.bound = true;
    }

    if (this.updatePanelOnly(container, props, false)) {
      return;
    }

    const { totalPending } = this.getReportCounts(props);
    const bodyHtml = renderTemplate(adminModalTemplate, {
      overviewActive: this.tab === "overview" ? "is-active" : "",
      overviewSelected: this.tab === "overview" ? "true" : "false",
      contentActive: this.tab === "content" ? "is-active" : "",
      contentSelected: this.tab === "content" ? "true" : "false",
      reportsActive: this.tab === "reports" ? "is-active" : "",
      reportsSelected: this.tab === "reports" ? "true" : "false",
      reportsBadgeClass: totalPending > 0 ? "" : "is-empty",
      pendingReportsCount: String(totalPending),
      usersActive: this.tab === "users" ? "is-active" : "",
      usersSelected: this.tab === "users" ? "true" : "false",
      catalogActive: this.tab === "catalog" ? "is-active" : "",
      catalogSelected: this.tab === "catalog" ? "true" : "false",
      tokensActive: this.tab === "tokens" ? "is-active" : "",
      tokensSelected: this.tab === "tokens" ? "true" : "false",
      notifActive: this.tab === "notifications" ? "is-active" : "",
      notifSelected: this.tab === "notifications" ? "true" : "false",
      couponsActive: this.tab === "coupons" ? "is-active" : "",
      couponsSelected: this.tab === "coupons" ? "true" : "false",
      tabBody: this.buildTabBody(props)
    });

    mountOrUpdateModalShell(container, {
      title: `Bảng Quản Trị (${props.userRole})`,
      subtitle: "Tổng quan, kiểm duyệt, báo cáo, thành viên, cửa hàng và điều chỉnh token",
      bodyHtml,
      fullscreen: true
    });
  }

  bindEvents(container) {
    container.addEventListener("click", async (e) => {
      const target = e.target;
      if (isModalDismissTarget(target)) {
        this.props?.onClose();
        return;
      }
      const tabBtn = target.closest("[data-adm-tab]");
      if (tabBtn?.dataset.admTab) {
        this.switchTab(container, tabBtn.dataset.admTab);
        return;
      }
      const crBtn = target.closest("[data-adm-creator]");
      if (crBtn?.dataset.admCreator) {
        this.props.onSetCreatorStatus(crBtn.dataset.admCreator);
        return;
      }
      const visBtn = target.closest("[data-adm-char-vis]");
      if (visBtn?.dataset.admCharVis) {
        this.props.onToggleCharacterVisibility(visBtn.dataset.admCharVis);
        return;
      }
      const delBtn = target.closest("[data-adm-char-del]");
      if (delBtn?.dataset.admCharDel) {
        this.props.onDeleteCharacter(delBtn.dataset.admCharDel);
        return;
      }
      const postDelBtn = target.closest("[data-adm-post-del]");
      if (postDelBtn?.dataset.admPostDel && this.props.onDeleteForumPost) {
        this.props.onDeleteForumPost(postDelBtn.dataset.admPostDel);
        return;
      }
      const repDel = target.closest("[data-adm-rep-del]");
      if (repDel?.dataset.admRepDel) {
        this.props.onResolveReport(repDel.dataset.admRepDel, true);
        return;
      }
      const repClose = target.closest("[data-adm-rep-close]");
      if (repClose?.dataset.admRepClose) {
        this.props.onResolveReport(repClose.dataset.admRepClose, false);
        return;
      }
      const chatRep = target.closest("[data-adm-chatrep]");
      if (chatRep?.dataset.admChatrep && this.props.onResolveChatReport) {
        this.props.onResolveChatReport(chatRep.dataset.admChatrep);
        return;
      }
      const packEdit = target.closest("[data-adm-pack-edit]");
      if (packEdit?.dataset.admPackEdit) {
        this.editingPackageId = packEdit.dataset.admPackEdit;
        this.updatePanelOnly(container, this.props, false);
        return;
      }
      if (target.closest("[data-adm-pack-cancel]")) {
        this.editingPackageId = null;
        this.updatePanelOnly(container, this.props, false);
        return;
      }
      const itemEdit = target.closest("[data-adm-item-edit]");
      if (itemEdit?.dataset.admItemEdit) {
        this.editingItemId = itemEdit.dataset.admItemEdit;
        this.updatePanelOnly(container, this.props, false);
        return;
      }
      if (target.closest("[data-adm-item-cancel]")) {
        this.editingItemId = null;
        this.updatePanelOnly(container, this.props, false);
        return;
      }
      const cpDel = target.closest("[data-adm-cp-del]");
      if (cpDel?.dataset.admCpDel && this.props.onDeleteCoupon) {
        await this.props.onDeleteCoupon(cpDel.dataset.admCpDel);
        this.updatePanelOnly(container, this.props, false);
      }
    });

    container.addEventListener("change", (e) => {
      const sel = e.target;
      if (sel?.dataset?.admRole) {
        this.props.onChangeManagedUserRole(sel.dataset.admRole, sel.value);
      }
    });

    container.addEventListener("submit", async (e) => {
      const target = e.target;

      if (target.closest("form[data-adm-adjust-form]")) {
        e.preventDefault();
        const targetUserId = container.querySelector("#adm-adj-user")?.value || undefined;
        const currency = container.querySelector("#adm-adj-currency").value;
        const delta = Number(container.querySelector("#adm-adj-delta").value);
        const reason = container.querySelector("#adm-adj-reason").value;
        const res = await this.props.onAdjustToken(currency, delta, reason, targetUserId);
        if (!this.props?.open) return;
        this.adjustFeedback = res.ok
          ? { ok: true, text: "Đã điều chỉnh token thành công." }
          : { ok: false, text: res.error ?? "Không thể điều chỉnh token." };
        this.updatePanelOnly(container, this.props, false);
        return;
      }

      if (target.closest("form[data-adm-add-user-form]")) {
        e.preventDefault();
        if (!this.props.onAddManagedUser) return;
        const name = container.querySelector("#adm-user-name").value.trim();
        const handle = container.querySelector("#adm-user-handle").value.trim();
        const email = container.querySelector("#adm-user-email").value.trim();
        const role = container.querySelector("#adm-user-role").value;
        const res = await this.props.onAddManagedUser(name, handle, role, email);
        if (!this.props?.open) return;
        this.userFeedback = res?.ok
          ? { ok: true, text: `Đã thêm thành viên ${name}.` }
          : { ok: false, text: res?.error ?? "Không thể thêm thành viên." };
        this.updatePanelOnly(container, this.props, false);
        return;
      }

      if (target.closest("form[data-adm-pack-form]")) {
        e.preventDefault();
        if (!this.props.onSaveTopUpPackage) return;
        const rawId = container.querySelector("#adm-pack-id").value.trim();
        const label = container.querySelector("#adm-pack-label").value.trim();
        const diamonds = Math.max(1, Math.floor(Number(container.querySelector("#adm-pack-diamonds").value) || 0));
        const bonusDiamonds = Math.max(0, Math.floor(Number(container.querySelector("#adm-pack-bonus").value) || 0));
        const priceVnd = Math.max(1000, Math.floor(Number(container.querySelector("#adm-pack-price").value) || 0));
        this.editingPackageId = null;
        await this.props.onSaveTopUpPackage({
          id: rawId || `pack_${Date.now()}`,
          label,
          diamonds,
          bonusDiamonds,
          priceVnd
        });
        if (!this.props?.open) return;
        this.updatePanelOnly(container, this.props, false);
        return;
      }

      if (target.closest("form[data-adm-item-form]")) {
        e.preventDefault();
        if (!this.props.onSaveShopItem) return;
        const rawId = container.querySelector("#adm-item-id").value.trim();
        const existing = rawId ? (this.props.shopItems ?? []).find((i) => i.id === rawId) : null;
        const name = container.querySelector("#adm-item-name").value.trim();
        const category = container.querySelector("#adm-item-category").value;
        const currency = container.querySelector("#adm-item-currency").value;
        const price = Math.max(0, Math.floor(Number(container.querySelector("#adm-item-price").value) || 0));
        const description = container.querySelector("#adm-item-desc").value.trim();
        this.editingItemId = null;
        await this.props.onSaveShopItem({
          id: rawId || `item_${Date.now()}`,
          name,
          category,
          currency,
          price,
          description,
          previewKey: existing?.previewKey ?? getDefaultPreviewKey(category)
        });
        if (!this.props?.open) return;
        this.updatePanelOnly(container, this.props, false);
        return;
      }

      if (target.closest("form[data-adm-notif-form]")) {
        e.preventDefault();
        const title = container.querySelector("#adm-notif-title").value.trim();
        const message = container.querySelector("#adm-notif-msg").value.trim();
        const badge = container.querySelector("#adm-notif-badge").value.trim() || "Hệ thống";
        if (this.props.onSendSystemNotification) {
          await this.props.onSendSystemNotification({ title, message, badge });
        }
        this.notifFeedback = { ok: true, text: "Đã gửi thông báo hệ thống thành công." };
        container.querySelector("#adm-notif-title").value = "";
        container.querySelector("#adm-notif-msg").value = "";
        this.updatePanelOnly(container, this.props, false);
        return;
      }

      if (target.closest("form[data-adm-coupon-form]")) {
        e.preventDefault();
        const code = container.querySelector("#adm-cp-code").value.trim().toUpperCase();
        const currency = container.querySelector("#adm-cp-currency").value;
        const amount = Math.max(1, Math.floor(Number(container.querySelector("#adm-cp-amount").value) || 0));
        const remaining = Math.max(1, Math.floor(Number(container.querySelector("#adm-cp-limit").value) || 100));
        if (this.props.onSaveCoupon) {
          await this.props.onSaveCoupon({ code, currency, amount, remaining });
        }
        this.couponFeedback = { ok: true, text: `Đã tạo mã quà tặng ${code} thành công.` };
        container.querySelector("#adm-cp-code").value = "";
        this.updatePanelOnly(container, this.props, false);
      }
    });
  }
}

export {
  AdminModalController
};
