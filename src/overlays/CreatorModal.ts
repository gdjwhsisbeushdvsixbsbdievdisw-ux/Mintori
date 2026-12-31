import { APP_CONFIG } from '../config/appConfig';
import { escapeAttr, escapeHtml, formatNumberVi } from '../app/dom';
import { diamondIconSvg, iconSvg } from '../app/icons';
import { renderModalShellHtml } from './ModalShell';
import type { CharacterItem, CreatorProfileState, UserRole } from '../types/mintori';

export interface CreatorModalProps {
  open: boolean;
  onClose: () => void;
  creator: CreatorProfileState;
  userRole: UserRole;
  createdCharacters: CharacterItem[];
  serverMode?: boolean;
  onApplyCreator: (penName: string, specialty: string) => void;
  onApproveCreatorDemo: () => void;
  onClaimCreatorEarnings: (amountDiamonds: number) => Promise<boolean>;
}

export class CreatorModalController {
  private props!: CreatorModalProps;
  private penName = '';
  private specialty = '';
  private bound = false;

  render(container: HTMLElement, props: CreatorModalProps): void {
    this.props = props;
    if (!props.open) {
      container.innerHTML = '';
      return;
    }

    if (!this.bound) {
      this.bindEvents(container);
      this.bound = true;
    }

    if (!this.penName) this.penName = props.creator.penName;
    if (!this.specialty) this.specialty = props.creator.specialty;

    const totalGifts = props.createdCharacters.reduce((sum, c) => sum + c.giftsCount, 0);
    const totalEstimated = Math.floor(totalGifts * 2 * (APP_CONFIG.creatorSharePercent / 100));
    const claimable = Math.max(0, totalEstimated - props.creator.claimedEarningsDiamonds);

    const statusText =
      props.creator.status === 'approved'
        ? 'Đã duyệt'
        : props.creator.status === 'pending'
          ? 'Đang chờ duyệt'
          : props.creator.status === 'rejected'
            ? 'Cần cập nhật'
            : 'Chưa đăng ký';

    const bodyHtml = `
      <div class="stack-4">
        <div class="subtle-box row-between" style="flex-wrap:wrap;gap:10px;">
          <div>
            <p class="field-label-sm" style="margin:0;">Trạng thái hồ sơ</p>
            <strong class="font-display" style="font-size:1.05rem;">${escapeHtml(statusText)}</strong>
          </div>
          <span class="tag-chip tag-chip-mint">Chia sẻ ${APP_CONFIG.creatorSharePercent}%</span>
        </div>

        <div class="grid-2">
          <div class="surface-box">
            <p class="field-label-sm">Người theo dõi</p>
            <p class="font-mono-num" style="font-size:1.2rem;font-weight:700;">${formatNumberVi(props.creator.followersCount)}</p>
          </div>
          <div class="surface-box">
            <p class="field-label-sm">Nhân vật đã tạo</p>
            <p class="font-mono-num" style="font-size:1.2rem;font-weight:700;">${props.createdCharacters.length}</p>
          </div>
        </div>

        ${
          props.creator.status === 'approved'
            ? `<div class="balance-card-diamond stack-3">
                <div class="row-between">
                  <span style="font-size:0.84rem;font-weight:600;">Thu nhập có thể rút</span>
                  <strong class="font-mono-num" style="display:inline-flex;align-items:center;gap:5px;font-size:1.1rem;">
                    ${diamondIconSvg(16)} ${formatNumberVi(claimable)}
                  </strong>
                </div>
                <button type="button" class="btn btn-primary btn-full" data-cr-m-claim="${claimable}" ${claimable <= 0 ? 'disabled' : ''}>
                  Rút về Ví Mintori
                </button>
              </div>`
            : `<form class="surface-box stack-3" data-cr-m-form="1">
                <div>
                  <label class="field-label-sm" for="crm-penname">Bút danh</label>
                  <input id="crm-penname" class="input-field" value="${escapeAttr(this.penName)}" required />
                </div>
                <div>
                  <label class="field-label-sm" for="crm-specialty">Chuyên môn sáng tạo</label>
                  <input id="crm-specialty" class="input-field" value="${escapeAttr(this.specialty)}" required />
                </div>
                <button type="submit" class="btn btn-primary btn-full">
                  ${iconSvg('sparkles', 15)}
                  <span>${props.creator.status === 'pending' ? 'Cập nhật hồ sơ' : 'Gửi đăng ký Nhà Sáng Tạo'}</span>
                </button>
                ${
                  props.creator.status === 'pending' && !props.serverMode
                    ? `<button type="button" class="btn btn-mint btn-sm btn-full" data-cr-m-approve="1">
                        Duyệt nhanh (Chế độ thử)
                      </button>`
                    : ''
                }
              </form>`
        }
      </div>
    `;

    container.innerHTML = renderModalShellHtml({
      title: 'Trung tâm Nhà Sáng Tạo',
      subtitle: 'Đăng ký tác giả, theo dõi nhân vật và nhận chia sẻ doanh thu',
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
      if (target.closest('[data-cr-m-approve]')) {
        this.props.onApproveCreatorDemo();
        return;
      }
      const claimBtn = target.closest<HTMLElement>('[data-cr-m-claim]');
      if (claimBtn?.dataset.crMClaim) {
        const amt = Number(claimBtn.dataset.crMClaim);
        if (amt > 0) await this.props.onClaimCreatorEarnings(amt);
      }
    });

    container.addEventListener('input', (e) => {
      const el = e.target as HTMLInputElement;
      if (el.id === 'crm-penname') this.penName = el.value;
      else if (el.id === 'crm-specialty') this.specialty = el.value;
    });

    container.addEventListener('submit', (e) => {
      const form = (e.target as HTMLElement).closest('form[data-cr-m-form]');
      if (!form) return;
      e.preventDefault();
      this.props.onApplyCreator(this.penName.trim(), this.specialty.trim());
    });
  }
}
