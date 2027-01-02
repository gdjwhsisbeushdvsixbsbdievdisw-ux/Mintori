import { APP_CONFIG } from "../config/appConfig";
import { escapeAttr, escapeHtml, formatNumberVi, sanitizeUrl } from "../app/dom";
import { diamondIconSvg, goldCoinIconSvg, iconSvg } from "../app/icons";
import { renderTemplate } from "../app/template";
import { formatVipExpiry, isVipActive } from "../services/dataRepository";
import { safeReadStorage, safeWriteStorage } from "../services/storageService";
import { isModalDismissTarget, mountOrUpdateModalShell } from "./ModalShell";
import walletTemplate from "../templates/wallet-modal.html?raw";

const PREF_CURRENCY_KEY = "mintori_deduct_currency_v1";
const SHARE_HISTORY_KEY = "mintori_share_submissions_v1";
const RECOMMEND_HISTORY_KEY = "mintori_recommend_history_v1";

const TX_TYPE_LABEL = {
  topup: "Nạp Kim Cương",
  exchange: "Đổi token",
  shop: "Cửa hàng",
  vip: "Thành viên VIP",
  gift: "Tặng quà",
  quest: "Phần thưởng",
  creator: "Nhà Sáng Tạo",
  admin_adjust: "Điều chỉnh"
};

const TX_STATUS_LABEL = {
  success: "Thành công",
  failed: "Thất bại",
  cancelled: "Đã hủy",
  pending: "Đang xử lý"
};

const VIP_SHOWCASE_ORDER = ["quarterly", "monthly", "yearly"];

const VIP_SHOWCASE_META = {
  quarterly: {
    ribbon: "Tốt nhất để tiếp nối cốt truyện",
    headline: "Gói Ký ức Quan trọng · VIP Quý",
    subtitle: "Nhân vật nhớ mạch truyện dài, +35% thưởng nhiệm vụ"
  },
  monthly: {
    ribbon: "Phổ biến · Linh hoạt 30 ngày",
    headline: "Thẻ tháng Mintori · VIP Tháng",
    subtitle: "Trải nghiệm không giới hạn tin nhắn VIP & khung Avatar Ánh Kim"
  },
  yearly: {
    ribbon: "Tiết kiệm 25% · Ưu đãi năm",
    headline: "Gói Tối Thượng · VIP Năm",
    subtitle: "Toàn bộ đặc quyền cao cấp suốt 365 ngày & +50% thưởng"
  }
};

class WalletModalController {
  constructor() {
    this.container = null;
    this.wasOpen = false;
    this.viewMode = "main"; // main | history | recommend | share
    this.subTab = "topup"; // topup | rewards | exchange
    this.vipPageIdx = 0;
    this.selectedPackId = "";
    this.selectedMethod = "momo";
    this.checkoutSheetOpen = false;
    this.showBalanceTip = false;
    this.deductCurrency = (safeReadStorage(PREF_CURRENCY_KEY, "gold").data === "diamonds") ? "diamonds" : "gold";
    this.lastTopUpNote = null;
    this.vipFeedback = null;
    this.exchangeInput = "5";
    this.exchangeMessage = null;
    this.inviteInput = "";
    this.inviteOpen = false;
    this.inviteFeedback = null;
    this.historyDir = "earned"; // earned | spent
    this.historyFilter = "all"; // all | topup | reward
    this.recommendCharId = "";
    this.recommendPickerOpen = false;
    this.recommendSearch = "";
    this.showRecommendHistory = false;
    this.shareTier = "200-2k";
    this.shareUrl = "";
    this.shareProofName = "";
    this.shareProofData = "";
    this.showShareHistory = false;
    this.shareFeedback = null;
    this.actionLock = 0;
    this.bound = false;
    this.props = null;
  }

  render(container, props) {
    this.container = container;
    this.props = props;
    if (!props.open) {
      this.wasOpen = false;
      this.checkoutSheetOpen = false;
      this.recommendPickerOpen = false;
      container.innerHTML = "";
      return;
    }
    const packages = this.getPackages();
    if (!this.wasOpen) {
      this.wasOpen = true;
      const init = props.initialSubTab ?? "topup";
      if (init === "history") {
        this.viewMode = "history";
        this.subTab = "topup";
      } else {
        this.viewMode = "main";
        this.subTab = init === "rewards" || init === "exchange" ? init : "topup";
      }
      this.checkoutSheetOpen = false;
      this.recommendPickerOpen = false;
      this.lastTopUpNote = null;
      this.vipFeedback = null;
      this.exchangeMessage = null;
      this.shareFeedback = null;
    }
    if (!this.selectedPackId || !packages.some((p) => p.id === this.selectedPackId)) {
      this.selectedPackId = packages[1]?.id ?? packages[0]?.id ?? "";
    }
    if (!this.bound) {
      this.bindEvents(container);
      this.bound = true;
    }
    this.draw();
  }

  getPackages() {
    const { topUpPackages } = this.props;
    return topUpPackages && topUpPackages.length > 0 ? topUpPackages : [...APP_CONFIG.topUpPackages];
  }

  getVipPlansOrdered() {
    return VIP_SHOWCASE_ORDER.map((id) => APP_CONFIG.vipPlans.find((p) => p.id === id)).filter(Boolean);
  }

  hasPendingRewards() {
    const q = this.props?.quests;
    if (!q) return false;
    const claimed = new Set(q.claimedQuestIds || []);
    const myCount = this.props?.myCreatedCharacters?.length ?? 0;
    if (!q.dailyCheckInDone || !claimed.has("q_daily_checkin")) return true;
    if (q.dailyChatCount >= 1 && !claimed.has("q_daily_chat")) return true;
    if (myCount >= 1 && !claimed.has("q_weekly_create")) return true;
    if (q.weeklyRecommendCount >= 1 && !claimed.has("q_weekly_recommend")) return true;
    if (q.inviteFriendUsed && !claimed.has("q_once_invite")) return true;
    return false;
  }

