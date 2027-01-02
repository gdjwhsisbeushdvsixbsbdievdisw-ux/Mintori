-- COUPLE MINTORI — Normalized Schema, Constraints & Row Level Security (RLS)
-- Tables:
--   1. couples
--   2. couple_members
--   3. couple_invites
--   4. couple_tasks
--   5. couple_task_completions
--   6. couple_xp_history
--   7. couple_achievements

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. couples
CREATE TABLE IF NOT EXISTS public.couples (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disconnected')),
  xp integer NOT NULL DEFAULT 0 CHECK (xp >= 0),
  level integer NOT NULL DEFAULT 1 CHECK (level >= 1 AND level <= 7),
  streak_days integer NOT NULL DEFAULT 1 CHECK (streak_days >= 0),
  last_streak_date date,
  started_at timestamptz NOT NULL DEFAULT now(),
  disconnected_at timestamptz,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2. couple_members
CREATE TABLE IF NOT EXISTS public.couple_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  couple_id uuid NOT NULL REFERENCES public.couples(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text NOT NULL,
  handle text NOT NULL,
  avatar_url text,
  role text NOT NULL DEFAULT 'member' CHECK (role IN ('initiator', 'partner', 'member')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'left')),
  joined_at timestamptz NOT NULL DEFAULT now(),
  left_at timestamptz,
  UNIQUE (couple_id, user_id)
);

-- Enforce single active Couple per account at database level
CREATE UNIQUE INDEX IF NOT EXISTS couple_members_one_active_user_idx
  ON public.couple_members (user_id)
  WHERE status = 'active';

CREATE INDEX IF NOT EXISTS couple_members_couple_idx
  ON public.couple_members (couple_id, status);

-- 3. couple_invites
CREATE TABLE IF NOT EXISTS public.couple_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  sender_name text NOT NULL,
  sender_handle text NOT NULL,
  recipient_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  recipient_name text NOT NULL,
  recipient_handle text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  responded_at timestamptz
);

-- Prevent duplicate pending invites between same sender and handle, and max 1 active outgoing invite per sender
CREATE UNIQUE INDEX IF NOT EXISTS couple_invites_unique_pending_pair_idx
  ON public.couple_invites (sender_id, lower(recipient_handle))
  WHERE status = 'pending';

CREATE UNIQUE INDEX IF NOT EXISTS couple_invites_one_outgoing_pending_idx
  ON public.couple_invites (sender_id)
  WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS couple_invites_recipient_idx
  ON public.couple_invites (recipient_id, lower(recipient_handle), status);

-- 4. couple_tasks
CREATE TABLE IF NOT EXISTS public.couple_tasks (
  id text PRIMARY KEY,
  title text NOT NULL,
  description text NOT NULL,
  task_type text NOT NULL DEFAULT 'daily' CHECK (task_type IN ('daily', 'milestone')),
  reward_xp integer NOT NULL CHECK (reward_xp >= 0),
  reward_gold integer NOT NULL CHECK (reward_gold >= 0),
  sort_order integer NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true
);

INSERT INTO public.couple_tasks (id, title, description, task_type, reward_xp, reward_gold, sort_order, active)
VALUES
  ('daily_checkin', 'Điểm danh cùng nhau', 'Xác nhận điểm danh hằng ngày để duy trì chuỗi tương tác của hai bạn.', 'daily', 20, 15, 1, true),
  ('daily_message', 'Gửi lời nhắn', 'Viết một lời nhắn ngọt ngào hoặc lời chúc gửi đến nửa kia.', 'daily', 25, 20, 2, true),
  ('daily_challenge', 'Hoàn thành thử thách chung', 'Cùng nhau hoàn thành thử thách nhỏ của ngày hôm nay.', 'daily', 40, 35, 3, true),
  ('daily_profile_interact', 'Tương tác với hồ sơ Couple', 'Gửi một lượt thả tim hoặc ghi dấu kỷ niệm tại hồ sơ Couple.', 'daily', 15, 10, 4, true)
ON CONFLICT (id) DO UPDATE
SET
  title = EXCLUDED.title,
  description = EXCLUDED.description,
  task_type = EXCLUDED.task_type,
  reward_xp = EXCLUDED.reward_xp,
  reward_gold = EXCLUDED.reward_gold,
  sort_order = EXCLUDED.sort_order,
  active = EXCLUDED.active;

