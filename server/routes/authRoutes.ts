import { Router, type Response } from 'express';
import {
  ensureUserProfile,
  requireAuth,
  type AuthedRequest,
} from '../authMiddleware.ts';
import { getSupabaseClients, getSupabaseEnv } from '../supabase.ts';

export const authRouter = Router();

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
  return raw || fallback;
}

authRouter.get('/public-config', (_req, res: Response) => {
  const env = getSupabaseEnv();
  res.json({
    supabaseConfigured: env.configured,
    supabaseUrl: env.configured ? env.url : '',
    supabaseAnonKey: env.configured ? env.anonKey : '',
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

    const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';

    if (!email || !email.includes('@')) {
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

    const profile = await ensureUserProfile(data.user.id, email, name);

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

    const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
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
        : undefined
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

authRouter.post('/forgot-password', async (req, res: Response) => {
  try {
    if (!getSupabaseEnv().configured) {
      res.status(503).json({
        error: 'Chưa cấu hình biến môi trường Supabase trên máy chủ.',
      });
      return;
    }

    const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
    if (!email || !email.includes('@')) {
      res.status(400).json({ error: 'Vui lòng nhập email hợp lệ.' });
      return;
    }

    const redirectBase =
      (typeof req.body?.redirectTo === 'string' && req.body.redirectTo.startsWith('http')
        ? req.body.redirectTo
        : process.env.APP_URL) || undefined;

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
