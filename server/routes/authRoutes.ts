import { Router, type Response } from 'express';
import {
  ensureUserProfile,
  requireAuth,
  type AuthedRequest,
} from '../authMiddleware.ts';
import { getSupabaseClients, getSupabaseEnv } from '../supabase.ts';

import { isAllowedRequestOrigin } from '../oauthHelpers.ts';

export const authRouter = Router();

const OTP_COOLDOWN_MS = 60 * 1000;
const OTP_SEND_WINDOW_MS = 15 * 60 * 1000;
const OTP_MAX_SENDS_PER_EMAIL = 5;
const OTP_MAX_SENDS_PER_IP = 15;
const OTP_VERIFY_WINDOW_MS = 10 * 60 * 1000;
const OTP_MAX_VERIFY_FAILS = 5;
const MAX_RATE_KEYS = 2000;

interface RateEntry {
  timestamps: number[];
  cooldownUntil?: number;
}

const otpGlobal = globalThis as typeof globalThis & {
  __mintoriOtpEmailSends?: Map<string, RateEntry>;
  __mintoriOtpIpSends?: Map<string, RateEntry>;
  __mintoriOtpVerifyFails?: Map<string, RateEntry>;
};

const otpEmailSends = (otpGlobal.__mintoriOtpEmailSends ??= new Map());
const otpIpSends = (otpGlobal.__mintoriOtpIpSends ??= new Map());
const otpVerifyFails = (otpGlobal.__mintoriOtpVerifyFails ??= new Map());

function pruneAndGet(map: Map<string, RateEntry>, key: string, windowMs: number): RateEntry {
  const now = Date.now();
  if (map.size > MAX_RATE_KEYS) {
    for (const [k, v] of map.entries()) {
      const kept = v.timestamps.filter((t) => now - t < windowMs);
      if (kept.length === 0 && (!v.cooldownUntil || v.cooldownUntil <= now)) {
        map.delete(k);
      }
    }
    while (map.size >= MAX_RATE_KEYS) {
      const oldest = map.keys().next().value;
      if (!oldest) break;
      map.delete(oldest);
    }
  }
  const existing = map.get(key);
  if (!existing) {
    const fresh: RateEntry = { timestamps: [] };
    map.set(key, fresh);
    return fresh;
  }
  existing.timestamps = existing.timestamps.filter((t) => now - t < windowMs);
  return existing;
}

function isValidEmail(email: string): boolean {
  return email.length > 3 && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function formatAuthError(message: string | undefined, fallback: string): string {
  const raw = (message || '').trim();
  const lower = raw.toLowerCase();
  if (
    lower.includes('fetch failed') ||
    lower.includes('network') ||
    lower.includes('enotfound') ||
    lower.includes('econnrefused') ||
    lower.includes('502')
  ) {
    return 'Không thể kết nối tới máy chủ Supabase (dự án có thể đang tạm dừng hoặc sai SUPABASE_URL). Vui lòng kiểm tra trên Supabase Dashboard.';
  }
  if (lower.includes('token has expired') || lower.includes('otp_expired')) {
    return 'Mã OTP đã hết hạn. Vui lòng yêu cầu gửi lại mã mới.';
  }
  if (lower.includes('invalid') && lower.includes('token')) {
    return 'Mã OTP chưa chính xác. Vui lòng kiểm tra lại 6 chữ số trong email.';
  }
  if (lower.includes('rate limit') || lower.includes('over_email_send_rate_limit')) {
    return 'Bạn yêu cầu gửi mã quá nhanh. Vui lòng chờ một lát rồi thử lại.';
  }
  if (lower.includes('invalid login credentials')) {
    return 'Email hoặc mật khẩu chưa chính xác.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Tài khoản chưa xác nhận email. Vui lòng kiểm tra hộp thư hoặc đăng nhập bằng mã OTP.';
  }
  if (lower.includes('already registered')) {
    return 'Email này đã được đăng ký. Vui lòng đăng nhập hoặc dùng mã OTP.';
  }
  return raw || fallback;
}

authRouter.get('/public-config', (_req, res: Response) => {
  const env = getSupabaseEnv();
  res.json({
    supabaseConfigured: env.configured,
  });
});

authRouter.post('/register', async (req, res: Response) => {
  try {
    if (!getSupabaseEnv().configured) {
      res.status(503).json({
        error: 'Chưa cấu hình biến môi trường Supabase trên máy chủ.',
      });
      return;
    }

    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';

    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Email không hợp lệ.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Mật khẩu cần ít nhất 6 ký tự.' });
      return;
    }
    if (!name) {
      res.status(400).json({ error: 'Vui lòng nhập tên hiển thị.' });
      return;
    }

    const { anon } = getSupabaseClients();
    const { data, error } = await anon.auth.signUp({
      email,
      password,
      options: {
        data: { name },
        emailRedirectTo: process.env.APP_URL || undefined,
      },
    });

    if (error) {
      const msg = formatAuthError(error.message, 'Không thể đăng ký tài khoản.');
      const status = msg.includes('Không thể kết nối') ? 502 : 400;
      res.status(status).json({ error: msg });
      return;
    }

    if (!data.user) {
      res.status(400).json({ error: 'Không nhận được thông tin người dùng từ Supabase.' });
      return;
    }

    const profile = await ensureUserProfile(
      data.user.id,
      email,
      name,
      Boolean(data.user.email_confirmed_at),
      data.user.app_metadata?.role
    );

    if (!data.session) {
      res.json({
        requiresEmailConfirm: true,
        message: 'Đăng ký thành công! Vui lòng kiểm tra email để xác nhận trước khi đăng nhập.',
      });
      return;
    }

    res.json({
      requiresEmailConfirm: false,
      accessToken: data.session.access_token,
      refreshToken: data.session.refresh_token,
      expiresAt: data.session.expires_at,
      profile,
    });
  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({ error: 'Lỗi máy chủ khi đăng ký tài khoản.' });
  }
});

