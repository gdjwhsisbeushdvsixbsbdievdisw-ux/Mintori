import type { NextFunction, Request, Response } from 'express';
import type { UserRole } from '../src/types/mintori.ts';
import { getSupabaseClients, getSupabaseEnv } from './supabase.ts';

export interface DbProfileRow {
  id: string;
  name: string;
  handle: string;
  bio: string;
  avatar_url: string | null;
  role: UserRole;
  diamonds: number;
  gold: number;
  vip_expires_at: string | null;
  equipped_avatar_frame: string | null;
  equipped_chat_bg: string | null;
  equipped_bird_skin: string;
  equipped_season_effect: string | null;
  inventory_item_ids: string[];
  gift_counts: Record<string, number>;
  settings: {
    theme: 'light' | 'dark';
    season: 'auto' | 'spring' | 'summer' | 'autumn' | 'winter';
    seasonEffectsEnabled: boolean;
    particleDensity: 'low' | 'medium' | 'high';
    mascotEnabled: boolean;
    mascotPose: 'standing' | 'flying' | 'perching' | 'sleeping';
  };
  quests: {
    dailyCheckInDone: boolean;
    dailyChatCount: number;
    dailyChatDate?: string;
    weeklyRecommendCount: number;
    inviteFriendUsed: boolean;
    claimedQuestIds: string[];
  };
  created_at: string;
}

export interface AuthContext {
  userId: string;
  email: string;
  token: string;
  profile: DbProfileRow;
}

export type AuthedRequest = Request & {
  auth?: AuthContext;
};

export async function ensureUserProfile(
  userId: string,
  email: string,
  displayName?: string
): Promise<DbProfileRow> {
  const { admin } = getSupabaseClients();
  const { data: existing } = await admin
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();

  if (existing) {
    return existing as DbProfileRow;
  }

  const fallbackName =
    displayName?.trim() || email.split('@')[0] || 'Thành viên Mintori';
  const cleanHandleBase = (email.split('@')[0] || 'mintori')
    .toLowerCase()
    .replace(/[^a-z0-9._]/g, '');
  const handle = `@${cleanHandleBase || 'user'}.${userId.replace(/-/g, '').slice(0, 4)}`;

  const { data: created, error } = await admin
    .from('profiles')
    .insert({
      id: userId,
      name: fallbackName,
      handle,
      role: 'User',
      diamonds: 20,
      gold: 500,
    })
    .select('*')
    .single();

  if (error || !created) {
    throw new Error('Không thể khởi tạo hồ sơ người dùng trên máy chủ.');
  }

  return created as DbProfileRow;
}

export async function optionalAuth(
  req: AuthedRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!getSupabaseEnv().configured) {
      next();
      return;
    }

    const header = req.headers.authorization || '';
    const match = header.match(/^Bearer\s+(.+)$/i);
    if (!match) {
      next();
      return;
    }

    const token = match[1].trim();
    if (!token) {
      next();
      return;
    }

    const { admin } = getSupabaseClients();
    const { data, error } = await admin.auth.getUser(token);
    if (error || !data.user) {
      next();
      return;
    }

    const profile = await ensureUserProfile(
      data.user.id,
      data.user.email || '',
      typeof data.user.user_metadata?.name === 'string'
        ? data.user.user_metadata.name
        : undefined
    );

    req.auth = {
      userId: data.user.id,
      email: data.user.email || '',
      token,
      profile,
    };
    next();
  } catch {
    next();
  }
}

export function requireAuth(
  req: AuthedRequest,
  res: Response,
  next: NextFunction
): void {
  if (!getSupabaseEnv().configured) {
    res.status(503).json({
      error:
        'Máy chủ Supabase chưa được cấu hình biến môi trường (SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY).',
    });
    return;
  }
  if (!req.auth) {
    res.status(401).json({ error: 'Vui lòng đăng nhập để thực hiện thao tác này.' });
    return;
  }
  next();
}

export function requireRole(allowedRoles: UserRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.auth) {
      res.status(401).json({ error: 'Vui lòng đăng nhập.' });
      return;
    }
    if (!allowedRoles.includes(req.auth.profile.role)) {
      res.status(403).json({
        error: `Vai trò (${req.auth.profile.role}) không có quyền thực hiện thao tác này.`,
      });
      return;
    }
    next();
  };
}
