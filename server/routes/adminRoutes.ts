import { Router, type Response } from 'express';
import type { UserRole } from '../../src/types/mintori.ts';
import { INITIAL_MINTORI_STATE } from '../../src/data/mockSeed.ts';
import {
  isVerifiedOwnerEmail,
  requireAuth,
  requireRole,
  type AuthedRequest,
} from '../authMiddleware.ts';
import {
  formatDateTimeVi,
  generateTxCode,
  getSupabaseClients,
} from '../supabase.ts';

export const adminRouter = Router();

const MOD_PLUS: UserRole[] = ['Owner', 'Super Admin', 'Admin', 'Moderator'];
const ADMIN_PLUS: UserRole[] = ['Owner', 'Super Admin', 'Admin'];
const SUPER_ADMIN_PLUS: UserRole[] = ['Owner', 'Super Admin'];
const VALID_ROLES: UserRole[] = [
  'Owner',
  'Super Admin',
  'Admin',
  'Moderator',
  'VIP',
  'Creator',
  'User',
];

adminRouter.use(requireAuth);

// Overview data gated strictly by server role
adminRouter.get('/overview', requireRole(MOD_PLUS), async (req: AuthedRequest, res: Response) => {
  try {
    const { admin } = getSupabaseClients();
    const role = req.auth!.profile.role;
    const isAdminPlus = ADMIN_PLUS.includes(role);

    const [{ data: reports, error: reportsErr }, chatReportsRes] = await Promise.all([
      admin
        .from('forum_reports')
        .select('*')
        .order('created_at', { ascending: false }),
      admin
        .from('chat_reports')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(50),
    ]);

    const isMissingTable = (err: { code?: string } | null | undefined) =>
      Boolean(err && (err.code === 'PGRST205' || err.code === '42P01'));

    let managedUsers: Array<Record<string, unknown>> = [];
    let transactions: Array<Record<string, unknown>> = [];
    let creatorApplications: Array<Record<string, unknown>> = [];

    if (isAdminPlus) {
      const [usersRes, txRes, crRes] = await Promise.all([
        admin
          .from('profiles')
          .select('id, name, handle, role, diamonds, gold, vip_expires_at, created_at')
          .order('created_at', { ascending: false })
          .limit(50),
        admin
          .from('transactions')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(30),
        admin.from('creator_applications').select('*'),
      ]);

      if (isMissingTable(usersRes.error)) {
        const { data: authUsersData } = await admin.auth.admin.listUsers({
          page: 1,
          perPage: 50,
        });
        managedUsers = (authUsersData?.users || []).map((u) => {
          const email = u.email || '';
          const metaName =
            typeof u.user_metadata?.name === 'string' && u.user_metadata.name.trim()
              ? u.user_metadata.name.trim()
              : email.split('@')[0] || 'Thành viên Mintori';
          const handleBase = (email.split('@')[0] || 'user')
            .toLowerCase()
            .replace(/[^a-z0-9._]/g, '');
          const derivedRole: UserRole = isVerifiedOwnerEmail(
            email,
            Boolean(u.email_confirmed_at),
            u.app_metadata?.role
          )
            ? 'Owner'
            : 'User';
          return {
            id: u.id,
            name: metaName,
            handle: `@${handleBase || 'user'}.${u.id.replace(/-/g, '').slice(0, 4)}`,
            role: derivedRole,
            diamonds: 20,
            gold: 500,
            createdAt: formatDateTimeVi(u.created_at),
          };
        });
      } else {
        managedUsers = (usersRes.data || []).map((u) => ({
          id: u.id,
          name: u.name,
          handle: u.handle,
          role: u.role,
          diamonds: u.diamonds,
          gold: u.gold,
          createdAt: formatDateTimeVi(u.created_at),
        }));
      }

      transactions = isMissingTable(txRes.error)
        ? []
        : (txRes.data || []).map((tx) => ({
            id: tx.id,
            code: tx.code,
            createdAt: formatDateTimeVi(tx.created_at),
            type: tx.type,
            description: tx.description,
            amountDelta: tx.amount_delta,
            currency: tx.currency,
            status: tx.status,
            balanceAfter: tx.balance_after,
            method: tx.method ?? undefined,
          }));

      creatorApplications = isMissingTable(crRes.error) ? [] : crRes.data || [];
    }

    res.json({
      forumReports: isMissingTable(reportsErr)
        ? INITIAL_MINTORI_STATE.forumReports
        : (reports || []).map((r) => ({
            id: r.id,
            postId: r.post_id,
            postTitle: r.post_title,
            reporterName: r.reporter_name,
            reason: r.reason,
            createdAt: formatDateTimeVi(r.created_at),
            resolved: r.resolved,
          })),
      chatReports: isMissingTable(chatReportsRes.error)
        ? []
        : (chatReportsRes.data || []).map((r) => ({
            id: r.id,
            characterId: r.character_id,
            characterName: r.character_name,
            messageId: r.message_id ?? undefined,
            messageExcerpt: r.message_excerpt,
            reporterName: r.reporter_name,
            reason: r.reason,
            createdAt: formatDateTimeVi(r.created_at),
            resolved: r.resolved,
          })),
      managedUsers,
      transactions,
      creatorApplications,
    });
  } catch (err) {
    console.error('Admin overview error:', err);
    res.status(500).json({ error: 'Không thể tải dữ liệu quản trị.' });
  }
});

