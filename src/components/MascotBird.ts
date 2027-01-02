import { APP_CONFIG } from '../config/appConfig';
import { escapeHtml } from '../app/dom';
import type { MascotPose } from '../types/mintori';

interface SkinPalette {
  body: string;
  wing: string;
  crown: boolean;
}

export interface MascotBirdOptions {
  enabled: boolean;
  preferredPose: MascotPose;
  skinId: string;
}

const MASCOT_TIPS: readonly string[] = [
  `Chào bạn! Mình là ${APP_CONFIG.mascotName} đây!`,
  'Hôm nay bạn đã điểm danh nhận Vàng chưa?',
  'Hãy thử tạo một nhân vật HTML sandbox mới nhé!',
  'Uống một ngụm nước nhỏ rồi trò chuyện tiếp nha.',
];

function getSkinPalette(skinId: string): SkinPalette {
  if (skinId === 'skin_sky_blue') {
    return { body: '#e0f2fe', wing: '#38bdf8', crown: false };
  }
  if (skinId === 'skin_golden') {
    return { body: '#fef3c7', wing: '#f59e0b', crown: true };
  }
  return { body: '#ffffff', wing: '#99f6e4', crown: false };
}

export class MascotBirdComponent {
  private tipIndex = 0;
  private bubbleVisible = false;
  private lastDrawKey = '';
  private lastOptions: MascotBirdOptions | null = null;
  private container: HTMLElement | null = null;
  private bound = false;

  update(container: HTMLElement, opts: MascotBirdOptions): void {
    this.container = container;
    this.lastOptions = opts;

    if (!opts.enabled) {
      if (this.lastDrawKey !== 'off') {
        container.innerHTML = '';
        this.lastDrawKey = 'off';
      }
      return;
    }

    if (!this.bound) {
      container.addEventListener('click', (e: MouseEvent) => {
        const target = e.target as HTMLElement | null;
        if (target?.closest('[data-mascot-btn]')) {
          this.bubbleVisible = !this.bubbleVisible;
          if (this.bubbleVisible) {
            this.tipIndex = (this.tipIndex + 1) % MASCOT_TIPS.length;
          }
          if (this.container && this.lastOptions) {
            this.draw(this.container, this.lastOptions);
          }
        }
      });
      this.bound = true;
    }

    const nextKey = `${opts.preferredPose}_${opts.skinId}_${this.bubbleVisible ? this.tipIndex : 'closed'}`;
    if (this.lastDrawKey === nextKey) return;
    this.draw(container, opts);
  }

  private draw(container: HTMLElement, opts: MascotBirdOptions): void {
    this.lastDrawKey = `${opts.preferredPose}_${opts.skinId}_${this.bubbleVisible ? this.tipIndex : 'closed'}`;
    const palette = getSkinPalette(opts.skinId);
    const poseClass =
      opts.preferredPose === 'flying'
        ? 'pose-flying'
        : opts.preferredPose === 'perching'
          ? 'pose-perching'
          : '';
    const sleeping = opts.preferredPose === 'sleeping';

    container.innerHTML = `
      <div class="mascot-widget">
        ${this.bubbleVisible ? `<div class="mascot-bubble">${escapeHtml(MASCOT_TIPS[this.tipIndex])}</div>` : ''}
        <button
          type="button"
          class="mascot-btn ${poseClass}"
          data-mascot-btn="1"
          aria-label="Linh vật ${escapeHtml(APP_CONFIG.mascotName)}"
          title="Chạm vào ${escapeHtml(APP_CONFIG.mascotName)}"
        >
          <svg width="42" height="42" viewBox="0 0 64 64" aria-hidden="true">
            ${palette.crown ? '<polygon points="22,18 26,9 32,15 38,9 42,18" fill="#fbbf24" stroke="#d97706" stroke-width="2" stroke-linejoin="round"/>' : ''}
            <ellipse cx="32" cy="37" rx="18" ry="17" fill="${palette.body}" stroke="#0284c7" stroke-width="2.5"/>
            <path d="M16 37c0-7 8-12 13-8-4 8-3 14 2 18-8 0-15-4-15-10z" fill="${palette.wing}" stroke="#0d9488" stroke-width="2"/>
            ${sleeping ? '<path d="M36 31c2 2 5 2 7 0" stroke="#0f293d" stroke-width="2.5" stroke-linecap="round" fill="none"/>' : '<circle cx="39" cy="30" r="3" fill="#0f293d"/><circle cx="40" cy="29" r="1" fill="#ffffff"/>'}
            <polygon points="48,31 58,34 48,38" fill="#fb923c" stroke="#ea580c" stroke-width="1.5" stroke-linejoin="round"/>
            <circle cx="34" cy="36" r="3" fill="#fda4af" opacity="0.6"/>
          </svg>
        </button>
      </div>
    `;
  }
}
