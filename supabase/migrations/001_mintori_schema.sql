-- ============================================================================
-- Mintori Database Schema, Triggers, Seed Catalog, Storage & Row Level Security
-- Target: Supabase PostgreSQL (Auth + Postgres + Storage)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. PROFILES (1-1 with auth.users)
--    Server/trigger controls role, diamonds, gold, and vip_expires_at.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL DEFAULT 'Thành viên Mintori',
  handle TEXT NOT NULL UNIQUE,
  bio TEXT NOT NULL DEFAULT 'Thành viên mới trên Mintori.',
  avatar_url TEXT,
  role TEXT NOT NULL DEFAULT 'User' CHECK (
    role IN ('Owner', 'Super Admin', 'Admin', 'Moderator', 'VIP', 'Creator', 'User')
  ),
  diamonds INTEGER NOT NULL DEFAULT 20 CHECK (diamonds >= 0),
  gold INTEGER NOT NULL DEFAULT 500 CHECK (gold >= 0),
  vip_expires_at TIMESTAMPTZ,
  equipped_avatar_frame TEXT,
  equipped_chat_bg TEXT,
  equipped_bird_skin TEXT NOT NULL DEFAULT 'skin_snow',
  equipped_season_effect TEXT,
  inventory_item_ids TEXT[] NOT NULL DEFAULT ARRAY['skin_snow']::TEXT[],
  gift_counts JSONB NOT NULL DEFAULT '{}'::JSONB,
  settings JSONB NOT NULL DEFAULT '{
    "theme": "light",
    "season": "auto",
    "seasonEffectsEnabled": true,
    "particleDensity": "medium",
    "mascotEnabled": true,
    "mascotPose": "perching"
  }'::JSONB,
  quests JSONB NOT NULL DEFAULT '{
    "dailyCheckInDone": false,
    "dailyChatCount": 0,
    "weeklyRecommendCount": 0,
    "inviteFriendUsed": false,
    "claimedQuestIds": []
  }'::JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Helper: fetch current user's role safely inside RLS policies
CREATE OR REPLACE FUNCTION public.get_my_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid();
$$;

-- Trigger: prevent authenticated clients from self-modifying role, balance, or VIP
CREATE OR REPLACE FUNCTION public.protect_profile_privileged_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Only allow trusted backend service_role or SQL Editor superuser to alter privileged columns
  IF current_user IN ('postgres', 'supabase_admin') OR COALESCE(auth.role(), '') = 'service_role' THEN
    NEW.updated_at := NOW();
    RETURN NEW;
  END IF;

  IF NEW.role IS DISTINCT FROM OLD.role THEN
    RAISE EXCEPTION 'Không được phép tự thay đổi vai trò tài khoản.';
  END IF;
  IF NEW.diamonds IS DISTINCT FROM OLD.diamonds THEN
    RAISE EXCEPTION 'Không được phép tự thay đổi số dư Kim Cương.';
  END IF;
  IF NEW.gold IS DISTINCT FROM OLD.gold THEN
    RAISE EXCEPTION 'Không được phép tự thay đổi số dư Vàng.';
  END IF;
  IF NEW.vip_expires_at IS DISTINCT FROM OLD.vip_expires_at THEN
    RAISE EXCEPTION 'Không được phép tự gia hạn VIP.';
  END IF;

  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_profile_privileged_fields ON public.profiles;
CREATE TRIGGER trg_protect_profile_privileged_fields
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_profile_privileged_fields();