authRouter.post('/login', async (req, res: Response) => {
  try {
    if (!getSupabaseEnv().configured) {
      res.status(503).json({
        error: 'Chưa cấu hình biến môi trường Supabase trên máy chủ.',
      });
      return;
    }

    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!email || !password) {
      res.status(400).json({ error: 'Vui lòng nhập đầy đủ email và mật khẩu.' });
      return;
    }

    const { anon } = getSupabaseClients();
    const { data, error } = await anon.auth.signInWithPassword({ email, password });

    if (error || !data.session || !data.user) {
      const msg = formatAuthError(error?.message, 'Email hoặc mật khẩu chưa chính xác.');
      const status = msg.includes('Không thể kết nối') ? 502 : 401;
      res.status(status).json({ error: msg });
      return;
    }

    const profile = await ensureUserProfile(
      data.user.id,
      data.user.email || email,
      typeof data.user.user_metadata?.name === 'string'
        ? data.user.user_metadata.name
        : undefined,
      Boolean(data.user.email_confirmed_at),
      data.user.app_metadata?.role
    );

    res.json({
      accessToken: data.session.access_token,
      refreshToken: data.session.refresh_token,
      expiresAt: data.session.expires_at,
      profile,
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Lỗi máy chủ khi đăng nhập.' });
  }
});

authRouter.post('/otp/send', async (req, res: Response) => {
  try {
    if (!getSupabaseEnv().configured) {
      res.status(503).json({
        error: 'Chưa cấu hình biến môi trường Supabase trên máy chủ để gửi mã OTP qua email.',
      });
      return;
    }

    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 80) : '';

    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Vui lòng nhập địa chỉ email hợp lệ.' });
      return;
    }

    const now = Date.now();
    const emailEntry = pruneAndGet(otpEmailSends, email, OTP_SEND_WINDOW_MS);
    if (emailEntry.cooldownUntil && emailEntry.cooldownUntil > now) {
      const waitSec = Math.ceil((emailEntry.cooldownUntil - now) / 1000);
      res.status(429).json({
        error: `Vui lòng đợi ${waitSec} giây trước khi gửi lại mã OTP.`,
        retryAfterSeconds: waitSec,
      });
      return;
    }
    if (emailEntry.timestamps.length >= OTP_MAX_SENDS_PER_EMAIL) {
      res.status(429).json({
        error: 'Email này đã yêu cầu quá nhiều mã OTP. Vui lòng thử lại sau 15 phút.',
      });
      return;
    }

    const ipKey = (req.ip || 'unknown').trim();
    const ipEntry = pruneAndGet(otpIpSends, ipKey, OTP_SEND_WINDOW_MS);
    if (ipEntry.timestamps.length >= OTP_MAX_SENDS_PER_IP) {
      res.status(429).json({
        error: 'Bạn đang gửi quá nhiều yêu cầu OTP. Vui lòng thử lại sau ít phút.',
      });
      return;
    }

    let emailRedirectTo: string | undefined = process.env.APP_URL || undefined;
    if (typeof req.body?.redirectTo === 'string') {
      try {
        const parsed = new URL(req.body.redirectTo);
        if (isAllowedRequestOrigin(parsed.origin, req)) {
          emailRedirectTo = parsed.origin;
        }
      } catch {
        // Ignore invalid redirectTo
      }
    }

    const { anon } = getSupabaseClients();
    const { error } = await anon.auth.signInWithOtp({
      email,
      options: {
        shouldCreateUser: true,
        emailRedirectTo,
        data: name ? { name } : undefined,
      },
    });

    if (error) {
      const msg = formatAuthError(error.message, 'Không thể gửi mã OTP tới email này.');
      const status = msg.includes('Không thể kết nối') ? 502 : 400;
      res.status(status).json({ error: msg });
      return;
    }

    emailEntry.timestamps.push(now);
    emailEntry.cooldownUntil = now + OTP_COOLDOWN_MS;
    ipEntry.timestamps.push(now);

    res.json({
      ok: true,
      retryAfterSeconds: 60,
      message: 'Mã OTP 6 chữ số đã được gửi tới email của bạn. Vui lòng kiểm tra cả hộp thư rác (Spam).',
    });
  } catch (err) {
    console.error('OTP send error:', err);
    res.status(500).json({ error: 'Lỗi máy chủ khi gửi mã OTP.' });
  }
});

