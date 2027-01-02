import { escapeHtml } from '../app/dom';
import { iconSvg } from '../app/icons';

export interface ModalShellOptions {
  title: string;
  subtitle?: string;
  bodyHtml: string;
  size?: 'md' | 'lg' | 'xl';
  drawer?: boolean;
  fullscreen?: boolean;
  hideHeader?: boolean;
}

function getModalSizeClass(opts: ModalShellOptions): string {
  if (opts.fullscreen) return 'modal-card modal-fullscreen';
  if (opts.drawer) return opts.hideHeader ? 'modal-card modal-drawer modal-drawer-wide' : 'modal-card modal-drawer';
  if (opts.size === 'xl') return 'modal-card modal-xl';
  if (opts.size === 'lg') return 'modal-card modal-lg';
  return 'modal-card';
}

function getBackdropClass(opts: ModalShellOptions): string {
  if (opts.fullscreen) return 'modal-backdrop is-fullscreen';
  if (opts.drawer) return 'modal-backdrop is-drawer';
  return 'modal-backdrop';
}

function renderDefaultHeaderInner(opts: ModalShellOptions): string {
  if (opts.fullscreen) {
    return `
      <button type="button" class="chat-icon-btn modal-fs-back" data-modal-close="1" aria-label="Quay lại">
        ${iconSvg('chevronLeft', 20)}
      </button>
      <div class="min-w-0 modal-fs-title-wrap">
        <h2 class="modal-title font-display">${escapeHtml(opts.title)}</h2>
        ${opts.subtitle ? `<p class="modal-subtitle">${escapeHtml(opts.subtitle)}</p>` : ''}
      </div>
      <div class="modal-fs-spacer" aria-hidden="true"></div>
    `;
  }
  return `
    <div class="min-w-0">
      <h2 class="modal-title font-display">${escapeHtml(opts.title)}</h2>
      ${opts.subtitle ? `<p class="modal-subtitle">${escapeHtml(opts.subtitle)}</p>` : ''}
    </div>
    <button type="button" class="icon-btn" data-modal-close="1" aria-label="Đóng">
      ${iconSvg('x', 18)}
    </button>
  `;
}

export function renderModalShellHtml(opts: ModalShellOptions): string {
  const sizeClass = getModalSizeClass(opts);
  const backdropClass = getBackdropClass(opts);
  const headerClass = opts.fullscreen ? 'modal-header is-fullscreen' : 'modal-header';
  const headerHtml = opts.hideHeader
    ? ''
    : `<header class="${headerClass}">${renderDefaultHeaderInner(opts)}</header>`;

  return `
    <div class="${backdropClass}" data-modal-backdrop="1" role="dialog" aria-modal="true">
      <div class="${sizeClass}">
        ${headerHtml}
        <div class="modal-body ${opts.hideHeader ? 'is-flush' : ''}" id="modal-scroll-body">
          ${opts.bodyHtml}
        </div>
      </div>
    </div>
  `;
}

export function isModalDismissTarget(target: HTMLElement): boolean {
  return Boolean(target.closest('[data-modal-close]') || target.dataset.modalBackdrop === '1');
}

export function mountOrUpdateModalShell(container: HTMLElement, opts: ModalShellOptions): void {
  const sizeClass = getModalSizeClass(opts);
  const backdropClass = getBackdropClass(opts);
  const headerClass = opts.fullscreen ? 'modal-header is-fullscreen' : 'modal-header';

  const existingBackdrop = container.firstElementChild as HTMLElement | null;
  const existingCard = existingBackdrop?.querySelector('.modal-card') as HTMLElement | null;
  const existingHeader = existingBackdrop?.querySelector('.modal-header') as HTMLElement | null;
  const existingBody = existingBackdrop?.querySelector('#modal-scroll-body') as HTMLElement | null;

  if (existingBackdrop && existingCard && existingBody && Boolean(existingHeader) === !opts.hideHeader) {
    existingBackdrop.className = backdropClass;
    existingCard.className = sizeClass;
    existingBody.className = `modal-body ${opts.hideHeader ? 'is-flush' : ''}`;
    if (!opts.hideHeader && existingHeader) {
      existingHeader.className = headerClass;
      existingHeader.innerHTML = renderDefaultHeaderInner(opts);
    }
    const prevScroll = existingBody.scrollTop;
    existingBody.innerHTML = opts.bodyHtml;
    if (prevScroll > 0) existingBody.scrollTop = prevScroll;
    return;
  }

  container.innerHTML = renderModalShellHtml(opts);
}
