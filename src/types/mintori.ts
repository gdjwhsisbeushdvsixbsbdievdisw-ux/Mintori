export type NavTab = 'home' | 'explore' | 'create' | 'messages' | 'profile';

export type ThemeMode = 'light' | 'dark';

export type SeasonSetting = 'auto' | 'spring' | 'summer' | 'autumn' | 'winter';
export type SeasonId = 'spring' | 'summer' | 'autumn' | 'winter';
export type ParticleDensity = 'low' | 'medium' | 'high';
export type MascotPose = 'standing' | 'flying' | 'perching' | 'sleeping';

export type UserRole =
  | 'Owner'
  | 'Super Admin'
  | 'Admin'
  | 'Moderator'
  | 'VIP'
  | 'Creator'
  | 'User';

export type CharacterType = 'standard' | 'html';

export type CharacterCategory =
  | 'Bạn đồng hành'
  | 'Đời thường'
  | 'Giả tưởng'
  | 'Học tập'
  | 'Tương tác HTML';

export interface CharacterItem {
  id: string;
  name: string;
  type: CharacterType;
  avatarUrl: string;
  category: CharacterCategory;
  description: string;
  personality: string;
  greeting: string;
  tags: string[];
  isPublic: boolean;
  htmlContent?: string;
  creatorId: string;
  creatorName: string;
  featured?: boolean;
  likes: number;
  chatsCount: number;
  giftsCount: number;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  sender: 'user' | 'character' | 'system';
  text: string;
  giftName?: string;
  createdAt: string;
}

export interface GiftItem {
  id: string;
  name: string;
  currency: 'gold' | 'diamonds';
  price: number;
  description: string;
}

export interface WalletBalance {
  diamonds: number; // Kim Cương 💎
  gold: number; // Vàng 🪙
}

export interface UserProfile {
  id: string;
  name: string;
  handle: string;
  role: UserRole;
  bio: string;
  vipExpiresAt: string | null;
}

export interface AppSettings {
  theme: ThemeMode;
  season: SeasonSetting;
  seasonEffectsEnabled: boolean;
  particleDensity: ParticleDensity;
  mascotEnabled: boolean;
  mascotPose: MascotPose;
}

export type NotificationCategory =
  | 'system'
  | 'community'
  | 'reward'
  | 'admin'
  | 'moderation'
  | 'follow_update'
  | 'like'
  | 'comment'
  | 'save'
  | 'follower';

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  createdAt: string;
  read: boolean;
  category: NotificationCategory;
  badge?: string;
  actorName?: string;
  actorAvatarUrl?: string;
  characterId?: string;
  characterAvatarUrl?: string;
  fullContent?: string;
}

export type TransactionType =
  | 'topup'
  | 'exchange'
  | 'shop'
  | 'vip'
  | 'gift'
  | 'quest'
  | 'creator'
  | 'admin_adjust';
export type TransactionStatus = 'success' | 'failed' | 'cancelled' | 'pending';
export type PaymentMethodId = 'momo' | 'zalopay' | 'vnpay' | 'bank';

export interface TopUpPackageItem {
  id: string;
  label: string;
  diamonds: number;
  bonusDiamonds: number;
  priceVnd: number;
}

export interface ManagedUser {
  id: string;
  name: string;
  handle: string;
  role: UserRole;
  createdAt: string;
}

export interface TransactionRecord {
  id: string;
  code: string;
  createdAt: string;
  type: TransactionType;
  description: string;
  amountDelta: number; // + for gain, - for spend, 0 if failed/cancelled
  currency: 'diamonds' | 'gold';
  status: TransactionStatus;
  balanceAfter: number;
  method?: string;
}

export type ShopCategory =
  | 'avatar_frame'
  | 'chat_bg'
  | 'bird_skin'
  | 'season_effect'
  | 'gift';

export interface ShopItem {
  id: string;
  name: string;
  category: ShopCategory;
  currency: 'diamonds' | 'gold';
  price: number;
  description: string;
  previewKey: string;
  vipOnly?: boolean;
}

export interface EquippedItems {
  avatarFrame: string | null;
  chatBg: string | null;
  birdSkin: string; // default 'snow'
  seasonEffect: string | null;
}

