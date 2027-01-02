import { APP_CONFIG } from "../config/appConfig";
import { safeReadStorage, safeWriteStorage } from "./storageService";

export const MAX_CREATOR_DRAFTS = 50;
const DRAFTS_LIST_KEY = "mintori_character_drafts_v1";
const LEGACY_DRAFT_KEY = "mintori_create_draft_v1";

const LEVEL_TIER_META = [
  { maxLevel: 0, title: "Người Mới Khởi Tạo", badge: "Khởi đầu hành trình sáng tạo" },
  { maxLevel: 5, title: "Nhà Sáng Tạo Khởi Đầu", badge: "Xây dựng nhân vật đầu tiên" },
  { maxLevel: 10, title: "Nhà Sáng Tạo Triển Vọng", badge: "Gia tăng cộng đồng trò chuyện" },
  { maxLevel: 15, title: "Nhà Sáng Tạo Nổi Bật", badge: "Ưu tiên hiển thị & ghim nhân vật" },
  { maxLevel: 20, title: "Nhà Sáng Tạo Chuyên Nghiệp", badge: "Mở khóa công cụ Beta nâng cao" },
  { maxLevel: 25, title: "Nhà Sáng Tạo Bậc Thầy", badge: "Hỗ trợ riêng & đề xuất nổi bật" },
  { maxLevel: 30, title: "Nhà Sáng Tạo Huyền Thoại", badge: "Đỉnh cao cộng đồng Mintori" }
];

const LEVEL_THRESHOLDS = [
  [0, 0, 0],
  [50, 12, 50],
  [150, 28, 100],
  [300, 50, 180],
  [600, 90, 280],
  [1000, 140, 400],
  [1600, 210, 550],
  [2400, 300, 750],
  [3500, 420, 1000],
  [5000, 580, 1300],
  [7000, 780, 1700],
  [10000, 1050, 2200],
  [14000, 1400, 2800],
  [19000, 1850, 3500],
  [25000, 2400, 4300],
  [32000, 3000, 5200],
  [42000, 3800, 6500],
  [55000, 4800, 8000],
  [70000, 6000, 9800],
  [90000, 7500, 12000],
  [120000, 9500, 15000],
  [160000, 12000, 18500],
  [210000, 15000, 22500],
  [270000, 18500, 27000],
  [350000, 22500, 32000],
  [450000, 27000, 38000],
  [580000, 32000, 45000],
  [720000, 38000, 54000],
  [880000, 45000, 65000],
  [1100000, 55000, 80000],
  [1500000, 70000, 100000]
];

function buildPerksForLevel(level) {
  if (level === 0) {
    return [
      { id: "starter", title: "Tạo nhân vật không giới hạn", desc: "Tự do tạo nhân vật thường & HTML và lưu tối đa 50 bản nháp" }
    ];
  }
  const list = [
    { id: "pack", title: `Gói phần thưởng độc quyền L${level}`, desc: `Nhận quà Kim Cương định kỳ tương ứng cấp độ L${level}` }
  ];
  if (level >= 5) {
    list.push({ id: "boost", title: "Tăng khả năng hiển thị nhân vật", desc: "Nhân vật bạn tạo được ưu tiên đề xuất trong mục Khám phá" });
  }
  if (level >= 10) {
    list.push({ id: "pin", title: "Chức năng ghim nhân vật", desc: "Có thể ghim tối đa 3 nhân vật nổi bật trên trang cá nhân" });
  }
  if (level >= 15) {
    list.push({ id: "spotlight", title: "Ưu tiên bảng nổi bật Trang chủ", desc: "Cơ hội xuất hiện ở vị trí đề xuất nổi bật của Mintori" });
  }
  if (level >= 20) {
    list.push({ id: "beta", title: "Quyền truy cập Beta", desc: "Trải nghiệm sớm các công cụ trang trí & tính năng mới của Mintori" });
  }
  if (level >= 25) {
    list.push({ id: "vip_support", title: "Hỗ trợ riêng 1-1", desc: "Nhận hỗ trợ chuyên biệt và ưu tiên xét duyệt từ đội ngũ Mintori" });
  }
  if (level >= 30) {
    list.push({ id: "legend", title: "Danh hiệu Huyền Thoại Mintori", desc: "Đặc quyền cao nhất dành cho nhà sáng tạo đạt mốc L30" });
  }
  return list;
}

export const CREATOR_LEVELS = LEVEL_THRESHOLDS.map(([minChats, minChatters, rewardDiamonds], idx) => {
  const next = LEVEL_THRESHOLDS[idx + 1];
  const meta = LEVEL_TIER_META.find((t) => idx <= t.maxLevel) || LEVEL_TIER_META[LEVEL_TIER_META.length - 1];
  const chatsLabel = next
    ? `${minChats.toLocaleString("vi-VN")} – ${(next[0] - 1).toLocaleString("vi-VN")}`
    : `≥ ${minChats.toLocaleString("vi-VN")}`;
  return {
    level: idx,
    code: `L${idx}`,
    title: meta.title,
    minChats,
    minChatters,
    chatsLabel,
    chattersLabel: `≥ ${minChatters.toLocaleString("vi-VN")}`,
    rewardDiamonds,
    rewardNote: idx === 0 ? "Bắt đầu hành trình tại Mintori" : `Thưởng đạt mốc L${idx}`,
    perks: buildPerksForLevel(idx)
  };
});

