import { escapeAttr, escapeHtml } from '../app/dom';
import { renderModalShellHtml } from './ModalShell';

export type AuthModalMode = 'login' | 'register' | 'forgot' | 'reset';

export interface AuthModalProps {
  open: boolean;
  initialMode: AuthModalMode;
  supabaseConfigured: boolean;
  onClose: () => void;
  onLogin: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  onRegister: (
    name: string,
    email: string,
    password: string
  ) => Promise<{ ok: boolean; message?: string; error?: string }>;
  onForgotPassword: (email: string) => Promise<{ ok: boolean; message?: string; error?: string }>;
  onUpdatePassword: (newPassword: string) => Promise<{ ok: boolean; message?: string; error?: string }>;
}

export class AuthModalController {
  private props!: AuthModalProps;
  private mode: AuthModalMode = 'login';
  private wasOpen = false;
  private name = '';
  private email = '';
  private password = '';
  private message: { ok: boolean; text: string } | null = null;
  private submitting = false;
  private bound = false;

  render(container: HTMLElement, props: AuthModalProps): void {
    this.props = props;
    if (!props.open) {
      this.wasOpen = false;
      container.innerHTML = '';
      return;
    }

    if (!this.wasOpen) {
      this.wasOpen = true;
      this.mode = props.initialMode;
      this.message = null;
    }

    if (!this.bound) {
      this.bindEvents(container);
      this.bound = true;
    }

    this.draw(container);
  }

  private draw(container: HTMLElement): void {
    const title =
      this.mode === 'login'
        ? 'Đăng nhập Mintori'
        : this.mode === 'register'
          ? 'Tạo tài khoản mới'
          : this.mode === 'forgot'
            ? 'Quên mật khẩu'
            : 'Đặt mật khẩu mới';

    const bodyHtml = `
      <form class="stack-4" data-auth-form="1">
        ${
          this.mode === 'login' || this.mode === 'register'
            ? `<div class="segmented segmented-2">
                <button type="button" class="seg-btn ${this.mode === 'login' ? 'is-active' : ''}" data-auth-mode="login">Đăng nhập</button>
                <button type="button" class="seg-btn ${this.mode === 'register' ? 'is-active' : ''}" data-auth-mode="register">Đăng ký</button>
              </div>`
            : ''
        }

        ${
          !this.props.supabaseConfigured
            ? `<div class="alert alert-warn" style="font-weight:500;">
                Máy chủ đang chạy ở chế độ thử nghiệm cục bộ (chưa kết nối Supabase Auth).
              </div>`
            : ''
        }

        ${
          this.mode === 'register'
            ? `<div>
                <label class="field-label-sm" for="auth-name">Tên hiển thị</label>
                <input id="auth-name" class="input-field" value="${escapeAttr(this.name)}" placeholder="VD: Minh Anh" required />
              </div>`
            : ''
        }

        ${
          this.mode !== 'reset'
            ? `<div>
                <label class="field-label-sm" for="auth-email">Email</label>
                <input id="auth-email" type="email" class="input-field" value="${escapeAttr(this.email)}" placeholder="ban@email.com" required />
              </div>`
            : ''
        }

        ${
          this.mode !== 'forgot'
            ? `<div>
                <label class="field-label-sm" for="auth-password">${this.mode === 'reset' ? 'Mật khẩu mới' : 'Mật khẩu'}</label>
                <input id="auth-password" type="password" class="input-field" value="${escapeAttr(this.password)}" placeholder="Tối thiểu 6 ký tự" required />
              </div>`
            : ''
        }

        ${
          this.message
            ? `<div class="alert ${this.message.ok ? 'alert-success' : 'alert-error'}">${escapeHtml(this.message.text)}</div>`
            : ''
        }

        <button type="submit" class="btn btn-primary btn-full" ${this.submitting ? 'disabled' : ''}>
          ${
            this.submitting
              ? 'Đang xử lý...'
              : this.mode === 'login'
                ? 'Đăng nhập'
                : this.mode === 'register'
                  ? 'Đăng ký tài khoản'
                  : this.mode === 'forgot'
                    ? 'Gửi liên kết đặt lại'
                    : 'Cập nhật mật khẩu'
          }
        </button>

        <div class="row-between" style="font-size:0.8rem;">
          ${
            this.mode === 'login'
              ? `<button type="button" class="btn btn-ghost btn-sm" data-auth-mode="forgot">Quên mật khẩu?</button>`
              : `<button type="button" class="btn btn-ghost btn-sm" data-auth-mode="login">Quay lại đăng nhập</button>`
          }
        </div>
      </form>
    `;

    container.innerHTML = renderModalShellHtml({
      title,
      subtitle: 'Lưu nhân vật, số dư token và lịch sử trò chuyện',
      bodyHtml,
    });
  }

  private bindEvents(container: HTMLElement): void {
    container.addEventListener('click', (e) => {
      const target = e.target as HTMLElement;
      if (target.closest('[data-modal-close]') || target.dataset.modalBackdrop === '1') {
        this.props.onClose();
        return;
      }
      const modeBtn = target.closest<HTMLElement>('[data-auth-mode]');
      if (modeBtn?.dataset.authMode) {
        this.mode = modeBtn.dataset.authMode as AuthModalMode;
        this.message = null;
        this.draw(container);
      }
    });

    container.addEventListener('input', (e) => {
      const el = e.target as HTMLInputElement;
      if (el.id === 'auth-name') this.name = el.value;
      else if (el.id === 'auth-email') this.email = el.value;
      else if (el.id === 'auth-password') this.password = el.value;
    });

    container.addEventListener('submit', async (e) => {
      const form = (e.target as HTMLElement).closest('form[data-auth-form]');
      if (!form) return;
      e.preventDefault();
      if (this.submitting) return;

      this.submitting = true;
      this.message = null;
      this.draw(container);

      if (this.mode === 'login') {
        const res = await this.props.onLogin(this.email.trim(), this.password);
        this.submitting = false;
        if (res.ok) {
          this.password = '';
          this.props.onClose();
          return;
        }
        this.message = { ok: false, text: res.error ?? 'Đăng nhập thất bại.' };
      } else if (this.mode === 'register') {
        const res = await this.props.onRegister(this.name.trim(), this.email.trim(), this.password);
        this.submitting = false;
        if (res.ok) {
          this.password = '';
          if (res.message) {
            this.message = { ok: true, text: res.message };
          } else {
            this.props.onClose();
            return;
          }
        } else {
          this.message = { ok: false, text: res.error ?? 'Đăng ký thất bại.' };
        }
      } else if (this.mode === 'forgot') {
        const res = await this.props.onForgotPassword(this.email.trim());
        this.submitting = false;
        this.message = res.ok
          ? { ok: true, text: res.message ?? 'Đã gửi email hướng dẫn đặt lại mật khẩu.' }
          : { ok: false, text: res.error ?? 'Không thể gửi email.' };
      } else {
        const res = await this.props.onUpdatePassword(this.password);
        this.submitting = false;
        if (res.ok) {
          this.password = '';
          this.message = { ok: true, text: res.message ?? 'Đã cập nhật mật khẩu thành công!' };
        } else {
          this.message = { ok: false, text: res.error ?? 'Không thể cập nhật mật khẩu.' };
        }
      }

      this.draw(container);
    });
  }
}