  buildBalanceCardHtml() {
    const { wallet } = this.props;
    const isGold = this.deductCurrency === "gold";
    return `
      <section class="wv-pink-card">
        <div class="wv-pink-card-top">
          <div class="wv-card-title-row">
            <span>Số dư tài khoản</span>
            <button type="button" class="wv-help-btn" data-wallet-action="toggle-tip" aria-label="Giải thích tiền tệ">
              ${iconSvg("helpCircle", 15)}
            </button>
          </div>
          <button type="button" class="wv-history-link" data-wallet-view="history">
            <span>Lịch sử</span>
            ${iconSvg("chevronRight", 14)}
          </button>
        </div>

        ${this.showBalanceTip ? `
          <div class="wv-tip-box">
            <strong>Kim Cương</strong> dùng để kích hoạt VIP, đổi Vàng hoặc tặng quà cao cấp. <strong>Vàng</strong> nhận từ đổi Kim Cương và hoàn thành nhiệm vụ hằng ngày.
          </div>
        ` : ""}

        <div class="wv-balance-grid">
          <div class="wv-balance-col">
            <div class="wv-balance-num-row font-mono-num">
              <span>${escapeHtml(formatNumberVi(wallet.diamonds))}</span>
              ${diamondIconSvg(20)}
            </div>
            <span class="wv-balance-sub">Kim Cương của tôi</span>
          </div>
          <div class="wv-balance-col">
            <div class="wv-balance-num-row font-mono-num">
              <span>${escapeHtml(formatNumberVi(wallet.gold))}</span>
              ${goldCoinIconSvg(20)}
            </div>
            <span class="wv-balance-sub">Vàng của tôi</span>
          </div>
        </div>

        <div class="wv-card-divider"></div>

        <div class="wv-deduct-label-row">
          <span>Phương thức trừ hiện tại</span>
        </div>
        <button type="button" class="wv-deduct-pill" data-wallet-action="toggle-deduct" title="Chạm để đổi phương thức ưu tiên">
          <span class="wv-deduct-left">
            ${isGold ? goldCoinIconSvg(18) : diamondIconSvg(18)}
            <span>${isGold ? "Vàng (Mặc định)" : "Kim Cương"}</span>
          </span>
          <span class="wv-deduct-swap">${iconSvg("arrowRightLeft", 16)}</span>
        </button>
      </section>
    `;
  }

  buildShopTabHtml() {
    const packages = this.getPackages();
    const plans = this.getVipPlansOrdered();
    const idx = Math.max(0, Math.min(this.vipPageIdx, plans.length - 1));
    const plan = plans[idx] ?? plans[0];
    const meta = VIP_SHOWCASE_META[plan.id] ?? VIP_SHOWCASE_META.monthly;
    const vipActive = isVipActive(this.props.vipExpiresAt);

    return `
      <div class="stack-4">
        ${this.lastTopUpNote ? `<div class="alert alert-success">${escapeHtml(this.lastTopUpNote)}</div>` : ""}
        ${this.vipFeedback ? `<div class="alert ${this.vipFeedback.ok ? "alert-success" : "alert-error"}">${escapeHtml(this.vipFeedback.text)}</div>` : ""}

        <section class="wv-vip-card">
          <div class="wv-vip-ribbon">${escapeHtml(meta.ribbon)}</div>
          <div class="wv-vip-head">
            <h3 class="wv-vip-title font-display">${escapeHtml(meta.headline)}</h3>
            <p class="wv-vip-sub">${escapeHtml(meta.subtitle)}</p>
            ${vipActive ? `<p class="wv-vip-active-note">VIP hiện tại còn hạn đến ${escapeHtml(formatVipExpiry(this.props.vipExpiresAt))}</p>` : ""}
          </div>

          <div class="wv-vip-stats">
            <div class="wv-vip-stat">
              <span class="wv-vip-stat-label">Mua để nhận</span>
              <strong class="wv-vip-stat-val font-mono-num">${escapeHtml(formatNumberVi(plan.bonusGold))} ${goldCoinIconSvg(16)}</strong>
            </div>
            <div class="wv-vip-stat">
              <span class="wv-vip-stat-label">Thời hạn đặc quyền</span>
              <strong class="wv-vip-stat-val font-mono-num">${plan.durationDays} ngày</strong>
            </div>
          </div>

          <button type="button" class="btn-pink-cta wv-vip-cta" data-wallet-vip-buy="${escapeAttr(plan.id)}">
            ${diamondIconSvg(15)}
            <span>Kích hoạt với ${escapeHtml(formatNumberVi(plan.priceDiamonds))} Kim Cương</span>
          </button>

          <div class="wv-perks-box">
            <div class="wv-perks-divider"><span>Quyền lợi độc quyền</span></div>
            <ul class="wv-perks-list">
              ${plan.perks.map((perk) => `
                <li class="wv-perk-item">
                  <span class="wv-perk-check">${iconSvg("check", 12)}</span>
                  <span>${escapeHtml(perk)}</span>
                </li>
              `).join("")}
            </ul>
          </div>
        </section>

        <div class="wv-pager">
          <button type="button" class="wv-pager-arrow" data-wallet-vip-page="${Math.max(0, idx - 1)}" ${idx === 0 ? "disabled" : ""} aria-label="Gói trước">
            ${iconSvg("chevronLeft", 15)}
          </button>
          ${plans.map((p, i) => `
            <button type="button" class="wv-pager-num font-mono-num ${i === idx ? "is-active" : ""}" data-wallet-vip-page="${i}">${i + 1}</button>
          `).join("")}
          <button type="button" class="wv-pager-arrow" data-wallet-vip-page="${Math.min(plans.length - 1, idx + 1)}" ${idx === plans.length - 1 ? "disabled" : ""} aria-label="Gói tiếp">
            ${iconSvg("chevronRight", 15)}
          </button>
        </div>

        <section class="stack-2">
          <div class="row-between">
            <h3 class="wv-section-title">Mua Kim Cương</h3>
            <button type="button" class="wv-link-btn" data-wallet-tab="exchange">Đổi 💎 sang 🪙 ›</button>
          </div>
          <div class="wv-pack-list">
            ${packages.map((pkg) => `
              <div class="wv-pack-row">
                <div class="wv-pack-left">
                  ${diamondIconSvg(19)}
                  <div class="min-w-0">
                    <div class="wv-pack-amount font-mono-num">${pkg.diamonds}${pkg.bonusDiamonds > 0 ? ` + ${pkg.bonusDiamonds}` : ""}</div>
                    <div class="wv-pack-label">${escapeHtml(pkg.label)}</div>
                  </div>
                </div>
                <button type="button" class="wv-price-pill font-mono-num" data-wallet-open-pack="${escapeAttr(pkg.id)}">
                  ${escapeHtml(formatNumberVi(pkg.priceVnd))} đ
                </button>
              </div>
            `).join("")}
          </div>
        </section>
      </div>
    `;
  }

