-- ============================================================================
-- Migration 002: AI Chat Moderation Reports
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.chat_reports (
  id TEXT PRIMARY KEY DEFAULT ('crep_' || replace(gen_random_uuid()::TEXT, '-', '')),
  character_id TEXT NOT NULL REFERENCES public.characters(id) ON DELETE CASCADE,
  character_name TEXT NOT NULL,
  message_id TEXT,
  message_excerpt TEXT NOT NULL DEFAULT '',
  reporter_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  reporter_name TEXT NOT NULL,
  reason TEXT NOT NULL,
  resolved BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_chat_reports_created
  ON public.chat_reports(created_at DESC);

ALTER TABLE public.chat_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "chat_reports_read_mod_or_own" ON public.chat_reports;
CREATE POLICY "chat_reports_read_mod_or_own" ON public.chat_reports
  FOR SELECT USING (
    reporter_id = auth.uid()
    OR public.get_my_role() IN ('Owner', 'Super Admin', 'Admin', 'Moderator')
  );

DROP POLICY IF EXISTS "chat_reports_insert_own" ON public.chat_reports;
CREATE POLICY "chat_reports_insert_own" ON public.chat_reports
  FOR INSERT WITH CHECK (auth.uid() IS NOT NULL AND reporter_id = auth.uid());

DROP POLICY IF EXISTS "chat_reports_update_mod" ON public.chat_reports;
CREATE POLICY "chat_reports_update_mod" ON public.chat_reports
  FOR UPDATE USING (public.get_my_role() IN ('Owner', 'Super Admin', 'Admin', 'Moderator'));