authRouter.post('/otp/verify', async (req, res: Response) => {
  try {
    if (!getSupabaseEnv().configured) {
      res.status(503).json({
        error: 'Chưa cấu hình biến môi trường Supabase trên máy chủ.',
      });
      return;
    }

    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const token = typeof req.body?.token === 'string' ? req.body.token.trim().replace(/\s+/g, '') : '';
    const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 80) : '';

    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Email không hợp lệ.' });
      return;
    }
    if (!/^\d{6}$/.test(token)) {
      res.status(400).json({ error: 'Mã OTP phải gồm đúng 6 chữ số.' });
      return;
    }

    const failEntry = pruneAndGet(otpVerifyFails, email, OTP_VERIFY_WINDOW_MS);
    if (failEntry.timestamps.length >= OTP_MAX_VERIFY_FAILS) {
      res.status(429).json({
        error: 'Bạn đã nhập sai mã OTP quá 5 lần. Vui lòng thử lại sau 10 phút.',
      });
      return;
    }

    const { anon } = getSupabaseClients();
    const { data, error } = await anon.auth.verifyOtp({
      email,
      token,
      type: 'email',
    });

    if (error || !data.session || !data.user) {
      const msg = formatAuthError(error?.message, 'Mã OTP không đúng hoặc đã hết hạn.');
      const status = msg.includes('Không thể kết nối') ? 502 : 400;
      if (status === 400) {
        failEntry.timestamps.push(Date.now());
      }
      res.status(status).json({ error: msg });
      return;
    }

    otpVerifyFails.delete(email);

    const profile = await ensureUserProfile(
      data.user.id,
      data.user.email || email,
      name ||
        (typeof data.user.user_metadata?.name === 'string'
          ? data.user.user_metadata.name
          : undefined),
      true,
      data.user.app_metadata?.role
    );

    res.json({
      accessToken: data.session.access_token,
      refreshToken: data.session.refresh_token,
      expiresAt: data.session.expires_at,
      profile,
    });
  } catch (err) {
    console.error('OTP verify error:', err);
    res.status(500).json({ error: 'Lỗi máy chủ khi xác minh mã OTP.' });
  }
});

authRouter.post('/forgot-password', async (req, res: Response) => {
  try {
    if (!getSupabaseEnv().configured) {
      res.status(503).json({
        error: 'Chưa cấu hình biến môi trường Supabase trên máy chủ.',
      });
      return;
    }

    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Vui lòng nhập email hợp lệ.' });
      return;
    }

    let redirectBase: string | undefined = process.env.APP_URL || undefined;
    if (typeof req.body?.redirectTo === 'string') {
      try {
        const parsed = new URL(req.body.redirectTo);
        if (isAllowedRequestOrigin(parsed.origin, req)) {
          redirectBase = parsed.origin;
        }
      } catch {
        // Ignore invalid redirectTo
      }
    }

    const { anon } = getSupabaseClients();
    const { error } = await anon.auth.resetPasswordForEmail(email, {
      redirectTo: redirectBase,
    });

    if (error) {
      const msg = formatAuthError(error.message, 'Không thể gửi email đặt lại mật khẩu.');
      const status = msg.includes('Không thể kết nối') ? 502 : 400;
      res.status(status).json({ error: msg });
      return;
    }

    res.json({
      ok: true,
      message:
        'Nếu email tồn tại trên hệ thống, liên kết đặt lại mật khẩu đã được gửi tới hộp thư của bạn.',
    });
  } catch (err) {
    console.error('Forgot password error:', err);
    res.status(500).json({ error: 'Lỗi máy chủ khi gửi yêu cầu quên mật khẩu.' });
  }
});

authRouter.post('/update-password', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    if (newPassword.length < 6) {
      res.status(400).json({ error: 'Mật khẩu mới phải có ít nhất 6 ký tự.' });
      return;
    }

    const { admin } = getSupabaseClients();
    const { error } = await admin.auth.admin.updateUserById(req.auth!.userId, {
      password: newPassword,
    });

    if (error) {
      res.status(400).json({ error: error.message || 'Không thể cập nhật mật khẩu.' });
      return;
    }

    res.json({ ok: true, message: 'Đã cập nhật mật khẩu mới thành công!' });
  } catch (err) {
    console.error('Update password error:', err);
    res.status(500).json({ error: 'Lỗi máy chủ khi cập nhật mật khẩu.' });
  }
});

authRouter.get('/me', requireAuth, (req: AuthedRequest, res: Response) => {
  res.json({
    userId: req.auth!.userId,
    email: req.auth!.email,
    profile: req.auth!.profile,
  });
});
