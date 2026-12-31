import { SAMPLE_GIFTS } from '../data/mockSeed';
import { escapeAttr, escapeHtml, getInitials, sanitizeUrl } from '../app/dom';
import { diamondIconSvg, goldCoinIconSvg, iconSvg } from '../app/icons';
import { ensureInitialConversation } from '../services/dataRepository';
import type { CharacterItem, ChatMessage, GiftItem, ShopItem, WalletBalance } from '../types/mintori';

export interface SendMessageResult {
  ok: boolean;
  error?: string;
  code?: string;
}

export interface MessagesPageProps {
  characters: CharacterItem[];
  conversations: Record<string, ChatMessage[]>;
  activeCharacterId: string | null;
  wallet: WalletBalance;
  chatBgId: string | null;
  giftCounts: Record<string, number>;
  shopItems: ShopItem[];
  dailyChatCount: number;
  dailyChatLimit: number;
  isVip: boolean;
  onSelectConversation: (characterId: string) => void;
  onSendMessage: (characterId: string, text: string) => Promise<SendMessageResult>;
  onSendGift: (characterId: string, gift: GiftItem) => Promise<{ ok: boolean; reason?: string }>;
  onReportChat: (
    characterId: string,
    reason: string,
    messageId?: string,
    excerpt?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onOpenWallet: () => void;
  onOpenVip: () => void;
  onGoExplore: () => void;
}

export class MessagesPage {
  private props!: MessagesPageProps;
  private draft = '';
  private sending = false;
  private sendError: string | null = null;
  private showGiftTray = false;
  private showHtmlPanel = false;
  private bound = false;

