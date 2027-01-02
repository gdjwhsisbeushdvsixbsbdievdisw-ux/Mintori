import fs from "fs";
import path from "path";
import { Router } from "express";
import { APP_CONFIG } from "../../src/config/appConfig.js";
import {
  optionalAuth,
  requireAuth
} from "../authMiddleware.js";
import {
  GeminiChatError,
  checkChatRateLimit,
  generateCharacterGeminiReply,
  getGuestDailyUsage,
  getTodayDateKeyVi,
  incrementGuestDailyUsage,
  moderateChatText
} from "../geminiChat.js";
import {
  CREATOR_SHARE_PERCENT,
  formatDateTimeVi,
  formatTimeVi,
  generateTxCode,
  getSupabaseClients,
  getSupabaseEnv
} from "../supabase.js";
import { DEFAULT_CHARACTER_AVATARS, INITIAL_MINTORI_STATE } from "../../src/data/mockSeed.js";
import { CoupleError, coupleService } from "../coupleService.js";
import { economyService, EconomyError } from "../economyService.js";
const appRouter = Router();
function getClientIpKey(req) {
  const forwarded = req.headers["x-forwarded-for"];
  const raw = Array.isArray(forwarded) ? forwarded[0] : typeof forwarded === "string" ? forwarded.split(",")[0] : req.ip;
  return `guest:${(raw || "local").trim()}`;
}
function localAssetExists(urlPath) {
  if (!urlPath.startsWith("/src/assets/images/")) return true;
  const rel = urlPath.replace(/^\/+/, "");
  return (
    fs.existsSync(path.resolve(process.cwd(), rel)) ||
    fs.existsSync(path.resolve(process.cwd(), "dist", rel))
  );
}
function matchDefaultAvatar(row) {
  const id = String(row.id || "");
  if (DEFAULT_CHARACTER_AVATARS[id]) return DEFAULT_CHARACTER_AVATARS[id];
  const name = String(row.name || "").toLowerCase();
  if (name.includes("sora")) return DEFAULT_CHARACTER_AVATARS.char_sora;
  if (name.includes("kuro")) return DEFAULT_CHARACTER_AVATARS.char_kuro;
  if (name.includes("mei")) return DEFAULT_CHARACTER_AVATARS.char_mei;
  if (name.includes("lumina")) return DEFAULT_CHARACTER_AVATARS.char_lumina;
  if (name.includes("hộp nhạc") || name.includes("hop nhac") || name.includes("mino") || row.type === "html") {
    return DEFAULT_CHARACTER_AVATARS.char_mino_card;
  }
  return "";
}
function resolveCharacterAvatar(row) {
  const raw = String(row.avatar_url || "").trim();
  if (raw && localAssetExists(raw)) return raw;
  return matchDefaultAvatar(row);
}
function mapCharacterRow(row) {
  return {
    id: String(row.id),
    name: String(row.name),
    type: row.type === "html" ? "html" : "standard",
    avatarUrl: resolveCharacterAvatar(row),
    category: row.category || "Bạn đồng hành",
    description: String(row.description || ""),
    personality: String(row.personality || ""),
    greeting: String(row.greeting || ""),
    tags: Array.isArray(row.tags) ? row.tags.map(String) : [],
    isPublic: Boolean(row.is_public),
    htmlContent: typeof row.html_content === "string" ? row.html_content : void 0,
    creatorId: row.creator_id ? String(row.creator_id) : "creator_mintori",
    creatorName: String(row.creator_name || "Mintori"),
    featured: Boolean(row.featured),
    likes: Number(row.likes || 0),
    chatsCount: Number(row.chats_count || 0),
    giftsCount: Number(row.gifts_count || 0),
    createdAt: String(row.created_at || (/* @__PURE__ */ new Date()).toISOString())
  };
}
appRouter.get("/bootstrap", optionalAuth, async (req, res) => {
  try {
    const env = getSupabaseEnv();
    if (!env.configured) {
      const guestUsage = getGuestDailyUsage(getClientIpKey(req));
      const { profile, transactions: transactions2 } = await economyService.getUserProfileAndWallet("usr_guest_demo");
      const fallbackCouple = req.auth ? await coupleService.getState(req.auth) : INITIAL_MINTORI_STATE.couple;
      res.json({
        supabaseConfigured: false,
        authenticated: true,
        serverEconomyReady: true,
        dailyChatCount: guestUsage.count,
        dailyChatLimit: APP_CONFIG.chatLimits.dailyStandard,
        profile,
        characters: INITIAL_MINTORI_STATE.characters,
        topUpPackages: APP_CONFIG.topUpPackages,
        shopItems: INITIAL_MINTORI_STATE.shopItems,
        forumPosts: INITIAL_MINTORI_STATE.forumPosts,
        favoriteCharacterIds: [],
        likedCharacterIds: [],
        conversations: {},
        transactions: transactions2,
        notifications: INITIAL_MINTORI_STATE.notifications,
        creator: INITIAL_MINTORI_STATE.creator,
        couple: fallbackCouple
      });
      return;
    }
    const { admin } = getSupabaseClients();
    const userId = req.auth?.userId ?? null;
    const userRole = req.auth?.profile.role ?? "User";
    const isModPlus = ["Owner", "Super Admin", "Admin", "Moderator"].includes(userRole);
    let charQuery = admin.from("characters").select("*").order("created_at", { ascending: false });
    if (!isModPlus) {
      if (userId) {
        charQuery = charQuery.or(`is_public.eq.true,creator_id.eq.${userId}`);
      } else {
        charQuery = charQuery.eq("is_public", true);
      }
    }
    const [charsRes, packsRes, shopRes, postsRes, commentsRes] = await Promise.all([
      charQuery,
      admin.from("topup_packages").select("*").eq("active", true).order("sort_order", { ascending: true }),
      admin.from("shop_items").select("*").eq("active", true),
      admin.from("forum_posts").select("*").order("created_at", { ascending: false }),
      admin.from("forum_comments").select("*").order("created_at", { ascending: true })
    ]);
    let likedPostIds = /* @__PURE__ */ new Set();
    let favoriteCharacterIds = [];
    let likedCharacterIds = [];
    let conversations = {};
    let transactions = [];
    let notifications = [];
    let creator = null;
    let couple = null;
    if (userId) {
      const [favRes, likeRes, chatRes, txRes, notifRes, crRes, coupleState, postLikesRes] = await Promise.all([
        admin.from("character_favorites").select("character_id").eq("user_id", userId),
        admin.from("character_likes").select("character_id").eq("user_id", userId),
        admin.from("chat_messages").select("*").eq("user_id", userId).order("created_at", { ascending: true }),
        admin.from("transactions").select("*").eq("user_id", userId).order("created_at", { ascending: false }).limit(50),
        admin.from("notifications").select("*").eq("user_id", userId).order("created_at", { ascending: false }).limit(40),
        admin.from("creator_applications").select("*").eq("user_id", userId).maybeSingle(),
        coupleService.getState(req.auth),
        admin.from("forum_post_likes").select("post_id").eq("user_id", userId)
      ]);
      favoriteCharacterIds = (favRes.data || []).map((r) => r.character_id);
      likedCharacterIds = (likeRes.data || []).map((r) => r.character_id);
      likedPostIds = new Set((postLikesRes.data || []).map((r) => r.post_id));
      for (const m of chatRes.data || []) {
        const cid = String(m.character_id);
        if (!conversations[cid]) conversations[cid] = [];
        conversations[cid].push({
          id: String(m.id),
          sender: m.sender,
          text: String(m.text),
          giftName: m.gift_name ?? void 0,
          createdAt: formatTimeVi(m.created_at)
        });
      }
      transactions = (txRes.data || []).map((tx) => ({
        id: tx.id,
        code: tx.code,
        createdAt: formatDateTimeVi(tx.created_at),
        type: tx.type,
        description: tx.description,
        amountDelta: tx.amount_delta,
        currency: tx.currency,
        status: tx.status,
        balanceAfter: tx.balance_after,
        method: tx.method ?? void 0
      }));
      notifications = (notifRes.data || []).map((n) => ({
        id: n.id,
        title: n.title,
        message: n.message,
        category: n.category,
        read: n.read,
        createdAt: formatDateTimeVi(n.created_at)
      }));
      creator = crRes.data ? {
        status: crRes.data.status,
        penName: crRes.data.pen_name,
        specialty: crRes.data.specialty,
        appliedAt: crRes.data.applied_at ? formatDateTimeVi(crRes.data.applied_at) : null,
        followersCount: crRes.data.followers_count,
        claimedEarningsDiamonds: crRes.data.claimed_earnings_diamonds
      } : {
        status: "none",
        penName: req.auth.profile.name,
        specialty: "Nhân vật & HTML tương tác",
        appliedAt: null,
        followersCount: 0,
        claimedEarningsDiamonds: 0
      };
      couple = coupleState;
    }
    const commentsByPost = /* @__PURE__ */ new Map();
    for (const c of commentsRes.data || []) {
      const pid = String(c.post_id);
      if (!commentsByPost.has(pid)) commentsByPost.set(pid, []);
      commentsByPost.get(pid).push({
        id: String(c.id),
        authorName: String(c.author_name),
        content: String(c.content),
        createdAt: formatDateTimeVi(c.created_at)
      });
    }
    const isMissingTable = (err) => Boolean(err && (err.code === "PGRST205" || err.code === "42P01"));
    const forumPosts = isMissingTable(postsRes.error) ? INITIAL_MINTORI_STATE.forumPosts : (postsRes.data || []).map((p) => ({
      id: String(p.id),
      title: String(p.title),
      category: p.category,
      content: String(p.content),
      authorId: String(p.author_id || ""),
      authorName: String(p.author_name),
      createdAt: formatDateTimeVi(p.created_at),
      likes: Number(p.likes || 0),
      likedByMe: likedPostIds.has(String(p.id)),
      comments: commentsByPost.get(String(p.id)) || []
    }));
    const todayKey = getTodayDateKeyVi();
    const normalizedProfile = req.auth?.profile ? {
      ...req.auth.profile,
      quests: {
        ...req.auth.profile.quests,
        dailyChatDate: todayKey,
        dailyChatCount: req.auth.profile.quests.dailyChatDate === todayKey ? req.auth.profile.quests.dailyChatCount || 0 : 0
      }
    } : null;
    res.json({
      supabaseConfigured: true,
      authenticated: Boolean(req.auth),
      profile: normalizedProfile,
      characters: isMissingTable(charsRes.error) ? INITIAL_MINTORI_STATE.characters : (charsRes.data || []).map((c) => mapCharacterRow(c)),
      topUpPackages: isMissingTable(packsRes.error) ? APP_CONFIG.topUpPackages : (packsRes.data || []).map((p) => ({
        id: p.id,
        label: p.label,
        diamonds: p.diamonds,
        bonusDiamonds: p.bonus_diamonds,
        priceVnd: p.price_vnd
      })),
      shopItems: isMissingTable(shopRes.error) ? INITIAL_MINTORI_STATE.shopItems : (shopRes.data || []).map((s) => ({
        id: s.id,
        name: s.name,
        category: s.category,
        currency: s.currency,
        price: s.price,
        description: s.description,
        previewKey: s.preview_key,
        vipOnly: s.vip_only
      })),
      forumPosts,
      favoriteCharacterIds,
      likedCharacterIds,
      conversations,
      transactions,
      notifications: notifications.length > 0 ? notifications : INITIAL_MINTORI_STATE.notifications,
      creator,
      couple
    });
  } catch (err) {
    console.error("Bootstrap error:", err);
    res.status(500).json({ error: "Không thể tải dữ liệu từ máy chủ." });
  }
});
appRouter.patch("/profile", requireAuth, async (req, res) => {
  try {
    const patch = {};
    if (typeof req.body?.name === "string" && req.body.name.trim()) {
      patch.name = req.body.name.trim().slice(0, 60);
    }
    if (typeof req.body?.bio === "string") {
      patch.bio = req.body.bio.trim().slice(0, 240);
    }
    if (req.body?.settings && typeof req.body.settings === "object") {
      const rawSettings = req.body.settings;
      const safeSettings = { ...req.auth.profile.settings };
      if (rawSettings.theme === "light" || rawSettings.theme === "dark") {
        safeSettings.theme = rawSettings.theme;
      }
      if (rawSettings.season === "auto" || rawSettings.season === "spring" || rawSettings.season === "summer" || rawSettings.season === "autumn" || rawSettings.season === "winter") {
        safeSettings.season = rawSettings.season;
      }
      if (typeof rawSettings.seasonEffectsEnabled === "boolean") {
        safeSettings.seasonEffectsEnabled = rawSettings.seasonEffectsEnabled;
      }
      if (rawSettings.particleDensity === "low" || rawSettings.particleDensity === "medium" || rawSettings.particleDensity === "high") {
        safeSettings.particleDensity = rawSettings.particleDensity;
      }
      if (typeof rawSettings.mascotEnabled === "boolean") {
        safeSettings.mascotEnabled = rawSettings.mascotEnabled;
      }
      if (rawSettings.mascotPose === "standing" || rawSettings.mascotPose === "flying" || rawSettings.mascotPose === "perching" || rawSettings.mascotPose === "sleeping") {
        safeSettings.mascotPose = rawSettings.mascotPose;
      }
      patch.settings = safeSettings;
    }
    if (Object.keys(patch).length === 0) {
      res.status(400).json({ error: "Không có trường hợp lệ để cập nhật." });
      return;
    }
    const { admin } = getSupabaseClients();
    const { data, error } = await admin.from("profiles").update(patch).eq("id", req.auth.userId).select("*").single();
    if (error || !data) {
      res.status(500).json({ error: "Không thể cập nhật hồ sơ." });
      return;
    }
    res.json({ ok: true, profile: data });
  } catch (err) {
    console.error("Update profile error:", err);
    res.status(500).json({ error: "Lỗi máy chủ." });
  }
});
appRouter.post("/upload/avatar", requireAuth, async (req, res) => {
  try {
    const dataUrl = typeof req.body?.dataUrl === "string" ? req.body.dataUrl : "";
    const match = dataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/);
    if (!match) {
      res.status(400).json({ error: "Chỉ hỗ trợ ảnh PNG, JPG hoặc WEBP hợp lệ." });
      return;
    }
    const mimeType = match[1] === "image/jpg" ? "image/jpeg" : match[1];
    const ext = mimeType === "image/png" ? "png" : mimeType === "image/webp" ? "webp" : "jpg";
    const buffer = Buffer.from(match[2], "base64");
    if (buffer.byteLength > 2 * 1024 * 1024) {
      res.status(400).json({ error: "Kích thước ảnh vượt quá 2MB." });
      return;
    }
    const filePath = `${req.auth.userId}/${Date.now()}.${ext}`;
    const { admin } = getSupabaseClients();
    const { error: uploadErr } = await admin.storage.from("mintori-avatars").upload(filePath, buffer, {
      contentType: mimeType,
      upsert: true
    });
    if (uploadErr) {
      res.status(500).json({ error: "Không thể tải ảnh lên Supabase Storage." });
      return;
    }
    const { data: pubData } = admin.storage.from("mintori-avatars").getPublicUrl(filePath);
    res.json({ ok: true, publicUrl: pubData.publicUrl });
  } catch (err) {
    console.error("Avatar upload error:", err);
    res.status(500).json({ error: "Lỗi máy chủ khi tải ảnh." });
  }
});
appRouter.post("/characters", requireAuth, async (req, res) => {
  try {
    const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
    const type = req.body?.type === "html" ? "html" : "standard";
    const avatarUrl = typeof req.body?.avatarUrl === "string" ? req.body.avatarUrl.trim() : "";
    const category = typeof req.body?.category === "string" ? req.body.category : "Bạn đồng hành";
    const description = typeof req.body?.description === "string" ? req.body.description.trim() : "";
    const personality = typeof req.body?.personality === "string" ? req.body.personality.trim() : "";
    const greeting = typeof req.body?.greeting === "string" ? req.body.greeting.trim() : "";
    const tags = Array.isArray(req.body?.tags) ? req.body.tags.map(String).slice(0, 6) : [];
    const isPublic = Boolean(req.body?.isPublic ?? true);
    const htmlContent = type === "html" && typeof req.body?.htmlContent === "string" ? req.body.htmlContent : null;
    if (!name || !description || !personality || !greeting) {
      res.status(400).json({ error: "Vui lòng điền đầy đủ thông tin nhân vật." });
      return;
    }
    const { admin } = getSupabaseClients();
    const { data: created, error } = await admin.from("characters").insert({
      creator_id: req.auth.userId,
      creator_name: req.auth.profile.name,
      name,
      type,
      avatar_url: avatarUrl,
      category,
      description,
      personality,
      greeting,
      tags,
      is_public: isPublic,
      html_content: htmlContent,
      likes: 1
    }).select("*").single();
    if (error || !created) {
      res.status(500).json({ error: "Không thể tạo nhân vật." });
      return;
    }
    await admin.from("chat_messages").insert({
      user_id: req.auth.userId,
      character_id: created.id,
      sender: "character",
      text: greeting
    });
    res.json({ ok: true, character: mapCharacterRow(created) });
  } catch (err) {
    console.error("Create character error:", err);
    res.status(500).json({ error: "Lỗi máy chủ." });
  }
});
appRouter.patch("/characters/:id/visibility", requireAuth, async (req, res) => {
  try {
    const { admin } = getSupabaseClients();
    const { data: char } = await admin.from("characters").select("id, creator_id, is_public").eq("id", req.params.id).maybeSingle();
    if (!char) {
      res.status(404).json({ error: "Không tìm thấy nhân vật." });
      return;
    }
    const isModPlus = ["Owner", "Super Admin", "Admin", "Moderator"].includes(req.auth.profile.role);
    if (char.creator_id !== req.auth.userId && !isModPlus) {
      res.status(403).json({ error: "Bạn không có quyền sửa nhân vật này." });
      return;
    }
    await admin.from("characters").update({ is_public: !char.is_public }).eq("id", char.id);
    res.json({ ok: true, isPublic: !char.is_public });
  } catch (err) {
    console.error("Visibility error:", err);
    res.status(500).json({ error: "Lỗi máy chủ." });
  }
});
appRouter.delete("/characters/:id", requireAuth, async (req, res) => {
  try {
    const { admin } = getSupabaseClients();
    const { data: char } = await admin.from("characters").select("id, creator_id").eq("id", req.params.id).maybeSingle();
    if (!char) {
      res.status(404).json({ error: "Không tìm thấy nhân vật." });
      return;
    }
    const isModPlus = ["Owner", "Super Admin", "Admin", "Moderator"].includes(req.auth.profile.role);
    if (char.creator_id !== req.auth.userId && !isModPlus) {
      res.status(403).json({ error: "Bạn không có quyền xóa nhân vật này." });
      return;
    }
    await admin.from("characters").delete().eq("id", char.id);
    res.json({ ok: true });
  } catch (err) {
    console.error("Delete char error:", err);
    res.status(500).json({ error: "Lỗi máy chủ." });
  }
});
appRouter.post("/characters/:id/favorite", requireAuth, async (req, res) => {
  try {
    const { admin } = getSupabaseClients();
    const userId = req.auth.userId;
    const charId = req.params.id;
    const { data: existing } = await admin.from("character_favorites").select("*").eq("user_id", userId).eq("character_id", charId).maybeSingle();
    if (existing) {
      await admin.from("character_favorites").delete().eq("user_id", userId).eq("character_id", charId);
      res.json({ ok: true, favorited: false });
    } else {
      await admin.from("character_favorites").insert({ user_id: userId, character_id: charId });
      res.json({ ok: true, favorited: true });
    }
  } catch (err) {
    console.error("Favorite error:", err);
    res.status(500).json({ error: "Lỗi máy chủ." });
  }
});
appRouter.post("/characters/:id/like", requireAuth, async (req, res) => {
  try {
    const { admin } = getSupabaseClients();
    const userId = req.auth.userId;
    const charId = req.params.id;
    const [{ data: existing }, { data: char }] = await Promise.all([
      admin.from("character_likes").select("*").eq("user_id", userId).eq("character_id", charId).maybeSingle(),
      admin.from("characters").select("likes").eq("id", charId).maybeSingle()
    ]);
    if (!char) {
      res.status(404).json({ error: "Không tìm thấy nhân vật." });
      return;
    }
    if (existing) {
      await admin.from("character_likes").delete().eq("user_id", userId).eq("character_id", charId);
      const nextLikes = Math.max(0, char.likes - 1);
      await admin.from("characters").update({ likes: nextLikes }).eq("id", charId);
      res.json({ ok: true, liked: false, likes: nextLikes });
    } else {
      await admin.from("character_likes").insert({ user_id: userId, character_id: charId });
      const nextLikes = char.likes + 1;
      await admin.from("characters").update({ likes: nextLikes }).eq("id", charId);
      res.json({ ok: true, liked: true, likes: nextLikes });
    }
  } catch (err) {
    console.error("Like error:", err);
    res.status(500).json({ error: "Lỗi máy chủ." });
  }
});
appRouter.post("/chats/:characterId/messages", requireAuth, async (req, res) => {
  try {
    const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
    const modCheck = moderateChatText(text);
    if (!modCheck.safe) {
      res.status(400).json({ error: modCheck.reason, code: "CONTENT_BLOCKED" });
      return;
    }
    const userId = req.auth.userId;
    const rateCheck = checkChatRateLimit(`user:${userId}`);
    if (!rateCheck.ok) {
      res.status(429).json({
        error: rateCheck.error,
        code: "RATE_LIMITED",
        retryAfterSeconds: rateCheck.retryAfterSeconds
      });
      return;
    }
    const profile = req.auth.profile;
    const todayKey = getTodayDateKeyVi();
    const isVip = Boolean(profile.vip_expires_at) && new Date(profile.vip_expires_at).getTime() > Date.now() || profile.role === "VIP";
    const dailyLimit = isVip ? APP_CONFIG.chatLimits.dailyVip : APP_CONFIG.chatLimits.dailyStandard;
    const currentDailyCount = profile.quests.dailyChatDate === todayKey ? profile.quests.dailyChatCount || 0 : 0;
    if (currentDailyCount >= dailyLimit) {
      res.status(429).json({
        error: isVip ? `Bạn đã đạt giới hạn ${dailyLimit} lượt chat VIP hôm nay. Hẹn gặp lại bạn vào ngày mai!` : `Bạn đã dùng hết ${dailyLimit} lượt chat miễn phí hôm nay. Nâng cấp VIP để mở khóa ${APP_CONFIG.chatLimits.dailyVip} lượt/ngày!`,
        code: "DAILY_LIMIT_REACHED",
        dailyChatCount: currentDailyCount,
        dailyChatLimit: dailyLimit
      });
      return;
    }
    const { admin } = getSupabaseClients();
    const charId = req.params.characterId;
    const [{ data: char }, { data: recentRows }] = await Promise.all([
      admin.from("characters").select("*").eq("id", charId).maybeSingle(),
      admin.from("chat_messages").select("sender, text, created_at").eq("user_id", userId).eq("character_id", charId).order("created_at", { ascending: false }).limit(APP_CONFIG.chatLimits.maxHistoryTurns)
    ]);
    if (!char) {
      res.status(404).json({ error: "Không tìm thấy nhân vật." });
      return;
    }
    const history = (recentRows || []).slice().reverse().map((m) => ({
      sender: m.sender === "character" ? "character" : m.sender === "system" ? "system" : "user",
      text: String(m.text || "")
    }));
    const replyText = await generateCharacterGeminiReply({
      character: {
        name: String(char.name || ""),
        category: String(char.category || "Bạn đồng hành"),
        description: String(char.description || ""),
        personality: String(char.personality || ""),
        greeting: String(char.greeting || ""),
        tags: Array.isArray(char.tags) ? char.tags.map(String) : []
      },
      history,
      userMessage: text,
      chatOptions: req.body?.chatOptions
    });
    const { data: userMsg } = await admin.from("chat_messages").insert({ user_id: userId, character_id: charId, sender: "user", text }).select("*").single();
    const { data: charMsg } = await admin.from("chat_messages").insert({ user_id: userId, character_id: charId, sender: "character", text: replyText }).select("*").single();
    const nextDailyCount = currentDailyCount + 1;
    const nextQuests = {
      ...profile.quests,
      dailyChatDate: todayKey,
      dailyChatCount: nextDailyCount
    };
    await Promise.all([
      admin.from("characters").update({ chats_count: (char.chats_count || 0) + 1 }).eq("id", charId),
      admin.from("profiles").update({ quests: nextQuests }).eq("id", userId)
    ]);
    res.json({
      ok: true,
      userMessage: userMsg ? { id: userMsg.id, sender: "user", text: userMsg.text, createdAt: formatTimeVi(userMsg.created_at) } : null,
      replyMessage: charMsg ? { id: charMsg.id, sender: "character", text: charMsg.text, createdAt: formatTimeVi(charMsg.created_at) } : null,
      dailyChatCount: nextDailyCount,
      dailyChatLimit: dailyLimit
    });
  } catch (err) {
    if (err instanceof GeminiChatError) {
      res.status(err.status).json({ error: err.message, code: err.code });
      return;
    }
    console.error("Chat message error:", err);
    res.status(500).json({ error: "Lỗi máy chủ khi kết nối AI trả lời. Vui lòng bấm Gửi lại.", code: "AI_UNAVAILABLE" });
  }
});
appRouter.post("/ai/chat", async (req, res) => {
  try {
    const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
    const modCheck = moderateChatText(text);
    if (!modCheck.safe) {
      res.status(400).json({ error: modCheck.reason, code: "CONTENT_BLOCKED" });
      return;
    }
    const clientKey = getClientIpKey(req);
    const rateCheck = checkChatRateLimit(clientKey);
    if (!rateCheck.ok) {
      res.status(429).json({
        error: rateCheck.error,
        code: "RATE_LIMITED",
        retryAfterSeconds: rateCheck.retryAfterSeconds
      });
      return;
    }
    const dailyLimit = APP_CONFIG.chatLimits.dailyStandard;
    const usage = getGuestDailyUsage(clientKey);
    if (usage.count >= dailyLimit) {
      res.status(429).json({
        error: `Bạn đã dùng hết ${dailyLimit} lượt chat hôm nay. Nâng cấp VIP để mở khóa ${APP_CONFIG.chatLimits.dailyVip} lượt/ngày hoặc quay lại vào ngày mai!`,
        code: "DAILY_LIMIT_REACHED",
        dailyChatCount: usage.count,
        dailyChatLimit: dailyLimit
      });
      return;
    }
    const rawChar = req.body?.character;
    if (!rawChar || typeof rawChar !== "object" || typeof rawChar.name !== "string") {
      res.status(400).json({ error: "Thiếu thông tin nhân vật để trò chuyện." });
      return;
    }
    const rawHistory = Array.isArray(req.body?.history) ? req.body.history : [];
    const history = rawHistory.slice(-APP_CONFIG.chatLimits.maxHistoryTurns).filter(
      (m) => Boolean(m && typeof m === "object" && typeof m.text === "string")
    ).map((m) => ({
      sender: m.sender === "character" ? "character" : m.sender === "system" ? "system" : "user",
      text: m.text
    }));
    const replyText = await generateCharacterGeminiReply({
      character: {
        name: String(rawChar.name || ""),
        category: String(rawChar.category || "Bạn đồng hành"),
        description: String(rawChar.description || ""),
        personality: String(rawChar.personality || ""),
        greeting: String(rawChar.greeting || ""),
        tags: Array.isArray(rawChar.tags) ? rawChar.tags.map(String) : []
      },
      history,
      userMessage: text,
      chatOptions: req.body?.chatOptions
    });
    const nextCount = incrementGuestDailyUsage(clientKey);
    res.json({
      ok: true,
      replyText,
      dailyChatCount: nextCount,
      dailyChatLimit: dailyLimit
    });
  } catch (err) {
    if (err instanceof GeminiChatError) {
      res.status(err.status).json({ error: err.message, code: err.code });
      return;
    }
    console.error("AI fallback chat error:", err);
    res.status(500).json({ error: "Lỗi máy chủ khi gọi Gemini API. Vui lòng bấm Gửi lại.", code: "AI_UNAVAILABLE" });
  }
});
appRouter.delete("/chats/:characterId/messages", requireAuth, async (req, res) => {
  try {
    const userId = req.auth.userId;
    const charId = req.params.characterId;
    const { admin } = getSupabaseClients();
    const { data: char } = await admin.from("characters").select("id, greeting").eq("id", charId).maybeSingle();
    if (!char) {
      res.status(404).json({ error: "Không tìm thấy nhân vật." });
      return;
    }
    await admin.from("chat_messages").delete().eq("user_id", userId).eq("character_id", charId);
    const { data: initMsg } = await admin.from("chat_messages").insert({
      user_id: userId,
      character_id: charId,
      sender: "character",
      text: String(char.greeting || "Xin chào!")
    }).select("*").single();
    res.json({
      ok: true,
      initialMessage: initMsg ? {
        id: initMsg.id,
        sender: "character",
        text: initMsg.text,
        createdAt: formatTimeVi(initMsg.created_at)
      } : null
    });
  } catch (err) {
    console.error("Reset chat error:", err);
    res.status(500).json({ error: "Không thể bắt đầu cuộc trò chuyện mới." });
  }
});
appRouter.post("/chats/:characterId/report", requireAuth, async (req, res) => {
  try {
    const reason = typeof req.body?.reason === "string" ? req.body.reason.trim().slice(0, 200) : "";
    const messageId = typeof req.body?.messageId === "string" ? req.body.messageId.slice(0, 100) : null;
    const excerpt = typeof req.body?.excerpt === "string" ? req.body.excerpt.trim().slice(0, 240) : "";
    if (!reason) {
      res.status(400).json({ error: "Vui lòng chọn hoặc nhập lý do báo cáo." });
      return;
    }
    const { admin } = getSupabaseClients();
    const charId = req.params.characterId;
    const { data: char } = await admin.from("characters").select("id, name").eq("id", charId).maybeSingle();
    const charName = char?.name || "Nhân vật Mintori";
    const { error: insertErr } = await admin.from("chat_reports").insert({
      character_id: charId,
      character_name: charName,
      message_id: messageId,
      message_excerpt: excerpt,
      reporter_id: req.auth.userId,
      reporter_name: req.auth.profile.name,
      reason
    });
    await admin.from("notifications").insert({
      user_id: req.auth.userId,
      title: "Đã tiếp nhận báo cáo nội dung chat",
      message: `Cảm ơn bạn đã báo cáo phản hồi từ "${charName}" (${reason}). Đội ngũ kiểm duyệt sẽ rà soát sớm.`,
      category: "system"
    });
    if (insertErr) {
      console.warn("chat_reports insert note:", insertErr.message);
    }
    res.json({ ok: true, message: "Đã gửi báo cáo nội dung chat tới kiểm duyệt viên." });
  } catch (err) {
    console.error("Chat report error:", err);
    res.status(500).json({ error: "Không thể gửi báo cáo lúc này." });
  }
});
appRouter.post("/ai/report", async (req, res) => {
  const reason = typeof req.body?.reason === "string" ? req.body.reason.trim().slice(0, 200) : "";
  if (!reason) {
    res.status(400).json({ error: "Vui lòng chọn hoặc nhập lý do báo cáo." });
    return;
  }
  res.json({ ok: true, message: "Đã ghi nhận báo cáo nội dung phản hồi AI." });
});
appRouter.post("/chats/:characterId/gift", requireAuth, async (req, res) => {
  try {
    const giftId = typeof req.body?.giftId === "string" ? req.body.giftId : "";
    const giftName = typeof req.body?.giftName === "string" ? req.body.giftName : "";
    const currency = req.body?.currency === "diamonds" ? "diamonds" : "gold";
    const price = Math.max(0, Math.floor(Number(req.body?.price) || 0));
    const { admin } = getSupabaseClients();
    const userId = req.auth.userId;
    const profile = req.auth.profile;
    const charId = req.params.characterId;
    const { data: char } = await admin.from("characters").select("*").eq("id", charId).maybeSingle();
    if (!char) {
      res.status(404).json({ error: "Không tìm thấy nhân vật." });
      return;
    }
    const currentGiftCount = profile.gift_counts?.[giftId] ?? 0;
    const useInventory = currentGiftCount > 0;
    let nextDiamonds = profile.diamonds;
    let nextGold = profile.gold;
    const nextGiftCounts = { ...profile.gift_counts || {} };
    if (useInventory) {
      nextGiftCounts[giftId] = Math.max(0, currentGiftCount - 1);
    } else {
      const avail = currency === "diamonds" ? profile.diamonds : profile.gold;
      if (avail < price) {
        res.status(400).json({
          error: `Không đủ ${currency === "diamonds" ? "Kim Cương" : "Vàng"} để tặng quà.`
        });
        return;
      }
      if (currency === "diamonds") nextDiamonds = Math.max(0, profile.diamonds - price);
      else nextGold = Math.max(0, profile.gold - price);
    }
    await admin.from("profiles").update({ diamonds: nextDiamonds, gold: nextGold, gift_counts: nextGiftCounts }).eq("id", userId);
    const shortName = String(char.name).split("—")[0].trim();
    const sysText = useInventory ? `Bạn đã tặng "${giftName}" (từ kho đồ) cho ${shortName}` : `Bạn đã tặng "${giftName}" (${price} ${currency === "diamonds" ? "Kim Cương" : "Vàng"}) cho ${shortName}`;
    const thankText = `Ôi cảm ơn bạn vì món quà "${giftName}" nhé! ${shortName} rất trân trọng tình cảm của bạn.`;
    await Promise.all([
      admin.from("characters").update({ gifts_count: (char.gifts_count || 0) + 1 }).eq("id", charId),
      admin.from("chat_messages").insert([
        { user_id: userId, character_id: charId, sender: "system", text: sysText, gift_name: giftName },
        { user_id: userId, character_id: charId, sender: "character", text: thankText }
      ])
    ]);
    if (!useInventory && price > 0) {
      await admin.from("transactions").insert({
        user_id: userId,
        code: generateTxCode(),
        type: "gift",
        description: `Tặng "${giftName}" cho ${shortName}`,
        amount_delta: -price,
        currency,
        status: "success",
        balance_after: currency === "diamonds" ? nextDiamonds : nextGold
      });
    }
    res.json({ ok: true, diamonds: nextDiamonds, gold: nextGold, giftCounts: nextGiftCounts });
  } catch (err) {
    console.error("Gift error:", err);
    res.status(500).json({ error: "Lỗi máy chủ khi tặng quà." });
  }
});
appRouter.post("/payment/vnpay/create-url", requireAuth, async (req, res) => {
  try {
    const packageId = typeof req.body?.packageId === "string" ? req.body.packageId : "";
    const clientIp = getClientIpKey(req).replace("guest:", "");
    const appUrl = req.headers.origin || (req.headers.host ? `http://${req.headers.host}` : void 0);
    const userId = req.auth?.userId || "usr_guest_demo";
    const result = await economyService.createVNPayTopUpUrl({
      userId,
      packageId,
      clientIp,
      appUrl
    });
    res.json({ ok: true, ...result });
  } catch (err) {
    if (err instanceof EconomyError) {
      res.status(err.status).json({ error: err.message, code: err.code });
      return;
    }
    console.error("VNPay create URL error:", err);
    res.status(500).json({ error: "Không thể tạo URL thanh toán VNPay lúc này." });
  }
});
appRouter.get("/payment/vnpay/return", async (req, res) => {
  try {
    const query = req.query;
    const result = await economyService.processVNPayCallback(query);
    if (req.headers.accept?.includes("application/json")) {
      res.json(result);
      return;
    }
    const statusText = result.success ? "Thanh toán thành công!" : "Thanh toán không thành công";
    const statusColor = result.success ? "#10b981" : "#ef4444";
    const diamondsNotice = result.diamondsCredited > 0 ? `+${result.diamondsCredited} Kim Cương` : "";
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.send(`
      <!DOCTYPE html>
      <html lang="vi">
        <head>
          <meta charset="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1.0" />
          <title>Kết quả thanh toán VNPay — Mintori</title>
          <style>
            body { font-family: system-ui, -apple-system, sans-serif; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; background: #0f172a; color: #f8fafc; }
            .card { background: #1e293b; padding: 32px 24px; border-radius: 20px; max-width: 420px; width: 90%; text-align: center; box-shadow: 0 10px 25px rgba(0,0,0,0.4); border: 1px solid #334155; }
            h2 { color: ${statusColor}; margin-top: 0; font-size: 1.5rem; }
            p { color: #94a3b8; font-size: 0.95rem; line-height: 1.5; margin: 12px 0; }
            .badge { display: inline-block; padding: 6px 14px; border-radius: 999px; background: rgba(16,185,129,0.15); color: #34d399; font-weight: 700; font-size: 1.1rem; margin: 10px 0; }
            .btn { display: inline-block; margin-top: 18px; padding: 12px 24px; border-radius: 12px; background: #06b6d4; color: #fff; text-decoration: none; font-weight: 600; cursor: pointer; border: none; font-size: 0.95rem; }
            .btn:hover { background: #0891b2; }
          </style>
        </head>
        <body>
          <div class="card">
            <h2>${statusText}</h2>
            <p>${result.message}</p>
            ${diamondsNotice ? `<div class="badge">${diamondsNotice}</div>` : ""}
            <p style="font-size:0.8rem;color:#64748b;">Mã đơn: <strong>${result.txCode}</strong></p>
            <a href="/?payment_status=${result.success ? "success" : "failed"}&tx=${result.txCode}" class="btn">Quay lại Mintori</a>
          </div>
          <script>
            // Automatically notify opener if popup, or redirect after 3.5s
            try {
              if (window.opener && !window.opener.closed) {
                window.opener.postMessage({ type: 'VNPAY_PAYMENT_RESULT', result: ${JSON.stringify(result)} }, '*');
                setTimeout(() => window.close(), 1500);
              }
            } catch (e) {}
          <\/script>
        </body>
      </html>
    `);
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : "Lỗi xử lý giao dịch VNPay.";
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.status(400).send(`
      <!DOCTYPE html>
      <html lang="vi">
        <head><meta charset="utf-8" /><title>Lỗi chữ ký VNPay</title></head>
        <body style="font-family:sans-serif;text-align:center;padding:50px;background:#0f172a;color:#fff;">
          <h2 style="color:#ef4444;">Xác thực không thành công</h2>
          <p style="color:#94a3b8;">${errorMsg}</p>
          <a href="/" style="color:#06b6d4;">Quay lại trang chủ Mintori</a>
        </body>
      </html>
    `);
  }
});
appRouter.get("/payment/vnpay/ipn", async (req, res) => {
  try {
    const query = req.query;
    const result = await economyService.processVNPayCallback(query);
    if (result.success) {
      res.status(200).json({ RspCode: "00", Message: "Confirm Success" });
      return;
    }
    res.status(200).json({ RspCode: result.rspCode || "00", Message: result.message });
  } catch (err) {
    if (err instanceof EconomyError) {
      if (err.code === "INVALID_SIGNATURE") {
        res.status(200).json({ RspCode: "97", Message: "Invalid Checksum" });
        return;
      }
      if (err.code === "TX_NOT_FOUND") {
        res.status(200).json({ RspCode: "01", Message: "Order not found" });
        return;
      }
      if (err.code === "AMOUNT_MISMATCH") {
        res.status(200).json({ RspCode: "04", Message: "Invalid amount" });
        return;
      }
      if (err.code === "ALREADY_PROCESSED") {
        res.status(200).json({ RspCode: "02", Message: "Order already updated" });
        return;
      }
    }
    res.status(200).json({ RspCode: "99", Message: "Unknown error" });
  }
});
appRouter.post("/wallet/topup", requireAuth, async (req, res) => {
  try {
    const packageId = typeof req.body?.packageId === "string" ? req.body.packageId : "";
    const methodName = typeof req.body?.methodName === "string" ? req.body.methodName : "MoMo";
    const outcome = req.body?.outcome === "success" || req.body?.outcome === "failed" ? req.body.outcome : "cancelled";
    const idempotencyKey = req.headers["idempotency-key"] || (typeof req.body?.idempotencyKey === "string" ? req.body.idempotencyKey : void 0);
    const userId = req.auth?.userId || "usr_guest_demo";
    if (methodName.toLowerCase().includes("vnpay")) {
      const clientIp = getClientIpKey(req).replace("guest:", "");
      const appUrl = req.headers.origin || (req.headers.host ? `http://${req.headers.host}` : void 0);
      const vnp = await economyService.createVNPayTopUpUrl({
        userId,
        packageId,
        clientIp,
        appUrl
      });
      res.json({ ok: true, isRedirect: true, paymentUrl: vnp.paymentUrl, txCode: vnp.txCode });
      return;
    }
    if (process.env.ALLOW_FAKE_TOPUP !== "true") {
      res.status(403).json({ error: "Phương thức nạp này chưa được mở." });
      return;
    }
    const result = await economyService.simulateTopUp({
      userId,
      packageId,
      methodName,
      outcome,
      idempotencyKey
    });
    res.json(result);
  } catch (err) {
    if (err instanceof EconomyError) {
      res.status(err.status).json({ error: err.message, code: err.code });
      return;
    }
    console.error("Topup error:", err);
    res.status(500).json({ error: "Lỗi máy chủ khi xử lý nạp." });
  }
});
appRouter.post("/wallet/exchange", requireAuth, async (req, res) => {
  try {
    const direction = req.body?.direction === "gold_to_diamonds" ? "gold_to_diamonds" : "diamonds_to_gold";
    const idempotencyKey = req.headers["idempotency-key"] || (typeof req.body?.idempotencyKey === "string" ? req.body.idempotencyKey : void 0);
    const userId = req.auth?.userId || "usr_guest_demo";
    let result;
    if (direction === "gold_to_diamonds") {
      const goldAmount = Math.floor(Number(req.body?.goldAmount));
      result = await economyService.exchangeGoldToDiamonds({
        userId,
        goldAmount,
        idempotencyKey
      });
    } else {
      const diamondsAmount = Math.floor(Number(req.body?.diamondsAmount));
      result = await economyService.exchangeDiamondsToGold({
        userId,
        diamondsAmount,
        idempotencyKey
      });
    }
    res.json(result);
  } catch (err) {
    if (err instanceof EconomyError) {
      res.status(err.status).json({ error: err.message, code: err.code });
      return;
    }
    console.error("Exchange error:", err);
    res.status(500).json({ error: "Lỗi máy chủ khi đổi token." });
  }
});
appRouter.post("/shop/buy", requireAuth, async (req, res) => {
  try {
    const itemId = typeof req.body?.itemId === "string" ? req.body.itemId : "";
    const idempotencyKey = req.headers["idempotency-key"] || (typeof req.body?.idempotencyKey === "string" ? req.body.idempotencyKey : void 0);
    const userId = req.auth?.userId || "usr_guest_demo";
    const result = await economyService.buyShopItem({
      userId,
      itemId,
      idempotencyKey
    });
    res.json(result);
  } catch (err) {
    if (err instanceof EconomyError) {
      res.status(err.status).json({ error: err.message, code: err.code });
      return;
    }
    console.error("Shop buy error:", err);
    res.status(500).json({ error: "Lỗi máy chủ khi mua vật phẩm." });
  }
});
appRouter.post("/shop/equip", requireAuth, async (req, res) => {
  try {
    const itemId = typeof req.body?.itemId === "string" ? req.body.itemId : "";
    const profile = req.auth.profile;
    const { admin } = getSupabaseClients();
    const { data: item } = await admin.from("shop_items").select("*").eq("id", itemId).maybeSingle();
    if (!item || !profile.inventory_item_ids.includes(item.id)) {
      res.status(400).json({ error: "Bạn chưa sở hữu vật phẩm này." });
      return;
    }
    const patch = {};
    if (item.category === "avatar_frame") {
      patch.equipped_avatar_frame = profile.equipped_avatar_frame === item.id ? null : item.id;
    } else if (item.category === "chat_bg") {
      patch.equipped_chat_bg = profile.equipped_chat_bg === item.id ? null : item.id;
    } else if (item.category === "bird_skin") {
      patch.equipped_bird_skin = profile.equipped_bird_skin === item.id ? "skin_snow" : item.id;
    } else if (item.category === "season_effect") {
      patch.equipped_season_effect = profile.equipped_season_effect === item.id ? null : item.id;
    }
    await admin.from("profiles").update(patch).eq("id", req.auth.userId);
    res.json({ ok: true });
  } catch (err) {
    console.error("Equip error:", err);
    res.status(500).json({ error: "Lỗi máy chủ." });
  }
});
appRouter.post("/vip/purchase", requireAuth, async (req, res) => {
  try {
    const planId = req.body?.planId;
    const idempotencyKey = req.headers["idempotency-key"] || (typeof req.body?.idempotencyKey === "string" ? req.body.idempotencyKey : void 0);
    const userId = req.auth?.userId || "usr_guest_demo";
    const result = await economyService.purchaseVip({
      userId,
      planId,
      idempotencyKey
    });
    res.json(result);
  } catch (err) {
    if (err instanceof EconomyError) {
      res.status(err.status).json({ error: err.message, code: err.code });
      return;
    }
    console.error("VIP error:", err);
    res.status(500).json({ error: "Lỗi máy chủ khi đăng ký VIP." });
  }
});
appRouter.post("/quests/checkin", requireAuth, async (req, res) => {
  const { admin } = getSupabaseClients();
  const nextQuests = { ...req.auth.profile.quests, dailyCheckInDone: true };
  await admin.from("profiles").update({ quests: nextQuests }).eq("id", req.auth.userId);
  res.json({ ok: true, quests: nextQuests });
});
appRouter.post("/quests/recommend", requireAuth, async (req, res) => {
  const { admin } = getSupabaseClients();
  const nextQuests = {
    ...req.auth.profile.quests,
    weeklyRecommendCount: (req.auth.profile.quests.weeklyRecommendCount || 0) + 1
  };
  await admin.from("profiles").update({ quests: nextQuests }).eq("id", req.auth.userId);
  res.json({ ok: true, quests: nextQuests });
});
appRouter.post("/quests/invite", requireAuth, async (req, res) => {
  const raw = typeof req.body?.code === "string" ? req.body.code.trim().toUpperCase() : "";
  const myCode = `MINT-${req.auth.userId.slice(-4).toUpperCase()}`;
  if (raw.length < 5) {
    res.status(400).json({ error: "Mã mời phải có ít nhất 5 ký tự." });
    return;
  }
  if (raw === myCode) {
    res.status(400).json({ error: "Không thể dùng chính mã mời của bạn." });
    return;
  }
  if (req.auth.profile.quests.inviteFriendUsed) {
    res.status(400).json({ error: "Bạn đã sử dụng mã mời trước đó rồi." });
    return;
  }
  const { admin } = getSupabaseClients();
  const nextQuests = { ...req.auth.profile.quests, inviteFriendUsed: true };
  await admin.from("profiles").update({ quests: nextQuests }).eq("id", req.auth.userId);
  res.json({ ok: true, quests: nextQuests });
});
appRouter.post("/quests/claim", requireAuth, async (req, res) => {
  try {
    const questId = typeof req.body?.questId === "string" ? req.body.questId : "";
    const idempotencyKey = req.headers["idempotency-key"] || (typeof req.body?.idempotencyKey === "string" ? req.body.idempotencyKey : void 0);
    const userId = req.auth?.userId || "usr_guest_demo";
    const result = await economyService.claimQuestReward({
      userId,
      questId,
      idempotencyKey
    });
    res.json(result);
  } catch (err) {
    if (err instanceof EconomyError) {
      res.status(err.status).json({ error: err.message, code: err.code });
      return;
    }
    console.error("Claim quest error:", err);
    res.status(500).json({ error: "Lỗi máy chủ khi nhận thưởng nhiệm vụ." });
  }
});
appRouter.post("/creator/apply", requireAuth, async (req, res) => {
  const penName = typeof req.body?.penName === "string" ? req.body.penName.trim() : "";
  const specialty = typeof req.body?.specialty === "string" ? req.body.specialty.trim() : "";
  if (!penName || !specialty) {
    res.status(400).json({ error: "Vui lòng nhập bút danh và thế mạnh sáng tạo." });
    return;
  }
  const { admin } = getSupabaseClients();
  await admin.from("creator_applications").upsert({
    user_id: req.auth.userId,
    status: "pending",
    pen_name: penName,
    specialty,
    applied_at: (/* @__PURE__ */ new Date()).toISOString()
  });
  res.json({ ok: true });
});
appRouter.post("/creator/claim", requireAuth, async (req, res) => {
  try {
    const { admin } = getSupabaseClients();
    const userId = req.auth.userId;
    const [{ data: cr }, { data: chars }] = await Promise.all([
      admin.from("creator_applications").select("*").eq("user_id", userId).maybeSingle(),
      admin.from("characters").select("gifts_count, chats_count").eq("creator_id", userId)
    ]);
    if (!cr || cr.status !== "approved") {
      res.status(400).json({ error: "Hồ sơ Nhà Sáng Tạo chưa được duyệt." });
      return;
    }
    const totalGifts = (chars || []).reduce((sum, c) => sum + (c.gifts_count || 0), 0);
    const totalChats = (chars || []).reduce((sum, c) => sum + (c.chats_count || 0), 0);
    const charsCount = (chars || []).length;
    const grossDiamonds = Math.max(
      charsCount > 0 ? 20 : 0,
      totalGifts * 4 + Math.floor(totalChats / 20) + charsCount * 10
    );
    const totalShare = Math.floor(grossDiamonds * CREATOR_SHARE_PERCENT / 100);
    const available = Math.max(0, totalShare - (cr.claimed_earnings_diamonds || 0));
    if (available <= 0) {
      res.status(400).json({ error: "Hiện chưa có thu nhập khả dụng để rút." });
      return;
    }
    const prevClaimed = cr.claimed_earnings_diamonds;
    // Chỉ ghi khi số đã rút chưa bị request khác thay đổi (chống rút lặp).
    const lock = admin.from("creator_applications").update({ claimed_earnings_diamonds: (prevClaimed || 0) + available }).eq("user_id", userId);
    const { data: locked, error: lockErr } = await (prevClaimed == null ? lock.is("claimed_earnings_diamonds", null) : lock.eq("claimed_earnings_diamonds", prevClaimed)).select("user_id");
    if (lockErr) throw lockErr;
    if (!locked?.length) {
      res.status(409).json({ error: "Yêu cầu rút đang được xử lý, vui lòng thử lại." });
      return;
    }
    const { data: prof, error: profErr } = await admin.from("profiles").select("diamonds").eq("id", userId).single();
    if (profErr) throw profErr;
    const nextDiamonds = (prof.diamonds || 0) + available;
    await Promise.all([
      admin.from("profiles").update({ diamonds: nextDiamonds }).eq("id", userId),
      admin.from("transactions").insert({
        user_id: userId,
        code: generateTxCode(),
        type: "creator",
        description: `Thu nhập Nhà Sáng Tạo (${CREATOR_SHARE_PERCENT}%)`,
        amount_delta: available,
        currency: "diamonds",
        status: "success",
        balance_after: nextDiamonds
      })
    ]);
    res.json({ ok: true, diamonds: nextDiamonds, claimed: available });
  } catch (err) {
    console.error("Creator claim error:", err);
    res.status(500).json({ error: "Lỗi máy chủ." });
  }
});
appRouter.post("/forum/posts", requireAuth, async (req, res) => {
  const title = typeof req.body?.title === "string" ? req.body.title.trim() : "";
  const content = typeof req.body?.content === "string" ? req.body.content.trim() : "";
  const category = req.body?.category || "Thảo luận";
  if (!title || !content) {
    res.status(400).json({ error: "Vui lòng nhập tiêu đề và nội dung bài viết." });
    return;
  }
  const { admin } = getSupabaseClients();
  const { data } = await admin.from("forum_posts").insert({
    author_id: req.auth.userId,
    author_name: req.auth.profile.name,
    title,
    category,
    content
  }).select("*").single();
  res.json({ ok: true, post: data });
});
appRouter.post("/forum/posts/:id/like", requireAuth, async (req, res) => {
  const { admin } = getSupabaseClients();
  const postId = req.params.id;
  const userId = req.auth.userId;
  const [{ data: existing }, { data: post }] = await Promise.all([
    admin.from("forum_post_likes").select("*").eq("user_id", userId).eq("post_id", postId).maybeSingle(),
    admin.from("forum_posts").select("likes").eq("id", postId).maybeSingle()
  ]);
  if (!post) {
    res.status(404).json({ error: "Không tìm thấy bài viết." });
    return;
  }
  if (existing) {
    await admin.from("forum_post_likes").delete().eq("user_id", userId).eq("post_id", postId);
    await admin.from("forum_posts").update({ likes: Math.max(0, post.likes - 1) }).eq("id", postId);
  } else {
    await admin.from("forum_post_likes").insert({ user_id: userId, post_id: postId });
    await admin.from("forum_posts").update({ likes: post.likes + 1 }).eq("id", postId);
  }
  res.json({ ok: true });
});
appRouter.post("/forum/posts/:id/comments", requireAuth, async (req, res) => {
  const content = typeof req.body?.content === "string" ? req.body.content.trim() : "";
  if (!content) {
    res.status(400).json({ error: "Vui lòng nhập nội dung bình luận." });
    return;
  }
  const { admin } = getSupabaseClients();
  await admin.from("forum_comments").insert({
    post_id: req.params.id,
    author_id: req.auth.userId,
    author_name: req.auth.profile.name,
    content
  });
  res.json({ ok: true });
});
appRouter.post("/forum/posts/:id/report", requireAuth, async (req, res) => {
  const reason = typeof req.body?.reason === "string" ? req.body.reason.trim() : "";
  if (!reason) {
    res.status(400).json({ error: "Vui lòng nhập lý do báo cáo." });
    return;
  }
  const { admin } = getSupabaseClients();
  const { data: post } = await admin.from("forum_posts").select("id, title").eq("id", req.params.id).maybeSingle();
  if (!post) {
    res.status(404).json({ error: "Không tìm thấy bài viết." });
    return;
  }
  await admin.from("forum_reports").insert({
    post_id: post.id,
    post_title: post.title,
    reporter_id: req.auth.userId,
    reporter_name: req.auth.profile.name,
    reason
  });
  res.json({ ok: true });
});
appRouter.get("/couple/state", requireAuth, async (req, res) => {
  try {
    const couple = await coupleService.getState(req.auth);
    res.json({ ok: true, couple });
  } catch (err) {
    if (err instanceof CoupleError) {
      res.status(err.status).json({ error: err.message, code: err.code });
      return;
    }
    res.status(500).json({ error: "Không thể tải dữ liệu Couple." });
  }
});