function formatDateBadge(isoStr) {
  const d = isoStr ? new Date(isoStr) : new Date();
  if (Number.isNaN(d.getTime())) return "Vừa lưu";
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const min = String(d.getMinutes()).padStart(2, "0");
  return `${dd}/${mm} ${hh}:${min}`;
}

function isMeaningfulDraft(obj) {
  if (!obj || typeof obj !== "object") return false;
  return Boolean(
    String(obj.name || "").trim() ||
    String(obj.slogan || "").trim() ||
    String(obj.publicInfo || "").trim() ||
    String(obj.personality || "").trim() ||
    String(obj.backstory || "").trim()
  );
}

export function listCharacterDrafts() {
  const res = safeReadStorage(DRAFTS_LIST_KEY, []);
  let list = Array.isArray(res?.data) ? res.data.filter((d) => d && typeof d === "object" && d.draftId) : [];
  if (list.length === 0) {
    const legacyRes = safeReadStorage(LEGACY_DRAFT_KEY, null);
    const legacyPayload = legacyRes?.data;
    if (isMeaningfulDraft(legacyPayload)) {
      const migrated = {
        ...legacyPayload,
        draftId: `draft_${Date.now()}`,
        updatedAt: new Date().toISOString()
      };
      list = [migrated];
      safeWriteStorage(DRAFTS_LIST_KEY, list);
    }
  }
  return list
    .slice(0, MAX_CREATOR_DRAFTS)
    .map((d) => ({
      ...d,
      updatedLabel: formatDateBadge(d.updatedAt)
    }));
}

export function saveCharacterDraft(draftPayload, existingDraftId = "") {
  const current = listCharacterDrafts().map(({ updatedLabel: _u, ...rest }) => rest);
  const nowIso = new Date().toISOString();
  const targetId = existingDraftId && current.some((d) => d.draftId === existingDraftId)
    ? existingDraftId
    : `draft_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const entry = {
    ...draftPayload,
    draftId: targetId,
    updatedAt: nowIso
  };
  const next = [entry, ...current.filter((d) => d.draftId !== targetId)].slice(0, MAX_CREATOR_DRAFTS);
  safeWriteStorage(DRAFTS_LIST_KEY, next);
  return {
    savedDraft: { ...entry, updatedLabel: formatDateBadge(nowIso) },
    drafts: next.map((d) => ({ ...d, updatedLabel: formatDateBadge(d.updatedAt) })),
    reachedLimit: current.length >= MAX_CREATOR_DRAFTS && !existingDraftId
  };
}

export function deleteCharacterDraft(draftId) {
  const current = listCharacterDrafts().map(({ updatedLabel: _u, ...rest }) => rest);
  const next = current.filter((d) => d.draftId !== draftId);
  safeWriteStorage(DRAFTS_LIST_KEY, next);
  return next.map((d) => ({ ...d, updatedLabel: formatDateBadge(d.updatedAt) }));
}

export function computeCreatorSummary(creator, createdCharacters = []) {
  const chars = Array.isArray(createdCharacters) ? createdCharacters : [];
  const totalChats = chars.reduce((sum, c) => sum + (Number(c.chatsCount) || 0), 0);
  const totalLikes = chars.reduce((sum, c) => sum + (Number(c.likes) || 0), 0);
  const totalGifts = chars.reduce((sum, c) => sum + (Number(c.giftsCount) || 0), 0);
  const followersCount = Number(creator?.followersCount) || 0;

  const estimatedChatters = chars.length > 0 || totalChats > 0
    ? Math.max(
        Math.min(totalChats, Math.round(totalChats * 0.32 + totalLikes * 1.4 + followersCount * 0.6)),
        chars.length > 0 ? 1 : 0
      )
    : 0;

  let currentLevelObj = CREATOR_LEVELS[0];
  for (const lvl of CREATOR_LEVELS) {
    if (totalChats >= lvl.minChats && estimatedChatters >= lvl.minChatters) {
      currentLevelObj = lvl;
    }
  }
  const nextLevelObj = CREATOR_LEVELS.find((l) => l.level === currentLevelObj.level + 1) || null;

  const chatTarget = nextLevelObj ? nextLevelObj.minChats : currentLevelObj.minChats || 1500000;
  const chatterTarget = nextLevelObj ? nextLevelObj.minChatters : currentLevelObj.minChatters || 70000;
  const chatsProgressPct = chatTarget > 0 ? Math.min(100, Math.round((totalChats / chatTarget) * 100)) : 100;
  const chattersProgressPct = chatterTarget > 0 ? Math.min(100, Math.round((estimatedChatters / chatterTarget) * 100)) : 100;

  const charsCount = chars.length;
  const grossDiamonds = Math.max(
    charsCount > 0 ? 20 : 0,
    totalGifts * 4 + Math.floor(totalChats / 20) + charsCount * 10
  );
  const sharePercent = APP_CONFIG.creatorSharePercent;
  const totalEstimatedDiamonds = Math.floor((grossDiamonds * sharePercent) / 100);
  const claimedDiamonds = Number(creator?.claimedEarningsDiamonds) || 0;
  const claimableDiamonds = Math.max(0, totalEstimatedDiamonds - claimedDiamonds);

  const score = totalChats + totalLikes * 12 + totalGifts * 25 + followersCount * 4;
  const rankLabel = score >= 15000 ? "#18" : score >= 4000 ? "#86" : score >= 500 ? "#340" : "999+";

  const characterBreakdown = chars
    .map((c) => {
      const cChats = Number(c.chatsCount) || 0;
      const cGifts = Number(c.giftsCount) || 0;
      const cLikes = Number(c.likes) || 0;
      const gross = 10 + cGifts * 4 + Math.floor(cChats / 20);
      const earned = Math.floor((gross * sharePercent) / 100);
      return {
        ...c,
        earnedDiamonds: earned,
        score: cChats + cLikes * 8 + cGifts * 20
      };
    })
    .sort((a, b) => b.score - a.score);

  return {
    charsCount,
    totalChats,
    totalLikes,
    totalGifts,
    followersCount,
    estimatedChatters,
    currentLevel: currentLevelObj,
    nextLevel: nextLevelObj,
    chatTarget,
    chatterTarget,
    chatsProgressPct,
    chattersProgressPct,
    grossDiamonds,
    sharePercent,
    totalEstimatedDiamonds,
    claimedDiamonds,
    claimableDiamonds,
    rankLabel,
    characterBreakdown
  };
}

function fmtShortDay(d) {
  return `${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")}`;
}

function fmtFullDay(d) {
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")}`;
}

export function getWeeklyReportOptions() {
  const now = new Date();
  const dayOfWeek = (now.getDay() + 6) % 7; // Monday = 0
  const thisMonday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - dayOfWeek);
  const weeks = [];
  for (let i = 0; i < 4; i++) {
    const start = new Date(thisMonday.getTime() - i * 7 * 86400000);
    const end = new Date(start.getTime() + 6 * 86400000);
    weeks.push({
      index: i,
      shortLabel: `${fmtShortDay(start)}-${fmtShortDay(end)}`,
      fullLabel: `${fmtFullDay(start)} - ${fmtFullDay(end)}`,
      tag: i === 0 ? "Tuần này" : i === 1 ? "Tuần trước" : `${i} tuần trước`
    });
  }
  return weeks;
}