  buildRewardsTabHtml() {
    const q = this.props.quests ?? {
      dailyCheckInDone: false,
      dailyChatCount: 0,
      weeklyRecommendCount: 0,
      inviteFriendUsed: false,
      claimedQuestIds: []
    };
    const claimed = new Set(q.claimedQuestIds || []);
    const myCount = this.props.myCreatedCharacters?.length ?? 0;
    const myInviteCode = `MINT-${(this.props.user?.id || "DEMO").slice(-4).toUpperCase()}`;

    const days = [
      { day: "D1", gold: 100 },
      { day: "D2", gold: 50 },
      { day: "D3", gold: 50 },
      { day: "D4", gold: 50 },
      { day: "D5", gold: 50 },
      { day: "D6", gold: 50 },
      { day: "D7", gold: 150 }
    ];

    const checkInClaimed = claimed.has("q_daily_checkin");
    const checkInBtnHtml = checkInClaimed
      ? `<button type="button" class="btn-pink-cta wv-checkin-cta is-done" disabled>Đã nhận +100 Vàng hôm nay ✓</button>`
      : q.dailyCheckInDone
        ? `<button type="button" class="btn-pink-cta wv-checkin-cta" data-wallet-claim="q_daily_checkin" data-wallet-claim-title="Điểm danh hôm nay" data-wallet-claim-gold="100">Nhận ngay +100 Vàng</button>`
        : `<button type="button" class="btn-pink-cta wv-checkin-cta" data-wallet-action="checkin">Điểm danh hôm nay (+100 Vàng)</button>`;

    const chatDone = q.dailyChatCount >= 1;
    const chatClaimed = claimed.has("q_daily_chat");
    const createDone = myCount >= 1;
    const createClaimed = claimed.has("q_weekly_create");
    const recDone = q.weeklyRecommendCount >= 1;
    const recClaimed = claimed.has("q_weekly_recommend");
    const inviteClaimed = claimed.has("q_once_invite");

    return `
      <div class="stack-4">
        <section class="wv-vip-card">
          <div class="wv-vip-ribbon">Thưởng hằng ngày</div>
          <div class="wv-vip-head">
            <h3 class="wv-vip-title font-display">Chuỗi Điểm danh 7 ngày</h3>
            <p class="wv-vip-sub">Điểm danh mỗi ngày để nhận Vàng thưởng và tích lũy đặc quyền</p>
          </div>
          <div class="wv-days-grid">
            ${days.map((d, i) => `
              <div class="wv-day-cell ${i === 0 ? (checkInClaimed ? "is-checked" : "is-today") : ""}">
                <strong class="font-mono-num">${d.gold}</strong>
                <span>${d.day}</span>
              </div>
            `).join("")}
          </div>
          ${checkInBtnHtml}
        </section>

        <section class="stack-2">
          <h3 class="wv-section-title">Nhiệm Vụ Hàng Ngày</h3>
          <div class="wv-quest-card">
            <div class="wv-quest-main">
              <div class="row-between">
                <strong class="wv-quest-title">Trò chuyện cùng nhân vật</strong>
                <span class="wv-quest-progress font-mono-num">${Math.min(q.dailyChatCount, 1)}/1</span>
              </div>
              <p class="wv-quest-desc">Gửi ít nhất 1 tin nhắn cho nhân vật yêu thích hôm nay.</p>
              <div class="wv-quest-foot">
                <span class="wv-reward-val font-mono-num">${goldCoinIconSvg(14)} 150</span>
                ${chatClaimed
                  ? `<span class="wv-done-text">Đã nhận ✓</span>`
                  : chatDone
                    ? `<button type="button" class="wv-go-btn is-ready" data-wallet-claim="q_daily_chat" data-wallet-claim-title="Trò chuyện cùng nhân vật" data-wallet-claim-gold="150">Nhận</button>`
                    : `<button type="button" class="wv-go-btn" data-wallet-action="go-chat">Đi ›</button>`}
              </div>
            </div>
          </div>

          <div class="wv-quest-card">
            <div class="wv-quest-main">
              <div class="row-between">
                <strong class="wv-quest-title">Sáng tạo nhân vật mới</strong>
                <span class="wv-quest-progress font-mono-num">${Math.min(myCount, 1)}/1</span>
              </div>
              <p class="wv-quest-desc">Tạo ít nhất 1 nhân vật riêng (Nhân vật thường hoặc HTML).</p>
              <div class="wv-quest-foot">
                <span class="wv-reward-val font-mono-num">${goldCoinIconSvg(14)} 300</span>
                ${createClaimed
                  ? `<span class="wv-done-text">Đã nhận ✓</span>`
                  : createDone
                    ? `<button type="button" class="wv-go-btn is-ready" data-wallet-claim="q_weekly_create" data-wallet-claim-title="Sáng tạo nhân vật mới" data-wallet-claim-gold="300">Nhận</button>`
                    : `<button type="button" class="wv-go-btn" data-wallet-action="go-create">Đi ›</button>`}
              </div>
            </div>
          </div>
        </section>

        <section class="stack-2">
          <h3 class="wv-section-title">Nhiệm Vụ Đặc Biệt</h3>

          <div class="wv-quest-card">
            <div class="wv-quest-main">
              <div class="row-between">
                <strong class="wv-quest-title">Mời bạn bè</strong>
                <span class="wv-quest-progress font-mono-num">${q.inviteFriendUsed ? "1/1" : "0/1"}</span>
              </div>
              <p class="wv-quest-desc">Chia sẻ mã mời của bạn hoặc nhập mã mời từ bạn bè để nhận Vàng thưởng.</p>
              <div class="wv-quest-foot">
                <span class="wv-reward-val font-mono-num">${goldCoinIconSvg(14)} 500</span>
                <div class="row-wrap">
                  <button type="button" class="wv-code-btn font-mono-num" data-wallet-copy="${escapeAttr(myInviteCode)}" title="Sao chép mã mời">${escapeHtml(myInviteCode)} ${iconSvg("copy", 12)}</button>
                  ${inviteClaimed
                    ? `<span class="wv-done-text">Đã nhận ✓</span>`
                    : q.inviteFriendUsed
                      ? `<button type="button" class="wv-go-btn is-ready" data-wallet-claim="q_once_invite" data-wallet-claim-title="Nhập mã mời bạn bè" data-wallet-claim-gold="500">Nhận</button>`
                      : `<button type="button" class="wv-go-btn" data-wallet-action="toggle-invite">Nhập mã ›</button>`}
                </div>
              </div>
              ${this.inviteOpen && !q.inviteFriendUsed ? `
                <form class="wv-inline-form" data-wallet-invite-form="1">
                  <input id="wv-invite-input" class="input-field input-compact font-mono-num" placeholder="Nhập mã mời (VD: MINT-8899)" value="${escapeAttr(this.inviteInput)}" />
                  <button type="submit" class="btn btn-primary btn-sm">Áp dụng</button>
                </form>
                ${this.inviteFeedback ? `<p class="quest-feedback ${this.inviteFeedback.ok ? "text-success" : "text-danger"}">${escapeHtml(this.inviteFeedback.text)}</p>` : ""}
              ` : ""}
            </div>
          </div>

          <div class="wv-quest-card">
            <div class="wv-quest-main">
              <div class="row-between">
                <strong class="wv-quest-title">Phần thưởng nhân vật được đề xuất</strong>
                <span class="wv-quest-progress font-mono-num">${Math.min(q.weeklyRecommendCount, 1)}/1</span>
              </div>
              <p class="wv-quest-desc">Gửi nhân vật chất lượng cao của bạn để được xét đề xuất cộng đồng.</p>
              <div class="wv-quest-foot">
                <span class="wv-reward-val font-mono-num">${goldCoinIconSvg(14)} 200</span>
                <div class="row-wrap">
                  ${recClaimed
                    ? `<span class="wv-done-text">Đã nhận ✓</span>`
                    : recDone
                      ? `<button type="button" class="wv-go-btn is-ready" data-wallet-claim="q_weekly_recommend" data-wallet-claim-title="Đề xuất nhân vật hay" data-wallet-claim-gold="200">Nhận</button>`
                      : ""}
                  <button type="button" class="wv-go-btn" data-wallet-view="recommend">Đi ›</button>
                </div>
              </div>
            </div>
          </div>

          <div class="wv-quest-card">
            <div class="wv-quest-main">
              <strong class="wv-quest-title">Chia sẻ để nhận thưởng</strong>
              <p class="wv-quest-desc">Đăng bài về Mintori trên TikTok, Instagram hoặc Facebook để nhận thưởng theo lượt xem.</p>
              <div class="wv-quest-foot">
                <span class="wv-reward-val">${diamondIconSvg(14)} Nhận tối đa 2.500 Kim Cương</span>
                <button type="button" class="wv-go-btn" data-wallet-view="share">Đi ›</button>
              </div>
            </div>
          </div>
        </section>
      </div>
    `;
  }

