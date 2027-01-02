import crypto from "crypto";
import {
  COUPLE_ACHIEVEMENTS_CATALOG,
  COUPLE_DAILY_TASKS,
  COUPLE_LEVELS,
  getDailyChallengePrompt,
  normalizeCoupleHandle,
  resolveCoupleLevelInfo
} from "../src/services/coupleConfig.js";
import { formatDateTimeVi, generateTxCode, getSupabaseClients, getSupabaseEnv } from "./supabase.js";

class CoupleError extends Error {
  constructor(message, code = "COUPLE_ERROR", status = 400) {
    super(message);
    this.name = "CoupleError";
    this.code = code;
    this.status = status;
  }
}

const locks = new Map();

async function acquireLock(key) {
  while (locks.has(key)) {
    try {
      await locks.get(key);
    } catch {
      // ignore
    }
  }
  let release;
  const p = new Promise((resolve) => {
    release = resolve;
  });
  locks.set(key, p);
  return () => {
    locks.delete(key);
    release();
  };
}

async function withOrderedLocks(rawKeys, fn) {
  const uniqueKeys = [...new Set(rawKeys.filter(Boolean))].sort();
  const releases = [];
  try {
    for (const k of uniqueKeys) {
      releases.push(await acquireLock(k));
    }
    return await fn();
  } finally {
    for (let i = releases.length - 1; i >= 0; i -= 1) {
      releases[i]();
    }
  }
}

function getTodayDateKeyVn(offsetDays = 0) {
  const now = new Date(Date.now() + 7 * 60 * 60 * 1000 + offsetDays * 86400 * 1000);
  return now.toISOString().slice(0, 10);
}

function isMissingTableError(err) {
  if (!err) return false;
  return err.code === "PGRST205" || err.code === "42P01" || String(err.message || "").includes("schema cache");
}

function buildFallbackStore() {
  const g = globalThis;
  if (!g.__mintoriCoupleFallbackStore) {
    g.__mintoriCoupleFallbackStore = {
      couples: [],
      members: [],
      invites: [],
      completions: [],
      history: [],
      achievements: [],
      goldByUser: new Map()
    };
  }
  return g.__mintoriCoupleFallbackStore;
}

function formatDateVi(iso) {
  const d = iso ? new Date(iso) : new Date();
  if (Number.isNaN(d.getTime())) return new Date().toLocaleDateString("vi-VN");
  return d.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" });
}

function mapCouplePayload({
  userId,
  coupleRow,
  memberRows,
  incomingInvites,
  outgoingInvite,
  tasks,
  todayCompletions,
  totalCompletionsCount,
  unlockedAchievements,
  historyRows,
  todayKey,
  schemaMode
}) {
  const normalizedTasks = tasks.map((t) => {
    const myDone = todayCompletions.find((c) => c.task_id === t.id && c.user_id === userId);
    const partnerDone = todayCompletions.find((c) => c.task_id === t.id && c.user_id !== userId);
    const cfg = COUPLE_DAILY_TASKS.find((d) => d.id === t.id) || {};
    return {
      id: t.id,
      title: t.title,
      description: t.description,
      rewardXp: Number(t.reward_xp ?? cfg.rewardXp ?? 15),
      rewardGold: Number(t.reward_gold ?? cfg.rewardGold ?? 10),
      requiresNote: Boolean(cfg.requiresNote),
      notePlaceholder: cfg.notePlaceholder || "",
      actionLabel: cfg.actionLabel || "Hoàn thành",
      doneLabel: cfg.doneLabel || "Đã hoàn thành hôm nay",
      completedByMeToday: Boolean(myDone),
      completedByPartnerToday: Boolean(partnerDone),
      myCompletedAt: myDone ? formatDateTimeVi(myDone.completed_at) : null,
      dailyPrompt: t.id === "daily_challenge" ? getDailyChallengePrompt(todayKey) : null
    };
  });

  if (!coupleRow) {
    const firstIncoming = incomingInvites[0] || null;
    const status = firstIncoming
      ? "incoming_pending"
      : outgoingInvite
        ? "outgoing_pending"
        : "single";

    return {
      status,
      coupleId: null,
      partnerName: firstIncoming?.senderName || outgoingInvite?.recipientName || "",
      partnerHandle: firstIncoming?.senderHandle || outgoingInvite?.recipientHandle || "",
      intimacyPoints: 0,
      xp: 0,
      level: 1,
      levelName: COUPLE_LEVELS[0].name,
      levelBadge: COUPLE_LEVELS[0].badge,
      nextLevel: COUPLE_LEVELS[1],
      progressPct: 0,
      xpToNext: COUPLE_LEVELS[1].minXp,
      streakDays: 0,
      pairedAt: null,
      startedAtIso: null,
      lastDailyGreetingDate: null,
      members: [],
      selfMember: null,
      partnerMember: null,
      incomingInvites,
      outgoingInvite,
      tasks: normalizedTasks,
      achievements: [],
      history: [],
      schemaMode
    };
  }

  const levelInfo = resolveCoupleLevelInfo(coupleRow.xp);
  const selfMemberRaw = memberRows.find((m) => m.user_id === userId) || memberRows[0] || null;
  const partnerMemberRaw = memberRows.find((m) => m.user_id !== userId) || null;

  const mapMember = (m) =>
    m
      ? {
          userId: m.user_id,
          name: m.display_name,
          handle: m.handle,
          avatarUrl: m.avatar_url || null,
          role: m.role,
          joinedAt: formatDateVi(m.joined_at)
        }
      : null;

  const selfMember = mapMember(selfMemberRaw);
  const partnerMember = mapMember(partnerMemberRaw);

  const unlockedMap = new Map(unlockedAchievements.map((a) => [a.achievement_key, a]));
  const achievements = COUPLE_ACHIEVEMENTS_CATALOG.map((item) => {
    const unlocked = unlockedMap.get(item.key);
    let current = 0;
    if (item.metric === "connected") current = 1;
    else if (item.metric === "streakDays") current = Number(coupleRow.streak_days || 0);
    else if (item.metric === "level") current = levelInfo.current.level;
    else if (item.metric === "xp") current = levelInfo.xp;
    else if (item.metric === "tasksCount") current = Number(totalCompletionsCount || 0);

    const progressPct = Math.min(100, Math.max(0, Math.round((current / item.target) * 100)));
    return {
      key: item.key,
      title: item.title,
      badgeTitle: item.badgeTitle,
      description: item.description,
      target: item.target,
      current: Math.min(item.target, current),
      progressPct,
      unlocked: Boolean(unlocked),
      unlockedAt: unlocked ? formatDateTimeVi(unlocked.unlocked_at) : null
    };
  });

  const history = historyRows.map((h) => ({
    id: h.id,
    eventType: h.event_type,
    title: h.title,
    description: h.description || "",
    xpDelta: Number(h.xp_delta || 0),
    goldDelta: Number(h.gold_delta || 0),
    levelReached: h.level_reached ?? null,
    achievementKey: h.achievement_key ?? null,
    createdAt: formatDateTimeVi(h.created_at)
  }));

  return {
    status: "paired",
    coupleId: coupleRow.id,
    partnerName: partnerMember?.name || "Bạn đồng hành",
    partnerHandle: partnerMember?.handle || "@mintori.couple",
    intimacyPoints: levelInfo.xp,
    xp: levelInfo.xp,
    level: levelInfo.current.level,
    levelName: levelInfo.current.name,
    levelBadge: levelInfo.current.badge,
    nextLevel: levelInfo.next,
    progressPct: levelInfo.progressPct,
    xpToNext: levelInfo.xpToNext,
    streakDays: Number(coupleRow.streak_days || 1),
    pairedAt: formatDateVi(coupleRow.started_at),
    startedAtIso: coupleRow.started_at,
    lastDailyGreetingDate: todayCompletions.some((c) => c.task_id === "daily_checkin" && c.user_id === userId)
      ? todayKey
      : null,
    members: [selfMember, partnerMember].filter(Boolean),
    selfMember,
    partnerMember,
    incomingInvites,
    outgoingInvite: null,
    tasks: normalizedTasks,
    achievements,
    history,
    schemaMode
  };
}

