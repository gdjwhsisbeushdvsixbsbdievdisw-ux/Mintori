import { APP_CONFIG } from '../config/appConfig';
import type {
  PaymentMethodId,
  TopUpPackageItem,
  TransactionRecord,
  TransactionStatus,
  TransactionType,
  WalletBalance,
} from '../types/mintori';
import { escapeAttr, escapeHtml, formatNumberVi } from '../app/dom';
import { diamondIconSvg, goldCoinIconSvg, iconSvg } from '../app/icons';
import { renderModalShellHtml } from './ModalShell';

export type WalletSubTab = 'topup' | 'exchange' | 'history';

export interface WalletModalProps {
  open: boolean;
  initialSubTab?: WalletSubTab;
  onClose: () => void;
  wallet: WalletBalance;
  topUpPackages?: TopUpPackageItem[];
  transactions: TransactionRecord[];
  onSimulateTopUp: (
    pkg: TopUpPackageItem,
    methodName: string,
    outcome: TransactionStatus
  ) => void | Promise<void>;
  onExchangeDiamondsToGold: (
    diamondsAmount: number
  ) => { ok: boolean; error?: string } | Promise<{ ok: boolean; error?: string }>;
}

const TX_TYPE_LABEL: Record<TransactionType, string> = {
  topup: 'Nạp thử',
  exchange: 'Đổi token',
  shop: 'Cửa hàng',
  vip: 'VIP',
  gift: 'Tặng quà',
  quest: 'Nhiệm vụ',
  creator: 'Nhà Sáng Tạo',
  admin_adjust: 'Điều chỉnh Admin',
};

const TX_STATUS_LABEL: Record<TransactionStatus, string> = {
  success: 'Thành công',
  failed: 'Thất bại',
  cancelled: 'Đã hủy',
  pending: 'Đang xử lý',
};

export class WalletModalController {
  private container: HTMLElement | null = null;
  private props!: WalletModalProps;
  private wasOpen = false;
  private subTab: WalletSubTab = 'topup';
  private selectedPackId = '';
  private selectedMethod: PaymentMethodId = 'momo';
  private checkoutStep: 'select' | 'confirm' = 'select';
  private lastTopUpNote: string | null = null;
  private exchangeInput = '5';
  private exchangeMessage: { ok: boolean; text: string } | null = null;
  private filterType: 'all' | TransactionType = 'all';
  private filterStatus: 'all' | TransactionStatus = 'all';
  private actionLock = 0;
  private bound = false;

  render(container: HTMLElement, props: WalletModalProps): void {
    this.container = container;
    this.props = props;

    if (!props.open) {
      this.wasOpen = false;
      container.innerHTML = '';
      return;
    }

    const packages = this.getPackages();
    if (!this.wasOpen) {
      this.wasOpen = true;
      this.subTab = props.initialSubTab ?? 'topup';
      this.checkoutStep = 'select';
      this.lastTopUpNote = null;
      this.exchangeMessage = null;
    }
    if (!this.selectedPackId || !packages.some((p) => p.id === this.selectedPackId)) {
      this.selectedPackId = packages[1]?.id ?? packages[0]?.id ?? '';
    }

    if (!this.bound) {
      this.bindEvents(container);
      this.bound = true;
    }

    this.draw();
  }

  private getPackages(): TopUpPackageItem[] {
    const { topUpPackages } = this.props;
    return topUpPackages && topUpPackages.length > 0
      ? topUpPackages
      : [...APP_CONFIG.topUpPackages];
  }

