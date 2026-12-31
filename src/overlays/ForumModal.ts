import { escapeAttr, escapeHtml } from '../app/dom';
import { iconSvg } from '../app/icons';
import { renderModalShellHtml } from './ModalShell';
import type { ForumPost, ForumReport } from '../types/mintori';

export interface ForumModalProps {
  open: boolean;
  onClose: () => void;
  posts: ForumPost[];
  reports: ForumReport[];
  onCreatePost: (title: string, category: ForumPost['category'], content: string) => void;
  onToggleLikePost: (postId: string) => void;
  onAddComment: (postId: string, content: string) => void;
  onReportPost: (postId: string, reason: string) => void;
}

const CATEGORIES: ForumPost['category'][] = [
  'Thảo luận',
  'Chia sẻ nhân vật',
  'Góp ý',
  'Hướng dẫn HTML',
];

export class ForumModalController {
  private props!: ForumModalProps;
  private titleInput = '';
  private categoryInput: ForumPost['category'] = 'Thảo luận';
  private contentInput = '';
  private showComposer = false;
  private commentDrafts: Record<string, string> = {};
  private bound = false;

  render(container: HTMLElement, props: ForumModalProps): void {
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
      <div class="stack-4">
        <div class="row-between">
          <span style="font-size:0.84rem;color:var(--color-text-muted);">${props.posts.length} bài viết cộng đồng</span>
          <button type="button" class="btn btn-primary btn-sm" data-fm-action="toggle-new">
            ${iconSvg(this.showComposer ? 'x' : 'plus', 14)}
            <span>${this.showComposer ? 'Đóng khung' : 'Viết bài mới'}</span>
          </button>
        </div>

        ${
          this.showComposer
            ? `<form class="subtle-box stack-3" data-fm-create="1">
                <input id="fm-title" class="input-field" placeholder="Tiêu đề bài viết..." value="${escapeAttr(this.titleInput)}" required />
                <select id="fm-cat" class="select-field">
                  ${CATEGORIES.map(
                    (cat) => `<option value="${escapeAttr(cat)}" ${this.categoryInput === cat ? 'selected' : ''}>${escapeHtml(cat)}</option>`
                  ).join('')}
                </select>
                <textarea id="fm-content" class="textarea-field" placeholder="Chia sẻ ý tưởng, mẹo hoặc câu hỏi..." required>${escapeHtml(this.contentInput)}</textarea>
                <button type="submit" class="btn btn-primary btn-sm">Đăng bài</button>
              </form>`
            : ''
        }

        <div class="stack-3">
          ${props.posts
            .map(
              (post) => `
                <article class="surface-box stack-3">
                  <div class="row-between" style="flex-wrap:wrap;gap:6px;">
                    <span class="tag-chip tag-chip-mint">${escapeHtml(post.category)}</span>
                    <span style="font-size:0.72rem;color:var(--color-text-muted);">${escapeHtml(post.authorName)} · ${escapeHtml(post.createdAt)}</span>
                  </div>
                  <h3 class="font-display" style="font-size:1rem;font-weight:700;">${escapeHtml(post.title)}</h3>
                  <p style="font-size:0.84rem;color:var(--color-text-secondary);white-space:pre-wrap;">${escapeHtml(post.content)}</p>

                  <div class="row-wrap">
                    <button type="button" class="stat-btn ${post.likedByMe ? 'is-liked' : ''}" data-fm-like="${escapeAttr(post.id)}">
                      ${iconSvg('heart', 14, post.likedByMe)}
                      <span>${post.likes}</span>
                    </button>
                    <button type="button" class="stat-btn" data-fm-report="${escapeAttr(post.id)}">
                      ${iconSvg('flag', 13)}
                      <span>Báo cáo</span>
                    </button>
                  </div>

                  ${
                    post.comments.length > 0
                      ? `<div class="subtle-box stack-2" style="padding:10px;">
                          ${post.comments
                            .map(
                              (c) => `<div style="font-size:0.78rem;">
                                <strong>${escapeHtml(c.authorName)}:</strong>
                                <span style="color:var(--color-text-secondary);"> ${escapeHtml(c.content)}</span>
                                <span style="color:var(--color-text-muted);font-size:0.7rem;"> (${escapeHtml(c.createdAt)})</span>
                              </div>`
                            )
                            .join('')}
                        </div>`
                      : ''
                  }

                  <form style="display:flex;gap:8px;" data-fm-comment="${escapeAttr(post.id)}">
                    <input
                      class="input-field"
                      style="padding:7px 11px;font-size:0.8rem;"
                      placeholder="Viết bình luận..."
                      data-fm-draft="${escapeAttr(post.id)}"
                      value="${escapeAttr(this.commentDrafts[post.id] ?? '')}"
                    />
                    <button type="submit" class="btn btn-outline btn-sm">Gửi</button>
                  </form>
                </article>
              `
            )
            .join('')}
        </div>
      </div>
    `;

    container.innerHTML = renderModalShellHtml({
      title: 'Diễn đàn cộng đồng',
      subtitle: 'Chia sẻ nhân vật, thủ thuật HTML và góp ý xây dựng Mintori',
      bodyHtml,
      size: 'lg',
    });
  }

  private bindEvents(container: HTMLElement): void {
    container.addEventListener('click', (e) => {
      const target = e.target as HTMLElement;
      if (target.closest('[data-modal-close]') || target.dataset.modalBackdrop === '1') {
        this.props.onClose();
        return;
      }
      if (target.closest('[data-fm-action="toggle-new"]')) {
        this.showComposer = !this.showComposer;
        this.render(container, this.props);
        return;
      }
      const likeBtn = target.closest<HTMLElement>('[data-fm-like]');
      if (likeBtn?.dataset.fmLike) {
        this.props.onToggleLikePost(likeBtn.dataset.fmLike);
        return;
      }
      const reportBtn = target.closest<HTMLElement>('[data-fm-report]');
      if (reportBtn?.dataset.fmReport) {
        this.props.onReportPost(reportBtn.dataset.fmReport, 'Nội dung cần kiểm duyệt');
      }
    });

    container.addEventListener('input', (e) => {
      const el = e.target as HTMLInputElement | HTMLTextAreaElement;
      if (el.id === 'fm-title') this.titleInput = el.value;
      else if (el.id === 'fm-content') this.contentInput = el.value;
      else if (el.dataset.fmDraft) this.commentDrafts[el.dataset.fmDraft] = el.value;
    });

    container.addEventListener('change', (e) => {
      const el = e.target as HTMLSelectElement;
      if (el.id === 'fm-cat') this.categoryInput = el.value as ForumPost['category'];
    });

    container.addEventListener('submit', (e) => {
      const target = e.target as HTMLElement;
      if (target.closest('form[data-fm-create]')) {
        e.preventDefault();
        if (!this.titleInput.trim() || !this.contentInput.trim()) return;
        this.props.onCreatePost(this.titleInput.trim(), this.categoryInput, this.contentInput.trim());
        this.titleInput = '';
        this.contentInput = '';
        this.showComposer = false;
        return;
      }
      const cmtForm = target.closest<HTMLFormElement>('form[data-fm-comment]');
      if (cmtForm?.dataset.fmComment) {
        e.preventDefault();
        const postId = cmtForm.dataset.fmComment;
        const text = (this.commentDrafts[postId] ?? '').trim();
        if (!text) return;
        this.commentDrafts[postId] = '';
        this.props.onAddComment(postId, text);
      }
    });
  }
}
