import { escapeAttr, escapeHtml } from '../app/dom';
import { renderModalShellHtml } from './ModalShell';
import type { NotificationItem } from '../types/mintori';

export interface NotificationsDrawerProps {
  open: boolean;
  onClose: () => void;
  notifications: NotificationItem[];
  onMarkAllRead: () => void;
  onMarkRead: (id: string) => void;
  onClearRead: () => void;
}

export class NotificationsDrawerController {
  private props!: NotificationsDrawerProps;
  private bound = false;

  render(container: HTMLElement, props: NotificationsDrawerProps): void {
    this.props = props;
    if (!props.open) {
      container.innerHTML = '';
      return;
    }

    if (!this.bound) {
      this.bindEvents(container);
      this.bound = true;
    }

    const bodyHtml = `
      <div class="stack-3">
        <div class="row-wrap">
          <button type="button" class="btn btn-outline btn-sm" data-notif-action="mark-all">Đánh dấu tất cả đã đọc</button>
          <button type="button" class="btn btn-ghost btn-sm" data-notif-action="clear-read">Xóa đã đọc</button>
        </div>

        ${
          props.notifications.length === 0
            ? `<div class="surface-box" style="padding:28px;text-align:center;color:var(--color-text-muted);font-size:0.84rem;">
                Không có thông báo nào.
              </div>`
            : `<ul class="divider-list">
                ${props.notifications
                  .map(
                    (n) => `
                      <li
                        style="padding:13px;background:${n.read ? 'var(--color-surface)' : 'var(--color-primary-soft)'};cursor:pointer;"
                        data-notif-read="${escapeAttr(n.id)}"
                        class="stack-2"
                      >
                        <div class="row-between">
                          <strong style="font-size:0.86rem;">${escapeHtml(n.title)}</strong>
                          <span style="font-size:0.7rem;color:var(--color-text-muted);">${escapeHtml(n.createdAt)}</span>
                        </div>
                        <p style="font-size:0.8rem;color:var(--color-text-secondary);">${escapeHtml(n.message)}</p>
                      </li>
                    `
                  )
                  .join('')}
              </ul>`
        }
      </div>
    `;

    container.innerHTML = renderModalShellHtml({
      title: 'Thông báo',
      subtitle: `${props.notifications.filter((n) => !n.read).length} chưa đọc`,
      bodyHtml,
      drawer: true,
    });
  }

  private bindEvents(container: HTMLElement): void {
    container.addEventListener('click', (e) => {
      const target = e.target as HTMLElement;
      if (target.closest('[data-modal-close]') || target.dataset.modalBackdrop === '1') {
        this.props.onClose();
        return;
      }
      const actionBtn = target.closest<HTMLElement>('[data-notif-action]');
      if (actionBtn?.dataset.notifAction === 'mark-all') {
        this.props.onMarkAllRead();
        return;
      }
      if (actionBtn?.dataset.notifAction === 'clear-read') {
        this.props.onClearRead();
        return;
      }
      const itemEl = target.closest<HTMLElement>('[data-notif-read]');
      if (itemEl?.dataset.notifRead) {
        this.props.onMarkRead(itemEl.dataset.notifRead);
      }
    });
  }
}