function computePercentile(value, avg) {
  if (value <= 0) return 0;
  const ratio = value / Math.max(1, avg);
  return Math.min(99, Math.max(15, Math.round(45 + Math.min(ratio, 3) * 18)));
}

export function computeWeeklyReport(summary, allCharacters = [], weekIndex = 0) {
  const decay = [1, 0.78, 0.62, 0.45][weekIndex] ?? 0.5;
  const wkSaves = Math.round((summary.charsCount * 3 + summary.totalLikes * 0.45) * decay);
  const wkFollowers = Math.round((summary.followersCount * 0.14 + summary.charsCount) * decay);
  const wkChats = Math.round(Math.max(summary.totalChats * 0.22, summary.charsCount * 12) * decay);
  const wkLikes = Math.round(Math.max(summary.totalLikes * 0.25, summary.charsCount * 2) * decay);
  const wkChars = weekIndex === 0 ? summary.charsCount : Math.max(0, Math.round(summary.charsCount * 0.5 * decay));
  const wkViews = Math.round((wkChats * 4 + wkLikes * 12 + summary.charsCount * 45) * decay);

  const metrics = [
    { key: "saves", label: "Lưu", value: wkSaves, avg: 6, angleDeg: -90 },
    { key: "followers", label: "Người theo dõi", value: wkFollowers, avg: 4, angleDeg: -30 },
    { key: "chats", label: "Trò chuyện", value: wkChats, avg: 38, angleDeg: 30 },
    { key: "likes", label: "Thích", value: wkLikes, avg: 5, angleDeg: 90 },
    { key: "chars", label: "Nhân vật", value: wkChars, avg: 1, angleDeg: 150 },
    { key: "views", label: "Lượt xem", value: wkViews, avg: 160, angleDeg: 210 }
  ].map((m) => {
    const percentile = computePercentile(m.value, m.avg);
    const normUser = m.value <= 0 ? 0.12 : Math.min(0.96, 0.22 + (percentile / 100) * 0.74);
    const normAvg = 0.42;
    return {
      ...m,
      percentile,
      normUser,
      normAvg
    };
  });

  const top3 = summary.characterBreakdown.slice(0, 3);
  const publicPool = (Array.isArray(allCharacters) ? allCharacters : [])
    .filter((c) => c.isPublic)
    .slice()
    .sort((a, b) => (b.chatsCount || 0) - (a.chatsCount || 0));
  const trendingChar = summary.characterBreakdown[0] || publicPool[0] || null;

  return {
    weekIndex,
    wkFollowers,
    wkLikes,
    wkChats,
    wkSaves,
    wkViews,
    metrics,
    top3,
    trendingChar
  };
}
