import { APP_CONFIG } from "../config/appConfig";
import { escapeAttr, escapeHtml, formatNumberVi } from "../app/dom";
import { diamondIconSvg, goldCoinIconSvg, iconSvg } from "../app/icons";
import { renderTemplate } from "../app/template";
import { formatVipExpiry, isVipActive } from "../services/dataRepository";
import { isModalDismissTarget, mountOrUpdateModalShell } from "./ModalShell";
import vipTemplate from "../templates/vip-modal.html?raw";

const VIP_SHOWCASE_ORDER = ["quarterly", "monthly", "yearly"];

const VIP_SHOWCASE_META = {
  quarterly: {
    ribbon: "Ưu đãi tốt nhất",
    headline: "Gói Ký ức Quan trọng · VIP Quý",
    subline: "Tăng tốc sáng tạo & nhân đôi trải nghiệm hội thoại",
    discountChip: "Tiết kiệm 12%",
    badgeIcon: "crown"
  },
  monthly: {
    ribbon: "Linh hoạt",
    headline: "Thẻ tháng Mintori · VIP Tháng",
    subline: "Bắt đầu đặc quyền hội viên với chi phí nhẹ nhàng",
    discountChip: "Gói cơ bản",
    badgeIcon: "sparkles"
  },
  yearly: {
    ribbon: "Siêu hời",
    headline: "Gói Đồng Hành Trọn Năm · VIP Năm",
    subline: "Ưu đãi tối đa, nhận thưởng Vàng lớn nhất",
    discountChip: "Tiết kiệm 25%",
    badgeIcon: "trophy"
  }
};

class VipModalController {
  constructor() {
    this.feedback = null;
    this.activeIdx = 0;
    this.bound = false;
    this.container = null;
    this.props = null;
  }

  getOrderedPlans() {
    return VIP_SHOWCASE_ORDER
      .map((id) => APP_CONFIG.vipPlans.find((p) => p.id === id))
      .filter(Boolean);
  }

  render(container, props) {
    this.container = container;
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
    this.draw();
  }