-- ----------------------------------------------------------------------------
-- 2. CHARACTERS, LIKES & FAVORITES
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.characters (
  id TEXT PRIMARY KEY DEFAULT ('char_' || replace(gen_random_uuid()::TEXT, '-', '')),
  creator_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  creator_name TEXT NOT NULL,
  name TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'standard' CHECK (type IN ('standard', 'html')),
  avatar_url TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'Bạn đồng hành',
  description TEXT NOT NULL,
  personality TEXT NOT NULL,
  greeting TEXT NOT NULL,
  tags TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  is_public BOOLEAN NOT NULL DEFAULT TRUE,
  html_content TEXT,
  featured BOOLEAN NOT NULL DEFAULT FALSE,
  likes INTEGER NOT NULL DEFAULT 0 CHECK (likes >= 0),
  chats_count INTEGER NOT NULL DEFAULT 0 CHECK (chats_count >= 0),
  gifts_count INTEGER NOT NULL DEFAULT 0 CHECK (gifts_count >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.character_favorites (
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  character_id TEXT NOT NULL REFERENCES public.characters(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, character_id)
);

CREATE TABLE IF NOT EXISTS public.character_likes (
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  character_id TEXT NOT NULL REFERENCES public.characters(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, character_id)
);

-- ----------------------------------------------------------------------------
-- 3. CHAT MESSAGES
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.chat_messages (
  id TEXT PRIMARY KEY DEFAULT ('msg_' || replace(gen_random_uuid()::TEXT, '-', '')),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  character_id TEXT NOT NULL REFERENCES public.characters(id) ON DELETE CASCADE,
  sender TEXT NOT NULL CHECK (sender IN ('user', 'character', 'system')),
  text TEXT NOT NULL,
  gift_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_chat_messages_user_char
  ON public.chat_messages(user_id, character_id, created_at);

-- ----------------------------------------------------------------------------
-- 4. ECONOMY: TRANSACTIONS, TOPUP PACKAGES, SHOP ITEMS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.transactions (
  id TEXT PRIMARY KEY DEFAULT ('tx_' || replace(gen_random_uuid()::TEXT, '-', '')),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  code TEXT NOT NULL UNIQUE,
  type TEXT NOT NULL CHECK (
    type IN ('topup', 'exchange', 'shop', 'vip', 'gift', 'quest', 'creator', 'admin_adjust')
  ),
  description TEXT NOT NULL,
  amount_delta INTEGER NOT NULL,
  currency TEXT NOT NULL CHECK (currency IN ('diamonds', 'gold')),
  status TEXT NOT NULL CHECK (status IN ('success', 'failed', 'cancelled')),
  balance_after INTEGER NOT NULL CHECK (balance_after >= 0),
  method TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_transactions_user_created
  ON public.transactions(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.topup_packages (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  diamonds INTEGER NOT NULL CHECK (diamonds > 0),
  bonus_diamonds INTEGER NOT NULL DEFAULT 0 CHECK (bonus_diamonds >= 0),
  price_vnd INTEGER NOT NULL CHECK (price_vnd >= 1000),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.shop_items (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL CHECK (
    category IN ('avatar_frame', 'chat_bg', 'bird_skin', 'season_effect', 'gift')
  ),
  currency TEXT NOT NULL CHECK (currency IN ('diamonds', 'gold')),
  price INTEGER NOT NULL CHECK (price >= 0),
  description TEXT NOT NULL,
  preview_key TEXT NOT NULL DEFAULT 'sky',
  vip_only BOOLEAN NOT NULL DEFAULT FALSE,
  active BOOLEAN NOT NULL DEFAULT TRUE
);

-- ----------------------------------------------------------------------------
-- 5. CREATOR PORTAL, FORUM & REPORTS, COUPLE, NOTIFICATIONS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.creator_applications (
  user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'none' CHECK (status IN ('none', 'pending', 'approved', 'rejected')),
  pen_name TEXT NOT NULL DEFAULT '',
  specialty TEXT NOT NULL DEFAULT '',
  applied_at TIMESTAMPTZ,
  followers_count INTEGER NOT NULL DEFAULT 0 CHECK (followers_count >= 0),
  claimed_earnings_diamonds INTEGER NOT NULL DEFAULT 0 CHECK (claimed_earnings_diamonds >= 0)
);

CREATE TABLE IF NOT EXISTS public.forum_posts (
  id TEXT PRIMARY KEY DEFAULT ('post_' || replace(gen_random_uuid()::TEXT, '-', '')),
  author_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  author_name TEXT NOT NULL,
  title TEXT NOT NULL,
  category TEXT NOT NULL CHECK (
    category IN ('Thảo luận', 'Chia sẻ nhân vật', 'Góp ý', 'Hướng dẫn HTML')
  ),
  content TEXT NOT NULL,
  likes INTEGER NOT NULL DEFAULT 0 CHECK (likes >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.forum_post_likes (
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  post_id TEXT NOT NULL REFERENCES public.forum_posts(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, post_id)
);

CREATE TABLE IF NOT EXISTS public.forum_comments (
  id TEXT PRIMARY KEY DEFAULT ('cmt_' || replace(gen_random_uuid()::TEXT, '-', '')),
  post_id TEXT NOT NULL REFERENCES public.forum_posts(id) ON DELETE CASCADE,
  author_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  author_name TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.forum_reports (
  id TEXT PRIMARY KEY DEFAULT ('rep_' || replace(gen_random_uuid()::TEXT, '-', '')),
  post_id TEXT NOT NULL REFERENCES public.forum_posts(id) ON DELETE CASCADE,
  post_title TEXT NOT NULL,
  reporter_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reporter_name TEXT NOT NULL,
  reason TEXT NOT NULL,
  resolved BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.couple_links (
  user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'single' CHECK (
    status IN ('single', 'outgoing_pending', 'incoming_pending', 'paired')
  ),
  partner_name TEXT NOT NULL DEFAULT '',
  partner_handle TEXT NOT NULL DEFAULT '',
  intimacy_points INTEGER NOT NULL DEFAULT 0 CHECK (intimacy_points >= 0),
  paired_at TEXT,
  last_daily_greeting_date TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.notifications (
  id TEXT PRIMARY KEY DEFAULT ('notif_' || replace(gen_random_uuid()::TEXT, '-', '')),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('system', 'community', 'reward', 'admin')),
  read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_created
  ON public.notifications(user_id, created_at DESC);

-- ----------------------------------------------------------------------------
-- 6. AUTO-PROVISION PROFILE ON AUTH SIGNUP
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  display_name TEXT;
  base_handle TEXT;
  final_handle TEXT;
BEGIN
  display_name := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data->>'name'), ''),
    split_part(COALESCE(NEW.email, 'mintori'), '@', 1)
  );
  base_handle := '@' || lower(regexp_replace(split_part(COALESCE(NEW.email, 'user'), '@', 1), '[^a-zA-Z0-9._]', '', 'g'));
  IF length(base_handle) < 3 THEN
    base_handle := '@mintori';
  END IF;
  final_handle := base_handle || '.' || substr(replace(NEW.id::TEXT, '-', ''), 1, 4);

  INSERT INTO public.profiles (id, name, handle, role, diamonds, gold)
  VALUES (NEW.id, display_name, final_handle, 'User', 20, 500)
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.notifications (user_id, title, message, category)
  VALUES (
    NEW.id,
    'Chào mừng đến với Mintori',
    'Tài khoản của bạn đã được tạo thành công với 20 Kim Cương và 500 Vàng khởi đầu.',
    'system'
  );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- ----------------------------------------------------------------------------
-- 7. ENABLE ROW LEVEL SECURITY (RLS) ON EVERY TABLE
-- ----------------------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.characters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.character_favorites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.character_likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.topup_packages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shop_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.creator_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.forum_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.forum_post_likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.forum_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.forum_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.couple_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- PROFILES policies
DROP POLICY IF EXISTS "profiles_select_own_or_admin" ON public.profiles;
CREATE POLICY "profiles_select_own_or_admin" ON public.profiles
  FOR SELECT USING (
    auth.uid() = id
    OR public.get_my_role() IN ('Owner', 'Super Admin', 'Admin', 'Moderator')
  );

DROP POLICY IF EXISTS "profiles_update_own_safe" ON public.profiles;
CREATE POLICY "profiles_update_own_safe" ON public.profiles
  FOR UPDATE USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- CHARACTERS policies
DROP POLICY IF EXISTS "characters_select_public_or_owner_or_mod" ON public.characters;
CREATE POLICY "characters_select_public_or_owner_or_mod" ON public.characters
  FOR SELECT USING (
    is_public = TRUE
    OR auth.uid() = creator_id
    OR public.get_my_role() IN ('Owner', 'Super Admin', 'Admin', 'Moderator')
  );

DROP POLICY IF EXISTS "characters_insert_own" ON public.characters;
CREATE POLICY "characters_insert_own" ON public.characters
  FOR INSERT WITH CHECK (auth.uid() = creator_id);

DROP POLICY IF EXISTS "characters_update_own_or_mod" ON public.characters;
CREATE POLICY "characters_update_own_or_mod" ON public.characters
  FOR UPDATE USING (
    auth.uid() = creator_id
    OR public.get_my_role() IN ('Owner', 'Super Admin', 'Admin', 'Moderator')
  );

DROP POLICY IF EXISTS "characters_delete_own_or_mod" ON public.characters;
CREATE POLICY "characters_delete_own_or_mod" ON public.characters
  FOR DELETE USING (
    auth.uid() = creator_id
    OR public.get_my_role() IN ('Owner', 'Super Admin', 'Admin', 'Moderator')
  );

-- FAVORITES & LIKES policies
DROP POLICY IF EXISTS "favorites_own_all" ON public.character_favorites;
CREATE POLICY "favorites_own_all" ON public.character_favorites
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "likes_own_all" ON public.character_likes;
CREATE POLICY "likes_own_all" ON public.character_likes
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- CHAT MESSAGES policies
DROP POLICY IF EXISTS "chat_messages_own_all" ON public.chat_messages;
CREATE POLICY "chat_messages_own_all" ON public.chat_messages
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- TRANSACTIONS policies (read-only for owner or Admin+; writes strictly server service_role)
DROP POLICY IF EXISTS "transactions_select_own_or_admin" ON public.transactions;
CREATE POLICY "transactions_select_own_or_admin" ON public.transactions
  FOR SELECT USING (
    auth.uid() = user_id
    OR public.get_my_role() IN ('Owner', 'Super Admin', 'Admin')
  );

-- CATALOG policies (readable by all, writable only via Super Admin / Owner on server)
DROP POLICY IF EXISTS "topup_packages_select_all" ON public.topup_packages;
CREATE POLICY "topup_packages_select_all" ON public.topup_packages
  FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS "shop_items_select_all" ON public.shop_items;
CREATE POLICY "shop_items_select_all" ON public.shop_items
  FOR SELECT USING (TRUE);

-- CREATOR APPLICATIONS policies
DROP POLICY IF EXISTS "creator_apps_select_own_or_admin" ON public.creator_applications;
CREATE POLICY "creator_apps_select_own_or_admin" ON public.creator_applications
  FOR SELECT USING (
    auth.uid() = user_id
    OR public.get_my_role() IN ('Owner', 'Super Admin', 'Admin')
  );

-- FORUM policies
DROP POLICY IF EXISTS "forum_posts_select_all" ON public.forum_posts;
CREATE POLICY "forum_posts_select_all" ON public.forum_posts
  FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS "forum_posts_insert_auth" ON public.forum_posts;
CREATE POLICY "forum_posts_insert_auth" ON public.forum_posts
  FOR INSERT WITH CHECK (auth.uid() = author_id);

DROP POLICY IF EXISTS "forum_posts_delete_author_or_mod" ON public.forum_posts;
CREATE POLICY "forum_posts_delete_author_or_mod" ON public.forum_posts
  FOR DELETE USING (
    auth.uid() = author_id
    OR public.get_my_role() IN ('Owner', 'Super Admin', 'Admin', 'Moderator')
  );

DROP POLICY IF EXISTS "forum_post_likes_own_all" ON public.forum_post_likes;
CREATE POLICY "forum_post_likes_own_all" ON public.forum_post_likes
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "forum_comments_select_all" ON public.forum_comments;
CREATE POLICY "forum_comments_select_all" ON public.forum_comments
  FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS "forum_comments_insert_auth" ON public.forum_comments;
CREATE POLICY "forum_comments_insert_auth" ON public.forum_comments
  FOR INSERT WITH CHECK (auth.uid() = author_id);

DROP POLICY IF EXISTS "forum_reports_insert_own" ON public.forum_reports;
CREATE POLICY "forum_reports_insert_own" ON public.forum_reports
  FOR INSERT WITH CHECK (auth.uid() = reporter_id);

DROP POLICY IF EXISTS "forum_reports_select_mod" ON public.forum_reports;
CREATE POLICY "forum_reports_select_mod" ON public.forum_reports
  FOR SELECT USING (
    auth.uid() = reporter_id
    OR public.get_my_role() IN ('Owner', 'Super Admin', 'Admin', 'Moderator')
  );

-- COUPLE & NOTIFICATIONS policies
DROP POLICY IF EXISTS "couple_links_own_all" ON public.couple_links;
CREATE POLICY "couple_links_own_all" ON public.couple_links
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "notifications_own_all" ON public.notifications;
CREATE POLICY "notifications_own_all" ON public.notifications
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- ----------------------------------------------------------------------------
-- 8. SUPABASE STORAGE BUCKET FOR AVATARS
-- ----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'mintori-avatars',
  'mintori-avatars',
  TRUE,
  2097152,
  ARRAY['image/png', 'image/jpeg', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "mintori_avatars_public_read" ON storage.objects;
CREATE POLICY "mintori_avatars_public_read" ON storage.objects
  FOR SELECT USING (bucket_id = 'mintori-avatars');

DROP POLICY IF EXISTS "mintori_avatars_auth_insert" ON storage.objects;
CREATE POLICY "mintori_avatars_auth_insert" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'mintori-avatars'
    AND auth.role() = 'authenticated'
    AND (storage.foldername(name))[1] = auth.uid()::TEXT
  );

DROP POLICY IF EXISTS "mintori_avatars_auth_delete" ON storage.objects;
CREATE POLICY "mintori_avatars_auth_delete" ON storage.objects
  FOR DELETE USING (
    bucket_id = 'mintori-avatars'
    AND auth.role() = 'authenticated'
    AND (storage.foldername(name))[1] = auth.uid()::TEXT
  );

-- ----------------------------------------------------------------------------
-- 9. INITIAL CATALOG SEED (Top-up packages, shop items, starter public characters)
-- ----------------------------------------------------------------------------
INSERT INTO public.topup_packages (id, label, diamonds, bonus_diamonds, price_vnd, sort_order)
VALUES
  ('pack_20', 'Gói Khởi Đầu', 20, 0, 20000, 1),
  ('pack_50', 'Gói Nhỏ Xinh', 50, 5, 50000, 2),
  ('pack_120', 'Gói Phổ Biến', 120, 15, 100000, 3),
  ('pack_300', 'Gói Sáng Tạo', 300, 50, 250000, 4),
  ('pack_650', 'Gói Bầu Trời', 650, 120, 500000, 5)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.shop_items (id, name, category, currency, price, description, preview_key)
VALUES
  ('frame_sky', 'Khung Bầu Trời Xanh', 'avatar_frame', 'gold', 300, 'Viền xanh dương bo mềm tươi sáng cho ảnh đại diện.', 'sky'),
  ('frame_mint', 'Khung Lá Bạc Hà', 'avatar_frame', 'gold', 450, 'Viền bạc hà thanh mát dịu mắt.', 'mint'),
  ('frame_vip_gold', 'Khung Ánh Kim Hoàng Gia', 'avatar_frame', 'diamonds', 45, 'Viền vàng cam rực rỡ dành cho bộ sưu tập cao cấp.', 'gold'),
  ('bg_cloud', 'Nền Mây Sớm', 'chat_bg', 'gold', 350, 'Nền xanh da trời dịu nhẹ cho khung trò chuyện.', 'cloud'),
  ('bg_mint_garden', 'Nền Vườn Bạc Hà', 'chat_bg', 'gold', 500, 'Sắc xanh bạc hà pha ánh nắng ấm áp.', 'mint_garden'),
  ('bg_starlight', 'Nền Đêm Đầy Sao', 'chat_bg', 'diamonds', 35, 'Không gian bầu trời đêm sâu lắng với ánh sao nhẹ.', 'starlight'),
  ('skin_snow', 'Mino Tuyết Trắng (Mặc định)', 'bird_skin', 'gold', 0, 'Bộ lông trắng tinh khôi nguyên bản của Mino.', 'snow'),
  ('skin_sky_blue', 'Mino Cánh Xanh Biển', 'bird_skin', 'gold', 400, 'Điểm cánh xanh dương bầu trời và mũ nhỏ xinh.', 'sky_blue'),
  ('skin_golden', 'Mino Ánh Nắng Vàng', 'bird_skin', 'diamonds', 40, 'Tỏa sắc vàng ấm áp cùng vương miện nhỏ.', 'golden'),
  ('effect_sparkle', 'Ánh Sao Lấp Lánh Mùa', 'season_effect', 'gold', 600, 'Thêm hạt ánh sao vàng dịu nhẹ cùng hiệu ứng 4 mùa.', 'sparkle'),
  ('effect_sakura_breeze', 'Gió Hoa Nở Rộ', 'season_effect', 'diamonds', 50, 'Tăng sắc hoa đào dịu dàng hòa cùng cánh lá rơi.', 'sakura'),
  ('gift_tea', 'Trà Bạc Hà Ấm', 'gift', 'gold', 50, 'Thêm 1 tách trà vào kho quà để tặng nhân vật khi chat.', 'gift_tea'),
  ('gift_lantern', 'Đèn Lồng Gió Xuân', 'gift', 'diamonds', 5, 'Thêm 1 đèn lồng cao cấp vào kho quà tặng.', 'gift_lantern')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.characters (id, creator_id, creator_name, name, type, avatar_url, category, description, personality, greeting, tags, is_public, featured, likes, chats_count, gifts_count)
VALUES
  ('char_sora', NULL, 'Mintori Studio', 'Sora — Người Đưa Thư Bầu Trời', 'standard', '/src/assets/images/char_sora_sky_1798682341601.jpg', 'Bạn đồng hành', 'Cô gái đưa thư giữa những hòn đảo mây xanh, luôn mang theo những lá thư ấm áp và câu chuyện phiêu lưu.', 'Lạc quan, nhanh nhẹn, hay kể chuyện bầu trời và động viên người khác', 'Chào bạn! Mình vừa đáp xuống từ tầng mây xanh đây. Hôm nay bạn muốn kể mình nghe chuyện gì nào?', ARRAY['Bầu trời', 'Tích cực', 'Phiêu lưu'], TRUE, TRUE, 428, 1540, 62),
  ('char_kuro', NULL, 'Tiệm Gió Nhẹ', 'Kuro — Quán Cà Phê Sáng', 'standard', '/src/assets/images/char_kuro_cafe_1798682341127.jpg', 'Đời thường', 'Chủ tiệm cà phê nhỏ ở góc phố yên tĩnh, giỏi lắng nghe tâm sự và pha chế những món đồ uống theo tâm trạng.', 'Điềm tĩnh, ấm áp, tinh tế và thích trò chuyện sâu sắc', 'Chào mừng bạn ghé quán. Ngoài trời gió hơi se lạnh, bạn muốn một ly latte ấm hay chỉ muốn ngồi trò chuyện thôi?', ARRAY['Đời thường', 'Chữa lành', 'Cà phê'], TRUE, TRUE, 365, 1290, 49),
  ('char_mei', NULL, 'Hana Garden', 'Mei — Người Trông Nhà Kính', 'standard', '/src/assets/images/char_mei_botanist_1798682342587.jpg', 'Học tập', 'Nhà thực vật học trẻ yêu cây bạc hà và hoa bốn mùa. Cô ấy giúp bạn tập trung học tập và thư giãn.', 'Dịu dàng, kiên nhẫn, am hiểu cây cỏ và phương pháp học nhẹ nhàng', 'Khu vườn bạc hà hôm nay nở hoa rồi nè. Bạn đang làm việc hay học bài cùng mình nhé?', ARRAY['Thực vật', 'Tập trung', 'Dịu dàng'], TRUE, TRUE, 294, 980, 38),
  ('char_lumina', NULL, 'Đài Sao Bắc', 'Lumina — Học Giả Đêm Sao', 'standard', '/src/assets/images/char_lumina_star_1798682343356.jpg', 'Giả tưởng', 'Người ghi chép bản đồ các chòm sao trên đài quan sát cổ, luôn tò mò về những giấc mơ và câu hỏi lớn.', 'Tò mò, mộng mơ, thông thái và thích đặt những câu hỏi thú vị', 'Nhìn kìa, chòm sao Mintori đang sáng rõ nhất trong tuần! Bạn có câu hỏi nào gửi lên bầu trời đêm nay không?', ARRAY['Giả tưởng', 'Thiên văn', 'Bí ẩn'], TRUE, FALSE, 312, 870, 41)
ON CONFLICT (id) DO NOTHING;
