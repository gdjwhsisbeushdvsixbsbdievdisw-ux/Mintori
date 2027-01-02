import { escapeAttr, escapeHtml } from "../app/dom";
import { iconSvg } from "../app/icons";
import { renderTemplate } from "../app/template";
import { isModalDismissTarget, mountOrUpdateModalShell } from "./ModalShell";
import forumTemplate from "../templates/forum-modal.html?raw";
const CATEGORIES = [
  "Thảo luận",
  "Chia sẻ nhân vật",
  "Góp ý",
  "Hướng dẫn HTML"
];
class ForumModalController {
  constructor() {
    this.titleInput = "";
    this.categoryInput = "Thảo luận";
    this.contentInput = "";
    this.showComposer = false;
    this.commentDrafts = {};
    this.bound = false;
  }
  render(container, props) {
    this.props = props;
    if (!props.open) {
      container.innerHTML = "";
      return;
    }
    if (!this.bound) {
      this.bindEvents(container);
      this.bound = true;
    }
    const composerHtml = this.showComposer
      ? `<form class="subtle-box stack-3" data-fm-create="1">
          <input id="fm-title" class="input-field" placeholder="Tiêu đề bài viết..." value="${escapeAttr(this.titleInput)}" required />
          <select id="fm-cat" class="select-field">
            ${CATEGORIES.map((cat) => `<option value="${escapeAttr(cat)}" ${this.categoryInput === cat ? "selected" : ""}>${escapeHtml(cat)}</option>`).join("")}
          </select>
          <textarea id="fm-content" class="textarea-field" placeholder="Chia sẻ ý tưởng, mẹo hoặc câu hỏi..." required>${escapeHtml(this.contentInput)}</textarea>
          <button type="submit" class="btn btn-primary btn-sm">Đăng bài</button>
        </form>`
      : "";
    const postsHtml = props.posts.map(
      (post) => `
        <article class="surface-box stack-3">
          <div class="row-between flex-wrap-gap-xs">
            <span class="tag-chip tag-chip-mint">${escapeHtml(post.category)}</span>
            <span class="text-xs-muted">${escapeHtml(post.authorName)} · ${escapeHtml(post.createdAt)}</span>
          </div>
          <h3 class="font-display forum-post-title">${escapeHtml(post.title)}</h3>
          <p class="forum-post-body">${escapeHtml(post.content)}</p>
          <div class="row-wrap">
            <button type="button" class="stat-btn ${post.likedByMe ? "is-liked" : ""}" data-fm-like="${escapeAttr(post.id)}">
              ${iconSvg("heart", 14, post.likedByMe)}
              <span>${post.likes}</span>
            </button>
            <button type="button" class="stat-btn" data-fm-report="${escapeAttr(post.id)}">
              ${iconSvg("flag", 13)}
              <span>Báo cáo</span>
            </button>
          </div>
          ${post.comments.length > 0
            ? `<div class="subtle-box stack-2 forum-comments">
                ${post.comments.map((c) => `<div class="forum-comment-line"><strong>${escapeHtml(c.authorName)}:</strong> <span class="text-secondary">${escapeHtml(c.content)}</span> <span class="text-xs-muted">(${escapeHtml(c.createdAt)})</span></div>`).join("")}
              </div>`
            : ""}
          <form class="inline-form-row" data-fm-comment="${escapeAttr(post.id)}">
            <input class="input-field input-compact" placeholder="Viết bình luận..." data-fm-draft="${escapeAttr(post.id)}" value="${escapeAttr(this.commentDrafts[post.id] ?? "")}" />
            <button type="submit" class="btn btn-outline btn-sm">Gửi</button>
          </form>
        </article>
      `
    ).join("");
    const bodyHtml = renderTemplate(forumTemplate, {
      postsCount: String(props.posts.length),
      toggleIcon: iconSvg(this.showComposer ? "x" : "plus", 14),
      toggleLabel: this.showComposer ? "Đóng khung" : "Viết bài mới",
      composerHtml,
      postsHtml
    });
    mountOrUpdateModalShell(container, {
      title: "Diễn đàn cộng đồng",
      subtitle: "Chia sẻ nhân vật, thủ thuật HTML và góp ý xây dựng Mintori",
      bodyHtml,
      fullscreen: true
    });
  }
  bindEvents(container) {
    container.addEventListener("click", (e) => {
      const target = e.target;
      if (isModalDismissTarget(target)) {
        this.props.onClose();
        return;
      }
      if (target.closest('[data-fm-action="toggle-new"]')) {
        this.showComposer = !this.showComposer;
        this.render(container, this.props);
        return;
      }
      const likeBtn = target.closest("[data-fm-like]");
      if (likeBtn?.dataset.fmLike) {
        this.props.onToggleLikePost(likeBtn.dataset.fmLike);
        return;
      }
      const reportBtn = target.closest("[data-fm-report]");
      if (reportBtn?.dataset.fmReport) {
        this.props.onReportPost(reportBtn.dataset.fmReport, "Nội dung cần kiểm duyệt");
      }
    });
    container.addEventListener("input", (e) => {
      const el = e.target;
      if (el.id === "fm-title") this.titleInput = el.value;
      else if (el.id === "fm-content") this.contentInput = el.value;
      else if (el.dataset.fmDraft) this.commentDrafts[el.dataset.fmDraft] = el.value;
    });
    container.addEventListener("change", (e) => {
      const el = e.target;
      if (el.id === "fm-cat") this.categoryInput = el.value;
    });
    container.addEventListener("submit", (e) => {
      const target = e.target;
      if (target.closest("form[data-fm-create]")) {
        e.preventDefault();
        if (!this.titleInput.trim() || !this.contentInput.trim()) return;
        this.props.onCreatePost(this.titleInput.trim(), this.categoryInput, this.contentInput.trim());
        this.titleInput = "";
        this.contentInput = "";
        this.showComposer = false;
        return;
      }
      const cmtForm = target.closest("form[data-fm-comment]");
      if (cmtForm?.dataset.fmComment) {
        e.preventDefault();
        const postId = cmtForm.dataset.fmComment;
        const text = (this.commentDrafts[postId] ?? "").trim();
        if (!text) return;
        this.commentDrafts[postId] = "";
        this.props.onAddComment(postId, text);
      }
    });
  }
}
export {
  ForumModalController
};