async function detectSchemaMode(admin) {
  const env = getSupabaseEnv();
  if (!env.configured) return "memory";
  const { error } = await admin.from("couples").select("id").limit(1);
  if (isMissingTableError(error)) return "fallback";
  if (error) return "fallback";
  return "supabase";
}

async function insertNotificationSafe(admin, userId, title, message, category = "system") {
  if (!userId || userId.startsWith("partner_placeholder_")) return;
  try {
    const env = getSupabaseEnv();
    if (!env.configured) return;
    await admin.from("notifications").insert({
      user_id: userId,
      title,
      message,
      category,
      read: false
    });
  } catch {
    // non-fatal
  }
}

async function awardUserGold(admin, authUser, goldDelta, description) {
  if (!goldDelta || goldDelta <= 0) return Number(authUser.profile?.gold || 0);
  const env = getSupabaseEnv();
  if (!env.configured) {
    const store = buildFallbackStore();
    const current = store.goldByUser.has(authUser.userId)
      ? store.goldByUser.get(authUser.userId)
      : Number(authUser.profile?.gold || 500);
    const nextGold = current + goldDelta;
    store.goldByUser.set(authUser.userId, nextGold);
    return nextGold;
  }

  const { data: freshProfile } = await admin
    .from("profiles")
    .select("gold")
    .eq("id", authUser.userId)
    .maybeSingle();

  const currentGold = Number(freshProfile?.gold ?? authUser.profile?.gold ?? 0);
  const nextGold = Math.max(0, currentGold + goldDelta);

  await Promise.all([
    admin.from("profiles").update({ gold: nextGold }).eq("id", authUser.userId),
    admin.from("transactions").insert({
      user_id: authUser.userId,
      code: generateTxCode(),
      type: "quest",
      description,
      amount_delta: goldDelta,
      currency: "gold",
      status: "success",
      balance_after: nextGold
    })
  ]);

  return nextGold;
}

async function getSupabaseActiveCoupleId(admin, userId) {
  const { data, error } = await admin
    .from("couple_members")
    .select("couple_id")
    .eq("user_id", userId)
    .eq("status", "active")
    .maybeSingle();
  if (error) {
    if (isMissingTableError(error)) return { missing: true, coupleId: null };
    throw error;
  }
  return { missing: false, coupleId: data?.couple_id || null };
}

async function syncFallbackLinkToSupabase(admin, userId, payload) {
  const env = getSupabaseEnv();
  if (!env.configured) return;
  try {
    await admin.from("couple_links").upsert({
      user_id: userId,
      status: payload.status === "paired" ? "paired" : payload.status === "outgoing_pending" ? "outgoing_pending" : payload.status === "incoming_pending" ? "incoming_pending" : "single",
      partner_name: payload.partnerName || "",
      partner_handle: payload.partnerHandle || "",
      intimacy_points: Number(payload.xp || 0),
      paired_at: payload.pairedAt || null,
      last_daily_greeting_date: payload.lastDailyGreetingDate || null
    });
  } catch {
    // ignore if couple_links unavailable
  }
}

async function evaluateAndUnlockAchievementsSupabase(admin, coupleId, coupleRow, levelInfo, totalTasksCount, memberUserIds) {
  const { data: existingRows } = await admin
    .from("couple_achievements")
    .select("achievement_key")
    .eq("couple_id", coupleId);

  const unlockedSet = new Set((existingRows || []).map((r) => r.achievement_key));
  const newlyUnlocked = [];

  for (const item of COUPLE_ACHIEVEMENTS_CATALOG) {
    if (unlockedSet.has(item.key)) continue;
    let current = 0;
    if (item.metric === "connected") current = 1;
    else if (item.metric === "streakDays") current = Number(coupleRow.streak_days || 0);
    else if (item.metric === "level") current = levelInfo.current.level;
    else if (item.metric === "xp") current = levelInfo.xp;
    else if (item.metric === "tasksCount") current = Number(totalTasksCount || 0);

    if (current >= item.target) {
      const { error } = await admin.from("couple_achievements").insert({
        couple_id: coupleId,
        achievement_key: item.key,
        title: item.title,
        badge_title: item.badgeTitle,
        description: item.description
      });
      if (!error) {
        newlyUnlocked.push(item);
        await admin.from("couple_xp_history").insert({
          couple_id: coupleId,
          event_type: "achievement_unlocked",
          title: `Mở khóa thành tựu: ${item.title}`,
          description: `Danh hiệu "${item.badgeTitle}" — ${item.description}`,
          xp_delta: 0,
          gold_delta: 0,
          achievement_key: item.key
        });
        for (const uid of memberUserIds) {
          await insertNotificationSafe(
            admin,
            uid,
            "Thành tựu Couple mới!",
            `Hai bạn vừa mở khóa "${item.title}" và nhận danh hiệu "${item.badgeTitle}".`,
            "system"
          );
        }
      }
    }
  }

  return newlyUnlocked;
}

function evaluateAndUnlockAchievementsFallback(store, coupleId, coupleRow, levelInfo, totalTasksCount) {
  const existingSet = new Set(
    store.achievements.filter((a) => a.couple_id === coupleId).map((a) => a.achievement_key)
  );
  const newlyUnlocked = [];
  const nowIso = new Date().toISOString();

  for (const item of COUPLE_ACHIEVEMENTS_CATALOG) {
    if (existingSet.has(item.key)) continue;
    let current = 0;
    if (item.metric === "connected") current = 1;
    else if (item.metric === "streakDays") current = Number(coupleRow.streak_days || 0);
    else if (item.metric === "level") current = levelInfo.current.level;
    else if (item.metric === "xp") current = levelInfo.xp;
    else if (item.metric === "tasksCount") current = Number(totalTasksCount || 0);

    if (current >= item.target) {
      store.achievements.push({
        id: crypto.randomUUID(),
        couple_id: coupleId,
        achievement_key: item.key,
        title: item.title,
        badge_title: item.badgeTitle,
        description: item.description,
        unlocked_at: nowIso
      });
      store.history.unshift({
        id: crypto.randomUUID(),
        couple_id: coupleId,
        actor_user_id: null,
        event_type: "achievement_unlocked",
        title: `Mở khóa thành tựu: ${item.title}`,
        description: `Danh hiệu "${item.badgeTitle}" — ${item.description}`,
        xp_delta: 0,
        gold_delta: 0,
        level_reached: null,
        achievement_key: item.key,
        created_at: nowIso
      });
      newlyUnlocked.push(item);
    }
  }
  return newlyUnlocked;
}

