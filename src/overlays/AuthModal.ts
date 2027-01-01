import { escapeAttr, escapeHtml } from '../app/dom';
import { iconSvg } from '../app/icons';
import { renderModalShellHtml } from './ModalShell';

export type AuthModalMode = 'login' | 'register' | 'otp' | 'forgot' | 'reset';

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
  onSendOtp: (
    email: string,
    name?: string
  ) => Promise<{ ok: boolean; message?: string; retryAfterSeconds?: number; error?: string }>;
  onVerifyOtp: (
    email: string,
    token: string,
    name?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onForgotPassword: (email: string) => Promise<{ ok: boolean; message?: string; error?: string }>;
  onUpdatePassword: (newPassword: string) => Promise<{ ok: boolean; message?: string; error?: string }>;
  onGoogleSignIn: () => Promise<{ ok: boolean; error?: string }>;
  onOAuthSuccess: () => Promise<void>;
}

const GOOGLE_ICON_SVG = `<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
</svg>`;

const FACEBOOK_ICON_SVG = `<svg width="18" height="18" viewBox="0 0 24 24" fill="#ffffff" aria-hidden="true">
  <path d="M24 12.073C24 5.405 18.627 0 12 0S0 5.405 0 12.073C0 18.1 4.388 23.094 10.125 24v-8.437H7.078v-3.49h3.047V9.41c0-3.025 1.792-4.697 4.533-4.697 1.312 0 2.686.236 2.686.236v2.971H15.83c-1.491 0-1.956.93-1.956 1.886v2.267h3.328l-.532 3.49h-2.796V24C19.612 23.094 24 18.1 24 12.073z"/>
</svg>`;

export class AuthModalController {
  private props!: AuthModalProps;
  private container: HTMLElement | null = null;
  private mode: AuthModalMode = 'login';
  private wasOpen = false;
  private name = '';
  private email = '';
  private password = '';
  private confirmPassword = '';
  private showPassword = false;
  private otpStep: 'request' | 'verify' = 'request';
  private otpCode = '';
  private otpCooldown = 0;
  private cooldownTimer: number | null = null;
  private message: { ok: boolean; text: string } | null = null;
  private submitting = false;
  private oauthLoading: 'google' | 'facebook' | null = null;
  private oauthPopup: Window | null = null;
  private oauthPollTimer: number | null = null;
  private oauthMessageHandler: ((event: MessageEvent) => void) | null = null;
  private bound = false;

  render(container: HTMLElement, props: AuthModalProps): void {
    this.props = props;
    this.container = container;

    if (!props.open) {
      if (this.wasOpen) {
        this.wasOpen = false;
        this.cleanupAsync();
      }
      container.innerHTML = '';
      return;
    }

    if (!this.wasOpen) {
      this.wasOpen = true;
      this.mode = props.initialMode;
      this.message = null;
      this.showPassword = false;
      this.otpStep = 'request';
      this.otpCode = '';
      this.confirmPassword = '';
    }

    if (!this.bound) {
      this.bindEvents(container);
      this.bound = true;
    }

    this.draw(container);
  }

  private cleanupAsync(): void {
    this.oauthLoading = null;
    if (this.oauthPollTimer !== null) {
      window.clearInterval(this.oauthPollTimer);
      this.oauthPollTimer = null;
    }
    if (this.oauthMessageHandler) {
      window.removeEventListener('message', this.oauthMessageHandler);
      this.oauthMessageHandler = null;
    }
    if (this.cooldownTimer !== null) {
      window.clearInterval(this.cooldownTimer);
      this.cooldownTimer = null;
    }
    this.oauthPopup = null;
  }

  private startCooldown(seconds: number): void {
    if (this.cooldownTimer !== null) {
      window.clearInterval(this.cooldownTimer);
      this.cooldownTimer = null;
    }
    this.otpCooldown = Math.max(0, Math.floor(seconds));
    if (this.otpCooldown <= 0) return;

    this.cooldownTimer = window.setInterval(() => {
      this.otpCooldown = Math.max(0, this.otpCooldown - 1);
      if (this.otpCooldown <= 0 && this.cooldownTimer !== null) {
        window.clearInterval(this.cooldownTimer);
        this.cooldownTimer = null;
      }
      if (this.container && this.wasOpen && this.mode === 'otp' && this.otpStep === 'verify') {
        const resendBtn = this.container.querySelector<HTMLButtonElement>('[data-otp-resend]');
        if (resendBtn) {
          resendBtn.disabled = this.otpCooldown > 0 || this.submitting;
          resendBtn.textContent =
            this.otpCooldown > 0 ? `Gửi lại mã (${this.otpCooldown}s)` : 'Gửi lại mã OTP';
        }
      }
    }, 1000);
  }

