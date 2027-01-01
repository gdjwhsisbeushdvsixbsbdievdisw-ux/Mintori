import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export const DIAMOND_TO_GOLD_RATE = 100;
export const CREATOR_SHARE_PERCENT = 70;

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function getSupabaseEnv() {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
  const anonKey = (
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    ''
  ).trim();
  const serviceRoleKey = (
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    ''
  ).trim();
  const jwksUrl = (process.env.SUPABASE_JWKS_URL || '').trim();

  return {
    url,
    anonKey,
    serviceRoleKey,
    jwksUrl,
    configured: Boolean(
      url &&
        anonKey &&
        serviceRoleKey &&
        isValidHttpUrl(url) &&
        !url.includes('YOUR_PROJECT_REF') &&
        !anonKey.includes('YOUR_SUPABASE') &&
        !serviceRoleKey.includes('YOUR_SUPABASE')
    ),
  };
}

let cachedAdmin: SupabaseClient | null = null;
let cachedAnon: SupabaseClient | null = null;
let cachedKeySignature = '';

export function getSupabaseClients(): {
  admin: SupabaseClient;
  anon: SupabaseClient;
} {
  const env = getSupabaseEnv();
  if (!env.configured) {
    throw new Error('SUPABASE_NOT_CONFIGURED');
  }

  const sig = `${env.url}|${env.anonKey}|${env.serviceRoleKey}`;
  if (!cachedAdmin || !cachedAnon || cachedKeySignature !== sig) {
    cachedAdmin = createClient(env.url, env.serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    cachedAnon = createClient(env.url, env.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    cachedKeySignature = sig;
  }

  return { admin: cachedAdmin, anon: cachedAnon };
}

export function generateTxCode(): string {
  const rand = Math.floor(1000 + Math.random() * 9000);
  const tail = String(Date.now()).slice(-4);
  return `MNT-${rand}${tail}`;
}

export function formatTimeVi(iso?: string | null): string {
  const date = iso ? new Date(iso) : new Date();
  if (Number.isNaN(date.getTime())) return 'Vừa xong';
  return date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
}

export function formatDateTimeVi(iso?: string | null): string {
  const date = iso ? new Date(iso) : new Date();
  if (Number.isNaN(date.getTime())) return 'Vừa xong';
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const time = date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  return `${day}/${month} ${time}`;
}
