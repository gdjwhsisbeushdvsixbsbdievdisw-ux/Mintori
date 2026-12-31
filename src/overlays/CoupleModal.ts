import { escapeAttr, escapeHtml, formatNumberVi } from '../app/dom';
import { goldCoinIconSvg, iconSvg } from '../app/icons';
import { renderModalShellHtml } from './ModalShell';
import type { CoupleState, WalletBalance } from '../types/mintori';

export interface CoupleModalProps {
  open: boolean;
  onClose: () => void;
  couple: CoupleState;
  wallet: WalletBalance;
  onSendInvite: (partnerName: string, partnerHandle: string) => void;
  onAcceptInvite: () => void;
  onDeclineInvite: () => void;
  onCancelOrBreakup: () => void;
  onSimulatePartnerAccept: () => void;
  onDailyCoupleGreeting: () => void;
  onSendCoupleFlower: () => Promise<{ ok: boolean; error?: string }> | { ok: boolean; error?: string };
}

export class CoupleModalController {
  private props!: CoupleModalProps;
  private partnerName = '';
  private partnerHandle = '';
  private feedback: { ok: boolean; text: string } | null = null;
  private bound = false;

  render(container: HTMLElement, props: CoupleModalProps): void {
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

    const c = props.couple;
    const todayKey = new Date().toISOString().slice(0, 10);
    const greetedToday = c.lastDailyGreetingDate === todayKey;

    let bodyHtml = '';
    if (c.status === 'paired') {
      bodyHtml = `
        <div class="stack-4">
          <div class="subtle-box stack-2" style="text-align:center;padding:20px;">
            <div style="color:#e11d48;">${iconSvg('heart', 32, true)}</div>
            <h3 class="font-display" style="font-size:1.15rem;">Đang kết nối cùng ${escapeHtml(c.partnerName)}</h3>
            <p style="font-size:0.8rem;color:var(--color-text-muted);">${escapeHtml(c.partnerHandle)} · Từ ngày ${escapeHtml(c.pairedAt ?? '')}</p>
            <p class="font-mono-num" style="font-size:1.2rem;font-weight:700;color:var(--color-primary);">
              ${formatNumberVi(c.intimacyPoints)} điểm thân mật
            </p>
          </div>

          ${
            this.feedback
              ? `<div class="alert ${this.feedback.ok ? 'alert-success' : 'alert-error'}">${escapeHtml(this.feedback.text)}</div>`
              : ''
          }

          <div class="grid-2-sm">
            <button type="button" class="btn btn-mint" data-cp-action="greet" ${greetedToday ? 'disabled' : ''}>
              ${greetedToday ? 'Đã chúc hôm nay' : 'Gửi lời chúc (+15 điểm)'}
            </button>
            <button type="button" class="btn btn-gold" data-cp-action="flower">
              ${goldCoinIconSvg(14)}
              <span>Tặng hoa (50 Vàng)</span>
            </button>
          </div>

          <button type="button" class="btn btn-danger-outline btn-sm" data-cp-action="breakup">Hủy kết nối Couple</button>
        </div>
      `;
    } else if (c.status === 'incoming_pending') {
      bodyHtml = `
        <div class="subtle-box stack-3" style="text-align:center;padding:22px;">
          <div style="color:#e11d48;">${iconSvg('heart', 28, true)}</div>
          <p style="font-size:0.9rem;">
            <strong>${escapeHtml(c.partnerName)}</strong> (${escapeHtml(c.partnerHandle)}) vừa gửi cho bạn một lời mời Couple!
          </p>
          <div class="grid-2">
            <button type="button" class="btn btn-primary" data-cp-action="accept">Chấp nhận</button>
            <button type="button" class="btn btn-outline" data-cp-action="decline">Từ chối</button>
          </div>
        </div>
      `;
    } else if (c.status === 'outgoing_pending') {
      bodyHtml = `
        <div class="subtle-box stack-3" style="text-align:center;padding:22px;">
          <p style="font-size:0.9rem;">
            Đang chờ <strong>${escapeHtml(c.partnerName)}</strong> (${escapeHtml(c.partnerHandle)}) phản hồi lời mời...
          </p>
          <div class="grid-2">
            <button type="button" class="btn btn-mint" data-cp-action="sim-accept">Mô phỏng chấp nhận</button>
            <button type="button" class="btn btn-outline" data-cp-action="breakup">Thu hồi lời mời</button>
          </div>
        </div>
      `;
    } else {
      bodyHtml = `
        <form class="surface-box stack-3" data-cp-invite-form="1">
          <p style="font-size:0.84rem;color:var(--color-text-secondary);">
            Gửi lời mời kết nối Couple với bạn bè trên Mintori để tích lũy điểm thân mật mỗi ngày.
          </p>
          <div>
            <label class="field-label-sm" for="cp-name">Tên người ấy</label>
            <input id="cp-name" class="input-field" placeholder="VD: Minh Anh" value="${escapeAttr(this.partnerName)}" required />
          </div>
          <div>
            <label class="field-label-sm" for="cp-handle">Handle</label>
            <input id="cp-handle" class="input-field" placeholder="VD: @minhanh.art" value="${escapeAttr(this.partnerHandle)}" required />
          </div>
          <button type="submit" class="btn btn-primary btn-full">Gửi lời mời Couple</button>
        </form>
      `;
    }

    container.innerHTML = renderModalShellHtml({
      title: 'Couple Mintori',
      subtitle: `Số dư hiện có: ${formatNumberVi(props.wallet.gold)} Vàng`,
      bodyHtml,
    });
  }

  private bindEvents(container: HTMLElement): void {
    container.addEventListener('click', async (e) => {
      const target = e.target as HTMLElement;
      if (target.closest('[data-modal-close]') || target.dataset.modalBackdrop === '1') {
        this.props.onClose();
        return;
      }
      const btn = target.closest<HTMLElement>('[data-cp-action]');
      if (!btn?.dataset.cpAction) return;
      switch (btn.dataset.cpAction) {
        case 'accept':
          this.props.onAcceptInvite();
          break;
        case 'decline':
          this.props.onDeclineInvite();
          break;
        case 'breakup':
          this.props.onCancelOrBreakup();
          break;
        case 'sim-accept':
          this.props.onSimulatePartnerAccept();
          break;
        case 'greet':
          this.props.onDailyCoupleGreeting();
          break;
        case 'flower': {
          const res = await this.props.onSendCoupleFlower();
          this.feedback = res.ok
            ? { ok: true, text: 'Đã tặng hoa Couple (+25 điểm thân mật)!' }
            : { ok: false, text: res.error ?? 'Không đủ Vàng.' };
          this.render(container, this.props);
          break;
        }
      }
    });

    container.addEventListener('input', (e) => {
      const el = e.target as HTMLInputElement;
      if (el.id === 'cp-name') this.partnerName = el.value;
      else if (el.id === 'cp-handle') this.partnerHandle = el.value;
    });

    container.addEventListener('submit', (e) => {
      const form = (e.target as HTMLElement).closest('form[data-cp-invite-form]');
      if (!form) return;
      e.preventDefault();
      if (!this.partnerName.trim() || !this.partnerHandle.trim()) return;
      this.props.onSendInvite(this.partnerName.trim(), this.partnerHandle.trim());
    });
  }
}