  buildExchangeTabHtml() {
    const parsed = Math.max(0, Math.floor(Number(this.exchangeInput) || 0));
    const isGoldToDiamond = this.exchangeMode === "gold_to_diamonds";
    const rate = APP_CONFIG.diamondToGoldRate;
    const computedVal = isGoldToDiamond ? Math.floor(parsed / rate) : parsed * rate;
    const computedUnit = isGoldToDiamond ? "Kim Cương" : "Vàng";
    const inputUnit = isGoldToDiamond ? "Vàng" : "Kim Cương";

    return `
      <form class="stack-4" data-wallet-exchange-form="1">
        <div class="wv-quest-card stack-3">
          <div class="row-between">
            <div class="stack-1">
              <strong class="wv-quest-title">${isGoldToDiamond ? "Đổi 1 chiều: Vàng → Kim Cương" : "Đổi 1 chiều: Kim Cương → Vàng"}</strong>
              <p class="wv-quest-desc">Tỷ lệ quy đổi: 1 Kim Cương = ${rate} Vàng.</p>
            </div>
            <button type="button" class="btn btn-outline btn-sm" data-wallet-action="toggle-exchange-dir">
              ⇄ Đổi chiều
            </button>
          </div>

          <div class="wallet-exchange-row">
            <input
              id="wallet-exchange-input"
              type="number"
              min="1"
              step="1"
              class="input-field font-mono-num wallet-exchange-input"
              placeholder="Số lượng ${inputUnit}..."
              value="${escapeAttr(this.exchangeInput)}"
            />
            ${(isGoldToDiamond ? [100, 500, 1000, 5000] : [1, 5, 10, 50]).map((n) => `
              <button type="button" class="btn btn-outline btn-sm font-mono-num" data-wallet-preset="${n}">${n}</button>
            `).join("")}
          </div>

          <p class="wallet-preview-line">
            Sẽ nhận: <strong id="wallet-exchange-preview" class="font-mono-num text-gold-semibold">${escapeHtml(formatNumberVi(computedVal))} ${computedUnit}</strong>
          </p>

          ${this.exchangeMessage ? `
            <div class="alert ${this.exchangeMessage.ok ? "alert-success" : "alert-error"}">
              <span>${escapeHtml(this.exchangeMessage.text)}</span>
            </div>
          ` : ""}

          <button type="submit" class="btn-pink-cta">
            ${iconSvg("arrowRightLeft", 15)}
            <span>${isGoldToDiamond ? "Đổi sang Kim Cương ngay" : "Đổi sang Vàng ngay"}</span>
          </button>
        </div>
      </form>
    `;
  }

  buildHistoryViewHtml() {
    const all = this.props.transactions ?? [];
    const filtered = all.filter((tx) => {
      const isGain = tx.amountDelta > 0 || tx.type === "topup";
      if (this.historyDir === "earned" && !isGain) return false;
      if (this.historyDir === "spent" && tx.amountDelta >= 0) return false;
      if (this.historyDir === "earned") {
        if (this.historyFilter === "topup" && tx.type !== "topup") return false;
        if (this.historyFilter === "reward" && !["quest", "creator", "exchange"].includes(tx.type)) return false;
      }
      return true;
    });

    return `
      <div class="stack-3">
        <div class="wv-underline-tabs">
          <button type="button" class="wv-utab ${this.historyDir === "earned" ? "is-active" : ""}" data-wallet-hdir="earned">Đã Kiếm Được</button>
          <button type="button" class="wv-utab ${this.historyDir === "spent" ? "is-active" : ""}" data-wallet-hdir="spent">Sử Dụng</button>
        </div>

        ${this.historyDir === "earned" ? `
          <div class="row-wrap">
            ${[
              ["all", "Tất cả"],
              ["topup", "Nạp"],
              ["reward", "Phần thưởng"]
            ].map(([id, label]) => `
              <button type="button" class="wv-filter-chip ${this.historyFilter === id ? "is-active" : ""}" data-wallet-hfilter="${id}">${label}</button>
            `).join("")}
          </div>
        ` : ""}

        ${filtered.length === 0 ? `
          <div class="wv-empty-history">
            ${iconSvg("receipt", 30)}
            <p class="empty-state-muted">Chưa có giao dịch nào trong mục này.</p>
          </div>
        ` : `
          <div class="wv-history-list">
            ${filtered.map((tx) => {
              const sign = tx.amountDelta > 0 ? `+${formatNumberVi(tx.amountDelta)}` : String(formatNumberVi(tx.amountDelta));
              const icon = tx.currency === "diamonds" ? diamondIconSvg(15) : goldCoinIconSvg(15);
              return `
                <div class="wv-history-row">
                  <div class="min-w-0 stack-1">
                    <strong class="wv-history-title">${escapeHtml(tx.description || TX_TYPE_LABEL[tx.type] || "Giao dịch")}</strong>
                    <span class="wv-history-time">${escapeHtml(tx.createdAt)} · ${escapeHtml(TX_STATUS_LABEL[tx.status] || "")}</span>
                  </div>
                  <div class="wv-history-delta font-mono-num ${tx.amountDelta >= 0 ? "is-plus" : "is-minus"}">
                    <span>${escapeHtml(sign)}</span>
                    ${icon}
                  </div>
                </div>
              `;
            }).join("")}
          </div>
        `}
      </div>
    `;
  }

