import { APP_CONFIG } from '../config/appConfig';
import { escapeAttr, escapeHtml, formatNumberVi } from '../app/dom';
import { renderModalShellHtml } from './ModalShell';
import type {
  CharacterItem,
  ChatReport,
  CreatorProfileState,
  ForumPost,
  ForumReport,
  ManagedUser,
  ShopItem,
  TopUpPackageItem,
  TransactionRecord,
  UserRole,
  WalletBalance,
} from '../types/mintori';

export interface AdminModalProps {
  open: boolean;
  onClose: () => void;
  userRole: UserRole;
  currentUserId: string;
  wallet: WalletBalance;
  characters: CharacterItem[];
  forumPosts: ForumPost[];
  forumReports: ForumReport[];
  chatReports?: ChatReport[];
  creator: CreatorProfileState;
  managedUsers: ManagedUser[];
  transactions: TransactionRecord[];
  topUpPackages: TopUpPackageItem[];
  shopItems: ShopItem[];
  serverMode?: boolean;
  onToggleCharacterVisibility: (charId: string) => void;
  onDeleteCharacter: (charId: string) => void;
  onDeleteForumPost: (postId: string) => void;
  onResolveReport: (reportId: string, deletePost: boolean) => void;
  onResolveChatReport?: (reportId: string) => void;
  onSetCreatorStatus: (status: 'approved' | 'rejected') => void;
  onAddManagedUser: (
    name: string,
    handle: string,
    role: UserRole,
    email?: string
  ) => Promise<{ ok: boolean; error?: string }> | { ok: boolean; error?: string };
  onChangeManagedUserRole: (userId: string, newRole: UserRole) => void;
  onSaveTopUpPackage: (pkg: TopUpPackageItem) => void;
  onSaveShopItem: (item: ShopItem) => void;
  onAdjustToken: (
    currency: 'diamonds' | 'gold',
    delta: number,
    reason: string,
    targetUserId?: string
  ) => Promise<{ ok: boolean; error?: string }> | { ok: boolean; error?: string };
}

type AdminTab = 'content' | 'reports' | 'users' | 'tokens';

export class AdminModalController {
  private props!: AdminModalProps;
  private tab: AdminTab = 'content';
  private adjustFeedback: { ok: boolean; text: string } | null = null;
  private bound = false;