-- 5. couple_task_completions
CREATE TABLE IF NOT EXISTS public.couple_task_completions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  couple_id uuid NOT NULL REFERENCES public.couples(id) ON DELETE CASCADE,
  task_id text NOT NULL REFERENCES public.couple_tasks(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  task_date date NOT NULL DEFAULT current_date,
  xp_awarded integer NOT NULL DEFAULT 0 CHECK (xp_awarded >= 0),
  gold_awarded integer NOT NULL DEFAULT 0 CHECK (gold_awarded >= 0),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  completed_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (couple_id, task_id, user_id, task_date)
);

CREATE INDEX IF NOT EXISTS couple_task_completions_lookup_idx
  ON public.couple_task_completions (couple_id, task_date DESC);

-- 6. couple_xp_history
CREATE TABLE IF NOT EXISTS public.couple_xp_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  couple_id uuid NOT NULL REFERENCES public.couples(id) ON DELETE CASCADE,
  actor_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  event_type text NOT NULL CHECK (event_type IN ('connected', 'task_completed', 'level_up', 'achievement_unlocked', 'disconnected')),
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  xp_delta integer NOT NULL DEFAULT 0,
  gold_delta integer NOT NULL DEFAULT 0,
  level_reached integer,
  achievement_key text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS couple_xp_history_couple_idx
  ON public.couple_xp_history (couple_id, created_at DESC);

-- 7. couple_achievements
CREATE TABLE IF NOT EXISTS public.couple_achievements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  couple_id uuid NOT NULL REFERENCES public.couples(id) ON DELETE CASCADE,
  achievement_key text NOT NULL,
  title text NOT NULL,
  badge_title text NOT NULL,
  description text NOT NULL DEFAULT '',
  unlocked_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (couple_id, achievement_key)
);

CREATE INDEX IF NOT EXISTS couple_achievements_couple_idx
  ON public.couple_achievements (couple_id, unlocked_at DESC);

-- Membership verification helper for RLS
CREATE OR REPLACE FUNCTION public.is_couple_member(target_couple_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.couple_members cm
    WHERE cm.couple_id = target_couple_id
      AND cm.user_id = auth.uid()
      AND cm.status = 'active'
  );
$$;

-- Enable Row Level Security on all 7 tables
ALTER TABLE public.couples ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.couple_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.couple_invites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.couple_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.couple_task_completions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.couple_xp_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.couple_achievements ENABLE ROW LEVEL SECURITY;

-- Read policies: strict member-only access (plus public active task catalog)
DROP POLICY IF EXISTS couples_member_select ON public.couples;
CREATE POLICY couples_member_select ON public.couples
  FOR SELECT TO authenticated
  USING (public.is_couple_member(id));

DROP POLICY IF EXISTS couple_members_member_select ON public.couple_members;
CREATE POLICY couple_members_member_select ON public.couple_members
  FOR SELECT TO authenticated
  USING (public.is_couple_member(couple_id) OR user_id = auth.uid());

DROP POLICY IF EXISTS couple_invites_participant_select ON public.couple_invites;
CREATE POLICY couple_invites_participant_select ON public.couple_invites
  FOR SELECT TO authenticated
  USING (auth.uid() = sender_id OR auth.uid() = recipient_id);

DROP POLICY IF EXISTS couple_invites_sender_insert ON public.couple_invites;
CREATE POLICY couple_invites_sender_insert ON public.couple_invites
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = sender_id AND status = 'pending');

DROP POLICY IF EXISTS couple_invites_participant_update ON public.couple_invites;
CREATE POLICY couple_invites_participant_update ON public.couple_invites
  FOR UPDATE TO authenticated
  USING (auth.uid() = sender_id OR auth.uid() = recipient_id)
  WITH CHECK (auth.uid() = sender_id OR auth.uid() = recipient_id);

DROP POLICY IF EXISTS couple_tasks_public_select ON public.couple_tasks;
CREATE POLICY couple_tasks_public_select ON public.couple_tasks
  FOR SELECT TO authenticated
  USING (active = true);

DROP POLICY IF EXISTS couple_task_completions_member_select ON public.couple_task_completions;
CREATE POLICY couple_task_completions_member_select ON public.couple_task_completions
  FOR SELECT TO authenticated
  USING (public.is_couple_member(couple_id));

DROP POLICY IF EXISTS couple_xp_history_member_select ON public.couple_xp_history;
CREATE POLICY couple_xp_history_member_select ON public.couple_xp_history
  FOR SELECT TO authenticated
  USING (public.is_couple_member(couple_id));

DROP POLICY IF EXISTS couple_achievements_member_select ON public.couple_achievements;
CREATE POLICY couple_achievements_member_select ON public.couple_achievements
  FOR SELECT TO authenticated
  USING (public.is_couple_member(couple_id));
