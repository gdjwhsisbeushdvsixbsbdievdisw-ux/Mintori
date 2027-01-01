import { escapeHtml } from '../app/dom';
import { iconSvg } from '../app/icons';
import { hasAdminAccess } from '../services/dataRepository';
import { renderModalShellHtml } from './ModalShell';
import type { AppSettings, MascotPose, ParticleDensity, SeasonSetting, UserRole } from '../types/mintori';

export interface SettingsDrawerProps {
  open: boolean;
  onClose: () => void;
  settings: AppSettings;
  currentRole: UserRole;
  isAuthenticated: boolean;
  userEmail?: string;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onOpenAuth: () => void;
  onOpenAdmin: () => void;
  onLogout: () => void;
}

export class SettingsDrawerController {
  private props!: SettingsDrawerProps;
  private bound = false;

  render(container: HTMLElement, props: SettingsDrawerProps): void {
    this.props = props;
    if (!props.open) {
      container.innerHTML = '';
      return;
    }

    if (!this.bound) {
      this.bindEvents(container);
      this.bound = true;
    }

    const s = props.settings;
    const bodyHtml = `
      <div class="stack-4">
        <div class="subtle-box stack-2">
          <div class="row-between">
            <span class="field-label-sm" style="margin:0;">Tài khoản</span>
            <span class="tag-chip">${escapeHtml(props.currentRole)}</span>
          </div>
          <p style="font-size:0.82rem;color:var(--color-text-secondary);">
            ${props.isAuthenticated ? escapeHtml(props.userEmail || 'Đã đăng nhập') : 'Chưa đăng nhập'}
          </p>
          ${
            props.isAuthenticated
              ? `<div class="row-wrap">
                  ${
                    hasAdminAccess(props.currentRole)
                      ? `<button type="button" class="btn btn-primary btn-sm" data-set-action="admin">${iconSvg('shield', 14)} Quản lý admin</button>`
                      : ''
                  }
                  <button type="button" class="btn btn-danger-outline btn-sm" data-set-action="logout">${iconSvg('logOut', 14)} Đăng xuất</button>
                </div>`
              : `<button type="button" class="btn btn-primary btn-sm" data-set-action="auth">${iconSvg('logIn', 14)} Đăng nhập / Đăng ký</button>`
          }
        </div>

        <div class="stack-2">
          <label class="field-label-sm">Giao diện</label>
          <div class="segmented segmented-2">
            <button type="button" class="seg-btn ${s.theme === 'light' ? 'is-active' : ''}" data-set-theme="light">
              ${iconSvg('sun', 15)} Sáng
            </button>
            <button type="button" class="seg-btn ${s.theme === 'dark' ? 'is-active' : ''}" data-set-theme="dark">
              ${iconSvg('moon', 15)} Tối
            </button>
          </div>
        </div>

        <div class="stack-2">
          <label class="field-label-sm" for="set-season">Hiệu ứng mùa</label>
          <select id="set-season" class="select-field">
            <option value="auto" ${s.season === 'auto' ? 'selected' : ''}>Tự động theo tháng</option>
            <option value="spring" ${s.season === 'spring' ? 'selected' : ''}>Mùa Xuân (Hoa đào)</option>
            <option value="summer" ${s.season === 'summer' ? 'selected' : ''}>Mùa Hạ (Nắng sớm)</option>
            <option value="autumn" ${s.season === 'autumn' ? 'selected' : ''}>Mùa Thu (Lá vàng)</option>
            <option value="winter" ${s.season === 'winter' ? 'selected' : ''}>Mùa Đông (Tuyết nhẹ)</option>
          </select>
        </div>

        <label class="switch-row" style="cursor:pointer;">
          <span style="font-size:0.84rem;font-weight:600;">Bật hiệu ứng rơi theo mùa</span>
          <input id="set-effects-on" type="checkbox" ${s.seasonEffectsEnabled ? 'checked' : ''} style="width:18px;height:18px;accent-color:var(--color-primary);" />
        </label>

        <div class="stack-2">
          <label class="field-label-sm" for="set-density">Mật độ hạt hiệu ứng</label>
          <select id="set-density" class="select-field">
            <option value="low" ${s.particleDensity === 'low' ? 'selected' : ''}>Nhẹ nhàng</option>
            <option value="medium" ${s.particleDensity === 'medium' ? 'selected' : ''}>Vừa phải</option>
            <option value="high" ${s.particleDensity === 'high' ? 'selected' : ''}>Dày đặc</option>
          </select>
        </div>

        <label class="switch-row" style="cursor:pointer;">
          <span style="font-size:0.84rem;font-weight:600;">Hiển thị linh vật Mino</span>
          <input id="set-mascot-on" type="checkbox" ${s.mascotEnabled ? 'checked' : ''} style="width:18px;height:18px;accent-color:var(--color-primary);" />
        </label>

        <div class="stack-2">
          <label class="field-label-sm" for="set-mascot-pose">Tư thế linh vật Mino</label>
          <select id="set-mascot-pose" class="select-field">
            <option value="perching" ${s.mascotPose === 'perching' ? 'selected' : ''}>Đang đậu nhẹ</option>
            <option value="flying" ${s.mascotPose === 'flying' ? 'selected' : ''}>Đang bay lượn</option>
            <option value="standing" ${s.mascotPose === 'standing' ? 'selected' : ''}>Đứng yên</option>
            <option value="sleeping" ${s.mascotPose === 'sleeping' ? 'selected' : ''}>Đang ngủ</option>
          </select>
        </div>
      </div>
    `;

    container.innerHTML = renderModalShellHtml({
      title: 'Cài đặt',
      subtitle: 'Tùy chỉnh giao diện, hiệu ứng mùa và linh vật Mino',
      bodyHtml,
      drawer: true,
    });
  }

  private bindEvents(container: HTMLElement): void {
    container.addEventListener('click', (e) => {
      const target = e.target as HTMLElement;
      if (target.closest('[data-modal-close]') || target.dataset.modalBackdrop === '1') {
        this.props.onClose();
        return;
      }
      const themeBtn = target.closest<HTMLElement>('[data-set-theme]');
      if (themeBtn?.dataset.setTheme) {
        this.props.onUpdateSettings({ theme: themeBtn.dataset.setTheme as 'light' | 'dark' });
        return;
      }
      const actionBtn = target.closest<HTMLElement>('[data-set-action]');
      if (actionBtn?.dataset.setAction === 'auth') {
        this.props.onClose();
        this.props.onOpenAuth();
      } else if (actionBtn?.dataset.setAction === 'admin') {
        this.props.onClose();
        this.props.onOpenAdmin();
      } else if (actionBtn?.dataset.setAction === 'logout') {
        this.props.onLogout();
      }
    });

    container.addEventListener('change', (e) => {
      const el = e.target as HTMLInputElement | HTMLSelectElement;
      if (el.id === 'set-season') {
        this.props.onUpdateSettings({ season: el.value as SeasonSetting });
      } else if (el.id === 'set-effects-on') {
        this.props.onUpdateSettings({ seasonEffectsEnabled: (el as HTMLInputElement).checked });
      } else if (el.id === 'set-density') {
        this.props.onUpdateSettings({ particleDensity: el.value as ParticleDensity });
      } else if (el.id === 'set-mascot-on') {
        this.props.onUpdateSettings({ mascotEnabled: (el as HTMLInputElement).checked });
      } else if (el.id === 'set-mascot-pose') {
        this.props.onUpdateSettings({ mascotPose: el.value as MascotPose });
      }
    });
  }
}