appRouter.post("/couple/invite", requireAuth, async (req, res) => {
  try {
    const partnerName = typeof req.body?.partnerName === "string" ? req.body.partnerName : "";
    const partnerHandle = typeof req.body?.partnerHandle === "string" ? req.body.partnerHandle : "";
    const couple = await coupleService.sendInvite(req.auth, partnerName, partnerHandle);
    res.json({ ok: true, couple });
  } catch (err) {
    if (err instanceof CoupleError) {
      res.status(err.status).json({ error: err.message, code: err.code });
      return;
    }
    res.status(500).json({ error: "Không thể gửi lời mời Couple." });
  }
});

appRouter.post("/couple/accept", requireAuth, async (req, res) => {
  try {
    const inviteId = typeof req.body?.inviteId === "string" ? req.body.inviteId.trim() : "";
    const couple = await coupleService.acceptInvite(req.auth, inviteId || undefined);
    res.json({ ok: true, couple });
  } catch (err) {
    if (err instanceof CoupleError) {
      res.status(err.status).json({ error: err.message, code: err.code });
      return;
    }
    res.status(500).json({ error: "Không thể chấp nhận lời mời Couple." });
  }
});

appRouter.post("/couple/decline", requireAuth, async (req, res) => {
  try {
    const inviteId = typeof req.body?.inviteId === "string" ? req.body.inviteId.trim() : "";
    const mode = typeof req.body?.mode === "string" ? req.body.mode : "auto";
    const couple = await coupleService.declineOrCancel(req.auth, inviteId || undefined, mode);
    res.json({ ok: true, couple });
  } catch (err) {
    if (err instanceof CoupleError) {
      res.status(err.status).json({ error: err.message, code: err.code });
      return;
    }
    res.status(500).json({ error: "Không thể cập nhật lời mời Couple." });
  }
});