  render(container: HTMLElement, props: MessagesPageProps): void {
    this.props = props;
    if (!this.bound) {
      this.bindEvents(container);
      this.bound = true;
    }

    const activeChar =
      props.characters.find((c) => c.id === props.activeCharacterId) ?? props.characters[0] ?? null;

    if (!activeChar) {
      container.innerHTML = `
        <div class="surface-box stack-3" style="padding:40px;text-align:center;">
          <h2 class="section-title">Chưa có cuộc trò chuyện nào</h2>
          <p class="section-sub">Hãy khám phá cộng đồng để chọn một nhân vật bắt đầu trò chuyện nhé.</p>
          <div>
            <button type="button" class="btn btn-primary" data-msg-action="explore">Đi tới Khám phá</button>
          </div>
        </div>
      `;
      return;
    }

    const thread = ensureInitialConversation(props.conversations, activeChar);
    const bgClass =
      props.chatBgId === 'bg_cloud'
        ? 'bg-cloud'
        : props.chatBgId === 'bg_mint_garden'
          ? 'bg-mint'
          : props.chatBgId === 'bg_starlight'
            ? 'bg-starlight'
            : '';

    const activeImg = sanitizeUrl(activeChar.avatarUrl);

    container.innerHTML = `
      <div class="chat-layout">
        <aside class="chat-sidebar">
          <div class="chat-header">
            <strong class="font-display" style="font-size:1rem;">Tin nhắn</strong>
            <span class="tag-chip tag-chip-muted font-mono-num">${props.dailyChatCount}/${props.dailyChatLimit}</span>
          </div>
          <div class="chat-sidebar-list">
            ${props.characters
              .map((c) => {
                const isActive = c.id === activeChar.id;
                const lastMsg = props.conversations[c.id]?.slice(-1)[0];
                const img = sanitizeUrl(c.avatarUrl);
                return `
                  <button
                    type="button"
                    class="chat-thread-btn ${isActive ? 'is-active' : ''}"
                    data-msg-select="${escapeAttr(c.id)}"
                  >
                    <span class="chat-avatar-sm">
                      ${
                        img
                          ? `<img src="${escapeAttr(img)}" alt="${escapeAttr(c.name)}" style="width:100%;height:100%;object-fit:cover;" />`
                          : escapeHtml(getInitials(c.name))
                      }
                    </span>
                    <div style="min-width:0;flex:1;">
                      <div style="font-size:0.86rem;font-weight:700;color:var(--color-text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                        ${escapeHtml(c.name.split('—')[0].trim())}
                      </div>
                      <div style="font-size:0.74rem;color:var(--color-text-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                        ${escapeHtml(lastMsg?.text ?? c.greeting)}
                      </div>
                    </div>
                  </button>
                `;
              })
              .join('')}
          </div>
        </aside>

        <section class="chat-main">
          <div class="chat-header">
            <div style="display:flex;align-items:center;gap:10px;min-width:0;">
              <span class="chat-avatar-sm">
                ${
                  activeImg
                    ? `<img src="${escapeAttr(activeImg)}" alt="${escapeAttr(activeChar.name)}" style="width:100%;height:100%;object-fit:cover;" />`
                    : escapeHtml(getInitials(activeChar.name))
                }
              </span>
              <div style="min-width:0;">
                <div style="font-size:0.92rem;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                  ${escapeHtml(activeChar.name)}
                </div>
                <div style="font-size:0.72rem;color:var(--color-text-muted);">
                  ${escapeHtml(activeChar.category)} ${props.isVip ? '· VIP' : ''}
                </div>
              </div>
            </div>
            <div class="row-wrap">
              ${
                activeChar.type === 'html' && activeChar.htmlContent
                  ? `<button type="button" class="btn btn-outline btn-sm" data-msg-action="toggle-html">
                      ${iconSvg('code2', 14)}
                      <span>HTML</span>
                    </button>`
                  : ''
              }
              <button type="button" class="btn btn-outline btn-sm" data-msg-action="toggle-gift">
                ${iconSvg('gift', 14)}
                <span>Quà</span>
              </button>
            </div>
          </div>

          ${
            this.showHtmlPanel && activeChar.type === 'html' && activeChar.htmlContent
              ? `<div style="padding:12px;border-bottom:1px solid var(--color-border);background:var(--color-surface);">
                  <iframe
                    class="html-sandbox-frame"
                    sandbox="allow-scripts"
                    srcdoc="${escapeAttr(activeChar.htmlContent)}"
                    title="${escapeAttr(activeChar.name)}"
                  ></iframe>
                </div>`
              : ''
          }

          <div class="chat-messages ${bgClass}" id="chat-messages-scroll">
            ${thread
              .map(
                (msg) => `
                  <div class="msg-bubble ${msg.sender}">
                    <div>${escapeHtml(msg.text)}</div>
                    ${
                      msg.sender !== 'system'
                        ? `<div class="msg-meta">
                            <span>${escapeHtml(msg.createdAt)}</span>
                            ${
                              msg.sender === 'character'
                                ? `<button
                                    type="button"
                                    style="border:0;background:transparent;padding:0;color:inherit;opacity:0.7;display:inline-flex;align-items:center;"
                                    data-msg-report="${escapeAttr(msg.id)}"
                                    data-msg-excerpt="${escapeAttr(msg.text.slice(0, 120))}"
                                    title="Báo cáo nội dung"
                                    aria-label="Báo cáo nội dung"
                                  >
                                    ${iconSvg('flag', 12)}
                                  </button>`
                                : ''
                            }
                          </div>`
                        : ''
                    }
                  </div>
                `
              )
              .join('')}
            ${
              this.sending
                ? `<div class="msg-bubble character" style="opacity:0.75;">Đang nhập phản hồi...</div>`
                : ''
            }
          </div>

          ${
            this.showGiftTray
              ? `<div style="padding:12px;border-top:1px solid var(--color-border);background:var(--color-surface);" class="stack-2">
                  <div class="row-between">
                    <span class="field-label-sm" style="margin:0;">Chọn quà tặng nhân vật</span>
                    <button type="button" class="btn btn-ghost btn-sm" data-msg-action="wallet">
                      ${diamondIconSvg(13)} ${props.wallet.diamonds} · ${goldCoinIconSvg(13)} ${props.wallet.gold}
                    </button>
                  </div>
                  <div class="grid-2">
                    ${SAMPLE_GIFTS.map((g) => {
                      const owned = props.giftCounts[g.id] ?? 0;
                      return `
                        <button
                          type="button"
                          class="choice-card"
                          style="padding:9px 11px;"
                          data-msg-gift="${escapeAttr(g.id)}"
                        >
                          <div>
                            <div style="font-size:0.8rem;font-weight:700;">${escapeHtml(g.name)}</div>
                            <div style="font-size:0.7rem;color:var(--color-text-muted);">
                              ${owned > 0 ? `Có sẵn: ${owned}` : `${g.price} ${g.currency === 'diamonds' ? 'Kim Cương' : 'Vàng'}`}
                            </div>
                          </div>
                          ${g.currency === 'diamonds' ? diamondIconSvg(15) : goldCoinIconSvg(15)}
                        </button>
                      `;
                    }).join('')}
                  </div>
                </div>`
              : ''
          }

          ${
            this.sendError
              ? `<div class="alert alert-error" style="border-radius:0;border-left:0;border-right:0;">
                  <span>${escapeHtml(this.sendError)}</span>
                  <button type="button" class="btn btn-outline btn-sm" data-msg-action="vip">Nâng VIP</button>
                </div>`
              : ''
          }

          <form class="chat-composer" data-msg-form="1">
            <input
              id="chat-draft-input"
              class="input-field"
              placeholder="Nhắn tin với ${escapeAttr(activeChar.name.split('—')[0].trim())}..."
              value="${escapeAttr(this.draft)}"
              ${this.sending ? 'disabled' : ''}
            />
            <button type="submit" class="btn btn-primary" ${this.sending ? 'disabled' : ''}>
              ${iconSvg('send', 16)}
              <span>Gửi</span>
            </button>
          </form>
        </section>
      </div>
    `;

    const scrollBox = container.querySelector('#chat-messages-scroll');
    if (scrollBox) scrollBox.scrollTop = scrollBox.scrollHeight;
  }