  buildRecommendViewHtml() {
    const mine = this.props.myCreatedCharacters?.length > 0 ? this.props.myCreatedCharacters : (this.props.characters || []);
    const selectedChar = mine.find((c) => c.id === this.recommendCharId);
    const rawHist = safeReadStorage(RECOMMEND_HISTORY_KEY, []).data;
    const history = Array.isArray(rawHist) ? rawHist : [];

    return `
      <div class="stack-4">
        <p class="text-body-sm no-margin">Tạo, được chú ý và nhận phần thưởng! Các nhân vật công khai chất lượng cao bạn tạo có thể được chọn làm đề xuất.</p>

        <div class="stack-1">
          <strong class="wv-section-title">🎁 Phần thưởng</strong>
          <p class="text-body-sm no-margin"><strong class="text-main-strong">200 Vàng</strong> cho mỗi nhân vật được đề xuất</p>
        </div>

        <div class="stack-1">
          <strong class="wv-section-title">✅ Làm thế nào để được đề xuất</strong>
          <ol class="wv-rules-list">
            <li>1. Tạo một nhân vật chất lượng cao và nguyên bản.</li>
            <li>2. Gửi để xem xét, chờ phê duyệt và nhận phần thưởng trong Thông báo.</li>
            <li>3. Nhân vật cần đặt ở chế độ Công khai và có mô tả rõ ràng.</li>
            <li>4. Mintori giữ quyền xét duyệt đề xuất cuối cùng.</li>
          </ol>
        </div>

        ${selectedChar ? `
          <div class="wv-selected-char-card">
            <img src="${escapeAttr(sanitizeUrl(selectedChar.avatarUrl))}" alt="${escapeAttr(selectedChar.name)}" class="wv-picked-avatar" referrerpolicy="no-referrer" />
            <div class="min-w-0 flex-1">
              <strong class="wv-quest-title">${escapeHtml(selectedChar.name)}</strong>
              <p class="wv-quest-desc">${escapeHtml(selectedChar.description || "")}</p>
            </div>
            <button type="button" class="btn btn-ghost btn-sm" data-wallet-action="open-rec-picker">Đổi</button>
          </div>
        ` : ""}

        <div class="grid-2">
          <button type="button" class="wv-dashed-btn" data-wallet-action="open-rec-picker">
            ${iconSvg("plus", 20)}
            <span>Chọn nhân vật</span>
          </button>
          <button type="button" class="wv-dashed-btn" data-wallet-action="go-create">
            ${iconSvg("plus", 20)}
            <span>Tạo mới</span>
          </button>
        </div>

        <button type="button" class="btn-pink-cta" data-wallet-action="submit-recommend" ${selectedChar ? "" : "disabled"}>
          Xác nhận
        </button>

        <div class="center-row">
          <button type="button" class="wv-link-btn" data-wallet-action="toggle-rec-history">
            ${this.showRecommendHistory ? "Ẩn lịch sử gửi" : "Xem lịch sử gửi >>"}
          </button>
        </div>

        ${this.showRecommendHistory ? `
          <div class="stack-2">
            ${history.length === 0
              ? `<p class="empty-state-muted center-text">Chưa có đề xuất nào được gửi.</p>`
              : history.map((item) => `
                  <div class="wv-history-row">
                    <div class="min-w-0 stack-1">
                      <strong class="wv-history-title">${escapeHtml(item.name)}</strong>
                      <span class="wv-history-time">${escapeHtml(item.createdAt)}</span>
                    </div>
                    <span class="wv-done-text">Đã gửi ✓</span>
                  </div>
                `).join("")}
          </div>
        ` : ""}
      </div>
    `;
  }

  buildShareViewHtml() {
    const rawHist = safeReadStorage(SHARE_HISTORY_KEY, []).data;
    const history = Array.isArray(rawHist) ? rawHist : [];
    const tiers = ["200-2k", "2k-5k", "5k-10k", "10k-100k", "100k+"];
    return `
      <form class="stack-4" data-wallet-share-form="1">
        <p class="text-body-sm no-margin">Chia sẻ nội dung liên quan đến #Mintori trên mạng xã hội như TikTok hoặc Facebook, kèm hashtag #Mintori để tham gia sự kiện và nhận thưởng.</p>

        <div class="stack-1">
          <strong class="wv-section-title">🎁 Phần thưởng Chia sẻ:</strong>
          <ul class="wv-rules-list">
            <li>• 200–2k lượt xem: 50 Vàng</li>
            <li>• 2–5k lượt xem: 60 Kim Cương</li>
            <li>• 5–10k lượt xem: 100 Kim Cương</li>
            <li>• 10k+ lượt xem: 500 Kim Cương</li>
            <li>• 100k+ lượt xem: 2.500 Kim Cương</li>
          </ul>
        </div>

        <div class="stack-1">
          <strong class="wv-section-title">📌 Nội dung đăng</strong>
          <ol class="wv-rules-list">
            <li>1. Nhân vật – Giới thiệu một nhân vật (của bạn hoặc người khác).</li>
            <li>2. Meme – Chia sẻ khoảnh khắc vui nhộn về chủ đề Mintori.</li>
            <li>3. Trò chuyện – Đăng ảnh chụp màn hình cuộc trò chuyện thú vị.</li>
            <li>4. Bất kỳ nội dung sáng tạo nào có hashtag #Mintori.</li>
          </ol>
        </div>

        <div class="stack-2">
          <label class="wv-section-title">Tệp đính kèm</label>
          <label class="wv-upload-dropzone">
            ${this.shareProofData
              ? `<img src="${escapeAttr(this.shareProofData)}" alt="Ảnh minh chứng" class="wv-proof-thumb" />
                 <span class="text-sm-muted">${escapeHtml(this.shareProofName)} (chạm để đổi)</span>`
              : `${iconSvg("upload", 24)}
                 <span class="text-sm-muted">Tải lên ảnh chụp màn hình bài đăng</span>`}
            <input id="wv-share-file" type="file" accept="image/png,image/jpeg,image/webp" hidden />
          </label>
        </div>

        <div class="stack-2">
          <span class="wv-section-title">Lượt xem bài đăng của bạn</span>
          <div class="wv-tier-radios">
            ${tiers.map((t) => `
              <button type="button" class="wv-tier-radio ${this.shareTier === t ? "is-selected" : ""}" data-wallet-share-tier="${t}">
                <span class="wv-radio-dot"></span>
                <span>${t}</span>
              </button>
            `).join("")}
          </div>
        </div>

        <div class="stack-2">
          <label class="wv-section-title" for="wv-share-url">Liên kết đến bài đăng của bạn</label>
          <input id="wv-share-url" type="url" class="input-field" placeholder="https://www.tiktok.com/..." value="${escapeAttr(this.shareUrl)}" />
        </div>

        ${this.shareFeedback ? `
          <div class="alert ${this.shareFeedback.ok ? "alert-success" : "alert-error"}">${escapeHtml(this.shareFeedback.text)}</div>
        ` : ""}

        <button type="submit" class="btn-pink-cta">Gửi</button>

        <div class="center-row">
          <button type="button" class="wv-link-btn" data-wallet-action="toggle-share-history">
            ${this.showShareHistory ? "Ẩn lịch sử gửi" : ">> Xem lịch sử gửi"}
          </button>
        </div>

        ${this.showShareHistory ? `
          <div class="stack-2">
            ${history.length === 0
              ? `<p class="empty-state-muted center-text">Bạn chưa gửi liên kết chia sẻ nào.</p>`
              : history.map((item) => `
                  <div class="wv-history-row">
                    <div class="min-w-0 stack-1">
                      <strong class="wv-history-title">${escapeHtml(item.url)}</strong>
                      <span class="wv-history-time">${escapeHtml(item.tier)} lượt xem · ${escapeHtml(item.createdAt)}</span>
                    </div>
                    <span class="wv-done-text">Chờ duyệt</span>
                  </div>
                `).join("")}
          </div>
        ` : ""}
      </form>
    `;
  }