  private startOAuth(provider: 'google' | 'facebook'): void {
    if (!this.container || this.oauthLoading || this.submitting) return;
    const container = this.container;
    this.oauthLoading = provider;
    this.message = null;
    this.draw(container);

    if (provider === 'google') {
      void (async () => {
        try {
          const res = await this.props.onGoogleSignIn();
          this.oauthLoading = null;
          if (res.ok) {
            this.props.onClose();
            return;
          }
          this.message = {
            ok: false,
            text: res.error || 'Không thể đăng nhập bằng Google lúc này.',
          };
        } catch {
          this.oauthLoading = null;
          this.message = {
            ok: false,
            text: 'Không thể đăng nhập bằng Google lúc này.',
          };
        }
        if (this.container && this.wasOpen) {
          this.draw(this.container);
        }
      })();
      return;
    }

    void (async () => {
      try {
        const res = await fetch(`/api/auth/oauth/${provider}/url`, {
          credentials: 'include',
        });
        const data = (await res.json().catch(() => null)) as {
          url?: string;
          error?: string;
        } | null;

        if (!res.ok || !data?.url) {
          this.oauthLoading = null;
          this.message = {
            ok: false,
            text: data?.error || 'Không thể khởi tạo đăng nhập Facebook.',
          };
          this.draw(container);
          return;
        }

        const popup = window.open(
          data.url,
          'mintori_oauth_popup',
          'width=520,height=680,menubar=no,toolbar=no,status=no'
        );

        if (!popup) {
          this.oauthLoading = null;
          this.message = {
            ok: false,
            text: 'Trình duyệt đã chặn cửa sổ bật lên (pop-up). Vui lòng cho phép pop-up và thử lại.',
          };
          this.draw(container);
          return;
        }

        this.oauthPopup = popup;

        if (this.oauthMessageHandler) {
          window.removeEventListener('message', this.oauthMessageHandler);
        }

        this.oauthMessageHandler = (event: MessageEvent) => {
          if (event.origin !== window.location.origin || event.source !== this.oauthPopup) {
            return;
          }
          const payload = event.data as { type?: string; error?: string } | null;
          if (!payload || typeof payload !== 'object') return;

          if (payload.type === 'OAUTH_AUTH_SUCCESS') {
            this.cleanupAsync();
            void this.props.onOAuthSuccess().then(() => {
              this.props.onClose();
            });
          } else if (payload.type === 'OAUTH_AUTH_ERROR') {
            this.cleanupAsync();
            this.message = {
              ok: false,
              text: payload.error || 'Đăng nhập mạng xã hội không thành công.',
            };
            if (this.container && this.wasOpen) {
              this.draw(this.container);
            }
          }
        };

        window.addEventListener('message', this.oauthMessageHandler);

        if (this.oauthPollTimer !== null) {
          window.clearInterval(this.oauthPollTimer);
        }
        this.oauthPollTimer = window.setInterval(() => {
          if (!this.oauthPopup || this.oauthPopup.closed) {
            if (this.oauthPollTimer !== null) {
              window.clearInterval(this.oauthPollTimer);
              this.oauthPollTimer = null;
            }
            if (this.oauthMessageHandler) {
              window.removeEventListener('message', this.oauthMessageHandler);
              this.oauthMessageHandler = null;
            }
            this.oauthPopup = null;
            if (this.oauthLoading) {
              this.oauthLoading = null;
              if (this.container && this.wasOpen) {
                this.draw(this.container);
              }
            }
          }
        }, 500);
      } catch {
        this.cleanupAsync();
        this.message = {
          ok: false,
          text: 'Không thể kết nối máy chủ để xác thực mạng xã hội.',
        };
        if (this.container && this.wasOpen) {
          this.draw(this.container);
        }
      }
    })();
  }

  private renderPasswordInput(id: string, label: string, value: string, placeholder: string): string {
    return `<div>
      <label class="field-label-sm" for="${escapeAttr(id)}">${escapeHtml(label)}</label>
      <div class="pw-field-wrap">
        <input
          id="${escapeAttr(id)}"
          type="${this.showPassword ? 'text' : 'password'}"
          class="input-field"
          value="${escapeAttr(value)}"
          placeholder="${escapeAttr(placeholder)}"
          autocomplete="${id === 'auth-password' && this.mode === 'login' ? 'current-password' : 'new-password'}"
          required
        />
        <button
          type="button"
          class="pw-toggle-btn"
          data-toggle-pw="1"
          aria-label="${this.showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}"
        >${iconSvg(this.showPassword ? 'eyeOff' : 'eye', 16)}</button>
      </div>
    </div>`;
  }

