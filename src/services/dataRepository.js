import { APP_CONFIG } from "../config/appConfig";
import { DEFAULT_CHARACTER_AVATARS, INITIAL_MINTORI_STATE } from "../data/mockSeed";
import { safeReadStorage, safeWriteStorage } from "./storageService";
const VALID_DEFAULT_AVATAR_URLS = new Set(Object.values(DEFAULT_CHARACTER_AVATARS));
function getDefaultAvatarForCharacter(char) {
  if (!char || typeof char !== "object") return "";
  const id = String(char.id || "");
  if (DEFAULT_CHARACTER_AVATARS[id]) return DEFAULT_CHARACTER_AVATARS[id];
  const name = String(char.name || "").toLowerCase();
  if (name.includes("sora")) return DEFAULT_CHARACTER_AVATARS.char_sora;
  if (name.includes("kuro")) return DEFAULT_CHARACTER_AVATARS.char_kuro;
  if (name.includes("mei")) return DEFAULT_CHARACTER_AVATARS.char_mei;
  if (name.includes("lumina")) return DEFAULT_CHARACTER_AVATARS.char_lumina;
  if (name.includes("hộp nhạc") || name.includes("hop nhac") || name.includes("mino") || char.type === "html") {
    return DEFAULT_CHARACTER_AVATARS.char_mino_card;
  }
  return "";
}
function repairCharactersAvatars(characters) {
  return characters.map((char) => {
    const raw = String(char?.avatarUrl || "").trim();
    const fallback = getDefaultAvatarForCharacter(char);
    if (!fallback) return char;
    const isStaleLocalAsset = raw.startsWith("/src/assets/images/") && !VALID_DEFAULT_AVATAR_URLS.has(raw);
    if (!raw || isStaleLocalAsset) {
      return { ...char, avatarUrl: fallback };
    }
    return char;
  });
}
function mergeWithDefaults(partial) {
  const safeDiamonds = typeof partial.wallet?.diamonds === "number" && partial.wallet.diamonds >= 0 ? Math.floor(partial.wallet.diamonds) : INITIAL_MINTORI_STATE.wallet.diamonds;
  const safeGold = typeof partial.wallet?.gold === "number" && partial.wallet.gold >= 0 ? Math.floor(partial.wallet.gold) : INITIAL_MINTORI_STATE.wallet.gold;
  const rawChars = Array.isArray(partial.characters) && partial.characters.length > 0 ? partial.characters : INITIAL_MINTORI_STATE.characters;
  return {
    activeTab: partial.activeTab ?? INITIAL_MINTORI_STATE.activeTab,
    user: {
      ...INITIAL_MINTORI_STATE.user,
      ...partial.user ?? {}
    },
    wallet: {
      diamonds: safeDiamonds,
      gold: safeGold
    },
    settings: {
      ...INITIAL_MINTORI_STATE.settings,
      ...partial.settings ?? {}
    },
    notifications: Array.isArray(partial.notifications) ? partial.notifications : INITIAL_MINTORI_STATE.notifications,
    characters: repairCharactersAvatars(rawChars),
    favoriteCharacterIds: Array.isArray(partial.favoriteCharacterIds) ? partial.favoriteCharacterIds : INITIAL_MINTORI_STATE.favoriteCharacterIds,
    likedCharacterIds: Array.isArray(partial.likedCharacterIds) ? partial.likedCharacterIds : INITIAL_MINTORI_STATE.likedCharacterIds,
    conversations: partial.conversations && typeof partial.conversations === "object" ? partial.conversations : INITIAL_MINTORI_STATE.conversations,
    activeChatCharacterId: partial.activeChatCharacterId ?? INITIAL_MINTORI_STATE.activeChatCharacterId,
    transactions: Array.isArray(partial.transactions) ? partial.transactions : INITIAL_MINTORI_STATE.transactions,
    inventoryItemIds: Array.isArray(partial.inventoryItemIds) && partial.inventoryItemIds.length > 0 ? partial.inventoryItemIds : INITIAL_MINTORI_STATE.inventoryItemIds,
    giftCounts: partial.giftCounts && typeof partial.giftCounts === "object" ? partial.giftCounts : INITIAL_MINTORI_STATE.giftCounts,
    equipped: {
      ...INITIAL_MINTORI_STATE.equipped,
      ...partial.equipped ?? {}
    },
    quests: {
      ...INITIAL_MINTORI_STATE.quests,
      ...partial.quests ?? {},
      claimedQuestIds: Array.isArray(partial.quests?.claimedQuestIds) ? partial.quests.claimedQuestIds : INITIAL_MINTORI_STATE.quests.claimedQuestIds
    },
    creator: {
      ...INITIAL_MINTORI_STATE.creator,
      ...partial.creator ?? {}
    },
    forumPosts: Array.isArray(partial.forumPosts) && partial.forumPosts.length > 0 ? partial.forumPosts : INITIAL_MINTORI_STATE.forumPosts,
    forumReports: Array.isArray(partial.forumReports) ? partial.forumReports : INITIAL_MINTORI_STATE.forumReports,
    couple: {
      ...INITIAL_MINTORI_STATE.couple,
      ...partial.couple ?? {}
    },
    managedUsers: Array.isArray(partial.managedUsers) && partial.managedUsers.length > 0 ? partial.managedUsers : INITIAL_MINTORI_STATE.managedUsers,
    topUpPackages: Array.isArray(partial.topUpPackages) && partial.topUpPackages.length > 0 ? partial.topUpPackages : INITIAL_MINTORI_STATE.topUpPackages,
    shopItems: Array.isArray(partial.shopItems) && partial.shopItems.length > 0 ? partial.shopItems : INITIAL_MINTORI_STATE.shopItems
  };
}
const localMintoriRepository = {
  loadState() {
    const { data, error } = safeReadStorage(
      APP_CONFIG.storageKey,
      INITIAL_MINTORI_STATE
    );
    return {
      state: mergeWithDefaults(data),
      storageWarning: error
    };
  },
  saveState(state) {
    const { ok, error } = safeWriteStorage(APP_CONFIG.storageKey, state);
    return { ok, storageWarning: error };
  },
  resetState() {
    const fresh = structuredClone(INITIAL_MINTORI_STATE);
    safeWriteStorage(APP_CONFIG.storageKey, fresh);
    return fresh;
  }
};
function hasAdminAccess(role) {
  return APP_CONFIG.adminRoles.includes(role);
}
function getUnreadCount(notifications) {
  return notifications.filter((item) => !item.read).length;
}
function isValidNavTab(value) {
  return ["home", "explore", "create", "messages", "profile"].includes(value);
}
function formatTimeNow() {
  const now = /* @__PURE__ */ new Date();
  return now.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
}
function generateSampleCharacterReply(character, userMessage) {
  const cleanMsg = userMessage.trim().toLowerCase();
  const shortName = character.name.split("—")[0].trim();
  if (cleanMsg.includes("chào") || cleanMsg.includes("hello") || cleanMsg.includes("hi")) {
    return `${character.greeting}`;
  }
  if (cleanMsg.includes("buồn") || cleanMsg.includes("mệt") || cleanMsg.includes("áp lực")) {
    return `Mình nghe bạn nói mà thương quá. Với tính cách "${character.personality}", ${shortName} luôn sẵn sàng ngồi cạnh lắng nghe bạn. Bạn hít thở sâu một chút rồi kể thêm cho mình nhé!`;
  }
  if (cleanMsg.includes("tên") || cleanMsg.includes("là ai")) {
    return `Mình là ${character.name}. ${character.description}`;
  }
  if (cleanMsg.includes("cảm ơn") || cleanMsg.includes("tuyệt")) {
    return `Không có gì đâu! Được trò chuyện cùng bạn là niềm vui lớn nhất của ${shortName} hôm nay đấy.`;
  }
  const templates = [
    `Nghe thú vị thật đấy! "${userMessage.trim()}" — ${shortName} rất thích cách bạn chia sẻ. Bạn có muốn kể tiếp chi tiết không?`,
    `Hmm, điều bạn vừa nói làm mình nhớ tới sở thích ${character.tags[0] ?? "sáng tạo"}. Nếu là ${shortName}, mình sẽ chọn giữ năng lượng tích cực cho bước tiếp theo!`,
    `${shortName} đang lắng nghe chăm chú đây. Theo phong cách "${character.personality}", mình nghĩ bạn đang làm rất tốt rồi đó!`
  ];
  const index = Math.abs(userMessage.length + character.name.length) % templates.length;
  return templates[index];
}
function ensureInitialConversation(conversations, character) {
  const existing = conversations[character.id];
  if (existing && existing.length > 0) return existing;
  return [
    {
      id: `msg_init_${character.id}`,
      sender: "character",
      text: character.greeting,
      createdAt: formatTimeNow()
    }
  ];
}
function formatDateTimeNow() {
  const now = /* @__PURE__ */ new Date();
  const day = String(now.getDate()).padStart(2, "0");
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const time = now.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
  return `${day}/${month} ${time}`;
}
function generateTxCode() {
  const rand = Math.floor(1e3 + Math.random() * 9e3);
  const tail = String(Date.now()).slice(-3);
  return `MNT-${rand}${tail}`;
}
function isVipActive(vipExpiresAt) {
  if (!vipExpiresAt) return false;
  return new Date(vipExpiresAt).getTime() > Date.now();
}
function formatVipExpiry(vipExpiresAt) {
  if (!vipExpiresAt) return "Chưa kích hoạt";
  const date = new Date(vipExpiresAt);
  if (Number.isNaN(date.getTime())) return "Chưa kích hoạt";
  return date.toLocaleDateString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric"
  });
}
export {
  ensureInitialConversation,
  formatDateTimeNow,
  formatTimeNow,
  formatVipExpiry,
  generateSampleCharacterReply,
  generateTxCode,
  getUnreadCount,
  hasAdminAccess,
  isValidNavTab,
  isVipActive,
  localMintoriRepository
};
