import { APP_CONFIG } from '../config/appConfig';
import { escapeAttr, escapeHtml, formatNumberVi } from '../app/dom';
import { diamondIconSvg, iconSvg } from '../app/icons';
import { formatVipExpiry, isVipActive } from '../services/dataRepository';
import { renderModalShellHtml } from './ModalShell';
import type { VipPlanConfig, WalletBalance } from '../types/mintori';

export interface VipModalProps {
  open: boolean;
  onClose: () => void;
  wallet: WalletBalance;
  vipExpiresAt: string | null;
  onPurchaseVip: (plan: VipPlanConfig) => Promise<{ ok: boolean; error?: string }> | { ok: boolean; error?: string };
  onGoTopUp: () => void;
}

export class VipModalController {
  private props!: VipModalProps;
  private feedback: { ok: boolean; text: string } | null = null;
  private bound = false;

  render(container: HTMLElement, props: VipModalProps): void {
    this.props = props;
    if (!props.open) {
      this.feedback = null;
      container.innerHTML = '';
      return;
    }

    if (!this.bound) {
      this.bindEvents(container);
      this.bound = true;
    }

    const active = isVipActive(props.vipExpiresAt);

    const bodyHtml = `
      <div class="stack-4">
        <div class="balance-card-gold row-between" style="flex-wrap:wrap;gap:10px;">
          <div class="stack-2">
            <div class="row-wrap">
              ${iconSvg('crown', 18)}
              <strong class="font-display" style="font-size:1rem;">Trạng thái: ${active ? 'VIP đang hoạt động' : 'Chưa kích hoạt'}</strong>
            </div>
            <p style="font-size:0.78rem;color:var(--color-text-secondary);">
              Hạn dùng: ${escapeHtml(formatVipExpiry(props.vipExpiresAt))} · Số dư: ${formatNumberVi(props.wallet.diamonds)} Kim Cương
            </p>
          </div>
          <button type="button" class="btn btn-outline btn-sm" data-vip-topup="1">Nạp Kim Cương</button>
        </div>

        ${
          this.feedback
            ? `<div class="alert ${this.feedback.ok ? 'alert-success' : 'alert-error'}">${escapeHtml(this.feedback.text)}</div>`
            : ''
        }

        <div class="stack-3">
          ${APP_CONFIG.vipPlans
            .map(
              (plan) => `
                <div class="vip-plan-card ${plan.id === 'quarterly' ? 'is-featured' : ''}">
                  <div class="row-between">
                    <strong class="font-display" style="font-size:1.05rem;">${escapeHtml(plan.name)}</strong>
                    <span class="tag-chip tag-chip-gold">${escapeHtml(plan.rewardMultiplierLabel)}</span>
                  </div>
                  <ul class="stack-2" style="font-size:0.8rem;color:var(--color-text-secondary);">
                    ${plan.perks
                      .map(
                        (perk) => `<li style="display:flex;align-items:center;gap:6px;">
                          <span style="color:var(--color-success);">${iconSvg('check', 14)}</span>
                          <span>${escapeHtml(perk)}</span>
                        </li>`
                      )
                      .join('')}
                  </ul>
                  <button type="button" class="btn btn-gold btn-full" data-vip-buy="${escapeAttr(plan.id)}">
                    ${diamondIconSvg(14)}
                    <span>Kích hoạt với ${formatNumberVi(plan.priceDiamonds)} Kim Cương</span>
                  </button>
                </div>
              `
            )
            .join('')}
        </div>
      </div>
    `;

    container.innerHTML = renderModalShellHtml({
      title: 'Thành viên VIP Mintori',
      subtitle: 'Tăng thưởng nhiệm vụ, mở rộng giới hạn chat và nhận Vàng thưởng',
      bodyHtml,
      size: 'lg',
    });
  }

  private bindEvents(container: HTMLElement): void {
    container.addEventListener('click', async (e) => {
      const target = e.target as HTMLElement;
      if (target.closest('[data-modal-close]') || target.dataset.modalBackdrop === '1') {
        this.props.onClose();
        return;
      }
      if (target.closest('[data-vip-topup]')) {
        this.props.onGoTopUp();
        return;
      }
      const buyBtn = target.closest<HTMLElement>('[data-vip-buy]');
      if (buyBtn?.dataset.vipBuy) {
        const plan = APP_CONFIG.vipPlans.find((p) => p.id === buyBtn.dataset.vipBuy);
        if (!plan) return;
        const res = await this.props.onPurchaseVip(plan);
        this.feedback = res.ok
          ? { ok: true, text: `Đã kích hoạt ${plan.name}!` }
          : { ok: false, text: res.error ?? 'Không đủ Kim Cương.' };
        this.render(container, this.props);
      }
    });
  }
}
