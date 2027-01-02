import { escapeAttr, escapeHtml, formatNumberVi } from "../app/dom";
import { goldCoinIconSvg, iconSvg } from "../app/icons";
import { renderTemplate } from "../app/template";
import { isModalDismissTarget, mountOrUpdateModalShell } from "./ModalShell";
import coupleTemplate from "../templates/couple-modal.html?raw";
class CoupleModalController {
  constructor() {
    this.partnerName = "";
    this.partnerHandle = "";
    this.feedback = null;
    this.bound = false;
  }
  render(container, props) {
    this.props = props;
    if (!props.open) {
      this.feedback = null;
      container.innerHTML = "";
      return;
    }
    if (!this.bound) {
      this.bindEvents(container);
      this.bound = true;
    }
    const c = props.couple;
    const todayKey = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
    const greetedToday = c.lastDailyGreetingDate === todayKey;
    let bodyHtml = "";
    if (c.status === "paired") {
      bodyHtml = renderTemplate(coupleTemplate, {
        heartIcon: iconSvg("heart", 32, true),
        partnerName: escapeHtml(c.partnerName),
        partnerHandle: escapeHtml(c.partnerHandle),
        pairedAt: escapeHtml(c.pairedAt ?? ""),
        intimacyPoints: formatNumberVi(c.intimacyPoints),
        feedbackHtml: this.feedback
          ? `<div class="alert ${this.feedback.ok ? "alert-success" : "alert-error"}">${escapeHtml(this.feedback.text)}</div>`
          : "",
        greetDisabledAttr: greetedToday ? "disabled" : "",
        greetLabel: greetedToday ? "Đã chúc hôm nay" : "Gửi lời chúc (+15 điểm)",
        goldIcon: goldCoinIconSvg(14)
      });
    } else if (c.status === "incoming_pending") {
      bodyHtml = `
        <div class="subtle-box stack-3 couple-center-card">
          <div class="couple-heart-icon">${iconSvg("heart", 28, true)}</div>
          <p class="text-body-sm">
            <strong>${escapeHtml(c.partnerName)}</strong> (${escapeHtml(c.partnerHandle)}) vừa gửi cho bạn một lời mời Couple!
          </p>
          <div class="grid-2">
            <button type="button" class="btn btn-primary" data-cp-action="accept">Chấp nhận</button>
            <button type="button" class="btn btn-outline" data-cp-action="decline">Từ chối</button>
          </div>
        </div>
      `;
    } else if (c.status === "outgoing_pending") {
      bodyHtml = `
        <div class="subtle-box stack-3 couple-center-card">
          <p class="text-body-sm">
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
          <p class="text-sm-muted">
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
    mountOrUpdateModalShell(container, {
      title: "Couple Mintori",
      subtitle: `Số dư hiện có: ${formatNumberVi(props.wallet.gold)} Vàng`,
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
      const btn = target.closest("[data-cp-action]");
      if (!btn?.dataset.cpAction) return;
      switch (btn.dataset.cpAction) {
        case "accept":
          this.props.onAcceptInvite();
          break;
        case "decline":
          this.props.onDeclineInvite();
          break;
        case "breakup":
          this.props.onCancelOrBreakup();
          break;
        case "sim-accept":
          this.props.onSimulatePartnerAccept();
          break;
        case "greet":
          this.props.onDailyCoupleGreeting();
          break;
        case "flower": {
          const res = await this.props.onSendCoupleFlower();
          if (!this.props.open) return;
          this.feedback = res.ok ? { ok: true, text: "Đã tặng hoa Couple (+25 điểm thân mật)!" } : { ok: false, text: res.error ?? "Không đủ Vàng." };
          this.render(container, this.props);
          break;
        }
      }
    });
    container.addEventListener("input", (e) => {
      const el = e.target;
      if (el.id === "cp-name") this.partnerName = el.value;
      else if (el.id === "cp-handle") this.partnerHandle = el.value;
    });
    container.addEventListener("submit", (e) => {
      const form = e.target.closest("form[data-cp-invite-form]");
      if (!form) return;
      e.preventDefault();
      if (!this.partnerName.trim() || !this.partnerHandle.trim()) return;
      this.props.onSendInvite(this.partnerName.trim(), this.partnerHandle.trim());
    });
  }
}
export {
  CoupleModalController
};
