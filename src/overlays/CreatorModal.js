import { APP_CONFIG } from "../config/appConfig";
import { escapeAttr, escapeHtml, formatNumberVi } from "../app/dom";
import { diamondIconSvg, iconSvg } from "../app/icons";
import { renderTemplate } from "../app/template";
import { isModalDismissTarget, mountOrUpdateModalShell } from "./ModalShell";
import creatorTemplate from "../templates/creator-modal.html?raw";
class CreatorModalController {
  constructor() {
    this.penName = "";
    this.specialty = "";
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
    if (!this.penName) this.penName = props.creator.penName;
    if (!this.specialty) this.specialty = props.creator.specialty;
    const totalGifts = props.createdCharacters.reduce((sum, c) => sum + c.giftsCount, 0);
    const totalEstimated = Math.floor(totalGifts * 2 * (APP_CONFIG.creatorSharePercent / 100));
    const claimable = Math.max(0, totalEstimated - props.creator.claimedEarningsDiamonds);
    const statusText = props.creator.status === "approved" ? "Đã duyệt" : props.creator.status === "pending" ? "Đang chờ duyệt" : props.creator.status === "rejected" ? "Cần cập nhật" : "Chưa đăng ký";
    const mainSectionHtml = props.creator.status === "approved"
      ? `<div class="balance-card-diamond stack-3">
          <div class="row-between">
            <span class="creator-earn-label">Thu nhập có thể rút</span>
            <strong class="font-mono-num creator-earn-val">${diamondIconSvg(16)} ${formatNumberVi(claimable)}</strong>
          </div>
          <button type="button" class="btn btn-primary btn-full" data-cr-m-claim="${claimable}" ${claimable <= 0 ? "disabled" : ""}>Rút về Ví Mintori</button>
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
            ${iconSvg("sparkles", 15)}
            <span>${props.creator.status === "pending" ? "Cập nhật hồ sơ" : "Gửi đăng ký Nhà Sáng Tạo"}</span>
          </button>
          ${props.creator.status === "pending" && !props.serverMode ? `<button type="button" class="btn btn-mint btn-sm btn-full" data-cr-m-approve="1">Duyệt nhanh (Chế độ thử)</button>` : ""}
        </form>`;
    const bodyHtml = renderTemplate(creatorTemplate, {
      statusText: escapeHtml(statusText),
      sharePercent: String(APP_CONFIG.creatorSharePercent),
      followersCount: formatNumberVi(props.creator.followersCount),
      createdCount: String(props.createdCharacters.length),
      mainSectionHtml
    });
    mountOrUpdateModalShell(container, {
      title: "Trung tâm Nhà Sáng Tạo",
      subtitle: "Đăng ký tác giả, theo dõi nhân vật và nhận chia sẻ doanh thu",
      bodyHtml,
      fullscreen: true
    });
  }
  bindEvents(container) {
    container.addEventListener("click", async (e) => {
      const target = e.target;
      if (isModalDismissTarget(target)) {
        this.props.onClose();
        return;
      }
      if (target.closest("[data-cr-m-approve]")) {
        this.props.onApproveCreatorDemo();
        return;
      }
      const claimBtn = target.closest("[data-cr-m-claim]");
      if (claimBtn?.dataset.crMClaim) {
        const amt = Number(claimBtn.dataset.crMClaim);
        if (amt > 0) await this.props.onClaimCreatorEarnings(amt);
      }
    });
    container.addEventListener("input", (e) => {
      const el = e.target;
      if (el.id === "crm-penname") this.penName = el.value;
      else if (el.id === "crm-specialty") this.specialty = el.value;
    });
    container.addEventListener("submit", (e) => {
      const form = e.target.closest("form[data-cr-m-form]");
      if (!form) return;
      e.preventDefault();
      this.props.onApplyCreator(this.penName.trim(), this.specialty.trim());
    });
  }
}
export {
  CreatorModalController
};