  buildSheetHtml() {
    if (this.checkoutSheetOpen) {
      const packages = this.getPackages();
      const pkg = packages.find((p) => p.id === this.selectedPackId) ?? packages[0];
      const method = APP_CONFIG.paymentMethods.find((m) => m.id === this.selectedMethod) ?? APP_CONFIG.paymentMethods[0];
      return `
        <div class="wv-sheet-backdrop" data-wallet-action="close-sheet">
          <div class="wv-sheet-card" data-wallet-stop="1">
            <div class="row-between">
              <strong class="admin-section-title">Xác nhận nạp Kim Cương</strong>
              <button type="button" class="icon-btn" data-wallet-action="close-sheet" aria-label="Đóng">${iconSvg("x", 18)}</button>
            </div>
            <div class="wv-sheet-summary">
              <div class="row-between">
                <span>Gói nạp</span>
                <strong>${escapeHtml(pkg.label)} (+${pkg.diamonds + pkg.bonusDiamonds} 💎)</strong>
              </div>
              <div class="row-between">
                <span>Số tiền mẫu</span>
                <strong class="font-mono-num">${escapeHtml(formatNumberVi(pkg.priceVnd))} đ</strong>
              </div>
            </div>
            <div class="stack-2">
              <span class="field-label-sm no-margin">Chọn phương thức</span>
              <div class="grid-2">
                ${APP_CONFIG.paymentMethods.map((m) => `
                  <button type="button" class="choice-card choice-card-block ${this.selectedMethod === m.id ? "is-selected" : ""}" data-wallet-method="${m.id}">
                    <div class="wallet-method-name">${escapeHtml(m.name)}</div>
                    <div class="wallet-pack-meta">${escapeHtml(m.note)}</div>
                  </button>
                `).join("")}
              </div>
            </div>
            <div class="stack-2">
              <button type="button" class="btn-pink-cta" data-wallet-outcome="success">
                ${this.selectedMethod === "vnpay" ? "Mở Cổng VNPay Sandbox" : `Thanh toán qua ${escapeHtml(method.name)}`}
              </button>
              <div class="grid-2">
                <button type="button" class="btn btn-outline btn-sm" data-wallet-outcome="failed">Giả lập thất bại</button>
                <button type="button" class="btn btn-ghost btn-sm" data-wallet-outcome="cancelled">Hủy giao dịch</button>
              </div>
            </div>
          </div>
        </div>
      `;
    }

    if (this.recommendPickerOpen) {
      const chars = (this.props.myCreatedCharacters?.length > 0 ? this.props.myCreatedCharacters : (this.props.characters || []))
        .filter((c) => !this.recommendSearch.trim() || c.name.toLowerCase().includes(this.recommendSearch.toLowerCase()));
      return `
        <div class="wv-sheet-backdrop" data-wallet-action="close-sheet">
          <div class="wv-sheet-card wv-sheet-tall" data-wallet-stop="1">
            <div class="wv-sheet-handle"></div>
            <div class="row-between">
              <strong class="admin-section-title">Chọn nhân vật</strong>
              <button type="button" class="icon-btn" data-wallet-action="close-sheet" aria-label="Đóng">${iconSvg("x", 18)}</button>
            </div>
            <input id="wv-rec-search" class="input-field input-compact" placeholder="Tìm kiếm nhân vật..." value="${escapeAttr(this.recommendSearch)}" />
            <div class="wv-picker-list">
              ${chars.map((c) => `
                <button type="button" class="wv-picker-row ${this.recommendCharId === c.id ? "is-selected" : ""}" data-wallet-pick-char="${escapeAttr(c.id)}">
                  <img src="${escapeAttr(sanitizeUrl(c.avatarUrl))}" alt="${escapeAttr(c.name)}" class="wv-picked-avatar" referrerpolicy="no-referrer" />
                  <div class="min-w-0 flex-1">
                    <strong class="wv-quest-title">${escapeHtml(c.name)}</strong>
                    <p class="wv-quest-desc">${escapeHtml(c.description || "")}</p>
                  </div>
                  <span class="wv-picker-radio"></span>
                </button>
              `).join("")}
            </div>
            <button type="button" class="btn-pink-cta" data-wallet-action="confirm-rec-pick">Xác nhận</button>
          </div>
        </div>
      `;
    }

    return "";
  }

  draw() {
    if (!this.container || !this.props.open) return;

    let headerTitle = "Ví Mintori";
    let headerRightHtml = `
      <button type="button" class="chat-icon-btn" data-wallet-view="history" title="Lịch sử giao dịch" aria-label="Xem lịch sử">
        ${iconSvg("receipt", 18)}
      </button>
    `;
    let contentHtml = "";

    if (this.viewMode === "history") {
      headerTitle = "Lịch sử";
      headerRightHtml = "";
      contentHtml = this.buildHistoryViewHtml();
    } else if (this.viewMode === "recommend") {
      headerTitle = "🌟 Nhân vật được Đề xuất";
      headerRightHtml = "";
      contentHtml = this.buildRecommendViewHtml();
    } else if (this.viewMode === "share") {
      headerTitle = "🎵 Chia sẻ nhận thưởng";
      headerRightHtml = "";
      contentHtml = this.buildShareViewHtml();
    } else {
      const hasDot = this.hasPendingRewards();
      const tabBody = this.subTab === "rewards"
        ? this.buildRewardsTabHtml()
        : this.subTab === "exchange"
          ? this.buildExchangeTabHtml()
          : this.buildShopTabHtml();

      contentHtml = `
        <div class="stack-4">
          ${this.buildBalanceCardHtml()}
          <div class="wv-underline-tabs wv-tabs-3" role="tablist">
            <button type="button" role="tab" class="wv-utab ${this.subTab === "topup" ? "is-active" : ""}" data-wallet-tab="topup">Cửa Hàng</button>
            <button type="button" role="tab" class="wv-utab ${this.subTab === "rewards" ? "is-active" : ""}" data-wallet-tab="rewards">
              <span class="notif-label-rel">Phần Thưởng${hasDot ? `<span class="notif-dot"></span>` : ""}</span>
            </button>
            <button type="button" role="tab" class="wv-utab ${this.subTab === "exchange" ? "is-active" : ""}" data-wallet-tab="exchange">Đổi 💎→🪙</button>
          </div>
          ${tabBody}
        </div>
      `;
    }

    const bodyHtml = renderTemplate(walletTemplate, {
      backAriaLabel: this.viewMode === "main" ? "Đóng" : "Quay lại",
      backIcon: iconSvg("chevronLeft", 20),
      headerTitle: escapeHtml(headerTitle),
      headerRightHtml,
      contentHtml,
      sheetHtml: this.buildSheetHtml()
    });

    mountOrUpdateModalShell(this.container, {
      title: headerTitle,
      bodyHtml,
      fullscreen: true,
      hideHeader: true
    });
  }