  render(container: HTMLElement, props: AdminModalProps): void {
    this.props = props;
    if (!props.open) {
      container.innerHTML = '';
      return;
    }

    if (!this.bound) {
      this.bindEvents(container);
      this.bound = true;
    }

    let tabBody = '';
    if (this.tab === 'content') {
      tabBody = `
        <div class="stack-3">
          <div class="subtle-box row-between" style="flex-wrap:wrap;gap:8px;">
            <div>
              <strong style="font-size:0.88rem;">Hồ sơ Nhà Sáng Tạo: ${escapeHtml(props.creator.penName)}</strong>
              <p style="font-size:0.75rem;color:var(--color-text-muted);">Trạng thái: ${escapeHtml(props.creator.status)}</p>
            </div>
            <div class="row-wrap">
              <button type="button" class="btn btn-success btn-sm" data-adm-creator="approved">Duyệt</button>
              <button type="button" class="btn btn-danger-outline btn-sm" data-adm-creator="rejected">Từ chối</button>
            </div>
          </div>

          <ul class="divider-list">
            ${props.characters
              .map(
                (c) => `<li style="padding:11px 13px;" class="row-between">
                  <div style="min-width:0;">
                    <div style="font-size:0.84rem;font-weight:700;">${escapeHtml(c.name)}</div>
                    <div style="font-size:0.72rem;color:var(--color-text-muted);">${c.isPublic ? 'Công khai' : 'Đang ẩn'} · ${c.likes} thích</div>
                  </div>
                  <div class="row-wrap">
                    <button type="button" class="btn btn-outline btn-sm" data-adm-char-vis="${escapeAttr(c.id)}">${c.isPublic ? 'Ẩn' : 'Hiện'}</button>
                    <button type="button" class="btn btn-danger-outline btn-sm" data-adm-char-del="${escapeAttr(c.id)}">Xóa</button>
                  </div>
                </li>`
              )
              .join('')}
          </ul>
        </div>
      `;
    } else if (this.tab === 'reports') {
      const chatReps = props.chatReports ?? [];
      tabBody = `
        <div class="stack-3">
          <p class="field-label-sm">Báo cáo diễn đàn (${props.forumReports.length})</p>
          ${
            props.forumReports.length === 0
              ? `<div class="surface-box" style="font-size:0.8rem;color:var(--color-text-muted);">Chưa có báo cáo bài viết nào.</div>`
              : `<ul class="divider-list">
                  ${props.forumReports
                    .map(
                      (r) => `<li style="padding:12px;" class="row-between">
                        <div>
                          <div style="font-size:0.82rem;font-weight:700;">${escapeHtml(r.postTitle)}</div>
                          <div style="font-size:0.72rem;color:var(--color-text-muted);">${escapeHtml(r.reason)} · ${r.resolved ? 'Đã xử lý' : 'Chờ xử lý'}</div>
                        </div>
                        ${
                          !r.resolved
                            ? `<div class="row-wrap">
                                <button type="button" class="btn btn-danger-outline btn-sm" data-adm-rep-del="${escapeAttr(r.id)}">Gỡ bài</button>
                                <button type="button" class="btn btn-outline btn-sm" data-adm-rep-close="${escapeAttr(r.id)}">Đóng</button>
                              </div>`
                            : ''
                        }
                      </li>`
                    )
                    .join('')}
                </ul>`
          }

          <p class="field-label-sm">Báo cáo phản hồi AI (${chatReps.length})</p>
          ${
            chatReps.length === 0
              ? `<div class="surface-box" style="font-size:0.8rem;color:var(--color-text-muted);">Chưa có báo cáo chat nào.</div>`
              : `<ul class="divider-list">
                  ${chatReps
                    .map(
                      (r) => `<li style="padding:12px;" class="row-between">
                        <div>
                          <div style="font-size:0.82rem;font-weight:700;">${escapeHtml(r.characterName)}</div>
                          <div style="font-size:0.72rem;color:var(--color-text-muted);">${escapeHtml(r.messageExcerpt)}</div>
                        </div>
                        ${
                          !r.resolved && props.onResolveChatReport
                            ? `<button type="button" class="btn btn-outline btn-sm" data-adm-chatrep="${escapeAttr(r.id)}">Đã xử lý</button>`
                            : `<span class="tag-chip tag-chip-mint">Xong</span>`
                        }
                      </li>`
                    )
                    .join('')}
                </ul>`
          }
        </div>
      `;
    } else if (this.tab === 'users') {
      tabBody = `
        <div class="stack-3">
          <ul class="divider-list">
            ${props.managedUsers
              .map(
                (u) => `<li style="padding:11px 13px;" class="row-between">
                  <div>
                    <div style="font-size:0.84rem;font-weight:700;">${escapeHtml(u.name)}</div>
                    <div style="font-size:0.72rem;color:var(--color-text-muted);">${escapeHtml(u.handle)}</div>
                  </div>
                  <select class="select-field select-field-sm" style="width:auto;" data-adm-role="${escapeAttr(u.id)}">
                    ${APP_CONFIG.allRoles
                      .map(
                        (role) => `<option value="${role}" ${u.role === role ? 'selected' : ''}>${role}</option>`
                      )
                      .join('')}
                  </select>
                </li>`
              )
              .join('')}
          </ul>
        </div>
      `;
    } else {
      tabBody = `
        <div class="stack-4">
          <form class="subtle-box stack-3" data-adm-adjust-form="1">
            <p class="field-label-sm" style="margin:0;">Điều chỉnh số dư (Yêu cầu Owner / Super Admin)</p>
            <div class="grid-2">
              <select id="adm-adj-currency" class="select-field">
                <option value="diamonds">Kim Cương</option>
                <option value="gold">Vàng</option>
              </select>
              <input id="adm-adj-delta" type="number" class="input-field font-mono-num" placeholder="VD: 50 hoặc -20" required />
            </div>
            <input id="adm-adj-reason" class="input-field" placeholder="Lý do điều chỉnh bắt buộc..." required />
            <button type="submit" class="btn btn-primary btn-sm">Thực hiện điều chỉnh</button>
            ${
              this.adjustFeedback
                ? `<div class="alert ${this.adjustFeedback.ok ? 'alert-success' : 'alert-error'}">${escapeHtml(this.adjustFeedback.text)}</div>`
                : ''
            }
          </form>

          <p class="field-label-sm">Giao dịch gần đây (${props.transactions.length})</p>
          <ul class="divider-list">
            ${props.transactions
              .slice(0, 10)
              .map(
                (tx) => `<li style="padding:10px 12px;font-size:0.76rem;" class="row-between">
                  <div>
                    <strong class="font-mono-num">${escapeHtml(tx.code)}</strong> · ${escapeHtml(tx.description)}
                  </div>
                  <span class="font-mono-num" style="font-weight:700;">
                    ${tx.amountDelta > 0 ? `+${tx.amountDelta}` : tx.amountDelta} ${tx.currency === 'diamonds' ? '💎' : '🪙'}
                  </span>
                </li>`
              )
              .join('')}
          </ul>
          <p style="font-size:0.74rem;color:var(--color-text-muted);">
            Số dư hiện tại: ${formatNumberVi(props.wallet.diamonds)} Kim Cương · ${formatNumberVi(props.wallet.gold)} Vàng
          </p>
        </div>
      `;
    }

    const bodyHtml = `
      <div class="stack-4">
        <div class="segmented segmented-4">
          <button type="button" class="seg-btn ${this.tab === 'content' ? 'is-active' : ''}" data-adm-tab="content">Nội dung</button>
          <button type="button" class="seg-btn ${this.tab === 'reports' ? 'is-active' : ''}" data-adm-tab="reports">Báo cáo</button>
          <button type="button" class="seg-btn ${this.tab === 'users' ? 'is-active' : ''}" data-adm-tab="users">Thành viên</button>
          <button type="button" class="seg-btn ${this.tab === 'tokens' ? 'is-active' : ''}" data-adm-tab="tokens">Token</button>
        </div>
        ${tabBody}
      </div>
    `;

    container.innerHTML = renderModalShellHtml({
      title: `Bảng Quản Trị (${props.userRole})`,
      subtitle: 'Kiểm duyệt nội dung, báo cáo, thành viên và điều chỉnh token',
      bodyHtml,
      size: 'xl',
    });
  }