  private renderOAuthSection(): string {
    const busy = this.submitting || this.oauthLoading !== null;
    return `
      <div class="oauth-divider"><span>hoặc tiếp tục với</span></div>
      <div class="oauth-grid">
        <button type="button" class="oauth-btn" data-oauth-provider="google" ${busy ? 'disabled' : ''}>
          ${GOOGLE_ICON_SVG}
          <span>${this.oauthLoading === 'google' ? 'Đang mở...' : 'Google'}</span>
        </button>
        <button type="button" class="oauth-btn oauth-btn-facebook" data-oauth-provider="facebook" ${busy ? 'disabled' : ''}>
          ${FACEBOOK_ICON_SVG}
          <span>${this.oauthLoading === 'facebook' ? 'Đang mở...' : 'Facebook'}</span>
        </button>
      </div>
    `;
  }

  private draw(container: HTMLElement): void {
    const isMainTab = this.mode === 'login' || this.mode === 'register' || this.mode === 'otp';
    const title =
      this.mode === 'login'
        ? 'Đăng nhập Mintori'
        : this.mode === 'register'
          ? 'Tạo tài khoản mới'
          : this.mode === 'otp'
            ? 'Xác thực mã OTP'
            : this.mode === 'forgot'
              ? 'Quên mật khẩu'
              : 'Đặt mật khẩu mới';

    const subtitle =
      this.mode === 'otp'
        ? 'Đăng nhập hoặc tạo tài khoản nhanh bằng mã 6 số qua email'
        : 'Lưu nhân vật, số dư token và lịch sử trò chuyện';

    const tabsHtml = isMainTab
      ? `<div class="segmented segmented-3">
          <button type="button" class="seg-btn ${this.mode === 'login' ? 'is-active' : ''}" data-auth-mode="login">Đăng nhập</button>
          <button type="button" class="seg-btn ${this.mode === 'register' ? 'is-active' : ''}" data-auth-mode="register">Đăng ký</button>
          <button type="button" class="seg-btn ${this.mode === 'otp' ? 'is-active' : ''}" data-auth-mode="otp">Mã OTP</button>
        </div>`
      : '';

    const envNoticeHtml = !this.props.supabaseConfigured
      ? `<div class="alert alert-warn" style="font-weight:500;">
          Máy chủ chưa kết nối Supabase Auth — chức năng Email/OTP cần biến môi trường Supabase. Bạn vẫn có thể dùng đăng nhập Google/Facebook nếu đã cấu hình.
        </div>`
      : '';

    let fieldsHtml = '';
    if (this.mode === 'login') {
      fieldsHtml = `
        <div>
          <label class="field-label-sm" for="auth-email">Email</label>
          <input id="auth-email" type="email" class="input-field" value="${escapeAttr(this.email)}" placeholder="ban@email.com" autocomplete="email" required />
        </div>
        ${this.renderPasswordInput('auth-password', 'Mật khẩu', this.password, 'Nhập mật khẩu của bạn')}
      `;
    } else if (this.mode === 'register') {
      fieldsHtml = `
        <div>
          <label class="field-label-sm" for="auth-name">Tên hiển thị</label>
          <input id="auth-name" class="input-field" value="${escapeAttr(this.name)}" placeholder="VD: Bạch Nhiên" autocomplete="name" required />
        </div>
        <div>
          <label class="field-label-sm" for="auth-email">Email</label>
          <input id="auth-email" type="email" class="input-field" value="${escapeAttr(this.email)}" placeholder="ban@email.com" autocomplete="email" required />
        </div>
        ${this.renderPasswordInput('auth-password', 'Mật khẩu', this.password, 'Tối thiểu 6 ký tự')}
        ${this.renderPasswordInput('auth-confirm-password', 'Xác nhận mật khẩu', this.confirmPassword, 'Nhập lại mật khẩu')}
      `;
    } else if (this.mode === 'otp') {
      if (this.otpStep === 'request') {
        fieldsHtml = `
          <div>
            <label class="field-label-sm" for="auth-name">Tên hiển thị (nếu tạo tài khoản mới)</label>
            <input id="auth-name" class="input-field" value="${escapeAttr(this.name)}" placeholder="VD: Bạch Nhiên (tùy chọn)" autocomplete="name" />
          </div>
          <div>
            <label class="field-label-sm" for="auth-email">Email nhận mã OTP</label>
            <input id="auth-email" type="email" class="input-field" value="${escapeAttr(this.email)}" placeholder="ban@email.com" autocomplete="email" required />
          </div>
        `;
      } else {
        fieldsHtml = `
          <div class="otp-email-chip">
            <span>Mã đã gửi tới <strong>${escapeHtml(this.email)}</strong></span>
            <button type="button" class="btn btn-ghost btn-sm" data-otp-edit-email="1">Đổi email</button>
          </div>
          <div>
            <label class="field-label-sm" for="auth-otp-code">Nhập mã OTP (6 chữ số)</label>
            <input
              id="auth-otp-code"
              type="text"
              inputmode="numeric"
              pattern="[0-9]{6}"
              maxlength="6"
              autocomplete="one-time-code"
              class="input-field otp-code-input"
              value="${escapeAttr(this.otpCode)}"
              placeholder="000000"
              required
            />
            <p style="margin-top:6px;font-size:0.74rem;color:var(--color-text-muted);line-height:1.45;">
              Nếu email chỉ hiện nút <strong>Sign in</strong> (chưa hiện 6 số), bạn có thể bấm trực tiếp vào link đó để đăng nhập hoặc bật <code>{{ .Token }}</code> trong mẫu <strong>Magic Link</strong> trên Supabase.
            </p>
          </div>
        `;
      }
    } else if (this.mode === 'forgot') {
      fieldsHtml = `
        <div>
          <label class="field-label-sm" for="auth-email">Email tài khoản</label>
          <input id="auth-email" type="email" class="input-field" value="${escapeAttr(this.email)}" placeholder="ban@email.com" autocomplete="email" required />
        </div>
      `;
    } else {
      fieldsHtml = this.renderPasswordInput(
        'auth-password',
        'Mật khẩu mới',
        this.password,
        'Tối thiểu 6 ký tự'
      );
    }

    const submitLabel = this.submitting
      ? 'Đang xử lý...'
      : this.mode === 'login'
        ? 'Đăng nhập'
        : this.mode === 'register'
          ? 'Tạo tài khoản mới'
          : this.mode === 'otp'
            ? this.otpStep === 'request'
              ? 'Gửi mã OTP 6 số'
              : 'Xác minh & Đăng nhập'
            : this.mode === 'forgot'
              ? 'Gửi liên kết đặt lại'
              : 'Cập nhật mật khẩu';

    let footerHtml = '';
    if (this.mode === 'login') {
      footerHtml = `
        <button type="button" class="btn btn-ghost btn-sm" data-auth-mode="forgot">Quên mật khẩu?</button>
        <button type="button" class="btn btn-ghost btn-sm" data-auth-mode="otp">Đăng nhập bằng OTP</button>
      `;
    } else if (this.mode === 'otp' && this.otpStep === 'verify') {
      footerHtml = `
        <button type="button" class="btn btn-ghost btn-sm" data-otp-resend="1" ${this.otpCooldown > 0 || this.submitting ? 'disabled' : ''}>
          ${this.otpCooldown > 0 ? `Gửi lại mã (${this.otpCooldown}s)` : 'Gửi lại mã OTP'}
        </button>
        <button type="button" class="btn btn-ghost btn-sm" data-auth-mode="login">Dùng mật khẩu</button>
      `;
    } else if (this.mode === 'register') {
      footerHtml = `
        <span style="color:var(--color-text-muted);">Đã có tài khoản?</span>
        <button type="button" class="btn btn-ghost btn-sm" data-auth-mode="login">Đăng nhập ngay</button>
      `;
    } else {
      footerHtml = `<button type="button" class="btn btn-ghost btn-sm" data-auth-mode="login">Quay lại đăng nhập</button>`;
    }

    const bodyHtml = `
      <form class="stack-4" data-auth-form="1">
        ${tabsHtml}
        ${envNoticeHtml}
        ${fieldsHtml}

        ${
          this.message
            ? `<div class="alert ${this.message.ok ? 'alert-success' : 'alert-error'}">${escapeHtml(this.message.text)}</div>`
            : ''
        }

        <button type="submit" class="btn btn-primary btn-full" ${this.submitting || this.oauthLoading !== null ? 'disabled' : ''}>
          ${submitLabel}
        </button>

        ${isMainTab ? this.renderOAuthSection() : ''}

        <div class="auth-hint-row">
          ${footerHtml}
        </div>
      </form>
    `;

    container.innerHTML = renderModalShellHtml({
      title,
      subtitle,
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

      if (target.closest('[data-toggle-pw]')) {
        this.showPassword = !this.showPassword;
        this.draw(container);
        return;
      }

      const oauthBtn = target.closest<HTMLElement>('[data-oauth-provider]');
      if (oauthBtn?.dataset.oauthProvider === 'google' || oauthBtn?.dataset.oauthProvider === 'facebook') {
        this.startOAuth(oauthBtn.dataset.oauthProvider);
        return;
      }

      if (target.closest('[data-otp-edit-email]')) {
        this.otpStep = 'request';
        this.otpCode = '';
        this.message = null;
        this.draw(container);
        return;
      }

      if (target.closest('[data-otp-resend]')) {
        if (this.otpCooldown > 0 || this.submitting) return;
        this.submitting = true;
        this.message = null;
        this.draw(container);
        void this.props.onSendOtp(this.email.trim(), this.name.trim() || undefined).then((res) => {
          this.submitting = false;
          if (res.ok) {
            this.startCooldown(res.retryAfterSeconds ?? 60);
            this.message = {
              ok: true,
              text: res.message || 'Đã gửi lại mã OTP mới tới email của bạn.',
            };
          } else {
            if (res.retryAfterSeconds) this.startCooldown(res.retryAfterSeconds);
            this.message = { ok: false, text: res.error || 'Không thể gửi lại mã OTP.' };
          }
          this.draw(container);
        });
        return;
      }

      const modeBtn = target.closest<HTMLElement>('[data-auth-mode]');
      if (modeBtn?.dataset.authMode) {
        this.mode = modeBtn.dataset.authMode as AuthModalMode;
        this.message = null;
        if (this.mode === 'otp' && !this.email) {
          this.otpStep = 'request';
        }
        this.draw(container);
      }
    });

    container.addEventListener('input', (e) => {
      const el = e.target as HTMLInputElement;
      if (el.id === 'auth-name') this.name = el.value;
      else if (el.id === 'auth-email') this.email = el.value;
      else if (el.id === 'auth-password') this.password = el.value;
      else if (el.id === 'auth-confirm-password') this.confirmPassword = el.value;
      else if (el.id === 'auth-otp-code') {
        const cleaned = el.value.replace(/\D/g, '').slice(0, 6);
        if (cleaned !== el.value) el.value = cleaned;
        this.otpCode = cleaned;
      }
    });

    container.addEventListener('submit', async (e) => {
      const form = (e.target as HTMLElement).closest('form[data-auth-form]');
      if (!form) return;
      e.preventDefault();
      if (this.submitting || this.oauthLoading !== null) return;

      if (this.mode === 'register' && this.password !== this.confirmPassword) {
        this.message = { ok: false, text: 'Mật khẩu xác nhận không khớp.' };
        this.draw(container);
        return;
      }

      if (this.mode === 'otp' && this.otpStep === 'verify' && !/^\d{6}$/.test(this.otpCode)) {
        this.message = { ok: false, text: 'Vui lòng nhập đủ 6 chữ số của mã OTP.' };
        this.draw(container);
        return;
      }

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
          this.confirmPassword = '';
          if (res.message) {
            this.message = { ok: true, text: res.message };
          } else {
            this.props.onClose();
            return;
          }
        } else {
          this.message = { ok: false, text: res.error ?? 'Đăng ký thất bại.' };
        }
      } else if (this.mode === 'otp') {
        if (this.otpStep === 'request') {
          const res = await this.props.onSendOtp(this.email.trim(), this.name.trim() || undefined);
          this.submitting = false;
          if (res.ok) {
            this.otpStep = 'verify';
            this.otpCode = '';
            this.startCooldown(res.retryAfterSeconds ?? 60);
            this.message = {
              ok: true,
              text: res.message ?? 'Mã OTP 6 chữ số đã được gửi tới email của bạn.',
            };
          } else {
            if (res.retryAfterSeconds) this.startCooldown(res.retryAfterSeconds);
            this.message = { ok: false, text: res.error ?? 'Không thể gửi mã OTP.' };
          }
        } else {
          const res = await this.props.onVerifyOtp(
            this.email.trim(),
            this.otpCode.trim(),
            this.name.trim() || undefined
          );
          this.submitting = false;
          if (res.ok) {
            this.otpCode = '';
            this.otpStep = 'request';
            this.props.onClose();
            return;
          }
          this.message = { ok: false, text: res.error ?? 'Mã OTP không đúng hoặc đã hết hạn.' };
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