  private draw(): void {
    if (!this.container || !this.props.open) return;

    const { wallet, transactions } = this.props;
    const packages = this.getPackages();
    const selectedPackage = packages.find((p) => p.id === this.selectedPackId) ?? packages[0];
    const selectedMethodObj =
      APP_CONFIG.paymentMethods.find((m) => m.id === this.selectedMethod) ??
      APP_CONFIG.paymentMethods[0];

    const filteredTransactions = transactions.filter((tx) => {
      if (this.filterType !== 'all' && tx.type !== this.filterType) return false;
      if (this.filterStatus !== 'all' && tx.status !== this.filterStatus) return false;
      return true;
    });

    const parsedExchangeNum = Math.max(0, Math.floor(Number(this.exchangeInput) || 0));
    const scrollPrev = this.container.querySelector('#modal-scroll-body')?.scrollTop ?? 0;

    const subTabs: { id: WalletSubTab; label: string; icon: 'creditCard' | 'arrowRightLeft' | 'clock' }[] = [
      { id: 'topup', label: 'Nạp thử', icon: 'creditCard' },
      { id: 'exchange', label: 'Đổi 1 chiều', icon: 'arrowRightLeft' },
      { id: 'history', label: 'Lịch sử', icon: 'clock' },
    ];

    let tabBody = '';
    if (this.subTab === 'topup') {
      tabBody = `
        <div class="stack-4">
          <div class="alert alert-warn" style="align-items:flex-start;justify-content:flex-start;border-radius:16px;padding:12px;line-height:1.55;">
            <span style="color:var(--color-orange);flex-shrink:0;margin-top:2px;">${iconSvg('shieldAlert', 17)}</span>
            <p style="font-weight:400;">
              <strong>Thanh toán thử, không trừ tiền thật.</strong> Hệ thống không thu thập số thẻ ngân hàng, mật khẩu hay mã OTP.
            </p>
          </div>

          ${
            this.lastTopUpNote
              ? `<div class="surface-box" style="padding:10px 14px;border-radius:12px;font-size:0.75rem;font-weight:600;">
                  ${escapeHtml(this.lastTopUpNote)}
                </div>`
              : ''
          }

          ${
            this.checkoutStep === 'select'
              ? `<div class="stack-2">
                  <p style="font-size:0.75rem;font-weight:600;color:var(--color-text-secondary);">
                    1. Chọn gói Kim Cương (VNĐ mẫu)
                  </p>
                  <div class="grid-2-sm">
                    ${packages
                      .map((pkg) => {
                        const active = selectedPackage?.id === pkg.id;
                        return `
                          <button
                            type="button"
                            data-wallet-pack="${escapeAttr(pkg.id)}"
                            class="choice-card ${active ? 'is-selected' : ''}"
                          >
                            <div>
                              <p style="display:flex;align-items:center;gap:6px;font-size:0.875rem;font-weight:700;color:var(--color-text);">
                                ${diamondIconSvg(15)}
                                <span class="font-mono-num">${pkg.diamonds}${pkg.bonusDiamonds > 0 ? ` + ${pkg.bonusDiamonds}` : ''}</span>
                              </p>
                              <p style="font-size:0.7rem;color:var(--color-text-muted);">${escapeHtml(pkg.label)}</p>
                            </div>
                            <span class="font-mono-num" style="font-size:0.75rem;font-weight:700;color:var(--color-primary);">
                              ${escapeHtml(formatNumberVi(pkg.priceVnd))}đ
                            </span>
                          </button>
                        `;
                      })
                      .join('')}
                  </div>
                </div>

                <div class="stack-2">
                  <p style="font-size:0.75rem;font-weight:600;color:var(--color-text-secondary);">
                    2. Chọn cổng thanh toán giả lập
                  </p>
                  <div class="grid-2">
                    ${APP_CONFIG.paymentMethods
                      .map(
                        (m) => `
                          <button
                            type="button"
                            data-wallet-method="${m.id}"
                            class="choice-card ${this.selectedMethod === m.id ? 'is-selected-mint' : ''}"
                            style="display:block;"
                          >
                            <div style="font-size:0.75rem;font-weight:700;color:var(--color-text);">${escapeHtml(m.name)}</div>
                            <div style="font-size:0.7rem;color:var(--color-text-muted);">${escapeHtml(m.note)}</div>
                          </button>
                        `
                      )
                      .join('')}
                  </div>
                </div>

                <button
                  type="button"
                  data-wallet-action="go-confirm"
                  class="btn btn-primary btn-full"
                >
                  Tiếp tục xác nhận (${escapeHtml(formatNumberVi(selectedPackage.priceVnd))}đ mẫu)
                </button>`
              : `<div class="subtle-box stack-3" style="padding:16px;">
                  <p class="font-display" style="font-size:1rem;font-weight:700;color:var(--color-text);">
                    Xác nhận thanh toán thử
                  </p>
                  <div class="stack-2" style="font-size:0.8125rem;color:var(--color-text-secondary);">
                    <div style="display:flex;justify-content:space-between;">
                      <span>Gói nạp:</span>
                      <strong style="color:var(--color-text);">${escapeHtml(selectedPackage.label)}</strong>
                    </div>
                    <div style="display:flex;justify-content:space-between;">
                      <span>Nhận được:</span>
                      <strong class="font-mono-num" style="color:var(--color-primary);">
                        ${selectedPackage.diamonds + selectedPackage.bonusDiamonds} Kim Cương
                      </strong>
                    </div>
                    <div style="display:flex;justify-content:space-between;">
                      <span>Phương thức:</span>
                      <strong style="color:var(--color-text);">${escapeHtml(selectedMethodObj.name)}</strong>
                    </div>
                    <div style="display:flex;justify-content:space-between;">
                      <span>Giá trị mẫu:</span>
                      <strong class="font-mono-num" style="color:var(--color-text);">
                        ${escapeHtml(formatNumberVi(selectedPackage.priceVnd))} VNĐ (Không trừ tiền thật)
                      </strong>
                    </div>
                  </div>

                  <div class="stack-2" style="padding-top:6px;">
                    ${
                      this.selectedMethod === 'vnpay'
                        ? `<button
                            type="button"
                            data-wallet-outcome="success"
                            class="btn btn-primary btn-full"
                            style="background: linear-gradient(135deg, #005baa, #007bc3); border:none; color:#fff;"
                          >
                            ${iconSvg('creditCard', 16)}
                            <span>Mở Cổng VNPay Sandbox (Tài liệu chuẩn)</span>
                          </button>
                          <p style="font-size:0.7rem;color:var(--color-text-muted);text-align:center;">
                            Hệ thống tự động ký HMAC-SHA512 và xác thực số tiền khi nhận callback.
                          </p>`
                        : `<button
                            type="button"
                            data-wallet-outcome="success"
                            class="btn btn-success btn-full"
                          >
                            ${iconSvg('checkCircle2', 16)}
                            <span>Xác nhận Thành công</span>
                          </button>`
                    }
                    <div class="grid-2">
                      <button
                        type="button"
                        data-wallet-outcome="failed"
                        class="btn btn-danger-outline"
                      >
                        ${iconSvg('xCircle', 15)}
                        <span>Mô phỏng Thất bại</span>
                      </button>
                      <button
                        type="button"
                        data-wallet-outcome="cancelled"
                        class="btn btn-outline"
                      >
                        Hủy thanh toán
                      </button>
                    </div>
                  </div>
                </div>`
          }
        </div>
      `;
    } else if (this.subTab === 'exchange') {
      tabBody = `
        <form data-wallet-exchange-form="1" class="stack-4">
          <div class="surface-box" style="font-size:0.75rem;color:var(--color-text-secondary);line-height:1.55;">
            Quy đổi <strong>một chiều</strong> từ Kim Cương sang Vàng. Tỷ lệ cố định:
            <strong class="font-mono-num" style="color:var(--color-text);">
              1 Kim Cương = ${APP_CONFIG.diamondToGoldRate} Vàng
            </strong>. Không hỗ trợ đổi ngược lại.
          </div>

          <div class="stack-2">
            <label for="exchange-amount" class="field-label-sm">Số Kim Cương muốn đổi</label>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <input
                id="exchange-amount"
                type="number"
                min="1"
                step="1"
                value="${escapeAttr(this.exchangeInput)}"
                class="input-field font-mono-num"
                style="flex:1 1 120px;font-weight:600;"
              />
              ${[1, 5, 10, 50]
                .map(
                  (preset) => `
                    <button
                      type="button"
                      data-wallet-preset="${preset}"
                      class="btn btn-outline font-mono-num"
                      style="padding:0 12px;"
                    >
                      ${preset}
                    </button>
                  `
                )
                .join('')}
            </div>
            <p style="font-size:0.75rem;color:var(--color-text-muted);">
              Nhận được:
              <strong id="wallet-exchange-gold-preview" class="font-mono-num" style="color:var(--color-gold);">
                ${escapeHtml(formatNumberVi(parsedExchangeNum * APP_CONFIG.diamondToGoldRate))} Vàng
              </strong>
            </p>
          </div>

          ${
            this.exchangeMessage
              ? `<div class="alert ${this.exchangeMessage.ok ? 'alert-success' : 'alert-error'}">
                  <span>${escapeHtml(this.exchangeMessage.text)}</span>
                  ${
                    !this.exchangeMessage.ok
                      ? `<button type="button" data-wallet-tab="topup" style="text-decoration:underline;font-weight:700;">
                          Nạp Kim Cương ngay
                        </button>`
                      : ''
                  }
                </div>`
              : ''
          }

          <button type="submit" class="btn btn-primary btn-full">
            ${iconSvg('arrowRightLeft', 16)}
            <span>Đổi sang Vàng</span>
          </button>
        </form>
      `;
    } else {
      tabBody = `
        <div class="stack-3">
          <div class="grid-2">
            <select id="wallet-filter-type" aria-label="Lọc theo loại giao dịch" class="select-field select-field-sm" style="font-weight:600;">
              <option value="all" ${this.filterType === 'all' ? 'selected' : ''}>Mọi loại giao dịch</option>
              <option value="topup" ${this.filterType === 'topup' ? 'selected' : ''}>Nạp thử</option>
              <option value="exchange" ${this.filterType === 'exchange' ? 'selected' : ''}>Đổi token</option>
              <option value="shop" ${this.filterType === 'shop' ? 'selected' : ''}>Cửa hàng</option>
              <option value="vip" ${this.filterType === 'vip' ? 'selected' : ''}>VIP</option>
              <option value="gift" ${this.filterType === 'gift' ? 'selected' : ''}>Tặng quà</option>
              <option value="quest" ${this.filterType === 'quest' ? 'selected' : ''}>Nhiệm vụ</option>
              <option value="creator" ${this.filterType === 'creator' ? 'selected' : ''}>Nhà Sáng Tạo</option>
              <option value="admin_adjust" ${this.filterType === 'admin_adjust' ? 'selected' : ''}>Điều chỉnh Admin</option>
            </select>

            <select id="wallet-filter-status" aria-label="Lọc theo trạng thái" class="select-field select-field-sm" style="font-weight:600;">
              <option value="all" ${this.filterStatus === 'all' ? 'selected' : ''}>Mọi trạng thái</option>
              <option value="success" ${this.filterStatus === 'success' ? 'selected' : ''}>Thành công</option>
              <option value="failed" ${this.filterStatus === 'failed' ? 'selected' : ''}>Thất bại</option>
              <option value="cancelled" ${this.filterStatus === 'cancelled' ? 'selected' : ''}>Đã hủy</option>
            </select>
          </div>

          ${
            filteredTransactions.length === 0
              ? `<div class="surface-box" style="padding:24px;text-align:center;font-size:0.75rem;color:var(--color-text-muted);">
                  Không có giao dịch nào khớp bộ lọc hiện tại.
                </div>`
              : `<ul class="divider-list">
                  ${filteredTransactions
                    .map((tx) => {
                      const statusColor =
                        tx.status === 'success'
                          ? 'var(--color-success)'
                          : tx.status === 'failed'
                            ? 'var(--color-danger)'
                            : 'var(--color-text-muted)';
                      return `
                        <li style="padding:12px;font-size:0.75rem;" class="stack-2">
                          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                            <span class="font-mono-num" style="font-weight:700;color:var(--color-text);">
                              ${escapeHtml(tx.code)}
                            </span>
                            <span style="font-weight:600;color:${statusColor};">
                              ${escapeHtml(TX_STATUS_LABEL[tx.status])}
                            </span>
                          </div>
                          <p style="color:var(--color-text-secondary);">
                            ${escapeHtml(TX_TYPE_LABEL[tx.type])} · ${escapeHtml(tx.description)}
                          </p>
                          <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;font-size:0.7rem;color:var(--color-text-muted);">
                            <span>${escapeHtml(tx.createdAt)}</span>
                            <span class="font-mono-num" style="font-weight:600;color:var(--color-text);">
                              ${tx.amountDelta > 0 ? `+${tx.amountDelta}` : tx.amountDelta}
                              ${tx.currency === 'diamonds' ? 'Kim Cương' : 'Vàng'} · Sau GD:
                              ${escapeHtml(formatNumberVi(tx.balanceAfter))}
                            </span>
                          </div>
                        </li>
                      `;
                    })
                    .join('')}
                </ul>`
          }
        </div>
      `;
    }

    const bodyHtml = `
      <div class="stack-4">
        <div class="grid-2">
          <div class="balance-card-diamond">
            <div style="display:flex;align-items:center;gap:6px;font-size:0.75rem;font-weight:600;color:var(--color-text-secondary);">
              ${diamondIconSvg(16)}
              <span>Kim Cương</span>
            </div>
            <p class="font-mono-num" style="margin-top:4px;font-size:1.25rem;font-weight:700;color:var(--color-text);">
              ${escapeHtml(formatNumberVi(wallet.diamonds))}
            </p>
          </div>
          <div class="balance-card-gold">
            <div style="display:flex;align-items:center;gap:6px;font-size:0.75rem;font-weight:600;color:var(--color-text-secondary);">
              ${goldCoinIconSvg(16)}
              <span>Vàng</span>
            </div>
            <p class="font-mono-num" style="margin-top:4px;font-size:1.25rem;font-weight:700;color:var(--color-text);">
              ${escapeHtml(formatNumberVi(wallet.gold))}
            </p>
          </div>
        </div>

        <div class="segmented segmented-3">
          ${subTabs
            .map(
              (tab) => `
                <button
                  type="button"
                  data-wallet-tab="${tab.id}"
                  class="seg-btn ${this.subTab === tab.id ? 'is-active' : ''}"
                  style="min-height:40px;"
                >
                  ${iconSvg(tab.icon, 14)}
                  <span>${tab.label}</span>
                </button>
              `
            )
            .join('')}
        </div>

        ${tabBody}
      </div>
    `;

    this.container.innerHTML = renderModalShellHtml({
      title: 'Ví Mintori',
      subtitle: 'Quản lý Kim Cương, Vàng, nạp thử và lịch sử giao dịch',
      bodyHtml,
    });

    const bodyEl = this.container.querySelector('#modal-scroll-body');
    if (bodyEl && scrollPrev > 0) bodyEl.scrollTop = scrollPrev;
  }