  private bindEvents(container: HTMLElement): void {
    container.addEventListener('click', (e) => {
      const target = e.target as HTMLElement;
      if (target.closest('[data-modal-close]') || target.dataset.modalBackdrop === '1') {
        this.props.onClose();
        return;
      }
      const tabBtn = target.closest<HTMLElement>('[data-adm-tab]');
      if (tabBtn?.dataset.admTab) {
        this.tab = tabBtn.dataset.admTab as AdminTab;
        this.render(container, this.props);
        return;
      }
      const crBtn = target.closest<HTMLElement>('[data-adm-creator]');
      if (crBtn?.dataset.admCreator) {
        this.props.onSetCreatorStatus(crBtn.dataset.admCreator as 'approved' | 'rejected');
        return;
      }
      const visBtn = target.closest<HTMLElement>('[data-adm-char-vis]');
      if (visBtn?.dataset.admCharVis) {
        this.props.onToggleCharacterVisibility(visBtn.dataset.admCharVis);
        return;
      }
      const delBtn = target.closest<HTMLElement>('[data-adm-char-del]');
      if (delBtn?.dataset.admCharDel) {
        this.props.onDeleteCharacter(delBtn.dataset.admCharDel);
        return;
      }
      const repDel = target.closest<HTMLElement>('[data-adm-rep-del]');
      if (repDel?.dataset.admRepDel) {
        this.props.onResolveReport(repDel.dataset.admRepDel, true);
        return;
      }
      const repClose = target.closest<HTMLElement>('[data-adm-rep-close]');
      if (repClose?.dataset.admRepClose) {
        this.props.onResolveReport(repClose.dataset.admRepClose, false);
        return;
      }
      const chatRep = target.closest<HTMLElement>('[data-adm-chatrep]');
      if (chatRep?.dataset.admChatrep && this.props.onResolveChatReport) {
        this.props.onResolveChatReport(chatRep.dataset.admChatrep);
      }
    });

    container.addEventListener('change', (e) => {
      const sel = e.target as HTMLSelectElement;
      if (sel.dataset.admRole) {
        this.props.onChangeManagedUserRole(sel.dataset.admRole, sel.value as UserRole);
      }
    });

    container.addEventListener('submit', async (e) => {
      const form = (e.target as HTMLElement).closest('form[data-adm-adjust-form]');
      if (!form) return;
      e.preventDefault();
      const currency = (container.querySelector('#adm-adj-currency') as HTMLSelectElement).value as 'diamonds' | 'gold';
      const delta = Number((container.querySelector('#adm-adj-delta') as HTMLInputElement).value);
      const reason = (container.querySelector('#adm-adj-reason') as HTMLInputElement).value;
      const res = await this.props.onAdjustToken(currency, delta, reason);
      this.adjustFeedback = res.ok
        ? { ok: true, text: 'Đã điều chỉnh token thành công.' }
        : { ok: false, text: res.error ?? 'Không thể điều chỉnh token.' };
      this.render(container, this.props);
    });
  }
}