  bindEvents(container) {
    container.addEventListener("click", async (e) => {
      const target = e.target;
      if (isModalDismissTarget(target)) {
        this.props.onClose();
        return;
      }

      if (target.closest("[data-wallet-back]")) {
        if (this.checkoutSheetOpen || this.recommendPickerOpen) {
          this.checkoutSheetOpen = false;
          this.recommendPickerOpen = false;
          this.draw();
        } else if (this.viewMode !== "main") {
          this.viewMode = "main";
          this.draw();
        } else {
          this.props.onClose();
        }
        return;
      }

      const viewBtn = target.closest("[data-wallet-view]");
      if (viewBtn?.dataset.walletView) {
        this.viewMode = viewBtn.dataset.walletView;
        this.draw();
        return;
      }

      const tabBtn = target.closest("[data-wallet-tab]");
      if (tabBtn?.dataset.walletTab) {
        this.viewMode = "main";
        this.subTab = tabBtn.dataset.walletTab;
        this.draw();
        return;
      }

      const vipPageBtn = target.closest("[data-wallet-vip-page]");
      if (vipPageBtn?.dataset.walletVipPage !== void 0) {
        this.vipPageIdx = Number(vipPageBtn.dataset.walletVipPage) || 0;
        this.draw();
        return;
      }

      const vipBuyBtn = target.closest("[data-wallet-vip-buy]");
      if (vipBuyBtn?.dataset.walletVipBuy && this.props.onPurchaseVip) {
        const plan = APP_CONFIG.vipPlans.find((p) => p.id === vipBuyBtn.dataset.walletVipBuy);
        if (!plan) return;
        const res = await this.props.onPurchaseVip(plan);
        if (!this.props.open) return;
        this.vipFeedback = res.ok
          ? { ok: true, text: `Đã kích hoạt ${plan.name}!` }
          : { ok: false, text: res.error ?? "Không đủ Kim Cương để kích hoạt." };
        this.draw();
        return;
      }

      const openPackBtn = target.closest("[data-wallet-open-pack]");
      if (openPackBtn?.dataset.walletOpenPack) {
        this.selectedPackId = openPackBtn.dataset.walletOpenPack;
        this.checkoutSheetOpen = true;
        this.draw();
        return;
      }

      const methodBtn = target.closest("[data-wallet-method]");
      if (methodBtn?.dataset.walletMethod) {
        this.selectedMethod = methodBtn.dataset.walletMethod;
        this.draw();
        return;
      }

      const outcomeBtn = target.closest("[data-wallet-outcome]");
      if (outcomeBtn?.dataset.walletOutcome) {
        void this.handleOutcome(outcomeBtn.dataset.walletOutcome);
        return;
      }

      const presetBtn = target.closest("[data-wallet-preset]");
      if (presetBtn?.dataset.walletPreset) {
        this.exchangeInput = presetBtn.dataset.walletPreset;
        this.draw();
        return;
      }

      const claimBtn = target.closest("[data-wallet-claim]");
      if (claimBtn?.dataset.walletClaim && this.props.onClaimQuestReward) {
        await this.props.onClaimQuestReward(
          claimBtn.dataset.walletClaim,
          claimBtn.dataset.walletClaimTitle ?? "Nhiệm vụ",
          Number(claimBtn.dataset.walletClaimGold ?? 0)
        );
        return;
      }

      const copyBtn = target.closest("[data-wallet-copy]");
      if (copyBtn?.dataset.walletCopy) {
        const code = copyBtn.dataset.walletCopy;
        try {
          await navigator.clipboard?.writeText(code);
          this.props.onShowToast?.(`Đã sao chép mã mời ${code}`);
        } catch {
          this.props.onShowToast?.(`Mã mời của bạn: ${code}`);
        }
        return;
      }

      const hdirBtn = target.closest("[data-wallet-hdir]");
      if (hdirBtn?.dataset.walletHdir) {
        this.historyDir = hdirBtn.dataset.walletHdir;
        this.draw();
        return;
      }

      const hfilterBtn = target.closest("[data-wallet-hfilter]");
      if (hfilterBtn?.dataset.walletHfilter) {
        this.historyFilter = hfilterBtn.dataset.walletHfilter;
        this.draw();
        return;
      }

      const pickCharBtn = target.closest("[data-wallet-pick-char]");
      if (pickCharBtn?.dataset.walletPickChar) {
        this.recommendCharId = pickCharBtn.dataset.walletPickChar;
        this.draw();
        return;
      }

      const tierBtn = target.closest("[data-wallet-share-tier]");
      if (tierBtn?.dataset.walletShareTier) {
        this.shareTier = tierBtn.dataset.walletShareTier;
        this.draw();
        return;
      }

      const actionBtn = target.closest("[data-wallet-action]");
      if (actionBtn?.dataset.walletAction) {
        const act = actionBtn.dataset.walletAction;
        if (act === "close-sheet" && target.closest("[data-wallet-stop]") && actionBtn.classList.contains("wv-sheet-backdrop")) {
          return;
        }
        switch (act) {
          case "toggle-tip":
            this.showBalanceTip = !this.showBalanceTip;
            this.draw();
            break;
          case "toggle-deduct":
            this.deductCurrency = this.deductCurrency === "gold" ? "diamonds" : "gold";
            safeWriteStorage(PREF_CURRENCY_KEY, this.deductCurrency);
            this.draw();
            break;
          case "toggle-exchange-dir":
            this.exchangeMode = this.exchangeMode === "gold_to_diamonds" ? "diamonds_to_gold" : "gold_to_diamonds";
            this.exchangeMessage = null;
            this.draw();
            break;
          case "checkin":
            await this.props.onCheckIn?.();
            break;
          case "go-chat":
            this.props.onGoMessages?.();
            break;
          case "go-create":
            this.props.onGoCreate?.();
            break;
          case "toggle-invite":
            this.inviteOpen = !this.inviteOpen;
            this.draw();
            break;
          case "close-sheet":
          case "confirm-rec-pick":
            this.checkoutSheetOpen = false;
            this.recommendPickerOpen = false;
            this.draw();
            break;
          case "open-rec-picker":
            this.recommendPickerOpen = true;
            this.draw();
            break;
          case "toggle-rec-history":
            this.showRecommendHistory = !this.showRecommendHistory;
            this.draw();
            break;
          case "toggle-share-history":
            this.showShareHistory = !this.showShareHistory;
            this.draw();
            break;
          case "submit-recommend": {
            const mine = this.props.myCreatedCharacters?.length > 0 ? this.props.myCreatedCharacters : (this.props.characters || []);
            const picked = mine.find((c) => c.id === this.recommendCharId);
            if (!picked) return;
            await this.props.onRecommendCharacter?.(picked.name);
            const prev = safeReadStorage(RECOMMEND_HISTORY_KEY, []).data;
            safeWriteStorage(RECOMMEND_HISTORY_KEY, [
              { id: picked.id, name: picked.name, createdAt: new Date().toLocaleString("vi-VN") },
              ...prev
            ].slice(0, 20));
            this.recommendCharId = "";
            this.viewMode = "main";
            this.subTab = "rewards";
            this.draw();
            break;
          }
        }
      }
    });

    container.addEventListener("input", (e) => {
      const target = e.target;
      if (target.id === "wallet-exchange-input") {
        this.exchangeInput = target.value;
        const parsed = Math.max(0, Math.floor(Number(this.exchangeInput) || 0));
        const preview = container.querySelector("#wallet-exchange-gold-preview");
        if (preview) {
          preview.textContent = `${formatNumberVi(parsed * APP_CONFIG.diamondToGoldRate)} Vàng`;
        }
      } else if (target.id === "wv-invite-input") {
        this.inviteInput = target.value;
      } else if (target.id === "wv-rec-search") {
        this.recommendSearch = target.value;
        const list = container.querySelector(".wv-picker-list");
        if (list) {
          const chars = (this.props.myCreatedCharacters?.length > 0 ? this.props.myCreatedCharacters : (this.props.characters || []))
            .filter((c) => !this.recommendSearch.trim() || c.name.toLowerCase().includes(this.recommendSearch.toLowerCase()));
          list.innerHTML = chars.length > 0
            ? chars.map((c) => `
              <button type="button" class="wv-picker-row ${this.recommendCharId === c.id ? "is-selected" : ""}" data-wallet-pick-char="${escapeAttr(c.id)}">
                <img src="${escapeAttr(sanitizeUrl(c.avatarUrl))}" alt="${escapeAttr(c.name)}" class="wv-picked-avatar" referrerpolicy="no-referrer" />
                <div class="min-w-0 flex-1">
                  <strong class="wv-quest-title">${escapeHtml(c.name)}</strong>
                  <p class="wv-quest-desc">${escapeHtml(c.description || "")}</p>
                </div>
                <span class="wv-picker-radio"></span>
              </button>
            `).join("")
            : `<p class="empty-state-muted center-text">Không tìm thấy nhân vật phù hợp.</p>`;
        }
      } else if (target.id === "wv-share-url") {
        this.shareUrl = target.value;
      }
    });

    container.addEventListener("change", (e) => {
      const target = e.target;
      if (target.id === "wv-share-file") {
        const file = target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          this.shareProofName = file.name;
          this.shareProofData = typeof reader.result === "string" ? reader.result : "";
          this.draw();
        };
        reader.readAsDataURL(file);
      }
    });

