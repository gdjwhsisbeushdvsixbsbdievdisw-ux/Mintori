import { escapeAttr, escapeHtml } from '../app/dom';
import { goldCoinIconSvg, iconSvg } from '../app/icons';
import { renderModalShellHtml } from './ModalShell';
import type { CharacterItem, QuestProgressState, UserProfile } from '../types/mintori';

export interface QuestsModalProps {
  open: boolean;
  onClose: () => void;
  user: UserProfile;
  quests: QuestProgressState;
  createdCharactersCount: number;
  publicCharacters: CharacterItem[];
  onCheckIn: () => void;
  onRecommendCharacter: (characterName: string) => void;
  onSubmitInviteCode: (code: string) => Promise<{ ok: boolean; error?: string }> | { ok: boolean; error?: string };
  onClaimQuestReward: (questId: string, title: string, baseGold: number) => Promise<boolean>;
  onGoCreate: () => void;
  onGoMessages: () => void;
}

export class QuestsModalController {
  private props!: QuestsModalProps;
  private inviteInput = '';
  private inviteFeedback: { ok: boolean; text: string } | null = null;
  private bound = false;

  render(container: HTMLElement, props: QuestsModalProps): void {
    this.props = props;
    if (!props.open) {
      this.inviteFeedback = null;
      container.innerHTML = '';
      return;
    }

    if (!this.bound) {
      this.bindEvents(container);
      this.bound = true;
    }

    const q = props.quests;
    const claimed = (id: string) => q.claimedQuestIds.includes(id);

    const questItems = [
      {
        id: 'q_daily_checkin',
        title: 'Điểm danh hôm nay',
        desc: 'Chạm điểm danh mỗi ngày để nhận Vàng thưởng.',
        gold: 100,
        done: q.dailyCheckInDone,
        actionLabel: 'Điểm danh',
        action: 'checkin',
      },
      {
        id: 'q_daily_chat',
        title: 'Trò chuyện cùng nhân vật',
        desc: `Gửi ít nhất 1 tin nhắn cho nhân vật (${q.dailyChatCount}/1).`,
        gold: 150,
        done: q.dailyChatCount >= 1,
        actionLabel: 'Đi chat',
        action: 'go-chat',
      },
      {
        id: 'q_weekly_create',
        title: 'Sáng tạo nhân vật mới',
        desc: `Tạo ít nhất 1 nhân vật riêng (${props.createdCharactersCount}/1).`,
        gold: 300,
        done: props.createdCharactersCount >= 1,
        actionLabel: 'Tạo ngay',
        action: 'go-create',
      },
      {
        id: 'q_weekly_recommend',
        title: 'Đề xuất nhân vật hay',
        desc: `Chia sẻ gợi ý một nhân vật cho bạn bè (${q.weeklyRecommendCount}/1).`,
        gold: 200,
        done: q.weeklyRecommendCount >= 1,
        actionLabel: 'Đề xuất',
        action: 'recommend',
      },
      {
        id: 'q_once_invite',
        title: 'Nhập mã mời bạn bè',
        desc: 'Áp dụng một mã mời hợp lệ từ thành viên khác.',
        gold: 500,
        done: q.inviteFriendUsed,
        actionLabel: '',
        action: '',
      },
    ];

    const bodyHtml = `
      <div class="stack-4">
        <div class="subtle-box row-between" style="flex-wrap:wrap;gap:8px;">
          <div>
            <p class="field-label-sm" style="margin:0;">Mã mời của bạn</p>
            <strong class="font-mono-num" style="font-size:0.95rem;">MINT-${escapeHtml(props.user.id.slice(-4).toUpperCase())}</strong>
          </div>
          <span class="tag-chip tag-chip-gold">${iconSvg('trophy', 13)} Đã nhận ${q.claimedQuestIds.length}/5</span>
        </div>

        <div class="stack-3">
          ${questItems
            .map((item) => {
              const isClaimed = claimed(item.id);
              return `
                <div class="quest-card">
                  <div class="stack-2" style="flex:1 1 200px;">
                    <div class="row-wrap">
                      <strong style="font-size:0.9rem;">${escapeHtml(item.title)}</strong>
                      <span class="tag-chip tag-chip-gold">${goldCoinIconSvg(12)} +${item.gold}</span>
                    </div>
                    <p style="font-size:0.78rem;color:var(--color-text-muted);">${escapeHtml(item.desc)}</p>
                  </div>
                  <div>
                    ${
                      isClaimed
                        ? `<span class="tag-chip tag-chip-mint">${iconSvg('check', 12)} Đã nhận</span>`
                        : item.done
                          ? `<button type="button" class="btn btn-gold btn-sm" data-q-claim="${escapeAttr(item.id)}" data-q-title="${escapeAttr(item.title)}" data-q-gold="${item.gold}">
                              Nhận thưởng
                            </button>`
                          : item.actionLabel
                            ? `<button type="button" class="btn btn-outline btn-sm" data-q-action="${escapeAttr(item.action)}">
                                ${escapeHtml(item.actionLabel)}
                              </button>`
                            : ''
                    }
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>

        ${
          !q.inviteFriendUsed
            ? `<form class="surface-box stack-2" data-q-invite-form="1">
                <label class="field-label-sm" for="quest-invite-input">Nhập mã mời bạn bè</label>
                <div style="display:flex;gap:8px;">
                  <input id="quest-invite-input" class="input-field font-mono-num" placeholder="VD: MINT-8899" value="${escapeAttr(this.inviteInput)}" />
                  <button type="submit" class="btn btn-primary btn-sm">Áp dụng</button>
                </div>
                ${
                  this.inviteFeedback
                    ? `<p style="font-size:0.78rem;font-weight:600;color:${this.inviteFeedback.ok ? 'var(--color-success)' : 'var(--color-danger)'};">${escapeHtml(this.inviteFeedback.text)}</p>`
                    : ''
                }
              </form>`
            : ''
        }
      </div>
    `;

    container.innerHTML = renderModalShellHtml({
      title: 'Nhiệm vụ nhận thưởng',
      subtitle: 'Hoàn thành nhiệm vụ để nhận Vàng miễn phí mỗi ngày',
      bodyHtml,
      size: 'lg',
    });
  }

  private bindEvents(container: HTMLElement): void {
    container.addEventListener('click', async (e) => {
      const target = e.target as HTMLElement;
      if (target.closest('[data-modal-close]') || target.dataset.modalBackdrop === '1') {
        this.props.onClose();
        return;
      }

      const actionBtn = target.closest<HTMLElement>('[data-q-action]');
      if (actionBtn?.dataset.qAction) {
        switch (actionBtn.dataset.qAction) {
          case 'checkin':
            this.props.onCheckIn();
            break;
          case 'go-chat':
            this.props.onClose();
            this.props.onGoMessages();
            break;
          case 'go-create':
            this.props.onClose();
            this.props.onGoCreate();
            break;
          case 'recommend': {
            const first = this.props.publicCharacters[0]?.name ?? 'Sora';
            this.props.onRecommendCharacter(first);
            break;
          }
        }
        return;
      }

      const claimBtn = target.closest<HTMLElement>('[data-q-claim]');
      if (claimBtn?.dataset.qClaim) {
        await this.props.onClaimQuestReward(
          claimBtn.dataset.qClaim,
          claimBtn.dataset.qTitle ?? 'Nhiệm vụ',
          Number(claimBtn.dataset.qGold ?? 0)
        );
      }
    });

    container.addEventListener('input', (e) => {
      const el = e.target as HTMLInputElement;
      if (el.id === 'quest-invite-input') this.inviteInput = el.value;
    });

    container.addEventListener('submit', async (e) => {
      const form = (e.target as HTMLElement).closest('form[data-q-invite-form]');
      if (!form) return;
      e.preventDefault();
      const res = await this.props.onSubmitInviteCode(this.inviteInput);
      this.inviteFeedback = res.ok
        ? { ok: true, text: 'Đã áp dụng mã mời! Hãy bấm Nhận thưởng (+500 Vàng).' }
        : { ok: false, text: res.error ?? 'Mã mời không hợp lệ.' };
      if (res.ok) this.inviteInput = '';
      this.render(container, this.props);
    });
  }
}