export type VipPlanId = 'monthly' | 'quarterly' | 'yearly';

export interface VipPlanConfig {
  id: VipPlanId;
  name: string;
  durationDays: number;
  priceDiamonds: number;
  bonusGold: number;
  rewardMultiplierLabel: string;
  perks: readonly string[];
}

export type QuestFrequency = 'daily' | 'weekly' | 'once';

export interface QuestProgressState {
  dailyCheckInDone: boolean;
  dailyChatCount: number;
  dailyChatDate?: string;
  weeklyRecommendCount: number;
  inviteFriendUsed: boolean;
  claimedQuestIds: string[];
}

export type CreatorStatus = 'none' | 'pending' | 'approved' | 'rejected';

export interface CreatorProfileState {
  status: CreatorStatus;
  penName: string;
  specialty: string;
  appliedAt: string | null;
  followersCount: number;
  claimedEarningsDiamonds: number;
}

export interface ForumComment {
  id: string;
  authorName: string;
  content: string;
  createdAt: string;
}

export interface ForumReport {
  id: string;
  postId: string;
  postTitle: string;
  reporterName: string;
  reason: string;
  createdAt: string;
  resolved: boolean;
}

export interface ChatReport {
  id: string;
  characterId: string;
  characterName: string;
  messageId?: string;
  messageExcerpt: string;
  reporterName: string;
  reason: string;
  createdAt: string;
  resolved: boolean;
}

export interface ForumPost {
  id: string;
  title: string;
  category: 'Thảo luận' | 'Chia sẻ nhân vật' | 'Góp ý' | 'Hướng dẫn HTML';
  content: string;
  authorId: string;
  authorName: string;
  createdAt: string;
  likes: number;
  likedByMe: boolean;
  comments: ForumComment[];
}

export type CoupleStatus = 'single' | 'outgoing_pending' | 'incoming_pending' | 'paired';

export interface CoupleState {
  status: CoupleStatus;
  coupleId?: string | null;
  partnerName: string;
  partnerHandle: string;
  intimacyPoints: number;
  xp?: number;
  level?: number;
  levelName?: string;
  levelBadge?: string;
  nextLevel?: { level: number; name: string; minXp: number } | null;
  progressPct?: number;
  xpToNext?: number;
  streakDays?: number;
  pairedAt: string | null;
  lastDailyGreetingDate: string | null;
  members?: Array<{ userId: string; name: string; handle: string; avatarUrl?: string | null; role: string; joinedAt?: string }>;
  selfMember?: { userId: string; name: string; handle: string; avatarUrl?: string | null; role: string; joinedAt?: string } | null;
  partnerMember?: { userId: string; name: string; handle: string; avatarUrl?: string | null; role: string; joinedAt?: string } | null;
  incomingInvites?: Array<{ id: string; senderId?: string; senderName: string; senderHandle: string; createdAt?: string }>;
  outgoingInvite?: { id: string; recipientName: string; recipientHandle: string; createdAt?: string } | null;
  tasks?: Array<Record<string, unknown>>;
  achievements?: Array<Record<string, unknown>>;
  history?: Array<Record<string, unknown>>;
}

export interface CouponItem {
  code: string;
  currency: 'diamonds' | 'gold';
  amount: number;
  remaining: number;
}

export interface SystemNotificationPayload {
  title: string;
  message: string;
  badge?: string;
}

export interface MintoriState {
  activeTab: NavTab;
  user: UserProfile;
  wallet: WalletBalance;
  settings: AppSettings;
  notifications: NotificationItem[];
  characters: CharacterItem[];
  favoriteCharacterIds: string[];
  likedCharacterIds: string[];
  conversations: Record<string, ChatMessage[]>;
  activeChatCharacterId: string | null;
  transactions: TransactionRecord[];
  inventoryItemIds: string[];
  giftCounts: Record<string, number>;
  equipped: EquippedItems;
  quests: QuestProgressState;
  creator: CreatorProfileState;
  forumPosts: ForumPost[];
  forumReports: ForumReport[];
  chatReports?: ChatReport[];
  couple: CoupleState;
  managedUsers: ManagedUser[];
  topUpPackages: TopUpPackageItem[];
  shopItems: ShopItem[];
  coupons?: CouponItem[];
}