    container.addEventListener("submit", async (e) => {
      const exchForm = e.target.closest("form[data-wallet-exchange-form]");
      if (exchForm) {
        e.preventDefault();
        await this.handleExchange();
        return;
      }
      const invForm = e.target.closest("form[data-wallet-invite-form]");
      if (invForm && this.props.onSubmitInviteCode) {
        e.preventDefault();
        const res = await this.props.onSubmitInviteCode(this.inviteInput);
        if (!this.props.open) return;
        this.inviteFeedback = res.ok
          ? { ok: true, text: "Đã áp dụng mã mời! Hãy bấm Nhận (+500 Vàng)." }
          : { ok: false, text: res.error ?? "Mã mời không hợp lệ." };
        if (res.ok) this.inviteInput = "";
        this.draw();
        return;
      }
      const shareForm = e.target.closest("form[data-wallet-share-form]");
      if (shareForm) {
        e.preventDefault();
        const cleanUrl = this.shareUrl.trim();
        if (!cleanUrl || !/^https?:\/\//i.test(cleanUrl)) {
          this.shareFeedback = { ok: false, text: "Vui lòng nhập liên kết bài đăng hợp lệ (https://...)." };
          this.draw();
          return;
        }
        const prev = safeReadStorage(SHARE_HISTORY_KEY, []).data;
        safeWriteStorage(SHARE_HISTORY_KEY, [
          { url: cleanUrl, tier: this.shareTier, createdAt: new Date().toLocaleString("vi-VN") },
          ...prev
        ].slice(0, 20));
        this.shareUrl = "";
        this.shareProofData = "";
        this.shareProofName = "";
        this.shareFeedback = { ok: true, text: "Đã gửi bài chia sẻ! Đội ngũ Mintori sẽ duyệt trong 24 giờ." };
        this.props.onShowToast?.("Đã gửi hồ sơ chia sẻ nhận thưởng!");
        this.draw();
      }
    });
  }

  async handleOutcome(outcome) {
    const now = Date.now();
    if (now - this.actionLock < 450) return;
    this.actionLock = now;
    const packages = this.getPackages();
    const pkg = packages.find((p) => p.id === this.selectedPackId) ?? packages[0];
    const methodObj = APP_CONFIG.paymentMethods.find((m) => m.id === this.selectedMethod) ?? APP_CONFIG.paymentMethods[0];
    await this.props.onSimulateTopUp(pkg, methodObj.name, outcome);
    if (!this.props.open) return;
    this.checkoutSheetOpen = false;
    const totalDiamonds = pkg.diamonds + pkg.bonusDiamonds;
    if (outcome === "success") {
      this.lastTopUpNote = `Nạp thử thành công +${totalDiamonds} Kim Cương qua ${methodObj.name}.`;
    } else if (outcome === "failed") {
      this.lastTopUpNote = "Giao dịch mô phỏng thất bại. Số dư của bạn không thay đổi.";
    } else {
      this.lastTopUpNote = "Bạn đã hủy thanh toán thử. Số dư của bạn không thay đổi.";
    }
    this.draw();
  }

  async handleExchange() {
    const now = Date.now();
    if (now - this.actionLock < 450) return;
    this.actionLock = now;
    const parsed = Math.floor(Number(this.exchangeInput));
    const isGoldToDiamond = this.exchangeMode === "gold_to_diamonds";
    if (!Number.isFinite(parsed) || parsed <= 0) {
      this.exchangeMessage = { ok: false, text: isGoldToDiamond ? "Vui lòng nhập số Vàng nguyên dương." : "Vui lòng nhập số Kim Cương nguyên dương." };
      this.draw();
      return;
    }
    const direction = isGoldToDiamond ? "gold_to_diamonds" : "diamonds_to_gold";
    const fn = this.props.onExchangeToken || this.props.onExchangeDiamondsToGold;
    const res = fn ? await fn({ amount: parsed, direction }) : { ok: false, error: "Không hỗ trợ đổi." };
    if (!this.props.open) return;
    if (!res.ok) {
      this.exchangeMessage = { ok: false, text: res.error ?? (isGoldToDiamond ? "Không đủ Vàng để đổi." : "Không đủ Kim Cương để đổi.") };
    } else {
      const rate = APP_CONFIG.diamondToGoldRate;
      const computed = isGoldToDiamond ? Math.floor(parsed / rate) : parsed * rate;
      const computedUnit = isGoldToDiamond ? "Kim Cương" : "Vàng";
      const inputUnit = isGoldToDiamond ? "Vàng" : "Kim Cương";
      this.exchangeMessage = {
        ok: true,
        text: `Đã đổi ${formatNumberVi(parsed)} ${inputUnit} sang ${formatNumberVi(computed)} ${computedUnit}.`
      };
    }
    this.draw();
  }
}

export {
  WalletModalController
};