  private bindEvents(container: HTMLElement): void {
    container.addEventListener('click', (e) => {
      const target = e.target as HTMLElement;
      if (target.closest('[data-modal-close]') || target.dataset.modalBackdrop === '1') {
        this.props.onClose();
        return;
      }

      const tabBtn = target.closest<HTMLElement>('[data-wallet-tab]');
      if (tabBtn?.dataset.walletTab) {
        this.subTab = tabBtn.dataset.walletTab as WalletSubTab;
        this.draw();
        return;
      }

      const packBtn = target.closest<HTMLElement>('[data-wallet-pack]');
      if (packBtn?.dataset.walletPack) {
        this.selectedPackId = packBtn.dataset.walletPack;
        this.draw();
        return;
      }

      const methodBtn = target.closest<HTMLElement>('[data-wallet-method]');
      if (methodBtn?.dataset.walletMethod) {
        this.selectedMethod = methodBtn.dataset.walletMethod as PaymentMethodId;
        this.draw();
        return;
      }

      const actionBtn = target.closest<HTMLElement>('[data-wallet-action]');
      if (actionBtn?.dataset.walletAction === 'go-confirm') {
        this.checkoutStep = 'confirm';
        this.lastTopUpNote = null;
        this.draw();
        return;
      }

      const outcomeBtn = target.closest<HTMLElement>('[data-wallet-outcome]');
      if (outcomeBtn?.dataset.walletOutcome) {
        void this.handleOutcome(outcomeBtn.dataset.walletOutcome as TransactionStatus);
        return;
      }

      const presetBtn = target.closest<HTMLElement>('[data-wallet-preset]');
      if (presetBtn?.dataset.walletPreset) {
        this.exchangeInput = presetBtn.dataset.walletPreset;
        this.draw();
      }
    });

    container.addEventListener('input', (e) => {
      const target = e.target as HTMLInputElement;
      if (target.id === 'exchange-amount') {
        this.exchangeInput = target.value;
        const parsed = Math.max(0, Math.floor(Number(this.exchangeInput) || 0));
        const preview = container.querySelector('#wallet-exchange-gold-preview');
        if (preview) {
          preview.textContent = `${formatNumberVi(parsed * APP_CONFIG.diamondToGoldRate)} Vàng`;
        }
      }
    });

    container.addEventListener('change', (e) => {
      const target = e.target as HTMLSelectElement;
      if (target.id === 'wallet-filter-type') {
        this.filterType = target.value as 'all' | TransactionType;
        this.draw();
      } else if (target.id === 'wallet-filter-status') {
        this.filterStatus = target.value as 'all' | TransactionStatus;
        this.draw();
      }
    });

    container.addEventListener('submit', (e) => {
      const form = (e.target as HTMLElement).closest('form[data-wallet-exchange-form]');
      if (!form) return;
      e.preventDefault();
      void this.handleExchange();
    });
  }