appRouter.post("/couple/disconnect", requireAuth, async (req, res) => {
  try {
    const couple = await coupleService.declineOrCancel(req.auth, undefined, "disconnect");
    res.json({ ok: true, couple });
  } catch (err) {
    if (err instanceof CoupleError) {
      res.status(err.status).json({ error: err.message, code: err.code });
      return;
    }
    res.status(500).json({ error: "Không thể ngắt kết nối Couple." });
  }
});

appRouter.post("/couple/tasks/complete", requireAuth, async (req, res) => {
  try {
    const taskId = typeof req.body?.taskId === "string" ? req.body.taskId.trim() : "";
    const note = typeof req.body?.note === "string" ? req.body.note : "";
    const result = await coupleService.completeTask(req.auth, taskId, note);
    res.json({ ok: true, ...result });
  } catch (err) {
    if (err instanceof CoupleError) {
      res.status(err.status).json({ error: err.message, code: err.code });
      return;
    }
    res.status(500).json({ error: "Không thể hoàn thành nhiệm vụ Couple." });
  }
});

appRouter.post("/couple/greeting", requireAuth, async (req, res) => {
  try {
    const result = await coupleService.completeTask(req.auth, "daily_checkin", "");
    res.json({ ok: true, ...result });
  } catch (err) {
    if (err instanceof CoupleError && err.code === "ALREADY_COMPLETED") {
      const couple = await coupleService.getState(req.auth);
      res.json({ ok: true, couple });
      return;
    }
    if (err instanceof CoupleError) {
      res.status(err.status).json({ error: err.message, code: err.code });
      return;
    }
    res.status(500).json({ error: "Không thể điểm danh Couple." });
  }
});
appRouter.post("/notifications/read-all", requireAuth, async (req, res) => {
  const { admin } = getSupabaseClients();
  await admin.from("notifications").update({ read: true }).eq("user_id", req.auth.userId);
  res.json({ ok: true });
});
appRouter.post("/notifications/:id/read", requireAuth, async (req, res) => {
  const { admin } = getSupabaseClients();
  await admin.from("notifications").update({ read: true }).eq("id", req.params.id).eq("user_id", req.auth.userId);
  res.json({ ok: true });
});
appRouter.delete("/notifications/read", requireAuth, async (req, res) => {
  const { admin } = getSupabaseClients();
  await admin.from("notifications").delete().eq("user_id", req.auth.userId).eq("read", true);
  res.json({ ok: true });
});
const ALLOWED_TIKTOK_HOSTS = new Set([
  "vt.tiktok.com",
  "vm.tiktok.com",
  "t.tiktok.com",
  "tiktok.com",
  "www.tiktok.com",
  "m.tiktok.com"
]);
function extractTikTokInfoFromUrl(urlStr) {
  try {
    const u = new URL(urlStr);
    if (u.protocol !== "https:" || !ALLOWED_TIKTOK_HOSTS.has(u.hostname.toLowerCase())) {
      return null;
    }
    const pathMatch = u.pathname.match(/\/(?:video|photo|v|embed\/v2|player\/v1|share\/video)\/(\d{15,22})/);
    const queryId = u.searchParams.get("item_id") || u.searchParams.get("share_item_id");
    const id = pathMatch?.[1] || (queryId && /^\d{15,22}$/.test(queryId) ? queryId : null);
    if (!id) return null;
    const authorMatch = u.pathname.match(/\/(@[A-Za-z0-9_.]+)/);
    return {
      id,
      author: authorMatch?.[1] || "",
      url: `https://www.tiktok.com/${authorMatch?.[1] ? `${authorMatch[1]}/` : ""}video/${id}`
    };
  } catch {
    return null;
  }
}
async function fetchTikTokOembed(targetUrl, signal) {
  try {
    const oembedUrl = `https://www.tiktok.com/oembed?url=${encodeURIComponent(targetUrl)}`;
    const res = await fetch(oembedUrl, {
      method: "GET",
      signal,
      headers: { "User-Agent": "Mozilla/5.0" }
    });
    if (!res.ok) return null;
    const data = await res.json().catch(() => null);
    if (!data || typeof data !== "object") return null;
    const rawId = String(data.embed_product_id || "");
    const htmlMatch = String(data.html || "").match(/player\/v1\/(\d{15,22})/);
    const id = /^\d{15,22}$/.test(rawId) ? rawId : htmlMatch?.[1] || null;
    if (!id) return null;
    const title = typeof data.title === "string" ? data.title.trim() : "";
    const author = typeof data.author_name === "string" ? data.author_name.trim() : "";
    return { id, title, author };
  } catch {
    return null;
  }
}
function cleanTikTokCaption(rawTitle, musicInfo, authorObj) {
  const raw = String(rawTitle || "").replace(/\s+/g, " ").trim();
  const withoutTags = raw.replace(/#[^\s#]+/g, " ").replace(/\s+/g, " ").trim().replace(/[♪🎵🎶|/\-–—,:;]+$/g, "").trim();
  const musicTitle = String(musicInfo?.title || "").trim();
  const musicAuthor = String(musicInfo?.author || "").trim();
  const isGenericSound = /^(?:original sound|nhạc nền|âm thanh gốc|sonido original|som original|suara asli|оригинальный звук)/i.test(musicTitle);

  if (withoutTags && withoutTags.length >= 2) {
    return withoutTags.slice(0, 64);
  }
  if (musicTitle && !isGenericSound) {
    return musicAuthor && !musicTitle.toLowerCase().includes(musicAuthor.toLowerCase())
      ? `${musicTitle} — ${musicAuthor}`.slice(0, 64)
      : musicTitle.slice(0, 64);
  }
  const tagWords = raw.replace(/#/g, " ").replace(/\s+/g, " ").trim();
  if (tagWords && tagWords.length >= 2) {
    return tagWords.slice(0, 64);
  }
  if (musicAuthor) return musicAuthor.slice(0, 64);
  const nick = String(authorObj?.nickname || "").trim();
  if (nick) return nick.slice(0, 64);
  return "";
}
function isSafeHttpsAudioUrl(urlStr) {
  try {
    const u = new URL(String(urlStr || "").trim());
    return u.protocol === "https:";
  } catch {
    return false;
  }
}
async function fetchTikTokViaTikwm(targetUrl, signal) {
  try {
    const endpoint = `https://www.tikwm.com/api/?url=${encodeURIComponent(targetUrl)}`;
    const res = await fetch(endpoint, {
      method: "GET",
      signal,
      headers: { "User-Agent": "Mozilla/5.0" }
    });
    if (!res.ok) return null;
    const json = await res.json().catch(() => null);
    if (!json || json.code !== 0 || !json.data || typeof json.data !== "object") return null;
    const d = json.data;
    const id = /^\d{15,22}$/.test(String(d.id || "")) ? String(d.id) : null;
    const rawAudio = d.music || d.music_info?.play || "";
    const audioUrl = isSafeHttpsAudioUrl(rawAudio) ? String(rawAudio) : "";
    const authorNick = String(d.author?.nickname || "").trim();
    const authorHandle = d.author?.unique_id ? `@${String(d.author.unique_id).trim()}` : "";
    const author = authorNick || authorHandle;
    const title = cleanTikTokCaption(d.title, d.music_info, d.author);
    const url = authorHandle && id
      ? `https://www.tiktok.com/${authorHandle}/video/${id}`
      : id
        ? `https://www.tiktok.com/video/${id}`
        : targetUrl;
    if (!id && !audioUrl) return null;
    return { id, url, title, author, audioUrl };
  } catch {
    return null;
  }
}
async function fetchTikTokBotCreator(targetUrl, signal) {
  try {
    const res = await fetch(targetUrl, {
      method: "GET",
      signal,
      headers: { "User-Agent": "facebookexternalhit/1.1" }
    });
    if (!res.ok) return "";
    const html = await res.text();
    const m = html.match(/<title[^>]*>([^<]+)<\/title>/i);
    const rawTitle = (m?.[1] || "").trim();
    const dotMatch = rawTitle.match(/TikTok\s*[·•-]\s*(.+)$/i);
    return dotMatch?.[1]?.trim() || "";
  } catch {
    return "";
  }
}
appRouter.get("/tiktok-resolve", async (req, res) => {
  const rawInput = String(req.query.url || "").trim();
  const urlMatch = rawInput.match(/https?:\/\/[^\s"'<>]+/i);
  const candidate = urlMatch ? urlMatch[0] : /^[a-z0-9.-]*tiktok\.com\//i.test(rawInput) ? `https://${rawInput}` : rawInput;
  if (!candidate || candidate.length > 500) {
    res.status(400).json({ error: "Hãy sao chép nguyên liên kết TikTok rồi dán vào đây nhé." });
    return;
  }
  let currentUrl;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "https:" || !ALLOWED_TIKTOK_HOSTS.has(parsed.hostname.toLowerCase())) {
      res.status(400).json({ error: "Chỉ hỗ trợ liên kết từ TikTok." });
      return;
    }
    currentUrl = parsed.toString();
  } catch {
    res.status(400).json({ error: "Liên kết TikTok chưa đúng định dạng." });
    return;
  }
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 7500);
  try {
    const direct = extractTikTokInfoFromUrl(currentUrl);
    if (!direct) {
      for (let hop = 0; hop < 6; hop++) {
        const response = await fetch(currentUrl, {
          method: "GET",
          redirect: "manual",
          signal: controller.signal,
          headers: { "User-Agent": "Mozilla/5.0" }
        });
        const loc = response.headers.get("location");
        if (!loc || response.status < 300 || response.status >= 400) break;
        const nextUrl = new URL(loc, currentUrl);
        if (nextUrl.protocol !== "https:" || !ALLOWED_TIKTOK_HOSTS.has(nextUrl.hostname.toLowerCase())) {
          break;
        }
        currentUrl = nextUrl.toString();
        if (extractTikTokInfoFromUrl(currentUrl)) break;
      }
    }
    const resolvedInfo = extractTikTokInfoFromUrl(currentUrl);
    const lookupUrl = resolvedInfo?.url || currentUrl;
    const tikwm = await fetchTikTokViaTikwm(lookupUrl, controller.signal);
    if (tikwm?.id || tikwm?.audioUrl) {
      res.json({
        ok: true,
        id: tikwm.id || resolvedInfo?.id || "",
        url: tikwm.url || lookupUrl,
        author: tikwm.author || resolvedInfo?.author || "",
        title: tikwm.title || "",
        audioUrl: tikwm.audioUrl || ""
      });
      return;
    }
    if (resolvedInfo) {
      const [meta, botCreator] = await Promise.all([
        fetchTikTokOembed(resolvedInfo.url, controller.signal),
        fetchTikTokBotCreator(resolvedInfo.url, controller.signal)
      ]);
      res.json({
        ok: true,
        id: resolvedInfo.id,
        url: resolvedInfo.url,
        author: meta?.author || botCreator || resolvedInfo.author,
        title: meta?.title || "",
        audioUrl: ""
      });
      return;
    }
    const oembedFallback = await fetchTikTokOembed(currentUrl, controller.signal);
    if (oembedFallback?.id) {
      res.json({
        ok: true,
        id: oembedFallback.id,
        url: `https://www.tiktok.com/video/${oembedFallback.id}`,
        author: oembedFallback.author,
        title: oembedFallback.title,
        audioUrl: ""
      });
      return;
    }
    res.status(404).json({
      error: "Không mở được link TikTok này (link có thể bị thiếu ký tự hoặc video không công khai). Bạn hãy bấm Sao chép liên kết lại rồi dán vào nhé."
    });
  } catch {
    res.status(502).json({ error: "Không kết nối được tới TikTok. Bạn thử lại sau vài giây nhé." });
  } finally {
    clearTimeout(timeoutId);
  }
});
export {
  appRouter
};
