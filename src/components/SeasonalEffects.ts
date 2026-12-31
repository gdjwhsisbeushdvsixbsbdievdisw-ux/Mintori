import { APP_CONFIG } from '../config/appConfig';
import type { ParticleDensity, SeasonId, SeasonSetting } from '../types/mintori';

export interface SeasonalEffectsOptions {
  enabled: boolean;
  seasonSetting: SeasonSetting;
  density: ParticleDensity;
  effectItemId: string | null;
}

function resolveSeason(setting: SeasonSetting): SeasonId {
  if (setting !== 'auto') return setting;
  const month = new Date().getMonth() + 1;
  for (const [season, months] of Object.entries(APP_CONFIG.seasonMonthMap)) {
    if (months.includes(month)) return season as SeasonId;
  }
  return 'spring';
}

const SEASON_GLYPHS: Record<SeasonId, string[]> = {
  spring: ['🌸', '✿', '❀'],
  summer: ['✦', '•', '☀'],
  autumn: ['🍂', '🍁', '•'],
  winter: ['❄', '❅', '•'],
};

const SEASON_COLORS: Record<SeasonId, string> = {
  spring: '#f472b6',
  summer: '#0ea5e9',
  autumn: '#ea580c',
  winter: '#7dd3fc',
};

export class SeasonalEffectsController {
  private lastKey = '';

  update(container: HTMLElement, opts: SeasonalEffectsOptions): void {
    if (!opts.enabled) {
      if (this.lastKey !== 'off') {
        container.innerHTML = '';
        this.lastKey = 'off';
      }
      return;
    }

    const season = resolveSeason(opts.seasonSetting);
    const key = `${season}_${opts.density}_${opts.effectItemId ?? ''}`;
    if (this.lastKey === key) return;
    this.lastKey = key;

    const count = opts.density === 'high' ? 18 : opts.density === 'medium' ? 11 : 6;
    const baseGlyphs =
      opts.effectItemId === 'effect_sparkle'
        ? ['✦', '✧', '★']
        : opts.effectItemId === 'effect_sakura_breeze'
          ? ['🌸', '❀', '✿']
          : SEASON_GLYPHS[season];
    const color =
      opts.effectItemId === 'effect_sparkle'
        ? '#f59e0b'
        : opts.effectItemId === 'effect_sakura_breeze'
          ? '#f472b6'
          : SEASON_COLORS[season];

    const particles = Array.from({ length: count }, (_, idx) => {
      const left = ((idx * 17 + 7) % 96) + 2;
      const delay = -((idx * 1.9) % 12);
      const duration = 9 + ((idx * 3.1) % 9);
      const size = 11 + (idx % 4) * 3;
      const glyph = baseGlyphs[idx % baseGlyphs.length];
      return `<span class="season-particle" style="left:${left}%;font-size:${size}px;color:${color};animation-duration:${duration.toFixed(1)}s;animation-delay:${delay.toFixed(1)}s;">${glyph}</span>`;
    }).join('');

    container.innerHTML = `<div class="seasonal-layer" aria-hidden="true">${particles}</div>`;
  }
}
