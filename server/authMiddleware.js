import { getSupabaseClients, getSupabaseEnv } from "./supabase.js";
function getOwnerEmailAllowlist() {
  const allowlist = /* @__PURE__ */ new Set();
  const extra = `${process.env.OWNER_EMAIL || ""},${process.env.ADMIN_EMAILS || ""}`;
  for (const raw of extra.split(",")) {
    const normalized = raw.trim().toLowerCase();
    if (normalized) allowlist.add(normalized);
  }
  return allowlist;
}
function isVerifiedOwnerEmail(email, emailConfirmed = false, appMetadataRole) {
  if (!emailConfirmed) return false;
  if (appMetadataRole === "Owner") return true;
  const normalized = email.trim().toLowerCase();
  return Boolean(normalized && getOwnerEmailAllowlist().has(normalized));
}
async function ensureUserProfile(userId, email, displayName, isEmailConfirmed = false, appMetadataRole) {
  const fallbackName = displayName?.trim() || email.split("@")[0] || "Thành viên Mintori";
  const cleanHandleBase = (email.split("@")[0] || "mintori").toLowerCase().replace(/[^a-z0-9._]/g, "");
  const handle = `@${cleanHandleBase || "user"}.${userId.replace(/-/g, "").slice(0, 4)}`;
  const initialRole = isVerifiedOwnerEmail(
    email,
    isEmailConfirmed,
    appMetadataRole
  ) ? "Owner" : "User";
  const makeDefaultProfile = () => ({
    id: userId,
    name: fallbackName,
    handle,
    bio: "Người bạn đồng hành tại Mintori",
    avatar_url: null,
    role: initialRole,
    diamonds: 20,
    gold: 500,
    vip_expires_at: null,
    equipped_avatar_frame: null,
    equipped_chat_bg: null,
    equipped_bird_skin: "skin_snow",
    equipped_season_effect: null,
    inventory_item_ids: ["skin_snow"],
    gift_counts: {},
    settings: {
      theme: "light",
      season: "auto",
      seasonEffectsEnabled: true,
      particleDensity: "medium",
      mascotEnabled: true,
      mascotPose: "standing"
    },
    quests: {
      dailyCheckInDone: false,
      dailyChatCount: 0,
      weeklyRecommendCount: 0,
      inviteFriendUsed: false,
      claimedQuestIds: []
    },
    created_at: (/* @__PURE__ */ new Date()).toISOString()
  });
  const { admin } = getSupabaseClients();
  const { data: existing, error: selectErr } = await admin.from("profiles").select("*").eq("id", userId).maybeSingle();
  if (selectErr && (selectErr.code === "PGRST205" || selectErr.code === "42P01")) {
    return makeDefaultProfile();
  }
  if (existing) {
    const row = existing;
    if (initialRole === "Owner" && row.role !== "Owner") {
      await admin.from("profiles").update({ role: "Owner" }).eq("id", userId);
      return { ...row, role: "Owner" };
    }
    return row;
  }
  const { data: created, error } = await admin.from("profiles").insert({
    id: userId,
    name: fallbackName,
    handle,
    role: initialRole,
    diamonds: 20,
    gold: 500
  }).select("*").single();
  if (error && (error.code === "PGRST205" || error.code === "42P01")) {
    return makeDefaultProfile();
  }
  if (error || !created) {
    throw new Error("Không thể khởi tạo hồ sơ người dùng trên máy chủ.");
  }
  return created;
}
async function optionalAuth(req, _res, next) {
  try {
    if (!getSupabaseEnv().configured) {
      req.auth = {
        userId: "usr_guest_demo",
        email: "guest@mintori.local",
        token: "local_demo_token",
        profile: {
          id: "usr_guest_demo",
          name: "Mintori User",
          handle: "@mintori_user",
          bio: "Người bạn đồng hành tại Mintori",
          avatar_url: null,
          role: "User",
          diamonds: 100,
          gold: 2500,
          vip_expires_at: null,
          equipped_avatar_frame: "frame_gold_star",
          equipped_chat_bg: null,
          equipped_bird_skin: "skin_snow",
          equipped_season_effect: null,
          inventory_item_ids: ["frame_gold_star", "skin_snow"],
          gift_counts: { gift_tea: 3, gift_star: 1 },
          settings: {
            theme: "light",
            season: "auto",
            seasonEffectsEnabled: true,
            particleDensity: "medium",
            mascotEnabled: true,
            mascotPose: "standing"
          },
          quests: {
            dailyCheckInDone: false,
            dailyChatCount: 0,
            weeklyRecommendCount: 0,
            inviteFriendUsed: false,
            claimedQuestIds: []
          },
          created_at: (/* @__PURE__ */ new Date()).toISOString()
        }
      };
      next();
      return;
    }
    const header = req.headers.authorization || "";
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
      data.user.email || "",
      typeof data.user.user_metadata?.name === "string" ? data.user.user_metadata.name : void 0,
      Boolean(data.user.email_confirmed_at),
      data.user.app_metadata?.role
    );
    req.auth = {
      userId: data.user.id,
      email: data.user.email || "",
      token,
      profile
    };
    next();
  } catch {
    next();
  }
}
function requireAuth(req, res, next) {
  if (!getSupabaseEnv().configured) {
    if (!req.auth) {
      req.auth = {
        userId: "usr_guest_demo",
        email: "guest@mintori.local",
        token: "local_demo_token",
        profile: {
          id: "usr_guest_demo",
          name: "Mintori User",
          handle: "@mintori_user",
          bio: "Người bạn đồng hành tại Mintori",
          avatar_url: null,
          role: "User",
          diamonds: 100,
          gold: 2500,
          vip_expires_at: null,
          equipped_avatar_frame: "frame_gold_star",
          equipped_chat_bg: null,
          equipped_bird_skin: "skin_snow",
          equipped_season_effect: null,
          inventory_item_ids: ["frame_gold_star", "skin_snow"],
          gift_counts: { gift_tea: 3, gift_star: 1 },
          settings: {
            theme: "light",
            season: "auto",
            seasonEffectsEnabled: true,
            particleDensity: "medium",
            mascotEnabled: true,
            mascotPose: "standing"
          },
          quests: {
            dailyCheckInDone: false,
            dailyChatCount: 0,
            weeklyRecommendCount: 0,
            inviteFriendUsed: false,
            claimedQuestIds: []
          },
          created_at: (/* @__PURE__ */ new Date()).toISOString()
        }
      };
    }
    next();
    return;
  }
  if (!req.auth) {
    res.status(401).json({ error: "Vui lòng đăng nhập để thực hiện thao tác này." });
    return;
  }
  next();
}
function requireRole(allowedRoles) {
  return (req, res, next) => {
    if (!req.auth) {
      res.status(401).json({ error: "Vui lòng đăng nhập." });
      return;
    }
    if (!allowedRoles.includes(req.auth.profile.role)) {
      res.status(403).json({
        error: `Vai trò (${req.auth.profile.role}) không có quyền thực hiện thao tác này.`
      });
      return;
    }
    next();
  };
}
export {
  ensureUserProfile,
  isVerifiedOwnerEmail,
  optionalAuth,
  requireAuth,
  requireRole
};