  private async handleOutcome(outcome: TransactionStatus): Promise<void> {
    const now = Date.now();
    if (now - this.actionLock < 450) return;
    this.actionLock = now;

    const packages = this.getPackages();
    const pkg = packages.find((p) => p.id === this.selectedPackId) ?? packages[0];
    const methodObj =
      APP_CONFIG.paymentMethods.find((m) => m.id === this.selectedMethod) ??
      APP_CONFIG.paymentMethods[0];

    await this.props.onSimulateTopUp(pkg, methodObj.name, outcome);
    this.checkoutStep = 'select';

    const totalDiamonds = pkg.diamonds + pkg.bonusDiamonds;
    if (outcome === 'success') {
      this.lastTopUpNote = `Nạp thử thành công +${totalDiamonds} Kim Cương qua ${methodObj.name}.`;
    } else if (outcome === 'failed') {
      this.lastTopUpNote = 'Giao dịch mô phỏng thất bại. Số dư của bạn không thay đổi.';
    } else {
      this.lastTopUpNote = 'Bạn đã hủy thanh toán thử. Số dư của bạn không thay đổi.';
    }
    this.draw();
  }

  private async handleExchange(): Promise<void> {
    const now = Date.now();
    if (now - this.actionLock < 450) return;
    this.actionLock = now;

    const parsed = Math.floor(Number(this.exchangeInput));
    if (!Number.isFinite(parsed) || parsed <= 0) {
      this.exchangeMessage = { ok: false, text: 'Vui lòng nhập số Kim Cương nguyên dương.' };
      this.draw();
      return;
    }

    const res = await this.props.onExchangeDiamondsToGold(parsed);
    if (!res.ok) {
      this.exchangeMessage = { ok: false, text: res.error ?? 'Không đủ Kim Cương để đổi.' };
    } else {
      this.exchangeMessage = {
        ok: true,
        text: `Đã đổi ${parsed} Kim Cương sang ${formatNumberVi(
          parsed * APP_CONFIG.diamondToGoldRate
        )} Vàng.`,
      };
    }
    this.draw();
  }
}