// Moderator+: toggle character visibility
adminRouter.patch(
  '/characters/:id/visibility',
  requireRole(MOD_PLUS),
  async (req: AuthedRequest, res: Response) => {
    try {
      const { admin } = getSupabaseClients();
      const charId = req.params.id;
      const { data: existing } = await admin
        .from('characters')
        .select('id, is_public')
        .eq('id', charId)
        .maybeSingle();

      if (!existing) {
        res.status(404).json({ error: 'Không tìm thấy nhân vật.' });
        return;
      }

      const { error } = await admin
        .from('characters')
        .update({ is_public: !existing.is_public })
        .eq('id', charId);

      if (error) {
        res.status(500).json({ error: 'Không thể cập nhật trạng thái nhân vật.' });
        return;
      }

      res.json({ ok: true, isPublic: !existing.is_public });
    } catch (err) {
      console.error('Admin toggle visibility error:', err);
      res.status(500).json({ error: 'Lỗi máy chủ.' });
    }
  }
);

// Moderator+: delete character
adminRouter.delete(
  '/characters/:id',
  requireRole(MOD_PLUS),
  async (req: AuthedRequest, res: Response) => {
    try {
      const { admin } = getSupabaseClients();
      const { error } = await admin.from('characters').delete().eq('id', req.params.id);
      if (error) {
        res.status(500).json({ error: 'Không thể xóa nhân vật.' });
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      console.error('Admin delete character error:', err);
      res.status(500).json({ error: 'Lỗi máy chủ.' });
    }
  }
);

// Moderator+: delete forum post
adminRouter.delete(
  '/forum/posts/:id',
  requireRole(MOD_PLUS),
  async (req: AuthedRequest, res: Response) => {
    try {
      const { admin } = getSupabaseClients();
      await admin
        .from('forum_reports')
        .update({ resolved: true })
        .eq('post_id', req.params.id);

      const { error } = await admin.from('forum_posts').delete().eq('id', req.params.id);
      if (error) {
        res.status(500).json({ error: 'Không thể gỡ bài viết.' });
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      console.error('Admin delete post error:', err);
      res.status(500).json({ error: 'Lỗi máy chủ.' });
    }
  }
);

// Moderator+: resolve report
adminRouter.post(
  '/reports/:id/resolve',
  requireRole(MOD_PLUS),
  async (req: AuthedRequest, res: Response) => {
    try {
      const { admin } = getSupabaseClients();
      const deletePost = Boolean(req.body?.deletePost);

      const { data: report } = await admin
        .from('forum_reports')
        .select('*')
        .eq('id', req.params.id)
        .maybeSingle();

      if (!report) {
        res.status(404).json({ error: 'Không tìm thấy báo cáo.' });
        return;
      }

      if (deletePost) {
        await admin
          .from('forum_reports')
          .update({ resolved: true })
          .eq('post_id', report.post_id);
        await admin.from('forum_posts').delete().eq('id', report.post_id);
      } else {
        await admin
          .from('forum_reports')
          .update({ resolved: true })
          .eq('id', report.id);
      }

      res.json({ ok: true });
    } catch (err) {
      console.error('Resolve report error:', err);
      res.status(500).json({ error: 'Lỗi máy chủ.' });
    }
  }
);

// Moderator+: resolve chat report
adminRouter.post(
  '/chat-reports/:id/resolve',
  requireRole(MOD_PLUS),
  async (req: AuthedRequest, res: Response) => {
    try {
      const { admin } = getSupabaseClients();
      const { error } = await admin
        .from('chat_reports')
        .update({ resolved: true })
        .eq('id', req.params.id);

      if (error) {
        res.status(500).json({ error: 'Không thể đóng báo cáo chat.' });
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      console.error('Resolve chat report error:', err);
      res.status(500).json({ error: 'Lỗi máy chủ.' });
    }
  }
);

// Admin+: approve or reject creator application
adminRouter.post(
  '/creators/:userId/status',
  requireRole(ADMIN_PLUS),
  async (req: AuthedRequest, res: Response) => {
    try {
      const status = req.body?.status;
      if (status !== 'approved' && status !== 'rejected') {
        res.status(400).json({ error: 'Trạng thái duyệt không hợp lệ.' });
        return;
      }

      const targetUserId = req.params.userId;
      const { admin } = getSupabaseClients();

      const { data: app } = await admin
        .from('creator_applications')
        .select('*')
        .eq('user_id', targetUserId)
        .maybeSingle();

      if (!app) {
        res.status(404).json({ error: 'Không tìm thấy hồ sơ Nhà Sáng Tạo.' });
        return;
      }

      await admin
        .from('creator_applications')
        .update({ status })
        .eq('user_id', targetUserId);

      if (status === 'approved') {
        const { data: targetProfile } = await admin
          .from('profiles')
          .select('role')
          .eq('id', targetUserId)
          .single();

        if (targetProfile && targetProfile.role === 'User') {
          await admin
            .from('profiles')
            .update({ role: 'Creator' })
            .eq('id', targetUserId);
        }
      }

      await admin.from('notifications').insert({
        user_id: targetUserId,
        title:
          status === 'approved'
            ? 'Hồ sơ Nhà Sáng Tạo đã được duyệt'
            : 'Hồ sơ Nhà Sáng Tạo chưa được duyệt',
        message:
          status === 'approved'
            ? `Chúc mừng "${app.pen_name}" đã trở thành Nhà Sáng Tạo chính thức trên Mintori!`
            : `Hồ sơ "${app.pen_name}" bị từ chối. Bạn có thể cập nhật và gửi lại.`,
        category: 'admin',
      });

      res.json({ ok: true, status });
    } catch (err) {
      console.error('Creator status error:', err);
      res.status(500).json({ error: 'Lỗi máy chủ.' });
    }
  }
);

// Admin+: invite / add new user via Supabase Auth Admin API
adminRouter.post('/users', requireRole(ADMIN_PLUS), async (req: AuthedRequest, res: Response) => {
  try {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const rawHandle = typeof req.body?.handle === 'string' ? req.body.handle.trim() : '';
    const role = (req.body?.role as UserRole) || 'User';

    if (!name || !email || !email.includes('@')) {
      res.status(400).json({ error: 'Vui lòng nhập tên hiển thị và email hợp lệ.' });
      return;
    }
    if (!VALID_ROLES.includes(role)) {
      res.status(400).json({ error: 'Vai trò không hợp lệ.' });
      return;
    }
    if (
      req.auth!.profile.role !== 'Owner' &&
      (role === 'Owner' || role === 'Super Admin' || role === 'Admin')
    ) {
      res.status(403).json({
        error: 'Chỉ Owner mới có quyền tạo tài khoản cấp Admin hoặc Super Admin.',
      });
      return;
    }

    const { admin } = getSupabaseClients();
    const { data: createdAuth, error: authErr } = await admin.auth.admin.createUser({
      email,
      email_confirm: true,
      user_metadata: { name },
    });

    if (authErr || !createdAuth.user) {
      res.status(400).json({ error: authErr?.message || 'Không thể tạo tài khoản mới.' });
      return;
    }

    const cleanHandle = rawHandle
      ? rawHandle.startsWith('@')
        ? rawHandle
        : `@${rawHandle}`
      : `@${email.split('@')[0].toLowerCase()}.${createdAuth.user.id.slice(0, 4)}`;

    await admin
      .from('profiles')
      .upsert({
        id: createdAuth.user.id,
        name,
        handle: cleanHandle,
        role,
        diamonds: 20,
        gold: 500,
      });

    res.json({
      ok: true,
      user: {
        id: createdAuth.user.id,
        name,
        handle: cleanHandle,
        role,
        createdAt: formatDateTimeVi(),
      },
    });
  } catch (err) {
    console.error('Admin add user error:', err);
    res.status(500).json({ error: 'Lỗi máy chủ khi thêm người dùng.' });
  }
});

// Owner ONLY: change any user's role (including Super Admin)
adminRouter.patch(
  '/users/:id/role',
  requireRole(['Owner']),
  async (req: AuthedRequest, res: Response) => {
    try {
      const targetUserId = req.params.id;
      const newRole = req.body?.role as UserRole;

      if (!VALID_ROLES.includes(newRole) || newRole === 'Owner') {
        res.status(400).json({ error: 'Vai trò phân quyền không hợp lệ.' });
        return;
      }
      if (targetUserId === req.auth!.userId) {
        res.status(400).json({ error: 'Không thể tự hạ quyền tài khoản Owner đang dùng.' });
        return;
      }

      const { admin } = getSupabaseClients();
      const { data: target } = await admin
        .from('profiles')
        .select('id, name, handle')
        .eq('id', targetUserId)
        .maybeSingle();

      if (!target) {
        res.status(404).json({ error: 'Không tìm thấy người dùng.' });
        return;
      }

      const { error } = await admin
        .from('profiles')
        .update({ role: newRole })
        .eq('id', targetUserId);

      if (error) {
        res.status(500).json({ error: 'Không thể cập nhật vai trò.' });
        return;
      }

      await admin.from('notifications').insert({
        user_id: targetUserId,
        title: 'Cập nhật phân quyền tài khoản',
        message: `Owner đã cập nhật vai trò của bạn thành ${newRole}.`,
        category: 'admin',
      });

      res.json({ ok: true, role: newRole });
    } catch (err) {
      console.error('Owner role update error:', err);
      res.status(500).json({ error: 'Lỗi máy chủ.' });
    }
  }
);

// Super Admin & Owner: add or update topup package
adminRouter.post(
  '/packages',
  requireRole(SUPER_ADMIN_PLUS),
  async (req: AuthedRequest, res: Response) => {
    try {
      const id =
        typeof req.body?.id === 'string' && req.body.id.trim()
          ? req.body.id.trim()
          : `pack_${Date.now()}`;
      const label = typeof req.body?.label === 'string' ? req.body.label.trim() : '';
      const diamonds = Math.max(1, Math.floor(Number(req.body?.diamonds) || 0));
      const bonusDiamonds = Math.max(0, Math.floor(Number(req.body?.bonusDiamonds) || 0));
      const priceVnd = Math.max(1000, Math.floor(Number(req.body?.priceVnd) || 0));

      if (!label) {
        res.status(400).json({ error: 'Vui lòng nhập tên gói nạp.' });
        return;
      }

      const { admin } = getSupabaseClients();
      const { error } = await admin.from('topup_packages').upsert({
        id,
        label,
        diamonds,
        bonus_diamonds: bonusDiamonds,
        price_vnd: priceVnd,
        active: true,
      });

      if (error) {
        res.status(500).json({ error: 'Không thể lưu gói nạp.' });
        return;
      }

      res.json({
        ok: true,
        package: { id, label, diamonds, bonusDiamonds, priceVnd },
      });
    } catch (err) {
      console.error('Save package error:', err);
      res.status(500).json({ error: 'Lỗi máy chủ.' });
    }
  }
);

// Super Admin & Owner: add or update shop item
adminRouter.post(
  '/shop-items',
  requireRole(SUPER_ADMIN_PLUS),
  async (req: AuthedRequest, res: Response) => {
    try {
      const id =
        typeof req.body?.id === 'string' && req.body.id.trim()
          ? req.body.id.trim()
          : `item_${Date.now()}`;
      const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
      const category = req.body?.category;
      const currency = req.body?.currency;
      const price = Math.max(0, Math.floor(Number(req.body?.price) || 0));
      const description =
        typeof req.body?.description === 'string' ? req.body.description.trim() : '';
      const previewKey =
        typeof req.body?.previewKey === 'string' ? req.body.previewKey : 'sky';

      if (!name || !description) {
        res.status(400).json({ error: 'Vui lòng nhập tên và mô tả vật phẩm.' });
        return;
      }

      const { admin } = getSupabaseClients();
      const { error } = await admin.from('shop_items').upsert({
        id,
        name,
        category,
        currency,
        price,
        description,
        preview_key: previewKey,
        active: true,
      });

      if (error) {
        res.status(500).json({ error: 'Không thể lưu vật phẩm.' });
        return;
      }

      res.json({
        ok: true,
        item: { id, name, category, currency, price, description, previewKey },
      });
    } catch (err) {
      console.error('Save shop item error:', err);
      res.status(500).json({ error: 'Lỗi máy chủ.' });
    }
  }
);

// Super Admin & Owner: adjust user tokens (reason REQUIRED, non-negative enforced)
adminRouter.post(
  '/tokens/adjust',
  requireRole(SUPER_ADMIN_PLUS),
  async (req: AuthedRequest, res: Response) => {
    try {
      const targetUserId =
        typeof req.body?.targetUserId === 'string' && req.body.targetUserId.trim()
          ? req.body.targetUserId.trim()
          : req.auth!.userId;
      const currency = req.body?.currency === 'diamonds' ? 'diamonds' : 'gold';
      const delta = Math.trunc(Number(req.body?.delta));
      const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';

      if (!reason) {
        res.status(400).json({ error: 'Bắt buộc nhập lý do khi cộng hoặc trừ token.' });
        return;
      }
      if (!Number.isFinite(delta) || delta === 0) {
        res.status(400).json({ error: 'Số lượng token điều chỉnh không hợp lệ.' });
        return;
      }

      const { admin } = getSupabaseClients();
      const { data: targetProfile } = await admin
        .from('profiles')
        .select('id, diamonds, gold')
        .eq('id', targetUserId)
        .maybeSingle();

      if (!targetProfile) {
        res.status(404).json({ error: 'Không tìm thấy tài khoản mục tiêu.' });
        return;
      }

      const currentBalance =
        currency === 'diamonds' ? targetProfile.diamonds : targetProfile.gold;
      const nextBalance = currentBalance + delta;
      if (nextBalance < 0) {
        res.status(400).json({
          error: `Không thể trừ vượt quá số dư hiện tại (${currentBalance.toLocaleString('vi-VN')}).`,
        });
        return;
      }

      const { error: updateErr } = await admin
        .from('profiles')
        .update(currency === 'diamonds' ? { diamonds: nextBalance } : { gold: nextBalance })
        .eq('id', targetUserId);

      if (updateErr) {
        res.status(500).json({ error: 'Không thể cập nhật số dư.' });
        return;
      }

      const unit = currency === 'diamonds' ? 'Kim Cương' : 'Vàng';
      const code = generateTxCode();
      const description = `${delta > 0 ? 'Cộng' : 'Trừ'} ${Math.abs(delta)} ${unit} · Lý do: ${reason}`;

      const { data: tx } = await admin
        .from('transactions')
        .insert({
          user_id: targetUserId,
          code,
          type: 'admin_adjust',
          description,
          amount_delta: delta,
          currency,
          status: 'success',
          balance_after: nextBalance,
        })
        .select('*')
        .single();

      await admin.from('notifications').insert({
        user_id: targetUserId,
        title: 'Biến động số dư từ Quản trị',
        message: `Tài khoản được ${delta > 0 ? 'cộng' : 'trừ'} ${Math.abs(delta)} ${unit}. Lý do: ${reason}`,
        category: 'admin',
      });

      res.json({
        ok: true,
        targetUserId,
        currency,
        balanceAfter: nextBalance,
        transaction: tx
          ? {
              id: tx.id,
              code: tx.code,
              createdAt: formatDateTimeVi(tx.created_at),
              type: tx.type,
              description: tx.description,
              amountDelta: tx.amount_delta,
              currency: tx.currency,
              status: tx.status,
              balanceAfter: tx.balance_after,
            }
          : null,
      });
    } catch (err) {
      console.error('Admin adjust token error:', err);
      res.status(500).json({ error: 'Lỗi máy chủ khi điều chỉnh token.' });
    }
  }
);