export const coupleService = {
  async getState(authUser) {
    const env = getSupabaseEnv();
    const admin = env.configured ? getSupabaseClients().admin : null;
    const schemaMode = admin ? await detectSchemaMode(admin) : "memory";
    const todayKey = getTodayDateKeyVn(0);
    const selfHandle = normalizeCoupleHandle(authUser.profile?.handle);

    if (schemaMode === "supabase" && admin) {
      const { coupleId } = await getSupabaseActiveCoupleId(admin, authUser.userId);

      const { data: catalogRows } = await admin
        .from("couple_tasks")
        .select("*")
        .eq("active", true)
        .order("sort_order", { ascending: true });
      const tasks = catalogRows && catalogRows.length > 0
        ? catalogRows
        : COUPLE_DAILY_TASKS.map((t, i) => ({
            id: t.id,
            title: t.title,
            description: t.description,
            reward_xp: t.rewardXp,
            reward_gold: t.rewardGold,
            sort_order: i + 1
          }));

      if (!coupleId) {
        const [{ data: outRows }, { data: inByIdRows }, { data: inByHandleRows }] = await Promise.all([
          admin
            .from("couple_invites")
            .select("*")
            .eq("sender_id", authUser.userId)
            .eq("status", "pending")
            .order("created_at", { ascending: false })
            .limit(1),
          admin
            .from("couple_invites")
            .select("*")
            .eq("recipient_id", authUser.userId)
            .eq("status", "pending")
            .order("created_at", { ascending: false }),
          selfHandle
            ? admin
                .from("couple_invites")
                .select("*")
                .ilike("recipient_handle", selfHandle)
                .eq("status", "pending")
                .order("created_at", { ascending: false })
            : Promise.resolve({ data: [] })
        ]);

        const seenInviteIds = new Set();
        const incomingInvites = [...(inByIdRows || []), ...(inByHandleRows || [])]
          .filter((inv) => {
            if (inv.sender_id === authUser.userId) return false;
            if (seenInviteIds.has(inv.id)) return false;
            seenInviteIds.add(inv.id);
            return true;
          })
          .map((inv) => ({
            id: inv.id,
            senderId: inv.sender_id,
            senderName: inv.sender_name,
            senderHandle: inv.sender_handle,
            recipientName: inv.recipient_name,
            recipientHandle: inv.recipient_handle,
            createdAt: formatDateTimeVi(inv.created_at)
          }));

        const outRaw = outRows?.[0] || null;
        const outgoingInvite = outRaw
          ? {
              id: outRaw.id,
              recipientName: outRaw.recipient_name,
              recipientHandle: outRaw.recipient_handle,
              createdAt: formatDateTimeVi(outRaw.created_at)
            }
          : null;

        return mapCouplePayload({
          userId: authUser.userId,
          coupleRow: null,
          memberRows: [],
          incomingInvites,
          outgoingInvite,
          tasks,
          todayCompletions: [],
          totalCompletionsCount: 0,
          unlockedAchievements: [],
          historyRows: [],
          todayKey,
          schemaMode
        });
      }

      const [
        { data: coupleRow },
        { data: memberRows },
        { data: todayCompRows },
        { count: totalCompCount },
        { data: achRows },
        { data: histRows }
      ] = await Promise.all([
        admin.from("couples").select("*").eq("id", coupleId).eq("status", "active").maybeSingle(),
        admin.from("couple_members").select("*").eq("couple_id", coupleId).eq("status", "active"),
        admin.from("couple_task_completions").select("*").eq("couple_id", coupleId).eq("task_date", todayKey),
        admin.from("couple_task_completions").select("id", { count: "exact", head: true }).eq("couple_id", coupleId),
        admin.from("couple_achievements").select("*").eq("couple_id", coupleId).order("unlocked_at", { ascending: false }),
        admin.from("couple_xp_history").select("*").eq("couple_id", coupleId).order("created_at", { ascending: false }).limit(50)
      ]);

      return mapCouplePayload({
        userId: authUser.userId,
        coupleRow,
        memberRows: memberRows || [],
        incomingInvites: [],
        outgoingInvite: null,
        tasks,
        todayCompletions: todayCompRows || [],
        totalCompletionsCount: totalCompCount || 0,
        unlockedAchievements: achRows || [],
        historyRows: histRows || [],
        todayKey,
        schemaMode
      });
    }

    // Fallback store (when 7 normalized tables are not yet created in Supabase or local mode)
    const store = buildFallbackStore();
    const activeMembership = store.members.find((m) => m.user_id === authUser.userId && m.status === "active");
    let coupleRow = activeMembership
      ? store.couples.find((c) => c.id === activeMembership.couple_id && c.status === "active")
      : null;

    // Hydrate existing legacy couple_links if user was already paired before migration
    if (!coupleRow && admin) {
      const { data: legacy } = await admin.from("couple_links").select("*").eq("user_id", authUser.userId).maybeSingle();
      if (legacy && legacy.status === "paired") {
        const coupleId = crypto.randomUUID();
        const nowIso = new Date().toISOString();
        const xp = Math.max(0, Number(legacy.intimacy_points || 0));
        const lvl = resolveCoupleLevelInfo(xp).current.level;
        coupleRow = {
          id: coupleId,
          status: "active",
          xp,
          level: lvl,
          streak_days: 1,
          last_streak_date: legacy.last_daily_greeting_date || null,
          started_at: nowIso,
          updated_at: nowIso
        };
        store.couples.push(coupleRow);
        store.members.push(
          {
            id: crypto.randomUUID(),
            couple_id: coupleId,
            user_id: authUser.userId,
            display_name: authUser.profile.name,
            handle: authUser.profile.handle,
            avatar_url: authUser.profile.avatar_url || null,
            role: "initiator",
            status: "active",
            joined_at: nowIso
          },
          {
            id: crypto.randomUUID(),
            couple_id: coupleId,
            user_id: `partner_placeholder_${coupleId}`,
            display_name: legacy.partner_name || "Bạn đồng hành",
            handle: legacy.partner_handle || "@mintori.couple",
            avatar_url: null,
            role: "partner",
            status: "active",
            joined_at: nowIso
          }
        );
        store.history.unshift({
          id: crypto.randomUUID(),
          couple_id: coupleId,
          actor_user_id: authUser.userId,
          event_type: "connected",
          title: "Kết nối Couple thành công",
          description: `${authUser.profile.name} và ${legacy.partner_name || "Bạn đồng hành"} đã kết nối Couple.`,
          xp_delta: 0,
          gold_delta: 0,
          level_reached: lvl,
          achievement_key: null,
          created_at: nowIso
        });
        evaluateAndUnlockAchievementsFallback(store, coupleId, coupleRow, resolveCoupleLevelInfo(xp), 0);
      }
    }

    const tasks = COUPLE_DAILY_TASKS.map((t, i) => ({
      id: t.id,
      title: t.title,
      description: t.description,
      reward_xp: t.rewardXp,
      reward_gold: t.rewardGold,
      sort_order: i + 1
    }));

    if (!coupleRow) {
      const incomingInvites = store.invites
        .filter(
          (inv) =>
            inv.status === "pending" &&
            inv.sender_id !== authUser.userId &&
            (inv.recipient_id === authUser.userId ||
              (selfHandle && normalizeCoupleHandle(inv.recipient_handle) === selfHandle))
        )
        .map((inv) => ({
          id: inv.id,
          senderId: inv.sender_id,
          senderName: inv.sender_name,
          senderHandle: inv.sender_handle,
          recipientName: inv.recipient_name,
          recipientHandle: inv.recipient_handle,
          createdAt: formatDateTimeVi(inv.created_at)
        }));

      const outRaw = store.invites.find((inv) => inv.status === "pending" && inv.sender_id === authUser.userId);
      const outgoingInvite = outRaw
        ? {
            id: outRaw.id,
            recipientName: outRaw.recipient_name,
            recipientHandle: outRaw.recipient_handle,
            createdAt: formatDateTimeVi(outRaw.created_at)
          }
        : null;

      return mapCouplePayload({
        userId: authUser.userId,
        coupleRow: null,
        memberRows: [],
        incomingInvites,
        outgoingInvite,
        tasks,
        todayCompletions: [],
        totalCompletionsCount: 0,
        unlockedAchievements: [],
        historyRows: [],
        todayKey,
        schemaMode
      });
    }

    const memberRows = store.members.filter((m) => m.couple_id === coupleRow.id && m.status === "active");
    const coupleCompletions = store.completions.filter((c) => c.couple_id === coupleRow.id);
    const todayCompletions = coupleCompletions.filter((c) => c.task_date === todayKey);
    const unlockedAchievements = store.achievements.filter((a) => a.couple_id === coupleRow.id);
    const historyRows = store.history.filter((h) => h.couple_id === coupleRow.id).slice(0, 50);

    return mapCouplePayload({
      userId: authUser.userId,
      coupleRow,
      memberRows,
      incomingInvites: [],
      outgoingInvite: null,
      tasks,
      todayCompletions,
      totalCompletionsCount: coupleCompletions.length,
      unlockedAchievements,
      historyRows,
      todayKey,
      schemaMode
    });
  },

  async sendInvite(authUser, rawName, rawHandle) {
    const partnerName = String(rawName || "").trim().slice(0, 60);
    const partnerHandle = normalizeCoupleHandle(rawHandle);
    if (!partnerName || !partnerHandle || partnerHandle === "@") {
      throw new CoupleError("Vui lòng nhập đầy đủ tên và Handle hợp lệ của người muốn kết nối.", "INVALID_INPUT", 400);
    }

    const selfHandle = normalizeCoupleHandle(authUser.profile?.handle);
    if (selfHandle && partnerHandle === selfHandle) {
      throw new CoupleError("Bạn không thể tự gửi lời mời kết nối Couple cho chính mình.", "SELF_INVITE", 400);
    }

    const env = getSupabaseEnv();
    const admin = env.configured ? getSupabaseClients().admin : null;
    const schemaMode = admin ? await detectSchemaMode(admin) : "memory";

    // Resolve recipient profile in Supabase if they have an account
    let recipientProfile = null;
    if (admin) {
      const { data: matched } = await admin
        .from("profiles")
        .select("id, name, handle, avatar_url")
        .ilike("handle", partnerHandle)
        .limit(1)
        .maybeSingle();
      if (matched) {
        recipientProfile = matched;
      }
    }

    if (recipientProfile && recipientProfile.id === authUser.userId) {
      throw new CoupleError("Bạn không thể tự gửi lời mời kết nối Couple cho chính mình.", "SELF_INVITE", 400);
    }

    return withOrderedLocks([`u:${authUser.userId}`, recipientProfile ? `u:${recipientProfile.id}` : null], async () => {
      if (schemaMode === "supabase" && admin) {
        const { coupleId: senderCoupleId } = await getSupabaseActiveCoupleId(admin, authUser.userId);
        if (senderCoupleId) {
          throw new CoupleError("Bạn đang ở trong một Couple rồi. Hãy ngắt kết nối hiện tại trước nếu muốn kết nối mới.", "ALREADY_PAIRED", 409);
        }

        if (recipientProfile) {
          const { coupleId: targetCoupleId } = await getSupabaseActiveCoupleId(admin, recipientProfile.id);
          if (targetCoupleId) {
            throw new CoupleError("Người dùng này đã kết nối Couple với người khác.", "RECIPIENT_PAIRED", 409);
          }

          // Check reverse invite (recipient already invited sender!)
          const [{ data: revById }, { data: revByHandle }] = await Promise.all([
            admin
              .from("couple_invites")
              .select("id")
              .eq("sender_id", recipientProfile.id)
              .eq("recipient_id", authUser.userId)
              .eq("status", "pending")
              .maybeSingle(),
            selfHandle
              ? admin
                  .from("couple_invites")
                  .select("id")
                  .eq("sender_id", recipientProfile.id)
                  .ilike("recipient_handle", selfHandle)
                  .eq("status", "pending")
                  .maybeSingle()
              : Promise.resolve({ data: null })
          ]);
          if (revById || revByHandle) {
            throw new CoupleError("Người này đã gửi lời mời kết nối cho bạn rồi. Hãy mở mục Lời mời đến để chấp nhận!", "REVERSE_INVITE_EXISTS", 409);
          }
        }

        // Check duplicate / existing pending outgoing invite
        const { data: existingOutgoing } = await admin
          .from("couple_invites")
          .select("id, recipient_handle")
          .eq("sender_id", authUser.userId)
          .eq("status", "pending")
          .maybeSingle();

        if (existingOutgoing) {
          if (normalizeCoupleHandle(existingOutgoing.recipient_handle) === partnerHandle) {
            throw new CoupleError("Bạn đã gửi lời mời kết nối tới người này rồi, vui lòng chờ phản hồi.", "DUPLICATE_INVITE", 409);
          }
          throw new CoupleError("Bạn đang có lời mời kết nối chưa được phản hồi. Hãy hủy lời mời cũ trước khi gửi mới.", "PENDING_INVITE_LIMIT", 409);
        }

        const { error: insertErr } = await admin.from("couple_invites").insert({
          sender_id: authUser.userId,
          sender_name: authUser.profile.name,
          sender_handle: selfHandle || authUser.profile.handle,
          recipient_id: recipientProfile?.id || null,
          recipient_name: recipientProfile?.name || partnerName,
          recipient_handle: recipientProfile?.handle || partnerHandle,
          status: "pending"
        });

        if (insertErr) {
          if (insertErr.code === "23505") {
            throw new CoupleError("Lời mời kết nối đang được xử lý hoặc bị trùng lặp.", "DUPLICATE_INVITE", 409);
          }
          throw new CoupleError("Không thể gửi lời mời Couple lúc này.", "INVITE_FAILED", 500);
        }

        if (recipientProfile) {
          await insertNotificationSafe(
            admin,
            recipientProfile.id,
            "Lời mời Couple mới",
            `${authUser.profile.name} (${selfHandle || authUser.profile.handle}) muốn kết nối Couple cùng bạn.`,
            "system"
          );
        }

        await insertNotificationSafe(
          admin,
          authUser.userId,
          "Đã gửi lời mời Couple",
          `Đã gửi lời mời kết nối tới ${recipientProfile?.name || partnerName} (${partnerHandle}).`,
          "system"
        );

        return this.getState(authUser);
      }

      // Fallback mode
      const store = buildFallbackStore();
      if (store.members.some((m) => m.user_id === authUser.userId && m.status === "active")) {
        throw new CoupleError("Bạn đang ở trong một Couple rồi. Hãy ngắt kết nối hiện tại trước.", "ALREADY_PAIRED", 409);
      }
      if (recipientProfile && store.members.some((m) => m.user_id === recipientProfile.id && m.status === "active")) {
        throw new CoupleError("Người dùng này đã kết nối Couple với người khác.", "RECIPIENT_PAIRED", 409);
      }
      if (
        recipientProfile &&
        store.invites.some(
          (i) =>
            i.status === "pending" &&
            i.sender_id === recipientProfile.id &&
            (i.recipient_id === authUser.userId || normalizeCoupleHandle(i.recipient_handle) === selfHandle)
        )
      ) {
        throw new CoupleError("Người này đã gửi lời mời kết nối cho bạn rồi. Hãy chấp nhận ở mục Lời mời đến!", "REVERSE_INVITE_EXISTS", 409);
      }
      const existingOut = store.invites.find((i) => i.status === "pending" && i.sender_id === authUser.userId);
      if (existingOut) {
        if (normalizeCoupleHandle(existingOut.recipient_handle) === partnerHandle) {
          throw new CoupleError("Bạn đã gửi lời mời kết nối tới người này rồi.", "DUPLICATE_INVITE", 409);
        }
        throw new CoupleError("Bạn đang có lời mời kết nối chưa phản hồi. Hãy hủy lời mời cũ trước.", "PENDING_INVITE_LIMIT", 409);
      }

      store.invites.unshift({
        id: crypto.randomUUID(),
        sender_id: authUser.userId,
        sender_name: authUser.profile.name,
        sender_handle: selfHandle || authUser.profile.handle,
        recipient_id: recipientProfile?.id || null,
        recipient_name: recipientProfile?.name || partnerName,
        recipient_handle: recipientProfile?.handle || partnerHandle,
        status: "pending",
        created_at: new Date().toISOString()
      });

      if (admin) {
        if (recipientProfile) {
          await insertNotificationSafe(
            admin,
            recipientProfile.id,
            "Lời mời Couple mới",
            `${authUser.profile.name} (${selfHandle}) muốn kết nối Couple cùng bạn.`,
            "system"
          );
        }
        await syncFallbackLinkToSupabase(admin, authUser.userId, {
          status: "outgoing_pending",
          partnerName: recipientProfile?.name || partnerName,
          partnerHandle: recipientProfile?.handle || partnerHandle,
          xp: 0
        });
      }

      return this.getState(authUser);
    });
  },

  async acceptInvite(authUser, inviteId) {
    const env = getSupabaseEnv();
    const admin = env.configured ? getSupabaseClients().admin : null;
    const schemaMode = admin ? await detectSchemaMode(admin) : "memory";
    const selfHandle = normalizeCoupleHandle(authUser.profile?.handle);

    if (schemaMode === "supabase" && admin) {
      let targetInvite = null;
      if (inviteId) {
        const { data } = await admin.from("couple_invites").select("*").eq("id", inviteId).maybeSingle();
        targetInvite = data;
      } else {
        const [{ data: byId }, { data: byHandle }] = await Promise.all([
          admin
            .from("couple_invites")
            .select("*")
            .eq("status", "pending")
            .eq("recipient_id", authUser.userId)
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle(),
          selfHandle
            ? admin
                .from("couple_invites")
                .select("*")
                .eq("status", "pending")
                .ilike("recipient_handle", selfHandle)
                .order("created_at", { ascending: false })
                .limit(1)
                .maybeSingle()
            : Promise.resolve({ data: null })
        ]);
        targetInvite = byId || byHandle;
      }

      if (!targetInvite || targetInvite.status !== "pending") {
        throw new CoupleError("Lời mời kết nối không tồn tại hoặc đã được xử lý.", "INVITE_NOT_FOUND", 404);
      }

      if (targetInvite.sender_id === authUser.userId) {
        throw new CoupleError("Chỉ người nhận mới có thể chấp nhận lời mời kết nối.", "MUTUAL_CONSENT_REQUIRED", 403);
      }

      const isIntendedRecipient =
        targetInvite.recipient_id === authUser.userId ||
        (selfHandle && normalizeCoupleHandle(targetInvite.recipient_handle) === selfHandle);
      if (!isIntendedRecipient) {
        throw new CoupleError("Bạn không có quyền phản hồi lời mời này.", "FORBIDDEN", 403);
      }

      return withOrderedLocks([`u:${authUser.userId}`, `u:${targetInvite.sender_id}`], async () => {
        const [{ coupleId: myCouple }, { coupleId: senderCouple }] = await Promise.all([
          getSupabaseActiveCoupleId(admin, authUser.userId),
          getSupabaseActiveCoupleId(admin, targetInvite.sender_id)
        ]);
        if (myCouple) {
          throw new CoupleError("Bạn đã kết nối Couple với một tài khoản khác.", "ALREADY_PAIRED", 409);
        }
        if (senderCouple) {
          await admin.from("couple_invites").update({ status: "cancelled", responded_at: new Date().toISOString() }).eq("id", targetInvite.id);
          throw new CoupleError("Người gửi lời mời đã kết nối Couple với người khác.", "SENDER_ALREADY_PAIRED", 409);
        }

        const { data: senderProfile } = await admin
          .from("profiles")
          .select("id, name, handle, avatar_url")
          .eq("id", targetInvite.sender_id)
          .maybeSingle();

        const nowIso = new Date().toISOString();
        const { data: createdCouple, error: coupleErr } = await admin
          .from("couples")
          .insert({
            status: "active",
            xp: 0,
            level: 1,
            streak_days: 1,
            started_at: nowIso,
            created_by: targetInvite.sender_id
          })
          .select("*")
          .single();

        if (coupleErr || !createdCouple) {
          throw new CoupleError("Không thể khởi tạo Couple lúc này.", "COUPLE_CREATE_FAILED", 500);
        }

        const { error: memErr } = await admin.from("couple_members").insert([
          {
            couple_id: createdCouple.id,
            user_id: targetInvite.sender_id,
            display_name: senderProfile?.name || targetInvite.sender_name,
            handle: senderProfile?.handle || targetInvite.sender_handle,
            avatar_url: senderProfile?.avatar_url || null,
            role: "initiator",
            status: "active",
            joined_at: nowIso
          },
          {
            couple_id: createdCouple.id,
            user_id: authUser.userId,
            display_name: authUser.profile.name,
            handle: authUser.profile.handle,
            avatar_url: authUser.profile.avatar_url || null,
            role: "partner",
            status: "active",
            joined_at: nowIso
          }
        ]);

        if (memErr) {
          await admin.from("couples").delete().eq("id", createdCouple.id);
          throw new CoupleError("Không thể ghép đôi do tài khoản vừa kết nối ở thao tác khác.", "CONCURRENT_PAIR", 409);
        }

        await Promise.all([
          admin
            .from("couple_invites")
            .update({ status: "accepted", recipient_id: authUser.userId, responded_at: nowIso })
            .eq("id", targetInvite.id),
          admin
            .from("couple_invites")
            .update({ status: "cancelled", responded_at: nowIso })
            .neq("id", targetInvite.id)
            .eq("status", "pending")
            .or(`sender_id.eq.${authUser.userId},sender_id.eq.${targetInvite.sender_id},recipient_id.eq.${authUser.userId},recipient_id.eq.${targetInvite.sender_id}`),
          admin.from("couple_xp_history").insert({
            couple_id: createdCouple.id,
            actor_user_id: authUser.userId,
            event_type: "connected",
            title: "Kết nối Couple thành công",
            description: `${senderProfile?.name || targetInvite.sender_name} và ${authUser.profile.name} đã chính thức kết nối Couple.`,
            xp_delta: 0,
            gold_delta: 0,
            level_reached: 1
          })
        ]);

        await evaluateAndUnlockAchievementsSupabase(
          admin,
          createdCouple.id,
          createdCouple,
          resolveCoupleLevelInfo(0),
          0,
          [targetInvite.sender_id, authUser.userId]
        );

        await Promise.all([
          insertNotificationSafe(
            admin,
            targetInvite.sender_id,
            "Lời mời Couple đã được chấp nhận!",
            `${authUser.profile.name} (${authUser.profile.handle}) đã đồng ý kết nối Couple cùng bạn.`,
            "system"
          ),
          insertNotificationSafe(
            admin,
            authUser.userId,
            "Kết nối Couple thành công!",
            `Bạn và ${senderProfile?.name || targetInvite.sender_name} đã trở thành Couple tại Mintori.`,
            "system"
          )
        ]);

        return this.getState(authUser);
      });
    }

    // Fallback mode
    const store = buildFallbackStore();
    const targetInvite = inviteId
      ? store.invites.find((i) => i.id === inviteId && i.status === "pending")
      : store.invites.find(
          (i) =>
            i.status === "pending" &&
            i.sender_id !== authUser.userId &&
            (i.recipient_id === authUser.userId || (selfHandle && normalizeCoupleHandle(i.recipient_handle) === selfHandle))
        );

    if (!targetInvite) {
      throw new CoupleError("Lời mời kết nối không tồn tại hoặc đã được xử lý.", "INVITE_NOT_FOUND", 404);
    }
    if (targetInvite.sender_id === authUser.userId) {
      throw new CoupleError("Chỉ người nhận mới có thể chấp nhận lời mời kết nối.", "MUTUAL_CONSENT_REQUIRED", 403);
    }

    return withOrderedLocks([`u:${authUser.userId}`, `u:${targetInvite.sender_id}`], async () => {
      if (store.members.some((m) => m.user_id === authUser.userId && m.status === "active")) {
        throw new CoupleError("Bạn đã kết nối Couple với một tài khoản khác.", "ALREADY_PAIRED", 409);
      }
      if (store.members.some((m) => m.user_id === targetInvite.sender_id && m.status === "active")) {
        targetInvite.status = "cancelled";
        throw new CoupleError("Người gửi lời mời đã kết nối Couple với người khác.", "SENDER_ALREADY_PAIRED", 409);
      }

      const nowIso = new Date().toISOString();
      const coupleId = crypto.randomUUID();
      const coupleRow = {
        id: coupleId,
        status: "active",
        xp: 0,
        level: 1,
        streak_days: 1,
        last_streak_date: null,
        started_at: nowIso,
        updated_at: nowIso
      };
      store.couples.push(coupleRow);
      store.members.push(
        {
          id: crypto.randomUUID(),
          couple_id: coupleId,
          user_id: targetInvite.sender_id,
          display_name: targetInvite.sender_name,
          handle: targetInvite.sender_handle,
          avatar_url: null,
          role: "initiator",
          status: "active",
          joined_at: nowIso
        },
        {
          id: crypto.randomUUID(),
          couple_id: coupleId,
          user_id: authUser.userId,
          display_name: authUser.profile.name,
          handle: authUser.profile.handle,
          avatar_url: authUser.profile.avatar_url || null,
          role: "partner",
          status: "active",
          joined_at: nowIso
        }
      );

      targetInvite.status = "accepted";
      targetInvite.recipient_id = authUser.userId;
      targetInvite.responded_at = nowIso;

      for (const inv of store.invites) {
        if (
          inv.id !== targetInvite.id &&
          inv.status === "pending" &&
          (inv.sender_id === authUser.userId ||
            inv.sender_id === targetInvite.sender_id ||
            inv.recipient_id === authUser.userId ||
            inv.recipient_id === targetInvite.sender_id)
        ) {
          inv.status = "cancelled";
          inv.responded_at = nowIso;
        }
      }

      store.history.unshift({
        id: crypto.randomUUID(),
        couple_id: coupleId,
        actor_user_id: authUser.userId,
        event_type: "connected",
        title: "Kết nối Couple thành công",
        description: `${targetInvite.sender_name} và ${authUser.profile.name} đã chính thức kết nối Couple.`,
        xp_delta: 0,
        gold_delta: 0,
        level_reached: 1,
        achievement_key: null,
        created_at: nowIso
      });

      evaluateAndUnlockAchievementsFallback(store, coupleId, coupleRow, resolveCoupleLevelInfo(0), 0);

      if (admin) {
        await Promise.all([
          insertNotificationSafe(
            admin,
            targetInvite.sender_id,
            "Lời mời Couple đã được chấp nhận!",
            `${authUser.profile.name} đã đồng ý kết nối Couple cùng bạn.`,
            "system"
          ),
          syncFallbackLinkToSupabase(admin, authUser.userId, {
            status: "paired",
            partnerName: targetInvite.sender_name,
            partnerHandle: targetInvite.sender_handle,
            xp: 0,
            pairedAt: formatDateVi(nowIso)
          }),
          syncFallbackLinkToSupabase(admin, targetInvite.sender_id, {
            status: "paired",
            partnerName: authUser.profile.name,
            partnerHandle: authUser.profile.handle,
            xp: 0,
            pairedAt: formatDateVi(nowIso)
          })
        ]);
      }

      return this.getState(authUser);
    });
  },

  async declineOrCancel(authUser, inviteId, mode = "auto") {
    const env = getSupabaseEnv();
    const admin = env.configured ? getSupabaseClients().admin : null;
    const schemaMode = admin ? await detectSchemaMode(admin) : "memory";
    const selfHandle = normalizeCoupleHandle(authUser.profile?.handle);

    return withOrderedLocks([`u:${authUser.userId}`], async () => {
      if (schemaMode === "supabase" && admin) {
        // 1. Check active couple disconnect
        if (mode === "disconnect" || mode === "auto") {
          const { coupleId } = await getSupabaseActiveCoupleId(admin, authUser.userId);
          if (coupleId && (mode === "disconnect" || !inviteId)) {
            const { data: members } = await admin
              .from("couple_members")
              .select("*")
              .eq("couple_id", coupleId)
              .eq("status", "active");
            const partner = (members || []).find((m) => m.user_id !== authUser.userId);
            const nowIso = new Date().toISOString();

            await Promise.all([
              admin.from("couples").update({ status: "disconnected", disconnected_at: nowIso, updated_at: nowIso }).eq("id", coupleId),
              admin.from("couple_members").update({ status: "left", left_at: nowIso }).eq("couple_id", coupleId).eq("status", "active"),
              admin.from("couple_xp_history").insert({
                couple_id: coupleId,
                actor_user_id: authUser.userId,
                event_type: "disconnected",
                title: "Ngắt kết nối Couple",
                description: `${authUser.profile.name} đã ngắt kết nối Couple.`,
                xp_delta: 0,
                gold_delta: 0
              })
            ]);

            if (partner?.user_id) {
              await insertNotificationSafe(
                admin,
                partner.user_id,
                "Kết nối Couple đã kết thúc",
                `${authUser.profile.name} đã ngắt kết nối Couple.`,
                "system"
              );
            }
            return this.getState(authUser);
          }
        }

        // 2. Cancel outgoing or decline incoming invite
        let inv = null;
        if (inviteId) {
          const { data } = await admin.from("couple_invites").select("*").eq("id", inviteId).eq("status", "pending").maybeSingle();
          inv = data;
        } else if (mode === "cancel") {
          const { data } = await admin
            .from("couple_invites")
            .select("*")
            .eq("status", "pending")
            .eq("sender_id", authUser.userId)
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle();
          inv = data;
        } else {
          const [{ data: bySender }, { data: byRecipientId }, { data: byRecipientHandle }] = await Promise.all([
            admin.from("couple_invites").select("*").eq("status", "pending").eq("sender_id", authUser.userId).order("created_at", { ascending: false }).limit(1).maybeSingle(),
            admin.from("couple_invites").select("*").eq("status", "pending").eq("recipient_id", authUser.userId).order("created_at", { ascending: false }).limit(1).maybeSingle(),
            selfHandle
              ? admin.from("couple_invites").select("*").eq("status", "pending").ilike("recipient_handle", selfHandle).order("created_at", { ascending: false }).limit(1).maybeSingle()
              : Promise.resolve({ data: null })
          ]);
          inv = byRecipientId || byRecipientHandle || bySender;
        }
        if (inv) {
          const isSender = inv.sender_id === authUser.userId;
          const isRecipient =
            inv.recipient_id === authUser.userId ||
            (selfHandle && normalizeCoupleHandle(inv.recipient_handle) === selfHandle);
          if (!isSender && !isRecipient) {
            throw new CoupleError("Bạn không có quyền thao tác lời mời này.", "FORBIDDEN", 403);
          }
          const nextStatus = isSender ? "cancelled" : "declined";
          await admin
            .from("couple_invites")
            .update({ status: nextStatus, responded_at: new Date().toISOString() })
            .eq("id", inv.id);

          if (!isSender && inv.sender_id) {
            await insertNotificationSafe(
              admin,
              inv.sender_id,
              "Lời mời Couple bị từ chối",
              `${authUser.profile.name} đã từ chối lời mời kết nối Couple.`,
              "system"
            );
          }
        }

        return this.getState(authUser);
      }

      // Fallback mode
      const store = buildFallbackStore();
      const activeMem = store.members.find((m) => m.user_id === authUser.userId && m.status === "active");
      if (activeMem && (mode === "disconnect" || !inviteId)) {
        const nowIso = new Date().toISOString();
        const coupleRow = store.couples.find((c) => c.id === activeMem.couple_id && c.status === "active");
        if (coupleRow) {
          coupleRow.status = "disconnected";
          coupleRow.disconnected_at = nowIso;
          coupleRow.updated_at = nowIso;
        }
        const activeMembers = store.members.filter((m) => m.couple_id === activeMem.couple_id && m.status === "active");
        for (const m of activeMembers) {
          m.status = "left";
          m.left_at = nowIso;
          if (admin && m.user_id && !m.user_id.startsWith("partner_placeholder_")) {
            await syncFallbackLinkToSupabase(admin, m.user_id, { status: "single" });
          }
        }
        store.history.unshift({
          id: crypto.randomUUID(),
          couple_id: activeMem.couple_id,
          actor_user_id: authUser.userId,
          event_type: "disconnected",
          title: "Ngắt kết nối Couple",
          description: `${authUser.profile.name} đã ngắt kết nối Couple.`,
          xp_delta: 0,
          gold_delta: 0,
          level_reached: null,
          achievement_key: null,
          created_at: nowIso
        });
        return this.getState(authUser);
      }

      const inv = store.invites.find(
        (i) =>
          i.status === "pending" &&
          (inviteId
            ? i.id === inviteId
            : mode === "cancel"
              ? i.sender_id === authUser.userId
              : i.sender_id === authUser.userId ||
                i.recipient_id === authUser.userId ||
                (selfHandle && normalizeCoupleHandle(i.recipient_handle) === selfHandle))
      );

      if (inv) {
        const isSender = inv.sender_id === authUser.userId;
        inv.status = isSender ? "cancelled" : "declined";
        inv.responded_at = new Date().toISOString();
        if (admin) {
          await syncFallbackLinkToSupabase(admin, authUser.userId, { status: "single" });
        }
      }
      return this.getState(authUser);
    });
  },

  async completeTask(authUser, taskId, rawNote = "") {
    const taskCfg = COUPLE_DAILY_TASKS.find((t) => t.id === taskId);
    if (!taskCfg) {
      throw new CoupleError("Nhiệm vụ Couple không hợp lệ.", "INVALID_TASK", 400);
    }

    const note = String(rawNote || "").trim().slice(0, 240);
    if (taskCfg.requiresNote && !note) {
      throw new CoupleError("Vui lòng nhập lời nhắn gửi đến người ấy trước khi hoàn thành.", "NOTE_REQUIRED", 400);
    }

    const env = getSupabaseEnv();
    const admin = env.configured ? getSupabaseClients().admin : null;
    const schemaMode = admin ? await detectSchemaMode(admin) : "memory";
    const todayKey = getTodayDateKeyVn(0);
    const yesterdayKey = getTodayDateKeyVn(-1);

    if (schemaMode === "supabase" && admin) {
      const { coupleId } = await getSupabaseActiveCoupleId(admin, authUser.userId);
      if (!coupleId) {
        throw new CoupleError("Bạn cần kết nối Couple để thực hiện nhiệm vụ này.", "NOT_PAIRED", 400);
      }

      return withOrderedLocks([`c:${coupleId}`, `u:${authUser.userId}`], async () => {
        const [{ data: coupleRow }, { data: dbTask }, { data: memberRows }] = await Promise.all([
          admin.from("couples").select("*").eq("id", coupleId).eq("status", "active").maybeSingle(),
          admin.from("couple_tasks").select("*").eq("id", taskId).eq("active", true).maybeSingle(),
          admin.from("couple_members").select("user_id, display_name").eq("couple_id", coupleId).eq("status", "active")
        ]);

        if (!coupleRow || !(memberRows || []).some((m) => m.user_id === authUser.userId)) {
          throw new CoupleError("Bạn không phải thành viên của Couple đang hoạt động.", "FORBIDDEN", 403);
        }

        const rewardXp = Number(dbTask?.reward_xp ?? taskCfg.rewardXp);
        const rewardGold = Number(dbTask?.reward_gold ?? taskCfg.rewardGold);

        const { data: existingComp } = await admin
          .from("couple_task_completions")
          .select("id")
          .eq("couple_id", coupleId)
          .eq("task_id", taskId)
          .eq("user_id", authUser.userId)
          .eq("task_date", todayKey)
          .maybeSingle();

        if (existingComp) {
          throw new CoupleError("Bạn đã hoàn thành nhiệm vụ này hôm nay rồi.", "ALREADY_COMPLETED", 409);
        }

        const { error: compInsertErr } = await admin.from("couple_task_completions").insert({
          couple_id: coupleId,
          task_id: taskId,
          user_id: authUser.userId,
          task_date: todayKey,
          xp_awarded: rewardXp,
          gold_awarded: rewardGold,
          metadata: note ? { note } : {}
        });

        if (compInsertErr) {
          if (compInsertErr.code === "23505") {
            throw new CoupleError("Bạn đã hoàn thành nhiệm vụ này hôm nay rồi.", "ALREADY_COMPLETED", 409);
          }
          throw new CoupleError("Không thể ghi nhận nhiệm vụ lúc này.", "TASK_WRITE_ERROR", 500);
        }

        const oldLevel = Number(coupleRow.level || 1);
        const nextXp = Math.max(0, Number(coupleRow.xp || 0) + rewardXp);
        const nextLevelInfo = resolveCoupleLevelInfo(nextXp);

        let nextStreak = Number(coupleRow.streak_days || 1);
        if (!coupleRow.last_streak_date) {
          nextStreak = Math.max(1, nextStreak);
        } else if (coupleRow.last_streak_date === todayKey) {
          // same day, keep streak
        } else if (coupleRow.last_streak_date === yesterdayKey) {
          nextStreak += 1;
        } else {
          nextStreak = 1;
        }

        const nowIso = new Date().toISOString();
        await admin
          .from("couples")
          .update({
            xp: nextXp,
            level: nextLevelInfo.current.level,
            streak_days: nextStreak,
            last_streak_date: todayKey,
            updated_at: nowIso
          })
          .eq("id", coupleId);

        const nextGold = await awardUserGold(
          admin,
          authUser,
          rewardGold,
          `Thưởng nhiệm vụ Couple: ${dbTask?.title || taskCfg.title}`
        );

        const descParts = [`${authUser.profile.name} hoàn thành "${dbTask?.title || taskCfg.title}"`];
        if (note) descParts.push(`Lời nhắn: "${note}"`);
        if (taskId === "daily_challenge") descParts.push(`Thử thách: ${getDailyChallengePrompt(todayKey)}`);

        await admin.from("couple_xp_history").insert({
          couple_id: coupleId,
          actor_user_id: authUser.userId,
          event_type: "task_completed",
          title: dbTask?.title || taskCfg.title,
          description: descParts.join(" · "),
          xp_delta: rewardXp,
          gold_delta: rewardGold,
          level_reached: nextLevelInfo.current.level
        });

        const memberIds = (memberRows || []).map((m) => m.user_id);
        const partner = (memberRows || []).find((m) => m.user_id !== authUser.userId);

        if (taskId === "daily_message" && partner?.user_id) {
          await insertNotificationSafe(
            admin,
            partner.user_id,
            `Lời nhắn Couple từ ${authUser.profile.name}`,
            note,
            "system"
          );
        }

        if (nextLevelInfo.current.level > oldLevel) {
          await admin.from("couple_xp_history").insert({
            couple_id: coupleId,
            actor_user_id: authUser.userId,
            event_type: "level_up",
            title: `Thăng cấp Couple: Cấp ${nextLevelInfo.current.level} — ${nextLevelInfo.current.name}`,
            description: `Đạt ${nextXp.toLocaleString("vi-VN")} điểm thân mật chung`,
            xp_delta: 0,
            gold_delta: 0,
            level_reached: nextLevelInfo.current.level
          });
          for (const uid of memberIds) {
            await insertNotificationSafe(
              admin,
              uid,
              "Couple vừa thăng cấp!",
              `Chúc mừng hai bạn đã đạt Cấp ${nextLevelInfo.current.level}: ${nextLevelInfo.current.name}!`,
              "system"
            );
          }
        }

        const { count: totalCompCount } = await admin
          .from("couple_task_completions")
          .select("id", { count: "exact", head: true })
          .eq("couple_id", coupleId);

        const updatedCouple = { ...coupleRow, xp: nextXp, level: nextLevelInfo.current.level, streak_days: nextStreak };
        await evaluateAndUnlockAchievementsSupabase(
          admin,
          coupleId,
          updatedCouple,
          nextLevelInfo,
          totalCompCount || 0,
          memberIds
        );

        const state = await this.getState(authUser);
        return {
          couple: state,
          gold: nextGold,
          reward: {
            taskId,
            title: dbTask?.title || taskCfg.title,
            xp: rewardXp,
            gold: rewardGold,
            leveledUp: nextLevelInfo.current.level > oldLevel,
            newLevel: nextLevelInfo.current
          }
        };
      });
    }

    // Fallback mode
    const store = buildFallbackStore();
    const activeMem = store.members.find((m) => m.user_id === authUser.userId && m.status === "active");
    if (!activeMem) {
      throw new CoupleError("Bạn cần kết nối Couple để thực hiện nhiệm vụ này.", "NOT_PAIRED", 400);
    }

    return withOrderedLocks([`c:${activeMem.couple_id}`, `u:${authUser.userId}`], async () => {
      const coupleRow = store.couples.find((c) => c.id === activeMem.couple_id && c.status === "active");
      if (!coupleRow) {
        throw new CoupleError("Bạn cần kết nối Couple để thực hiện nhiệm vụ này.", "NOT_PAIRED", 400);
      }

      const alreadyDone = store.completions.some(
        (c) => c.couple_id === coupleRow.id && c.task_id === taskId && c.user_id === authUser.userId && c.task_date === todayKey
      );
      if (alreadyDone) {
        throw new CoupleError("Bạn đã hoàn thành nhiệm vụ này hôm nay rồi.", "ALREADY_COMPLETED", 409);
      }

      const nowIso = new Date().toISOString();
      const rewardXp = taskCfg.rewardXp;
      const rewardGold = taskCfg.rewardGold;

      store.completions.push({
        id: crypto.randomUUID(),
        couple_id: coupleRow.id,
        task_id: taskId,
        user_id: authUser.userId,
        task_date: todayKey,
        xp_awarded: rewardXp,
        gold_awarded: rewardGold,
        metadata: note ? { note } : {},
        completed_at: nowIso
      });

      const oldLevel = Number(coupleRow.level || 1);
      coupleRow.xp = Math.max(0, Number(coupleRow.xp || 0) + rewardXp);
      const nextLevelInfo = resolveCoupleLevelInfo(coupleRow.xp);
      coupleRow.level = nextLevelInfo.current.level;

      if (!coupleRow.last_streak_date) {
        coupleRow.streak_days = Math.max(1, Number(coupleRow.streak_days || 1));
      } else if (coupleRow.last_streak_date === todayKey) {
        // unchanged
      } else if (coupleRow.last_streak_date === yesterdayKey) {
        coupleRow.streak_days = Number(coupleRow.streak_days || 0) + 1;
      } else {
        coupleRow.streak_days = 1;
      }
      coupleRow.last_streak_date = todayKey;
      coupleRow.updated_at = nowIso;

      const nextGold = await awardUserGold(
        admin,
        authUser,
        rewardGold,
        `Thưởng nhiệm vụ Couple: ${taskCfg.title}`
      );

      const descParts = [`${authUser.profile.name} hoàn thành "${taskCfg.title}"`];
      if (note) descParts.push(`Lời nhắn: "${note}"`);
      if (taskId === "daily_challenge") descParts.push(`Thử thách: ${getDailyChallengePrompt(todayKey)}`);

      store.history.unshift({
        id: crypto.randomUUID(),
        couple_id: coupleRow.id,
        actor_user_id: authUser.userId,
        event_type: "task_completed",
        title: taskCfg.title,
        description: descParts.join(" · "),
        xp_delta: rewardXp,
        gold_delta: rewardGold,
        level_reached: nextLevelInfo.current.level,
        achievement_key: null,
        created_at: nowIso
      });

      if (nextLevelInfo.current.level > oldLevel) {
        store.history.unshift({
          id: crypto.randomUUID(),
          couple_id: coupleRow.id,
          actor_user_id: authUser.userId,
          event_type: "level_up",
          title: `Thăng cấp Couple: Cấp ${nextLevelInfo.current.level} — ${nextLevelInfo.current.name}`,
          description: `Đạt ${coupleRow.xp.toLocaleString("vi-VN")} điểm thân mật chung`,
          xp_delta: 0,
          gold_delta: 0,
          level_reached: nextLevelInfo.current.level,
          achievement_key: null,
          created_at: nowIso
        });
      }

      const totalTasksCount = store.completions.filter((c) => c.couple_id === coupleRow.id).length;
      evaluateAndUnlockAchievementsFallback(store, coupleRow.id, coupleRow, nextLevelInfo, totalTasksCount);

      const state = await this.getState(authUser);
      if (admin) {
        await syncFallbackLinkToSupabase(admin, authUser.userId, state);
      }

      return {
        couple: state,
        gold: nextGold,
        reward: {
          taskId,
          title: taskCfg.title,
          xp: rewardXp,
          gold: rewardGold,
          leveledUp: nextLevelInfo.current.level > oldLevel,
          newLevel: nextLevelInfo.current
        }
      };
    });
  }
};

export { CoupleError };