  draw() {
    if (!this.container || !this.props?.open) return;
    const props = this.props;
    const active = isVipActive(props.vipExpiresAt);
    const plans = this.getOrderedPlans();
    const idx = ((this.activeIdx % plans.length) + plans.length) % plans.length;
    const currentPlan = plans[idx] ?? APP_CONFIG.vipPlans[0];
    const meta = VIP_SHOWCASE_META[currentPlan.id] ?? VIP_SHOWCASE_META.monthly;

    const feedbackHtml = this.feedback
      ? `<div class="alert ${this.feedback.ok ? "alert-success" : "alert-error"}">${escapeHtml(this.feedback.text)}</div>`
      : "";

    const planTabsHtml = plans.map((plan, i) => {
      const shortName = plan.name.split("(")[0].trim();
      return `
        <button type="button" class="wv-vip-plan-tab ${i === idx ? "is-active" : ""}" data-vip-select="${i}">
          <span>${escapeHtml(shortName)}</span>
          <span class="wv-vip-plan-tab-price font-mono-num">${formatNumberVi(plan.priceDiamonds)} 💎</span>
        </button>
      `;
    }).join("");

    const showcaseHtml = `
      <div class="wv-vip-card">
        <div class="wv-vip-card-top">
          <span class="wv-vip-ribbon">${escapeHtml(meta.ribbon)}</span>
          <span class="wv-vip-badge-chip">${escapeHtml(meta.discountChip)}</span>
        </div>

        <div class="wv-vip-hero">
          <div class="stack-1 min-w-0">
            <h3 class="wv-vip-headline font-display">${escapeHtml(meta.headline)}</h3>
            <p class="wv-vip-subline">${escapeHtml(meta.subline)}</p>
          </div>
          <div class="wv-vip-crown-badge">${iconSvg(meta.badgeIcon, 24)}</div>
        </div>

        <div class="wv-vip-stats-row">
          <div class="wv-vip-stat">
            <span class="wv-vip-stat-val font-mono-num">+${formatNumberVi(currentPlan.bonusGold)} ${goldCoinIconSvg(14)}</span>
            <span class="wv-vip-stat-lbl">Vàng thưởng ngay</span>
          </div>
          <div class="wv-vip-stat">
            <span class="wv-vip-stat-val font-mono-num">${currentPlan.durationDays} ngày</span>
            <span class="wv-vip-stat-lbl">Thời hạn đặc quyền</span>
          </div>
        </div>

        <button type="button" class="btn-pink-cta" data-vip-buy="${escapeAttr(currentPlan.id)}">
          ${diamondIconSvg(15)}
          <span>Kích hoạt ${escapeHtml(currentPlan.name)} · ${formatNumberVi(currentPlan.priceDiamonds)} Kim Cương</span>
        </button>

        <div class="wv-vip-perks">
          <strong class="wv-vip-perks-title">Đặc quyền VIP độc quyền</strong>
          <ul class="wv-vip-perks-list">
            <li class="wv-vip-perk-item">
              <span class="wv-perk-check">${iconSvg("check", 14)}</span>
              <span>Giới hạn <strong>150 lượt chat/ngày</strong> & khung avatar Ánh Kim VIP</span>
            </li>
            ${currentPlan.perks.map((perk) => `
              <li class="wv-vip-perk-item">
                <span class="wv-perk-check">${iconSvg("check", 14)}</span>
                <span>${escapeHtml(perk)}</span>
              </li>
            `).join("")}
          </ul>
        </div>
      </div>
    `;

    const pagerNumsHtml = plans.map((_, i) => `
      <button type="button" class="wv-pager-num ${i === idx ? "is-active" : ""}" data-vip-select="${i}">${i + 1}</button>
    `).join("");

    const bodyHtml = renderTemplate(vipTemplate, {
      backIcon: iconSvg("chevronLeft", 20),
      crownIcon: iconSvg("crown", 16),
      diamondIcon: diamondIconSvg(16),
      goldIcon: goldCoinIconSvg(16),
      prevIcon: iconSvg("chevronLeft", 16),
      nextIcon: iconSvg("chevronRight", 16),
      statusClass: active ? "is-active" : "is-idle",
      statusText: active ? "Đang hoạt động" : "Chưa kích hoạt",
      expiryText: escapeHtml(formatVipExpiry(props.vipExpiresAt)),
      diamonds: formatNumberVi(props.wallet?.diamonds ?? 0),
      gold: formatNumberVi(props.wallet?.gold ?? 0),
      feedbackHtml,
      planTabsHtml,
      showcaseHtml,
      pagerNumsHtml
    });

    mountOrUpdateModalShell(this.container, {
      title: "Thành viên VIP Mintori",
      hideHeader: true,
      bodyHtml,
      fullscreen: true
    });
  }

  bindEvents(container) {
    container.addEventListener("click", async (e) => {
      const target = e.target;
      if (isModalDismissTarget(target) || target.closest("[data-vip-close]")) {
        this.props.onClose();
        return;
      }
      if (target.closest("[data-vip-topup]")) {
        this.props.onGoTopUp();
        return;
      }
      const selectBtn = target.closest("[data-vip-select]");
      if (selectBtn) {
        this.activeIdx = Number(selectBtn.dataset.vipSelect) || 0;
        this.draw();
        return;
      }
      const stepBtn = target.closest("[data-vip-step]");
      if (stepBtn) {
        const step = Number(stepBtn.dataset.vipStep) || 0;
        const len = this.getOrderedPlans().length;
        this.activeIdx = (this.activeIdx + step + len) % len;
        this.draw();
        return;
      }
      const buyBtn = target.closest("[data-vip-buy]");
      if (buyBtn?.dataset.vipBuy) {
        const plan = APP_CONFIG.vipPlans.find((p) => p.id === buyBtn.dataset.vipBuy);
        if (!plan) return;
        const res = await this.props.onPurchaseVip(plan);
        if (!this.props.open) return;
        this.feedback = res.ok
          ? { ok: true, text: `Đã kích hoạt ${plan.name}!` }
          : { ok: false, text: res.error ?? "Không đủ Kim Cương." };
        this.draw();
      }
    });
  }
}

export {
  VipModalController
};
