import { escapeAttr, escapeHtml, formatNumberVi } from '../app/dom';
import { diamondIconSvg, goldCoinIconSvg, iconSvg } from '../app/icons';
import { renderModalShellHtml } from './ModalShell';
import type { EquippedItems, ShopCategory, ShopItem, WalletBalance } from '../types/mintori';

export interface ShopModalProps {
  open: boolean;
  onClose: () => void;
  wallet: WalletBalance;
  shopItems: ShopItem[];
  inventoryItemIds: string[];
  giftCounts: Record<string, number>;
  equipped: EquippedItems;
  onBuyItem: (item: ShopItem) => Promise<{ ok: boolean; error?: string }> | { ok: boolean; error?: string };
  onEquipItem: (item: ShopItem) => void;
  onGoTopUp: () => void;
}

const CAT_LABELS: { id: 'all' | ShopCategory; label: string }[] = [
  { id: 'all', label: 'Tất cả' },
  { id: 'avatar_frame', label: 'Khung' },
  { id: 'chat_bg', label: 'Nền chat' },
  { id: 'bird_skin', label: 'Skin Mino' },
  { id: 'season_effect', label: 'Hiệu ứng' },
  { id: 'gift', label: 'Quà' },
];

export class ShopModalController {
  private props!: ShopModalProps;
  private filterCat: 'all' | ShopCategory = 'all';
  private feedback: { ok: boolean; text: string } | null = null;
  private bound = false;

  render(container: HTMLElement, props: ShopModalProps): void {
    this.props = props;
    if (!props.open) {
      this.feedback = null;
      container.innerHTML = '';
      return;
    }

    if (!this.bound) {
      this.bindEvents(container);
      this.bound = true;
    }

    const items =
      this.filterCat === 'all'
        ? props.shopItems
        : props.shopItems.filter((i) => i.category === this.filterCat);

    const isEquipped = (item: ShopItem) =>
      (item.category === 'avatar_frame' && props.equipped.avatarFrame === item.id) ||
      (item.category === 'chat_bg' && props.equipped.chatBg === item.id) ||
      (item.category === 'bird_skin' && props.equipped.birdSkin === item.id) ||
      (item.category === 'season_effect' && props.equipped.seasonEffect === item.id);

    const bodyHtml = `
      <div class="stack-4">
        <div class="row-between surface-box">
          <div class="row-wrap font-mono-num" style="font-weight:700;font-size:0.86rem;">
            <span style="display:inline-flex;align-items:center;gap:4px;">${diamondIconSvg(15)} ${formatNumberVi(props.wallet.diamonds)}</span>
            <span style="color:var(--color-border-strong);">|</span>
            <span style="display:inline-flex;align-items:center;gap:4px;">${goldCoinIconSvg(15)} ${formatNumberVi(props.wallet.gold)}</span>
          </div>
          <button type="button" class="btn btn-primary btn-sm" data-shop-topup="1">Nạp thêm</button>
        </div>

        <div class="chip-row">
          ${CAT_LABELS.map(
            (cat) => `
              <button
                type="button"
                class="filter-chip ${this.filterCat === cat.id ? 'is-active' : ''}"
                data-shop-cat="${cat.id}"
              >
                ${cat.label}
              </button>
            `
          ).join('')}
        </div>

        ${
          this.feedback
            ? `<div class="alert ${this.feedback.ok ? 'alert-success' : 'alert-error'}">${escapeHtml(this.feedback.text)}</div>`
            : ''
        }

        <div class="grid-2-sm">
          ${items
            .map((item) => {
              const owned = item.category !== 'gift' && (props.inventoryItemIds.includes(item.id) || item.price === 0);
              const equipped = isEquipped(item);
              const giftQty = item.category === 'gift' ? props.giftCounts[item.id] ?? 0 : 0;
              return `
                <div class="shop-card">
                  <div class="shop-preview">
                    ${iconSvg(
                      item.category === 'gift'
                        ? 'gift'
                        : item.category === 'bird_skin'
                          ? 'feather'
                          : item.category === 'season_effect'
                            ? 'sparkles'
                            : 'palette',
                      24
                    )}
                  </div>
                  <div class="stack-2" style="flex:1;">
                    <div class="row-between">
                      <strong style="font-size:0.88rem;">${escapeHtml(item.name)}</strong>
                    </div>
                    <p style="font-size:0.75rem;color:var(--color-text-muted);">${escapeHtml(item.description)}</p>
                    ${
                      item.category === 'gift'
                        ? `<span class="tag-chip tag-chip-muted">Trong kho: ${giftQty}</span>`
                        : ''
                    }
                  </div>
                  ${
                    owned
                      ? `<button type="button" class="btn ${equipped ? 'btn-mint' : 'btn-outline'} btn-sm btn-full" data-shop-equip="${escapeAttr(item.id)}">
                          ${equipped ? 'Đang dùng' : 'Trang bị'}
                        </button>`
                      : `<button type="button" class="btn btn-primary btn-sm btn-full" data-shop-buy="${escapeAttr(item.id)}">
                          ${item.currency === 'diamonds' ? diamondIconSvg(13) : goldCoinIconSvg(13)}
                          <span>Mua ${formatNumberVi(item.price)}</span>
                        </button>`
                  }
                </div>
              `;
            })
            .join('')}
        </div>
      </div>
    `;

    container.innerHTML = renderModalShellHtml({
      title: 'Cửa hàng Mintori',
      subtitle: 'Trang bị khung avatar, nền chat, skin Mino và quà tặng',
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
      if (target.closest('[data-shop-topup]')) {
        this.props.onGoTopUp();
        return;
      }
      const catBtn = target.closest<HTMLElement>('[data-shop-cat]');
      if (catBtn?.dataset.shopCat) {
        this.filterCat = catBtn.dataset.shopCat as 'all' | ShopCategory;
        this.render(container, this.props);
        return;
      }
      const buyBtn = target.closest<HTMLElement>('[data-shop-buy]');
      if (buyBtn?.dataset.shopBuy) {
        const item = this.props.shopItems.find((i) => i.id === buyBtn.dataset.shopBuy);
        if (!item) return;
        const res = await this.props.onBuyItem(item);
        this.feedback = res.ok
          ? { ok: true, text: `Đã mua "${item.name}" thành công!` }
          : { ok: false, text: res.error ?? 'Không đủ số dư.' };
        this.render(container, this.props);
        return;
      }
      const equipBtn = target.closest<HTMLElement>('[data-shop-equip]');
      if (equipBtn?.dataset.shopEquip) {
        const item = this.props.shopItems.find((i) => i.id === equipBtn.dataset.shopEquip);
        if (item) this.props.onEquipItem(item);
      }
    });
  }
}