  private bindEvents(container: HTMLElement): void {
    container.addEventListener('click', async (e) => {
      const target = e.target as HTMLElement;
      const selectBtn = target.closest<HTMLElement>('[data-msg-select]');
      if (selectBtn?.dataset.msgSelect) {
        this.sendError = null;
        this.showHtmlPanel = false;
        this.props.onSelectConversation(selectBtn.dataset.msgSelect);
        return;
      }

      const actionBtn = target.closest<HTMLElement>('[data-msg-action]');
      if (actionBtn?.dataset.msgAction) {
        switch (actionBtn.dataset.msgAction) {
          case 'explore':
            this.props.onGoExplore();
            break;
          case 'wallet':
            this.props.onOpenWallet();
            break;
          case 'vip':
            this.props.onOpenVip();
            break;
          case 'toggle-gift':
            this.showGiftTray = !this.showGiftTray;
            this.render(container, this.props);
            break;
          case 'toggle-html':
            this.showHtmlPanel = !this.showHtmlPanel;
            this.render(container, this.props);
            break;
        }
        return;
      }

      const giftBtn = target.closest<HTMLElement>('[data-msg-gift]');
      if (giftBtn?.dataset.msgGift && this.props.activeCharacterId) {
        const gift = SAMPLE_GIFTS.find((g) => g.id === giftBtn.dataset.msgGift);
        if (!gift) return;
        const res = await this.props.onSendGift(this.props.activeCharacterId, gift);
        if (!res.ok) {
          this.sendError = res.reason ?? 'Không thể tặng quà.';
        } else {
          this.sendError = null;
          this.showGiftTray = false;
        }
        this.render(container, this.props);
        return;
      }

      const reportBtn = target.closest<HTMLElement>('[data-msg-report]');
      if (reportBtn?.dataset.msgReport && this.props.activeCharacterId) {
        const res = await this.props.onReportChat(
          this.props.activeCharacterId,
          'Nội dung chưa phù hợp',
          reportBtn.dataset.msgReport,
          reportBtn.dataset.msgExcerpt
        );
        if (!res.ok) {
          this.sendError = res.error ?? 'Không thể gửi báo cáo.';
          this.render(container, this.props);
        }
      }
    });

    container.addEventListener('input', (e) => {
      const target = e.target as HTMLInputElement;
      if (target.id === 'chat-draft-input') {
        this.draft = target.value;
      }
    });

    container.addEventListener('submit', async (e) => {
      const form = (e.target as HTMLElement).closest('form[data-msg-form]');
      if (!form) return;
      e.preventDefault();

      const activeChar =
        this.props.characters.find((c) => c.id === this.props.activeCharacterId) ??
        this.props.characters[0];
      const text = this.draft.trim();
      if (!activeChar || !text || this.sending) return;

      this.sending = true;
      this.sendError = null;
      this.draft = '';
      this.render(container, this.props);

      const res = await this.props.onSendMessage(activeChar.id, text);
      this.sending = false;
      if (!res.ok) {
        this.sendError = res.error ?? 'Không thể gửi tin nhắn.';
        this.draft = text;
      }
      this.render(container, this.props);
    });
  }
}
