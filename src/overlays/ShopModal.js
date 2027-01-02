import { escapeAttr, escapeHtml, formatNumberVi } from "../app/dom";
import { diamondIconSvg, goldCoinIconSvg, iconSvg } from "../app/icons";
import { renderTemplate } from "../app/template";
import { isModalDismissTarget, mountOrUpdateModalShell } from "./ModalShell";
import shopTemplate from "../templates/shop-modal.html?raw";
const CAT_LABELS = [
  { id: "all", label: "Tất cả" },
  { id: "avatar_frame", label: "Khung" },
  { id: "chat_bg", label: "Nền chat" },
  { id: "bird_skin", label: "Skin Mino" },
  { id: "season_effect", label: "Hiệu ứng" },
  { id: "gift", label: "Quà" }
];
function renderShopPreview(item) {
  const key = item.previewKey || item.id;
  if (item.category === "avatar_frame") {
    const ring = key === "mint" ? "is-mint" : key === "gold" ? "is-gold" : "is-sky";
    return `<div class="shop-preview shop-preview-frame"><span class="shop-frame-ring ${ring}">M</span></div>`;
  }
  if (item.category === "chat_bg") {
    const bgClass = key === "mint_garden" ? "bg-mint" : key === "starlight" ? "bg-starlight" : "bg-cloud";
    return `<div class="shop-preview shop-preview-bg ${bgClass}"><span class="shop-bubble-a"></span><span class="shop-bubble-b"></span></div>`;
  }
  if (item.category === "bird_skin") {
    const body = key === "sky_blue" ? "#e0f2fe" : key === "golden" ? "#fef3c7" : "#ffffff";
    const wing = key === "sky_blue" ? "#38bdf8" : key === "golden" ? "#f59e0b" : "#99f6e4";
    const crown = key === "golden" ? '<polygon points="22,18 26,9 32,15 38,9 42,18" fill="#fbbf24" stroke="#d97706" stroke-width="2" stroke-linejoin="round"/>' : "";
    return `<div class="shop-preview shop-preview-bird">
      <svg width="52" height="52" viewBox="0 0 64 64" aria-hidden="true">
        ${crown}
        <ellipse cx="32" cy="37" rx="18" ry="17" fill="${body}" stroke="#0284c7" stroke-width="2.5"/>
        <path d="M16 37c0-7 8-12 13-8-4 8-3 14 2 18-8 0-15-4-15-10z" fill="${wing}" stroke="#0d9488" stroke-width="2"/>
        <circle cx="39" cy="30" r="3" fill="#0f293d"/><circle cx="40" cy="29" r="1" fill="#ffffff"/>
        <polygon points="48,31 58,34 48,38" fill="#fb923c" stroke="#ea580c" stroke-width="1.5" stroke-linejoin="round"/>
        <circle cx="34" cy="36" r="3" fill="#fda4af" opacity="0.6"/>
      </svg>
    </div>`;
  }
  if (item.category === "season_effect") {
    const fxClass = key === "sakura" ? "fx-sakura" : "fx-sparkle";
    return `<div class="shop-preview shop-preview-fx ${fxClass}">${iconSvg("sparkles", 28)}</div>`;
  }
  const giftClass = key === "gift_lantern" ? "gift-lantern" : "gift-tea";
  return `<div class="shop-preview shop-preview-gift ${giftClass}">${iconSvg("gift", 28)}</div>`;
}
class ShopModalController {
  constructor() {
    this.filterCat = "all";
    this.feedback = null;
    this.bound = false;
  }
  render(container, props) {
    this.props = props;
    if (!props.open) {
      this.feedback = null;
      container.innerHTML = "";
      return;
    }
    if (!this.bound) {
      this.bindEvents(container);
      this.bound = true;
    }
    const items = this.filterCat === "all" ? props.shopItems : props.shopItems.filter((i) => i.category === this.filterCat);
    const isEquipped = (item) => item.category === "avatar_frame" && props.equipped.avatarFrame === item.id || item.category === "chat_bg" && props.equipped.chatBg === item.id || item.category === "bird_skin" && props.equipped.birdSkin === item.id || item.category === "season_effect" && props.equipped.seasonEffect === item.id;
    const categoriesHtml = CAT_LABELS.map(
      (cat) => `<button type="button" class="filter-chip ${this.filterCat === cat.id ? "is-active" : ""}" data-shop-cat="${cat.id}">${cat.label}</button>`
    ).join("");
    const feedbackHtml = this.feedback
      ? `<div class="alert ${this.feedback.ok ? "alert-success" : "alert-error"}">${escapeHtml(this.feedback.text)}</div>`
      : "";
    const itemsHtml = items.map((item) => {
      const owned = item.category !== "gift" && (props.inventoryItemIds.includes(item.id) || item.price === 0);
      const equipped = isEquipped(item);
      const giftQty = item.category === "gift" ? props.giftCounts[item.id] ?? 0 : 0;
      return `
        <div class="shop-card">
          ${renderShopPreview(item)}
          <div class="stack-2 flex-1">
            <div class="row-between">
              <strong class="shop-item-name">${escapeHtml(item.name)}</strong>
            </div>
            <p class="shop-item-desc">${escapeHtml(item.description)}</p>
            ${item.category === "gift" ? `<span class="tag-chip tag-chip-muted">Trong kho: ${giftQty}</span>` : ""}
          </div>
          ${owned
            ? `<button type="button" class="btn ${equipped ? "btn-mint" : "btn-outline"} btn-sm btn-full" data-shop-equip="${escapeAttr(item.id)}">${equipped ? "Đang dùng" : "Trang bị"}</button>`
            : `<button type="button" class="btn btn-primary btn-sm btn-full" data-shop-buy="${escapeAttr(item.id)}">${item.currency === "diamonds" ? diamondIconSvg(13) : goldCoinIconSvg(13)}<span>Mua ${formatNumberVi(item.price)}</span></button>`}
        </div>
      `;
    }).join("");
    const bodyHtml = renderTemplate(shopTemplate, {
      diamondIcon: diamondIconSvg(15),
      diamonds: formatNumberVi(props.wallet.diamonds),
      goldIcon: goldCoinIconSvg(15),
      gold: formatNumberVi(props.wallet.gold),
      categoriesHtml,
      feedbackHtml,
      itemsHtml
    });
    mountOrUpdateModalShell(container, {
      title: "Cửa hàng Mintori",
      subtitle: "Trang bị khung avatar, nền chat, skin Mino và quà tặng",
      bodyHtml,
      fullscreen: true
    });
  }
  bindEvents(container) {
    container.addEventListener("click", async (e) => {
      const target = e.target;
      if (isModalDismissTarget(target)) {
        this.props.onClose();
        return;
      }
      if (target.closest("[data-shop-topup]")) {
        this.props.onGoTopUp();
        return;
      }
      const catBtn = target.closest("[data-shop-cat]");
      if (catBtn?.dataset.shopCat) {
        this.filterCat = catBtn.dataset.shopCat;
        this.render(container, this.props);
        return;
      }
      const buyBtn = target.closest("[data-shop-buy]");
      if (buyBtn?.dataset.shopBuy) {
        const item = this.props.shopItems.find((i) => i.id === buyBtn.dataset.shopBuy);
        if (!item) return;
        const res = await this.props.onBuyItem(item);
        if (!this.props.open) return;
        this.feedback = res.ok ? { ok: true, text: `Đã mua "${item.name}" thành công!` } : { ok: false, text: res.error ?? "Không đủ số dư." };
        this.render(container, this.props);
        return;
      }
      const equipBtn = target.closest("[data-shop-equip]");
      if (equipBtn?.dataset.shopEquip) {
        const item = this.props.shopItems.find((i) => i.id === equipBtn.dataset.shopEquip);
        if (item) this.props.onEquipItem(item);
      }
    });
  }
}
export {
  ShopModalController
};
