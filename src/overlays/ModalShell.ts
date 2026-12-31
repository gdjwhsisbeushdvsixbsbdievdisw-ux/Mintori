import { escapeHtml } from '../app/dom';
import { iconSvg } from '../app/icons';

export interface ModalShellOptions {
  title: string;
  subtitle?: string;
  bodyHtml: string;
  size?: 'md' | 'lg' | 'xl';
  drawer?: boolean;
}

export function renderModalShellHtml(opts: ModalShellOptions): string {
  const sizeClass =
    opts.drawer
      ? 'modal-card modal-drawer'
      : opts.size === 'xl'
        ? 'modal-card modal-xl'
        : opts.size === 'lg'
          ? 'modal-card modal-lg'
          : 'modal-card';

  return `
    <div class="modal-backdrop ${opts.drawer ? 'is-drawer' : ''}" data-modal-backdrop="1" role="dialog" aria-modal="true">
      <div class="${sizeClass}">
        <header class="modal-header">
          <div style="min-width:0;">
            <h2 class="modal-title font-display">${escapeHtml(opts.title)}</h2>
            ${
              opts.subtitle
                ? `<p class="modal-subtitle">${escapeHtml(opts.subtitle)}</p>`
                : ''
            }
          </div>
          <button type="button" class="icon-btn" data-modal-close="1" aria-label="Đóng">
            ${iconSvg('x', 18)}
          </button>
        </header>
        <div class="modal-body" id="modal-scroll-body">
          ${opts.bodyHtml}
        </div>
      </div>
    </div>
  `;
}
