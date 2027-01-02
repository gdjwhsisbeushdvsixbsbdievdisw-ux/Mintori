import { APP_CONFIG } from "../config/appConfig";
import { INITIAL_MINTORI_STATE } from "../data/mockSeed";
import { apiRequest, getApiAccessToken, setApiAccessToken } from "../services/apiClient";
import {
  ensureInitialConversation,
  formatDateTimeNow,
  formatTimeNow,
  generateTxCode,
  getUnreadCount,
  hasAdminAccess,
  isVipActive,
  localMintoriRepository
} from "../services/dataRepository";
import { safeReadStorage, safeWriteStorage } from "../services/storageService";
import { escapeHtml } from "./dom";
import { renderTemplate } from "./template";
import appShellTemplate from "../templates/app-shell.html?raw";
import { BottomNavComponent } from "../components/BottomNav";
import { CharacterDetailModalController } from "../components/CharacterDetailModal";
import { MascotBirdComponent } from "../components/MascotBird";
import { SeasonalEffectsController } from "../components/SeasonalEffects";
import { TopBarComponent } from "../components/TopBar";
import { AdminModalController } from "../overlays/AdminModal";
import { AuthModalController } from "../overlays/AuthModal";
import {
  auth,
  formatFirebaseAuthError,
  onAuthStateChanged,
  signInWithFirebaseGoogle,
  signOutFirebase,
  syncFirebaseUserProfile,
  testConnection
} from "../firebase/client";
import { CoupleModalController } from "../overlays/CoupleModal";
import { CreatorModalController } from "../overlays/CreatorModal";
import { ForumModalController } from "../overlays/ForumModal";
import { NotificationsDrawerController } from "../overlays/NotificationsDrawer";
import { QuestsModalController } from "../overlays/QuestsModal";
import { SettingsDrawerController } from "../overlays/SettingsDrawer";
import { ShopModalController } from "../overlays/ShopModal";
import { VipModalController } from "../overlays/VipModal";
import { WalletModalController } from "../overlays/WalletModal";
import { CreateCharacterPage } from "../pages/CreateCharacterPage";
import { ExplorePage } from "../pages/ExplorePage";
import { HomePage } from "../pages/HomePage";
import { MessagesPage } from "../pages/MessagesPage";
import { ProfilePage } from "../pages/ProfilePage";
const UI_SETTINGS_STORAGE_KEY = "mintori_ui_settings_v1";
function getTodayClientDateKey() {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Ho_Chi_Minh",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).format(/* @__PURE__ */ new Date());
  } catch {
    return (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
  }
}
const GUEST_USER = {
  id: "guest",
  name: "Khách Mintori",
  handle: "@khach",
  role: "User",
  bio: "Đăng nhập để lưu nhân vật, số dư 💎🪙 và tham gia cộng đồng Mintori.",
  vipExpiresAt: null
};
class MintoriApp {
  constructor(root) {
    this.supabaseConfigured = false;
    this.isAuthenticated = false;
    this.authEmail = "";
    this.oauthUser = null;
    this.authModalOpen = false;
    this.authModalMode = "login";
    this.adminTransactions = null;
    this.chatReports = [];
    this.serverDailyChatLimit = null;
    this.adminCreatorTarget = null;
    this.activeModal = "none";
    this.lastRenderedModal = "none";
    this.lastRenderedTab = null;
    this.walletInitialTab = "topup";
    this.creatorInitialView = "home";
    this.selectedCharacter = null;
    this.searchQuery = "";
    this.toastMessage = null;
    this.toastTimer = null;
    this.txLock = 0;
    // Component controllers
    this.topbar = new TopBarComponent();
    this.bottomNav = new BottomNavComponent();
    this.mascotBird = new MascotBirdComponent();
    this.seasonalEffects = new SeasonalEffectsController();
    this.charDetailModal = new CharacterDetailModalController();
    // Pages
    this.homePage = new HomePage();
    this.explorePage = new ExplorePage();
    this.createPage = new CreateCharacterPage();
    this.messagesPage = new MessagesPage();
    this.profilePage = new ProfilePage();
    // Overlays
    this.walletModal = new WalletModalController();
    this.shopModal = new ShopModalController();
    this.vipModal = new VipModalController();
    this.questsModal = new QuestsModalController();
    this.creatorModal = new CreatorModalController();
    this.forumModal = new ForumModalController();
    this.coupleModal = new CoupleModalController();
    this.notificationsDrawer = new NotificationsDrawerController();
    this.adminModal = new AdminModalController();
    this.settingsDrawer = new SettingsDrawerController();
    this.authModal = new AuthModalController();
    this.showToast = (msg) => {
      this.toastMessage = msg;
      this.renderToast();
      if (this.toastTimer) window.clearTimeout(this.toastTimer);
      this.toastTimer = window.setTimeout(() => {
        this.toastMessage = null;
        this.renderToast();
      }, 2800);
    };
    this.openAuth = (mode = "login") => {
      this.authModalMode = mode;
      this.authModalOpen = true;
      this.renderAuth();
    };
    this.closeActiveModal = () => {
      if (this.activeModal === "none") return;
      const closing = this.activeModal;
      this.activeModal = "none";
      this.closeOverlayController(closing);
      this.lastRenderedModal = "none";
      this.overlaySlot.innerHTML = "";
    };
    this.loadOAuthSession = async () => {
      const res = await apiRequest("/api/auth/session");
      if (res.ok && res.data?.authenticated && res.data.user) {
        this.oauthUser = res.data.user;
        this.isAuthenticated = true;
        this.authEmail = res.data.user.email || (res.data.user.provider === "google" ? "Tài khoản Google" : "Tài khoản Facebook");
        return true;
      }
      this.oauthUser = null;
      return false;
    };
    this.loadAdminOverview = async (role, configured) => {
      if (!configured || !getApiAccessToken() || !hasAdminAccess(role)) {
        this.adminTransactions = null;
        this.adminCreatorTarget = null;
        if (configured) this.chatReports = [];
        return;
      }
      const res = await apiRequest("/api/admin/overview");
      if (!res.ok || !res.data) return;
      const overview = res.data;
      if (Array.isArray(overview.chatReports)) {
        this.chatReports = overview.chatReports;
      }
      this.adminTransactions = Array.isArray(overview.transactions) && overview.transactions.length > 0 ? overview.transactions : null;
      const apps = overview.creatorApplications ?? [];
      const featuredApp = apps.find((a) => a.status === "pending") ?? apps[0] ?? null;
      if (featuredApp) {
        this.adminCreatorTarget = {
          userId: featuredApp.user_id,
          profile: {
            status: featuredApp.status,
            penName: featuredApp.pen_name,
            specialty: featuredApp.specialty,
            appliedAt: featuredApp.applied_at,
            followersCount: featuredApp.followers_count ?? 0,
            claimedEarningsDiamonds: featuredApp.claimed_earnings_diamonds ?? 0
          }
        };
      } else {
        this.adminCreatorTarget = null;
      }
      this.setState((prev) => ({
        ...prev,
        forumReports: overview.forumReports ?? prev.forumReports,
        managedUsers: overview.managedUsers ?? prev.managedUsers
      }));
    };
    this.refreshBootstrap = async () => {
      const res = await apiRequest("/api/bootstrap");
      if (!res.ok || !res.data) return null;
      const data = res.data;
      if (!data.supabaseConfigured) {
        this.supabaseConfigured = false;
        this.isAuthenticated = Boolean(this.oauthUser);
        if (typeof data.dailyChatLimit === "number") {
          this.serverDailyChatLimit = data.dailyChatLimit;
        }
        if (this.oauthUser || typeof data.dailyChatCount === "number") {
          const todayKey = getTodayClientDateKey();
          const oUser = this.oauthUser;
          this.setState((prev) => ({
            ...prev,
            user: oUser ? {
              ...prev.user,
              id: oUser.id,
              name: oUser.name,
              handle: oUser.email ? `@${oUser.email.split("@")[0]}` : `@${oUser.provider}_user`
            } : prev.user,
            quests: typeof data.dailyChatCount === "number" ? {
              ...prev.quests,
              dailyChatDate: todayKey,
              dailyChatCount: data.dailyChatCount ?? prev.quests.dailyChatCount
            } : prev.quests
          }));
        } else {
          this.renderAll();
        }
        return data;
      }
      this.supabaseConfigured = true;
      this.serverDailyChatLimit = null;
      this.isAuthenticated = Boolean(data.authenticated && data.profile || this.oauthUser);
      const storedUiSettings = safeReadStorage(
        UI_SETTINGS_STORAGE_KEY,
        {}
      ).data;
      this.setState((prev) => {
        const serverProfile = data.profile;
        const mergedSettings = {
          ...INITIAL_MINTORI_STATE.settings,
          ...storedUiSettings,
          ...serverProfile?.settings ?? {}
        };
        const nextUser = serverProfile ? {
          id: serverProfile.id,
          name: serverProfile.name,
          handle: serverProfile.handle,
          role: serverProfile.role,
          bio: serverProfile.bio,
          vipExpiresAt: serverProfile.vip_expires_at
        } : this.oauthUser ? {
          ...GUEST_USER,
          id: this.oauthUser.id,
          name: this.oauthUser.name,
          handle: this.oauthUser.email ? `@${this.oauthUser.email.split("@")[0]}` : `@${this.oauthUser.provider}_user`
        } : GUEST_USER;
        const nextWallet = serverProfile ? { diamonds: serverProfile.diamonds, gold: serverProfile.gold } : { diamonds: 0, gold: 0 };
        const nextChars = Array.isArray(data.characters) ? data.characters : prev.characters;
        const activeChatStillExists = prev.activeChatCharacterId && nextChars.some((c) => c.id === prev.activeChatCharacterId);
        return {
          ...prev,
          user: nextUser,
          wallet: nextWallet,
          settings: mergedSettings,
          characters: nextChars,
          topUpPackages: Array.isArray(data.topUpPackages) && data.topUpPackages.length > 0 ? data.topUpPackages : prev.topUpPackages,
          shopItems: Array.isArray(data.shopItems) && data.shopItems.length > 0 ? data.shopItems : prev.shopItems,
          forumPosts: Array.isArray(data.forumPosts) ? data.forumPosts : prev.forumPosts,
          favoriteCharacterIds: data.authenticated ? data.favoriteCharacterIds ?? [] : [],
          likedCharacterIds: data.authenticated ? data.likedCharacterIds ?? [] : [],
          conversations: data.authenticated ? data.conversations ?? {} : {},
          activeChatCharacterId: activeChatStillExists ? prev.activeChatCharacterId : nextChars[0]?.id ?? null,
          transactions: data.authenticated ? data.transactions ?? [] : [],
          notifications: Array.isArray(data.notifications) && data.notifications.length > 0 ? data.notifications : INITIAL_MINTORI_STATE.notifications,
          inventoryItemIds: serverProfile ? serverProfile.inventory_item_ids ?? [] : [],
          giftCounts: serverProfile ? serverProfile.gift_counts ?? {} : {},
          equipped: serverProfile ? {
            avatarFrame: serverProfile.equipped_avatar_frame,
            chatBg: serverProfile.equipped_chat_bg,
            birdSkin: serverProfile.equipped_bird_skin || "skin_snow",
            seasonEffect: serverProfile.equipped_season_effect
          } : INITIAL_MINTORI_STATE.equipped,
          quests: serverProfile?.quests ?? {
            dailyCheckInDone: false,
            dailyChatCount: 0,
            weeklyRecommendCount: 0,
            inviteFriendUsed: false,
            claimedQuestIds: []
          },
          creator: data.creator ?? {
            status: "none",
            penName: nextUser.name,
            specialty: "Nhân vật & HTML tương tác",
            appliedAt: null,
            followersCount: 0,
            claimedEarningsDiamonds: 0
          },
          couple: data.couple ?? {
            status: "single",
            partnerName: "",
            partnerHandle: "",
            intimacyPoints: 0,
            pairedAt: null,
            lastDailyGreetingDate: null
          },
          forumReports: data.authenticated ? prev.forumReports : [],
          managedUsers: data.authenticated ? prev.managedUsers : []
        };
      });
      if (data.authenticated && data.profile) {
        await this.loadAdminOverview(data.profile.role, true);
      } else {
        this.adminTransactions = null;
        this.adminCreatorTarget = null;
      }
      return data;
    };
    this.requireServerAuth = () => {
      if (!this.supabaseConfigured) return true;
      if (this.isAuthenticated && getApiAccessToken()) return true;
      this.showToast("Vui lòng đăng nhập để sử dụng tính năng này");
      this.openAuth("login");
      return false;
    };
    // Auth Handlers
    this.handleLogin = async (email, password) => {
      const res = await apiRequest("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password })
      });
      if (!res.ok || !res.data?.accessToken) {
        return { ok: false, error: res.error || "Email hoặc mật khẩu chưa chính xác." };
      }
      setApiAccessToken(res.data.accessToken);
      this.authEmail = email;
      this.isAuthenticated = true;
      await this.refreshBootstrap();
      this.showToast("Đăng nhập thành công!");
      return { ok: true };
    };
    this.handleRegister = async (name, email, password) => {
      const res = await apiRequest("/api/auth/register", {
        method: "POST",
        body: JSON.stringify({ name, email, password })
      });
      if (!res.ok || !res.data) {
        return { ok: false, error: res.error || "Không thể đăng ký tài khoản." };
      }
      if (res.data.requiresEmailConfirm || !res.data.accessToken) {
        return {
          ok: true,
          message: res.data.message || "Đăng ký thành công! Vui lòng kiểm tra email để xác nhận trước khi đăng nhập."
        };
      }
      setApiAccessToken(res.data.accessToken);
      this.authEmail = email;
      this.isAuthenticated = true;
      await this.refreshBootstrap();
      this.showToast("Tạo tài khoản thành công!");
      return { ok: true };
    };
    this.handleSendOtp = async (email, name) => {
      const res = await apiRequest("/api/auth/otp/send", {
        method: "POST",
        body: JSON.stringify({ email, name, redirectTo: window.location.origin })
      });
      if (!res.ok) {
        return {
          ok: false,
          error: res.error || "Không thể gửi mã OTP."
        };
      }
      return {
        ok: true,
        message: res.data?.message,
        retryAfterSeconds: res.data?.retryAfterSeconds ?? 60
      };
    };
    this.handleVerifyOtp = async (email, token, name) => {
      const res = await apiRequest("/api/auth/otp/verify", {
        method: "POST",
        body: JSON.stringify({ email, token, name })
      });
      if (!res.ok || !res.data?.accessToken) {
        return { ok: false, error: res.error || "Mã OTP không đúng hoặc đã hết hạn." };
      }
      setApiAccessToken(res.data.accessToken);
      this.authEmail = email;
      this.isAuthenticated = true;
      await this.refreshBootstrap();
      this.showToast("Xác minh OTP thành công!");
      return { ok: true };
    };
    this.handleGoogleSignIn = async () => {
      try {
        const fbUser = await signInWithFirebaseGoogle();
        let name = fbUser.displayName?.trim() || fbUser.email?.split("@")[0] || "Thành viên Google";
        let email = fbUser.email || "";
        let handle = email ? `@${email.split("@")[0]}` : "@google_user";
        let photoURL = fbUser.photoURL || null;
        try {
          const profile = await syncFirebaseUserProfile(fbUser);
          name = profile.name;
          email = profile.email;
          handle = profile.handle;
          photoURL = profile.photoURL || null;
        } catch {
        }
        this.oauthUser = {
          id: fbUser.uid,
          name,
          email,
          avatarUrl: photoURL,
          provider: "google"
        };
        this.isAuthenticated = true;
        this.authEmail = email || "Tài khoản Google";
        this.setState((prev) => ({
          ...prev,
          user: {
            ...prev.user,
            id: fbUser.uid,
            name,
            handle
          }
        }));
        this.showToast(`Xin chào ${name}! Đã đăng nhập bằng Google.`);
        return { ok: true };
      } catch (error) {
        return { ok: false, error: formatFirebaseAuthError(error) };
      }
    };
    this.handleOAuthSuccess = async () => {
      const ok = await this.loadOAuthSession();
      if (ok && this.oauthUser) {
        await this.refreshBootstrap();
        const label = this.oauthUser.provider === "google" ? "Google" : "Facebook";
        this.showToast(`Xin chào ${this.oauthUser.name}! Đã đăng nhập bằng ${label}.`);
      }
    };
    this.handleForgotPassword = async (email) => {
      const res = await apiRequest("/api/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify({ email, redirectTo: window.location.origin })
      });
      if (!res.ok) {
        return { ok: false, error: res.error || "Không thể gửi email đặt lại mật khẩu." };
      }
      return { ok: true, message: res.data?.message };
    };
    this.handleUpdatePassword = async (newPassword) => {
      const res = await apiRequest("/api/auth/update-password", {
        method: "POST",
        body: JSON.stringify({ newPassword })
      });
      if (!res.ok) {
        return { ok: false, error: res.error || "Không thể đổi mật khẩu." };
      }
      this.showToast("Đã cập nhật mật khẩu mới!");
      return { ok: true, message: res.data?.message };
    };
    this.handleLogout = async () => {
      setApiAccessToken(null);
      if (auth.currentUser) {
        try {
          await signOutFirebase();
        } catch {
        }
      }
      if (this.oauthUser) {
        await apiRequest("/api/auth/logout", { method: "POST" });
      }
      this.oauthUser = null;
      this.isAuthenticated = false;
      this.authEmail = "";
      this.closeActiveModal();
      await this.refreshBootstrap();
      this.showToast("Đã đăng xuất tài khoản");
    };
    this.openWalletAt = (tab = "topup") => {
      this.walletInitialTab = tab;
      this.openModal("wallet");
    };
    this.openCreatorAt = (view = "home") => {
      this.creatorInitialView = view;
      this.openModal("creator");
    };
    this.handleSelectTab = (tab) => {
      if (tab === "messages") {
        this.messagesPage.setMobilePane("list");
      }
      this.setState((prev) => ({ ...prev, activeTab: tab }));
      window.scrollTo(0, 0);
    };
    this.handleUpdateSettings = (patch) => {
      this.setState((prev) => {
        const nextSettings = { ...prev.settings, ...patch };
        if (this.supabaseConfigured && this.isAuthenticated && getApiAccessToken()) {
          void apiRequest("/api/profile", {
            method: "PATCH",
            body: JSON.stringify({ settings: nextSettings })
          });
        }
        return { ...prev, settings: nextSettings };
      });
    };
    this.handleUpdateProfile = async (patch) => {
      if (!this.requireServerAuth()) return;
      if (this.supabaseConfigured) {
        const res = await apiRequest("/api/profile", {
          method: "PATCH",
          body: JSON.stringify({ name: patch.name, bio: patch.bio })
        });
        if (!res.ok) {
          this.showToast(res.error || "Không thể cập nhật hồ sơ.");
          return;
        }
        await this.refreshBootstrap();
        this.showToast("Đã cập nhật thông tin hồ sơ");
        return;
      }
      this.setState((prev) => ({
        ...prev,
        user: {
          ...prev.user,
          name: patch.name ?? prev.user.name,
          bio: patch.bio ?? prev.user.bio
        }
      }));
      this.showToast("Đã cập nhật thông tin hồ sơ");
    };
    this.handleUploadAvatar = async (dataUrl) => {
      if (!this.supabaseConfigured || !this.isAuthenticated) return null;
      const res = await apiRequest("/api/upload/avatar", {
        method: "POST",
        body: JSON.stringify({ dataUrl })
      });
      if (!res.ok || !res.data?.publicUrl) {
        this.showToast(res.error || "Không thể tải ảnh lên máy chủ, dùng ảnh tạm.");
        return null;
      }
      return res.data.publicUrl;
    };
    this.handleMarkAllRead = async () => {
      if (this.supabaseConfigured && this.isAuthenticated) {
        await apiRequest("/api/notifications/read-all", { method: "POST" });
      }
      this.setState((prev) => ({
        ...prev,
        notifications: prev.notifications.map((n) => ({ ...n, read: true }))
      }));
    };
    this.handleMarkRead = async (id) => {
      if (this.supabaseConfigured && this.isAuthenticated) {
        await apiRequest(`/api/notifications/${id}/read`, { method: "POST" });
      }
      this.setState((prev) => ({
        ...prev,
        notifications: prev.notifications.map((n) => n.id === id ? { ...n, read: true } : n)
      }));
    };
    this.handleClearReadNotifications = async () => {
      if (this.supabaseConfigured && this.isAuthenticated) {
        await apiRequest("/api/notifications/read", { method: "DELETE" });
      }
      this.setState((prev) => ({
        ...prev,
        notifications: prev.notifications.filter((n) => !n.read)
      }));
      this.showToast("Đã xóa các thông báo đã đọc");
    };
    this.handleToggleFavorite = async (charId) => {
      if (!this.requireServerAuth()) return;
      if (this.supabaseConfigured) {
        const res = await apiRequest(
          `/api/characters/${charId}/favorite`,
          { method: "POST" }
        );
        if (!res.ok) {
          this.showToast(res.error || "Không thể cập nhật yêu thích.");
          return;
        }
        await this.refreshBootstrap();
        return;
      }
      this.setState((prev) => {
        const exists = prev.favoriteCharacterIds.includes(charId);
        const nextFavs = exists ? prev.favoriteCharacterIds.filter((id) => id !== charId) : [...prev.favoriteCharacterIds, charId];
        return { ...prev, favoriteCharacterIds: nextFavs };
      });
    };
    this.handleToggleLike = async (charId) => {
      if (!this.requireServerAuth()) return;
      if (this.supabaseConfigured) {
        const res = await apiRequest(
          `/api/characters/${charId}/like`,
          { method: "POST" }
        );
        if (!res.ok) {
          this.showToast(res.error || "Không thể thả tim nhân vật.");
          return;
        }
        await this.refreshBootstrap();
        return;
      }
      this.setState((prev) => {
        const alreadyLiked = prev.likedCharacterIds.includes(charId);
        const nextLiked = alreadyLiked ? prev.likedCharacterIds.filter((id) => id !== charId) : [...prev.likedCharacterIds, charId];
        const nextChars = prev.characters.map(
          (c) => c.id === charId ? { ...c, likes: Math.max(0, c.likes + (alreadyLiked ? -1 : 1)) } : c
        );
        return { ...prev, likedCharacterIds: nextLiked, characters: nextChars };
      });
    };
    this.handleCreateCharacter = async (newChar) => {
      if (!this.requireServerAuth()) return null;
      if (this.supabaseConfigured) {
        const res = await apiRequest(
          "/api/characters",
          {
            method: "POST",
            body: JSON.stringify({
              name: newChar.name,
              type: newChar.type,
              avatarUrl: newChar.avatarUrl,
              category: newChar.category,
              description: newChar.description,
              personality: newChar.personality,
              greeting: newChar.greeting,
              tags: newChar.tags,
              isPublic: newChar.isPublic,
              htmlContent: newChar.htmlContent
            })
          }
        );
        if (!res.ok || !res.data?.character) {
          this.showToast(res.error || "Không thể lưu nhân vật lên máy chủ.");
          return null;
        }
        const savedChar = res.data.character;
        await this.refreshBootstrap();
        this.showToast(
          savedChar.isPublic ? `Đã đăng "${savedChar.name}" lên Khám Phá!` : `Đã lưu nhân vật riêng tư "${savedChar.name}"`
        );
        return savedChar;
      }
      this.setState((prev) => ({
        ...prev,
        characters: [newChar, ...prev.characters],
        conversations: {
          ...prev.conversations,
          [newChar.id]: [
            {
              id: `msg_init_${newChar.id}`,
              sender: "character",
              text: newChar.greeting,
              createdAt: formatTimeNow()
            }
          ]
        }
      }));
      this.showToast(
        newChar.isPublic ? `Đã đăng "${newChar.name}" lên Khám Phá!` : `Đã lưu nhân vật riêng tư "${newChar.name}"`
      );
      return newChar;
    };
    this.handleToggleCharacterVisibility = async (charId) => {
      if (!this.requireServerAuth()) return;
      if (this.supabaseConfigured) {
        const target = this.state.characters.find((c) => c.id === charId);
        const isModOverride = target && target.creatorId !== this.state.user.id && hasAdminAccess(this.state.user.role);
        const endpoint = isModOverride ? `/api/admin/characters/${charId}/visibility` : `/api/characters/${charId}/visibility`;
        const res = await apiRequest(endpoint, { method: "PATCH" });
        if (!res.ok) {
          this.showToast(res.error || "Không thể đổi trạng thái hiển thị.");
          return;
        }
        await this.refreshBootstrap();
        this.showToast("Đã cập nhật trạng thái hiển thị nhân vật");
        return;
      }
      this.setState((prev) => ({
        ...prev,
        characters: prev.characters.map(
          (c) => c.id === charId ? { ...c, isPublic: !c.isPublic } : c
        )
      }));
      this.showToast("Đã cập nhật trạng thái hiển thị nhân vật");
    };
    this.handleDeleteCharacter = async (charId) => {
      if (!this.requireServerAuth()) return;
      if (this.supabaseConfigured) {
        const target = this.state.characters.find((c) => c.id === charId);
        const isModOverride = target && target.creatorId !== this.state.user.id && hasAdminAccess(this.state.user.role);
        const endpoint = isModOverride ? `/api/admin/characters/${charId}` : `/api/characters/${charId}`;
        const res = await apiRequest(endpoint, { method: "DELETE" });
        if (!res.ok) {
          this.showToast(res.error || "Không thể xóa nhân vật.");
          return;
        }
        await this.refreshBootstrap();
        this.showToast("Đã xóa nhân vật khỏi danh sách");
        return;
      }
      this.setState((prev) => {
        const nextChars = prev.characters.filter((c) => c.id !== charId);
        const nextFavs = prev.favoriteCharacterIds.filter((id) => id !== charId);
        return {
          ...prev,
          characters: nextChars,
          favoriteCharacterIds: nextFavs,
          activeChatCharacterId: prev.activeChatCharacterId === charId ? nextChars[0]?.id ?? null : prev.activeChatCharacterId
        };
      });
      this.showToast("Đã xóa nhân vật khỏi danh sách");
    };
    this.handleStartChat = (character) => {
      this.messagesPage.setMobilePane("chat");
      this.setState((prev) => {
        const existing = ensureInitialConversation(prev.conversations, character);
        return {
          ...prev,
          activeTab: "messages",
          activeChatCharacterId: character.id,
          conversations: {
            ...prev.conversations,
            [character.id]: existing
          }
        };
      });
      window.scrollTo(0, 0);
    };
    this.handleResetConversation = async (characterId) => {
      const targetChar = this.state.characters.find((c) => c.id === characterId);
      if (!targetChar) return { ok: false, error: "Không tìm thấy nhân vật." };
      if (this.supabaseConfigured && this.isAuthenticated) {
        const res = await apiRequest(`/api/chats/${characterId}/messages`, { method: "DELETE" });
        if (!res.ok) {
          return { ok: false, error: res.error || "Không thể tạo cuộc trò chuyện mới." };
        }
        const initialMsg = res.data?.initialMessage ?? {
          id: `msg_init_${characterId}_${Date.now()}`,
          sender: "character",
          text: targetChar.greeting,
          createdAt: formatTimeNow()
        };
        this.setState((prev) => ({
          ...prev,
          conversations: { ...prev.conversations, [characterId]: [initialMsg] }
        }));
        this.showToast("Đã bắt đầu cuộc trò chuyện mới");
        return { ok: true };
      }
      this.setState((prev) => ({
        ...prev,
        conversations: {
          ...prev.conversations,
          [characterId]: [
            {
              id: `msg_init_${characterId}_${Date.now()}`,
              sender: "character",
              text: targetChar.greeting,
              createdAt: formatTimeNow()
            }
          ]
        }
      }));
      this.showToast("Đã bắt đầu cuộc trò chuyện mới");
      return { ok: true };
    };
    this.handleSendMessage = async (characterId, text, chatOptions) => {
      if (!this.requireServerAuth()) {
        return {
          ok: false,
          error: "Vui lòng đăng nhập để trò chuyện với AI.",
          code: "AUTH_REQUIRED"
        };
      }
      const targetChar = this.state.characters.find((c) => c.id === characterId);
      if (!targetChar) {
        return { ok: false, error: "Không tìm thấy nhân vật." };
      }
      const todayKey = getTodayClientDateKey();
      if (this.supabaseConfigured) {
        const tempUserMsg = {
          id: `msg_u_${Date.now()}`,
          sender: "user",
          text,
          createdAt: formatTimeNow()
        };
        this.setState((prev) => {
          const currentThread2 = ensureInitialConversation(prev.conversations, targetChar);
          return {
            ...prev,
            conversations: {
              ...prev.conversations,
              [characterId]: [...currentThread2, tempUserMsg]
            }
          };
        });
        const res2 = await apiRequest(`/api/chats/${characterId}/messages`, {
          method: "POST",
          body: JSON.stringify({ text, chatOptions })
        });
        if (!res2.ok || !res2.data) {
          this.setState((prev) => {
            const currentThread2 = prev.conversations[characterId] ?? [];
            return {
              ...prev,
              conversations: {
                ...prev.conversations,
                [characterId]: currentThread2.filter((m) => m.id !== tempUserMsg.id)
              }
            };
          });
          return {
            ok: false,
            error: res2.error || "Không thể kết nối AI trả lời. Vui lòng bấm Gửi lại.",
            code: res2.code
          };
        }
        this.setState((prev) => {
          const currentThread2 = prev.conversations[characterId] ?? [];
          const withoutTemp = currentThread2.filter((m) => m.id !== tempUserMsg.id);
          const appended = [];
          if (res2.data?.userMessage) appended.push(res2.data.userMessage);
          else appended.push(tempUserMsg);
          if (res2.data?.replyMessage) appended.push(res2.data.replyMessage);
          return {
            ...prev,
            conversations: {
              ...prev.conversations,
              [characterId]: [...withoutTemp, ...appended]
            },
            characters: prev.characters.map(
              (c) => c.id === characterId ? { ...c, chatsCount: c.chatsCount + 1 } : c
            ),
            quests: {
              ...prev.quests,
              dailyChatDate: todayKey,
              dailyChatCount: res2.data?.dailyChatCount ?? prev.quests.dailyChatCount + 1
            }
          };
        });
        return { ok: true };
      }
      const currentThread = ensureInitialConversation(this.state.conversations, targetChar);
      const res = await apiRequest("/api/ai/chat", {
        method: "POST",
        body: JSON.stringify({
          character: {
            name: targetChar.name,
            category: targetChar.category,
            description: targetChar.description,
            personality: targetChar.personality,
            greeting: targetChar.greeting,
            tags: targetChar.tags
          },
          history: currentThread,
          text,
          chatOptions
        })
      });
      if (!res.ok || !res.data?.replyText) {
        return {
          ok: false,
          error: res.error || "Không thể kết nối AI trả lời. Vui lòng bấm Gửi lại.",
          code: res.code
        };
      }
      if (typeof res.data.dailyChatLimit === "number") {
        this.serverDailyChatLimit = res.data.dailyChatLimit;
      }
      const nowTime = formatTimeNow();
      const userMsg = {
        id: `msg_u_${Date.now()}`,
        sender: "user",
        text,
        createdAt: nowTime
      };
      const replyMsg = {
        id: `msg_c_${Date.now() + 1}`,
        sender: "character",
        text: res.data.replyText,
        createdAt: nowTime
      };
      this.setState((prev) => {
        const thread = ensureInitialConversation(prev.conversations, targetChar);
        const prevCount = prev.quests.dailyChatDate === todayKey ? prev.quests.dailyChatCount : 0;
        return {
          ...prev,
          conversations: {
            ...prev.conversations,
            [characterId]: [...thread, userMsg, replyMsg]
          },
          characters: prev.characters.map(
            (c) => c.id === characterId ? { ...c, chatsCount: c.chatsCount + 1 } : c
          ),
          quests: {
            ...prev.quests,
            dailyChatDate: todayKey,
            dailyChatCount: res.data?.dailyChatCount ?? prevCount + 1
          }
        };
      });
      return { ok: true };
    };
    this.handleReportChat = async (characterId, reason, messageId, excerpt) => {
      const targetChar = this.state.characters.find((c) => c.id === characterId);
      if (!targetChar) {
        return { ok: false, error: "Không tìm thấy nhân vật." };
      }
      if (this.supabaseConfigured) {
        if (!this.requireServerAuth()) {
          return { ok: false, error: "Vui lòng đăng nhập để gửi báo cáo." };
        }
        const res2 = await apiRequest(
          `/api/chats/${characterId}/report`,
          {
            method: "POST",
            body: JSON.stringify({ reason, messageId, excerpt })
          }
        );
        if (!res2.ok) {
          this.showToast(res2.error || "Không thể gửi báo cáo.");
          return { ok: false, error: res2.error };
        }
        if (hasAdminAccess(this.state.user.role)) {
          await this.loadAdminOverview(this.state.user.role, true);
        }
        this.showToast("Đã gửi báo cáo nội dung AI tới kiểm duyệt viên");
        return { ok: true };
      }
      const res = await apiRequest("/api/ai/report", {
        method: "POST",
        body: JSON.stringify({ characterId, reason, messageId, excerpt })
      });
      if (!res.ok) {
        return { ok: false, error: res.error || "Không thể gửi báo cáo." };
      }
      const newReport = {
        id: `crep_${Date.now()}`,
        characterId,
        characterName: targetChar.name,
        messageId,
        messageExcerpt: (excerpt || "").slice(0, 180),
        reporterName: this.state.user.name,
        reason,
        createdAt: formatDateTimeNow(),
        resolved: false
      };
      this.chatReports = [newReport, ...this.chatReports];
      this.renderOverlay();
      this.showToast("Đã gửi báo cáo nội dung AI tới kiểm duyệt viên");
      return { ok: true };
    };
    this.handleSendGift = async (characterId, gift) => {
      const now = Date.now();
      if (now - this.txLock < 350) {
        return { ok: false, reason: "Đang xử lý giao dịch trước đó..." };
      }
      this.txLock = now;
      if (!this.requireServerAuth()) {
        return { ok: false, reason: "Vui lòng đăng nhập trước khi tặng quà." };
      }
      if (this.supabaseConfigured) {
        const res = await apiRequest(`/api/chats/${characterId}/gift`, {
          method: "POST",
          body: JSON.stringify({
            giftId: gift.id,
            giftName: gift.name,
            currency: gift.currency,
            price: gift.price
          })
        });
        if (!res.ok) {
          return { ok: false, reason: res.error || "Không thể tặng quà." };
        }
        await this.refreshBootstrap();
        this.showToast(`Đã gửi tặng "${gift.name}"!`);
        return { ok: true };
      }
      const targetChar = this.state.characters.find((c) => c.id === characterId);
      if (!targetChar) return { ok: false, reason: "Không tìm thấy nhân vật." };
      const ownedGiftCount = this.state.giftCounts[gift.id] ?? 0;
      const useInventoryGift = ownedGiftCount > 0;
      if (!useInventoryGift) {
        const available = gift.currency === "diamonds" ? this.state.wallet.diamonds : this.state.wallet.gold;
        if (available < gift.price) {
          const unit = gift.currency === "diamonds" ? "Kim Cương" : "Vàng";
          return {
            ok: false,
            reason: `Không đủ ${unit} (cần ${gift.price}, hiện có ${available}).`
          };
        }
      }
      const timeStr = formatTimeNow();
      const shortName = targetChar.name.split("—")[0].trim();
      const sysMsg = {
        id: `msg_gift_${Date.now()}`,
        sender: "system",
        text: useInventoryGift ? `Bạn đã tặng "${gift.name}" (từ kho đồ) cho ${shortName}` : `Bạn đã tặng "${gift.name}" (${gift.price} ${gift.currency === "diamonds" ? "Kim Cương" : "Vàng"}) cho ${shortName}`,
        giftName: gift.name,
        createdAt: timeStr
      };
      const thankMsg = {
        id: `msg_gift_reply_${Date.now() + 1}`,
        sender: "character",
        text: `Ôi cảm ơn bạn vì món quà "${gift.name}" nhé! ${shortName} rất trân trọng tình cảm của bạn.`,
        createdAt: timeStr
      };
      this.setState((prev) => {
        const nextDiamonds = !useInventoryGift && gift.currency === "diamonds" ? Math.max(0, prev.wallet.diamonds - gift.price) : prev.wallet.diamonds;
        const nextGold = !useInventoryGift && gift.currency === "gold" ? Math.max(0, prev.wallet.gold - gift.price) : prev.wallet.gold;
        const nextGiftCounts = useInventoryGift ? { ...prev.giftCounts, [gift.id]: Math.max(0, (prev.giftCounts[gift.id] ?? 1) - 1) } : prev.giftCounts;
        const newTx = useInventoryGift ? null : {
          id: `tx_${Date.now()}`,
          code: generateTxCode(),
          createdAt: formatDateTimeNow(),
          type: "gift",
          description: `Tặng "${gift.name}" cho ${shortName}`,
          amountDelta: -gift.price,
          currency: gift.currency,
          status: "success",
          balanceAfter: gift.currency === "diamonds" ? nextDiamonds : nextGold
        };
        const currentThread = ensureInitialConversation(prev.conversations, targetChar);
        return {
          ...prev,
          wallet: { diamonds: nextDiamonds, gold: nextGold },
          giftCounts: nextGiftCounts,
          transactions: newTx ? [newTx, ...prev.transactions] : prev.transactions,
          characters: prev.characters.map(
            (c) => c.id === characterId ? { ...c, giftsCount: c.giftsCount + 1 } : c
          ),
          conversations: {
            ...prev.conversations,
            [characterId]: [...currentThread, sysMsg, thankMsg]
          }
        };
      });
      this.showToast(`Đã gửi tặng "${gift.name}"!`);
      return { ok: true };
    };
    // Wallet, Shop, VIP (Server-Authoritative with Idempotency)
    this.handleSimulateTopUp = async (pkg, methodName, outcome) => {
      const now = Date.now();
      if (now - this.txLock < 350) return;
      this.txLock = now;
      if (!this.requireServerAuth()) return;
      const totalGain = pkg.diamonds + pkg.bonusDiamonds;
      const idempKey = `topup_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const res = await apiRequest("/api/wallet/topup", {
        method: "POST",
        headers: { "Idempotency-Key": idempKey },
        body: JSON.stringify({ packageId: pkg.id, methodName, outcome, idempotencyKey: idempKey })
      });
      if (!res.ok) {
        this.showToast(res.error || "Không thể xử lý giao dịch nạp.");
        return;
      }
      if (res.data?.isRedirect && res.data.paymentUrl) {
        this.showToast("Đang mở cổng thanh toán VNPay Sandbox...");
        window.open(res.data.paymentUrl, "_blank");
        return;
      }
      await this.refreshBootstrap();
      if (outcome === "success") {
        this.showToast(`Nạp thành công +${totalGain} Kim Cương`);
      } else if (outcome === "failed") {
        this.showToast("Giao dịch thất bại — số dư giữ nguyên");
      } else {
        this.showToast("Đã hủy thanh toán — số dư giữ nguyên");
      }
    };
    this.handleExchangeToken = async ({ amount, direction }) => {
      const now = Date.now();
      if (now - this.txLock < 350) {
        return { ok: false, error: "Đang xử lý yêu cầu trước đó..." };
      }
      this.txLock = now;
      if (!this.requireServerAuth()) {
        return { ok: false, error: "Vui lòng đăng nhập để đổi token." };
      }
      const idempKey = `exch_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const body = direction === "gold_to_diamonds"
        ? { direction: "gold_to_diamonds", goldAmount: amount, idempotencyKey: idempKey }
        : { direction: "diamonds_to_gold", diamondsAmount: amount, idempotencyKey: idempKey };

      const res = await apiRequest("/api/wallet/exchange", {
        method: "POST",
        headers: { "Idempotency-Key": idempKey },
        body: JSON.stringify(body)
      });
      if (!res.ok) {
        return { ok: false, error: res.error || "Không thể quy đổi." };
      }
      await this.refreshBootstrap();
      const rate = APP_CONFIG.diamondToGoldRate;
      if (direction === "gold_to_diamonds") {
        const diamondsGained = Math.floor(amount / rate);
        this.showToast(`Đã đổi thành công +${diamondsGained.toLocaleString("vi-VN")} Kim Cương`);
      } else {
        const goldGained = amount * rate;
        this.showToast(`Đã đổi thành công +${goldGained.toLocaleString("vi-VN")} Vàng`);
      }
      return { ok: true };
    };
    this.handleExchangeDiamondsToGold = async (diamondsAmount) => {
      return this.handleExchangeToken({ amount: diamondsAmount, direction: "diamonds_to_gold" });
    };
    this.handleBuyShopItem = async (item) => {
      const now = Date.now();
      if (now - this.txLock < 350) {
        return { ok: false, error: "Đang xử lý giao dịch..." };
      }
      this.txLock = now;
      if (!this.requireServerAuth()) {
        return { ok: false, error: "Vui lòng đăng nhập để mua vật phẩm." };
      }
      const idempKey = `buy_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const res = await apiRequest("/api/shop/buy", {
        method: "POST",
        headers: { "Idempotency-Key": idempKey },
        body: JSON.stringify({ itemId: item.id, idempotencyKey: idempKey })
      });
      if (!res.ok) {
        return { ok: false, error: res.error || "Không thể mua vật phẩm." };
      }
      await this.refreshBootstrap();
      this.showToast(`Đã mua "${item.name}"!`);
      return { ok: true };
    };
    this.handleEquipShopItem = async (item) => {
      if (!this.requireServerAuth()) return;
      const res = await apiRequest("/api/shop/equip", {
        method: "POST",
        body: JSON.stringify({ itemId: item.id })
      });
      if (!res.ok) {
        this.showToast(res.error || "Không thể trang bị vật phẩm.");
        return;
      }
      await this.refreshBootstrap();
      this.showToast(`Đã cập nhật trang bị "${item.name}"`);
    };
    this.handlePurchaseVip = async (plan) => {
      const now = Date.now();
      if (now - this.txLock < 350) {
        return { ok: false, error: "Đang xử lý giao dịch VIP..." };
      }
      this.txLock = now;
      if (!this.requireServerAuth()) {
        return { ok: false, error: "Vui lòng đăng nhập để đăng ký VIP." };
      }
      const idempKey = `vip_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const res = await apiRequest("/api/vip/purchase", {
        method: "POST",
        headers: { "Idempotency-Key": idempKey },
        body: JSON.stringify({ planId: plan.id, idempotencyKey: idempKey })
      });
      if (!res.ok) {
        return { ok: false, error: res.error || "Không thể kích hoạt VIP." };
      }
      await this.refreshBootstrap();
      this.showToast(`Đã kích hoạt ${plan.name}!`);
      return { ok: true };
    };
    // Quests
    this.handleQuestCheckIn = async () => {
      if (!this.requireServerAuth()) return;
      if (this.supabaseConfigured) {
        const res = await apiRequest("/api/quests/checkin", { method: "POST" });
        if (!res.ok) {
          this.showToast(res.error || "Không thể điểm danh.");
          return;
        }
        await this.refreshBootstrap();
        this.showToast("Đã điểm danh hôm nay! Hãy bấm Nhận thưởng.");
        return;
      }
      this.setState((prev) => ({
        ...prev,
        quests: { ...prev.quests, dailyCheckInDone: true }
      }));
      this.showToast("Đã điểm danh hôm nay! Hãy bấm Nhận thưởng.");
    };
    this.handleRecommendCharacter = async (characterName) => {
      if (!this.requireServerAuth()) return;
      if (this.supabaseConfigured) {
        const res = await apiRequest("/api/quests/recommend", { method: "POST" });
        if (!res.ok) {
          this.showToast(res.error || "Không thể đề xuất nhân vật.");
          return;
        }
        await this.refreshBootstrap();
        this.showToast(`Đã đề xuất "${characterName}" cho bạn bè!`);
        return;
      }
      this.setState((prev) => ({
        ...prev,
        quests: {
          ...prev.quests,
          weeklyRecommendCount: prev.quests.weeklyRecommendCount + 1
        }
      }));
      this.showToast(`Đã đề xuất "${characterName}" cho bạn bè!`);
    };
    this.handleSubmitInviteCode = async (rawCode) => {
      if (!this.requireServerAuth()) {
        return { ok: false, error: "Vui lòng đăng nhập để nhập mã mời." };
      }
      if (this.supabaseConfigured) {
        const res = await apiRequest("/api/quests/invite", {
          method: "POST",
          body: JSON.stringify({ code: rawCode })
        });
        if (!res.ok) {
          return { ok: false, error: res.error || "Mã mời không hợp lệ." };
        }
        await this.refreshBootstrap();
        this.showToast(`Đã áp dụng mã mời ${rawCode.trim().toUpperCase()}!`);
        return { ok: true };
      }
      const clean = rawCode.trim().toUpperCase();
      const myCode = `MINT-${this.state.user.id.slice(-4).toUpperCase()}`;
      if (clean.length < 5) {
        return { ok: false, error: "Mã mời phải có ít nhất 5 ký tự." };
      }
      if (clean === myCode) {
        return { ok: false, error: "Không thể dùng chính mã mời của bạn." };
      }
      if (this.state.quests.inviteFriendUsed) {
        return { ok: false, error: "Bạn đã sử dụng mã mời trước đó rồi." };
      }
      this.setState((prev) => ({
        ...prev,
        quests: { ...prev.quests, inviteFriendUsed: true }
      }));
      this.showToast(`Đã áp dụng mã mời ${clean}!`);
      return { ok: true };
    };
    this.handleClaimQuestReward = async (questId, title, baseGold) => {
      const now = Date.now();
      if (now - this.txLock < 400) return false;
      this.txLock = now;
      if (!this.requireServerAuth()) return false;
      const idempKey = `quest_${questId}_${Date.now()}`;
      const res = await apiRequest("/api/quests/claim", {
        method: "POST",
        headers: { "Idempotency-Key": idempKey },
        body: JSON.stringify({ questId, idempotencyKey: idempKey })
      });
      if (!res.ok) {
        this.showToast(res.error || "Không thể nhận thưởng nhiệm vụ.");
        return false;
      }
      await this.refreshBootstrap();
      this.showToast(`Nhận +${res.data?.rewardGold ?? baseGold} Vàng từ nhiệm vụ "${title}"!`);
      return true;
    };
    // Creator
    this.handleApplyCreator = async (penName, specialty) => {
      if (!this.requireServerAuth()) return;
      if (this.supabaseConfigured) {
        const res = await apiRequest("/api/creator/apply", {
          method: "POST",
          body: JSON.stringify({ penName, specialty })
        });
        if (!res.ok) {
          this.showToast(res.error || "Không thể gửi hồ sơ Nhà Sáng Tạo.");
          return;
        }
        await this.refreshBootstrap();
        this.showToast("Đã gửi hồ sơ Nhà Sáng Tạo, đang chờ duyệt");
        return;
      }
      this.setState((prev) => ({
        ...prev,
        creator: {
          ...prev.creator,
          status: "pending",
          penName,
          specialty,
          appliedAt: formatDateTimeNow()
        }
      }));
      this.showToast("Đã gửi hồ sơ Nhà Sáng Tạo, đang chờ duyệt");
    };
    this.handleApproveCreatorDemo = () => {
      if (this.supabaseConfigured) return;
      this.setState((prev) => ({
        ...prev,
        creator: { ...prev.creator, status: "approved" }
      }));
      this.showToast("Đã duyệt hồ sơ Nhà Sáng Tạo!");
    };
    this.handleClaimCreatorEarnings = async (amountDiamonds) => {
      const now = Date.now();
      if (now - this.txLock < 400 || amountDiamonds <= 0) return false;
      this.txLock = now;
      if (!this.requireServerAuth()) return false;
      if (this.supabaseConfigured) {
        const res = await apiRequest("/api/creator/claim", {
          method: "POST"
        });
        if (!res.ok) {
          this.showToast(res.error || "Không thể rút thu nhập Nhà Sáng Tạo.");
          return false;
        }
        await this.refreshBootstrap();
        this.showToast(`Đã nhận +${res.data?.claimed ?? amountDiamonds} Kim Cương về Ví!`);
        return true;
      }
      this.setState((prev) => {
        const nextDiamonds = prev.wallet.diamonds + amountDiamonds;
        const tx = {
          id: `tx_cr_${Date.now()}`,
          code: generateTxCode(),
          createdAt: formatDateTimeNow(),
          type: "creator",
          description: `Thu nhập Nhà Sáng Tạo (${APP_CONFIG.creatorSharePercent}%)`,
          amountDelta: amountDiamonds,
          currency: "diamonds",
          status: "success",
          balanceAfter: nextDiamonds
        };
        return {
          ...prev,
          wallet: { ...prev.wallet, diamonds: nextDiamonds },
          creator: {
            ...prev.creator,
            claimedEarningsDiamonds: prev.creator.claimedEarningsDiamonds + amountDiamonds
          },
          transactions: [tx, ...prev.transactions]
        };
      });
      this.showToast(`Đã nhận +${amountDiamonds} Kim Cương về Ví!`);
      return true;
    };
    // Forum
    this.handleCreateForumPost = async (title, category, content) => {
      if (!this.requireServerAuth()) return;
      if (this.supabaseConfigured) {
        const res = await apiRequest("/api/forum/posts", {
          method: "POST",
          body: JSON.stringify({ title, category, content })
        });
        if (!res.ok) {
          this.showToast(res.error || "Không thể đăng bài viết.");
          return;
        }
        await this.refreshBootstrap();
        this.showToast("Đã đăng bài viết lên diễn đàn");
        return;
      }
      const newPost = {
        id: `post_${Date.now()}`,
        title,
        category,
        content,
        authorId: this.state.user.id,
        authorName: this.state.user.name,
        createdAt: "Vừa xong",
        likes: 0,
        likedByMe: false,
        comments: []
      };
      this.setState((prev) => ({
        ...prev,
        forumPosts: [newPost, ...prev.forumPosts]
      }));
      this.showToast("Đã đăng bài viết lên diễn đàn");
    };
    this.handleToggleLikeForumPost = async (postId) => {
      if (!this.requireServerAuth()) return;
      if (this.supabaseConfigured) {
        const res = await apiRequest(`/api/forum/posts/${postId}/like`, { method: "POST" });
        if (!res.ok) {
          this.showToast(res.error || "Không thể thích bài viết.");
          return;
        }
        await this.refreshBootstrap();
        return;
      }
      this.setState((prev) => ({
        ...prev,
        forumPosts: prev.forumPosts.map(
          (p) => p.id === postId ? {
            ...p,
            likedByMe: !p.likedByMe,
            likes: Math.max(0, p.likes + (p.likedByMe ? -1 : 1))
          } : p
        )
      }));
    };
    this.handleAddForumComment = async (postId, content) => {
      if (!this.requireServerAuth()) return;
      if (this.supabaseConfigured) {
        const res = await apiRequest(`/api/forum/posts/${postId}/comments`, {
          method: "POST",
          body: JSON.stringify({ content })
        });
        if (!res.ok) {
          this.showToast(res.error || "Không thể gửi bình luận.");
          return;
        }
        await this.refreshBootstrap();
        this.showToast("Đã gửi bình luận");
        return;
      }
      this.setState((prev) => ({
        ...prev,
        forumPosts: prev.forumPosts.map(
          (p) => p.id === postId ? {
            ...p,
            comments: [
              ...p.comments,
              {
                id: `cmt_${Date.now()}`,
                authorName: prev.user.name,
                content,
                createdAt: formatTimeNow()
              }
            ]
          } : p
        )
      }));
      this.showToast("Đã gửi bình luận");
    };
    this.handleReportForumPost = async (postId, reason) => {
      if (!this.requireServerAuth()) return;
      if (this.supabaseConfigured) {
        const res = await apiRequest(`/api/forum/posts/${postId}/report`, {
          method: "POST",
          body: JSON.stringify({ reason })
        });
        if (!res.ok) {
          this.showToast(res.error || "Không thể gửi báo cáo.");
          return;
        }
        await this.loadAdminOverview(this.state.user.role, true);
        this.showToast("Đã gửi báo cáo tới quản trị viên");
        return;
      }
      const targetPost = this.state.forumPosts.find((p) => p.id === postId);
      if (!targetPost) return;
      if (this.state.forumReports.some((r) => r.postId === postId)) {
        this.showToast("Bạn đã báo cáo bài viết này rồi.");
        return;
      }
      const report = {
        id: `rep_${Date.now()}`,
        postId,
        postTitle: targetPost.title,
        reporterName: this.state.user.name,
        reason,
        createdAt: formatDateTimeNow(),
        resolved: false
      };
      this.setState((prev) => ({
        ...prev,
        forumReports: [report, ...prev.forumReports]
      }));
      this.showToast("Đã gửi báo cáo tới quản trị viên");
    };
    // Couple (server-authoritative XP, gold, invites, tasks, achievements, history)
    this.handleRefreshCouple = async () => {
      if (!this.requireServerAuth()) return { ok: false, error: "Vui lòng đăng nhập." };
      const res = await apiRequest("/api/couple/state");
      if (!res.ok || !res.data?.couple) {
        return { ok: false, error: res.error || "Không thể tải dữ liệu Couple." };
      }
      this.setState((prev) => ({ ...prev, couple: res.data.couple }));
      return { ok: true };
    };
    this.handleSendCoupleInvite = async (partnerName, partnerHandle) => {
      if (!this.requireServerAuth()) return { ok: false, error: "Vui lòng đăng nhập để gửi lời mời." };
      const res = await apiRequest("/api/couple/invite", {
        method: "POST",
        body: JSON.stringify({ partnerName, partnerHandle })
      });
      if (!res.ok) {
        const msg = res.error || "Không thể gửi lời mời Couple.";
        this.showToast(msg);
        return { ok: false, error: msg };
      }
      if (res.data?.couple) {
        this.setState((prev) => ({ ...prev, couple: res.data.couple }));
      }
      void this.refreshBootstrap();
      this.showToast(`Đã gửi lời mời Couple tới ${partnerName}`);
      return { ok: true };
    };
    this.handleAcceptCoupleInvite = async (inviteId) => {
      if (!this.requireServerAuth()) return { ok: false, error: "Vui lòng đăng nhập." };
      const res = await apiRequest("/api/couple/accept", {
        method: "POST",
        body: JSON.stringify(inviteId ? { inviteId } : {})
      });
      if (!res.ok) {
        const msg = res.error || "Không thể chấp nhận lời mời Couple.";
        this.showToast(msg);
        return { ok: false, error: msg };
      }
      await this.refreshBootstrap();
      this.showToast("Chúc mừng! Hai bạn đã kết nối Couple thành công");
      return { ok: true };
    };
    this.handleDeclineCoupleInvite = async (inviteId) => {
      if (!this.requireServerAuth()) return { ok: false, error: "Vui lòng đăng nhập." };
      const res = await apiRequest("/api/couple/decline", {
        method: "POST",
        body: JSON.stringify({ inviteId, mode: "decline" })
      });
      if (!res.ok) {
        const msg = res.error || "Không thể từ chối lời mời.";
        this.showToast(msg);
        return { ok: false, error: msg };
      }
      await this.refreshBootstrap();
      this.showToast("Đã từ chối lời mời kết nối");
      return { ok: true };
    };
    this.handleCancelCoupleInvite = async (inviteId) => {
      if (!this.requireServerAuth()) return { ok: false, error: "Vui lòng đăng nhập." };
      const res = await apiRequest("/api/couple/decline", {
        method: "POST",
        body: JSON.stringify({ inviteId, mode: "cancel" })
      });
      if (!res.ok) {
        const msg = res.error || "Không thể hủy lời mời.";
        this.showToast(msg);
        return { ok: false, error: msg };
      }
      await this.refreshBootstrap();
      this.showToast("Đã hủy lời mời kết nối Couple");
      return { ok: true };
    };
    this.handleDisconnectCouple = async () => {
      if (!this.requireServerAuth()) return { ok: false, error: "Vui lòng đăng nhập." };
      const res = await apiRequest("/api/couple/disconnect", { method: "POST" });
      if (!res.ok) {
        const msg = res.error || "Không thể ngắt kết nối Couple.";
        this.showToast(msg);
        return { ok: false, error: msg };
      }
      await this.refreshBootstrap();
      this.showToast("Đã ngắt kết nối Couple");
      return { ok: true };
    };
    this.handleCompleteCoupleTask = async (taskId, note = "") => {
      if (!this.requireServerAuth()) return { ok: false, error: "Vui lòng đăng nhập để làm nhiệm vụ." };
      const res = await apiRequest("/api/couple/tasks/complete", {
        method: "POST",
        body: JSON.stringify({ taskId, note })
      });
      if (!res.ok) {
        const msg = res.error || "Không thể hoàn thành nhiệm vụ Couple.";
        this.showToast(msg);
        return { ok: false, error: msg };
      }
      if (res.data?.couple || typeof res.data?.gold === "number") {
        this.setState((prev) => ({
          ...prev,
          couple: res.data.couple || prev.couple,
          wallet: typeof res.data.gold === "number" ? { ...prev.wallet, gold: res.data.gold } : prev.wallet
        }));
      }
      void this.refreshBootstrap();
      const rw = res.data?.reward;
      this.showToast(`+${rw?.xp || 0} XP · +${rw?.gold || 0} Vàng${rw?.leveledUp ? ` · Lên cấp ${rw.newLevel?.name}!` : ""}`);
      return { ok: true, reward: rw };
    };
    this.handleDeleteForumPost = async (postId) => {
      if (!this.getRoleFlags().isModeratorOrAboveRole) return;
      if (this.supabaseConfigured && this.isAuthenticated) {
        const res = await apiRequest(`/api/admin/forum/posts/${postId}`, { method: "DELETE" });
        if (!res.ok) {
          this.showToast(res.error || "Không thể gỡ bài viết.");
          return;
        }
        await this.refreshBootstrap();
        this.showToast("Đã gỡ bài viết khỏi diễn đàn");
        return;
      }
      this.setState((prev) => ({
        ...prev,
        forumPosts: prev.forumPosts.filter((p) => p.id !== postId),
        forumReports: prev.forumReports.map(
          (r) => r.postId === postId ? { ...r, resolved: true } : r
        ),
        notifications: [
          this.createNotification(
            "Đã gỡ bài viết diễn đàn",
            "Kiểm duyệt viên đã gỡ một bài viết khỏi diễn đàn cộng đồng.",
            "admin"
          ),
          ...prev.notifications
        ]
      }));
      this.showToast("Đã gỡ bài viết khỏi diễn đàn");
    };
    this.handleResolveReport = async (reportId, deletePost) => {
      if (!this.getRoleFlags().isModeratorOrAboveRole) return;
      if (this.supabaseConfigured && this.isAuthenticated) {
        const res = await apiRequest(`/api/admin/reports/${reportId}/resolve`, {
          method: "POST",
          body: JSON.stringify({ deletePost })
        });
        if (!res.ok) {
          this.showToast(res.error || "Không thể xử lý báo cáo.");
          return;
        }
        await this.refreshBootstrap();
        this.showToast(deletePost ? "Đã gỡ bài viết và đóng báo cáo" : "Đã đóng báo cáo");
        return;
      }
      const targetReport = this.state.forumReports.find((r) => r.id === reportId);
      if (!targetReport) return;
      this.setState((prev) => ({
        ...prev,
        forumPosts: deletePost ? prev.forumPosts.filter((p) => p.id !== targetReport.postId) : prev.forumPosts,
        forumReports: prev.forumReports.map(
          (r) => r.id === reportId || deletePost && r.postId === targetReport.postId ? { ...r, resolved: true } : r
        ),
        notifications: [
          this.createNotification(
            deletePost ? "Đã xử lý & gỡ bài vi phạm" : "Đã đóng báo cáo vi phạm",
            `Báo cáo cho bài "${targetReport.postTitle}" đã được xử lý.`,
            "admin"
          ),
          ...prev.notifications
        ]
      }));
      this.showToast(deletePost ? "Đã gỡ bài viết và đóng báo cáo" : "Đã đóng báo cáo");
    };
    this.handleResolveChatReport = async (reportId) => {
      if (!this.getRoleFlags().isModeratorOrAboveRole) return;
      if (this.supabaseConfigured && this.isAuthenticated) {
        const res = await apiRequest(`/api/admin/chat-reports/${reportId}/resolve`, {
          method: "POST"
        });
        if (!res.ok) {
          this.showToast(res.error || "Không thể xử lý báo cáo phản hồi AI.");
          return;
        }
        await this.loadAdminOverview(this.state.user.role, true);
        this.showToast("Đã xử lý báo cáo phản hồi AI");
        return;
      }
      this.chatReports = this.chatReports.map(
        (r) => r.id === reportId ? { ...r, resolved: true } : r
      );
      this.renderOverlay();
      this.showToast("Đã xử lý báo cáo phản hồi AI");
    };
    this.handleSetCreatorStatus = async (status) => {
      if (!this.getRoleFlags().isAdminOrAboveRole) return;
      if (this.supabaseConfigured && this.isAuthenticated) {
        const targetUserId = this.adminCreatorTarget?.userId ?? this.state.user.id;
        const res = await apiRequest(`/api/admin/creators/${targetUserId}/status`, {
          method: "POST",
          body: JSON.stringify({ status })
        });
        if (!res.ok) {
          this.showToast(res.error || "Không thể cập nhật hồ sơ Nhà Sáng Tạo.");
          return;
        }
        await this.refreshBootstrap();
        this.showToast(
          status === "approved" ? "Đã duyệt hồ sơ Nhà Sáng Tạo" : "Đã từ chối hồ sơ Nhà Sáng Tạo"
        );
        return;
      }
      this.setState((prev) => ({
        ...prev,
        creator: { ...prev.creator, status },
        notifications: [
          this.createNotification(
            status === "approved" ? "Hồ sơ Nhà Sáng Tạo đã được duyệt" : "Hồ sơ Nhà Sáng Tạo chưa được duyệt",
            status === "approved" ? `Chúc mừng "${prev.creator.penName}" đã trở thành Nhà Sáng Tạo Mintori!` : `Hồ sơ "${prev.creator.penName}" đã bị từ chối. Bạn có thể cập nhật và gửi lại.`,
            "admin"
          ),
          ...prev.notifications
        ]
      }));
      this.showToast(
        status === "approved" ? "Đã duyệt hồ sơ Nhà Sáng Tạo" : "Đã từ chối hồ sơ Nhà Sáng Tạo"
      );
    };
    this.handleAddManagedUser = async (name, handle, role, email) => {
      const { isAdminOrAboveRole, isOwnerRole } = this.getRoleFlags();
      if (!isAdminOrAboveRole) {
        return { ok: false, error: "Bạn không có quyền thêm người dùng." };
      }
      if (this.supabaseConfigured && this.isAuthenticated) {
        const res = await apiRequest("/api/admin/users", {
          method: "POST",
          body: JSON.stringify({ name, handle, role, email })
        });
        if (!res.ok) {
          return { ok: false, error: res.error || "Không thể thêm người dùng." };
        }
        await this.loadAdminOverview(this.state.user.role, true);
        this.showToast(`Đã thêm người dùng ${name.trim()}`);
        return { ok: true };
      }
      const cleanName = name.trim();
      const rawHandle = handle.trim();
      if (!cleanName || !rawHandle) {
        return { ok: false, error: "Vui lòng nhập tên hiển thị và @handle." };
      }
      const cleanHandle = rawHandle.startsWith("@") ? rawHandle : `@${rawHandle}`;
      if (!isOwnerRole && (role === "Owner" || role === "Super Admin" || role === "Admin")) {
        return { ok: false, error: "Chỉ Owner mới có quyền tạo tài khoản cấp Admin/Super Admin." };
      }
      if (this.state.managedUsers.some((u) => u.handle.toLowerCase() === cleanHandle.toLowerCase())) {
        return { ok: false, error: "Handle này đã tồn tại trong danh sách." };
      }
      const newUser = {
        id: `mu_${Date.now()}`,
        name: cleanName,
        handle: cleanHandle,
        role,
        createdAt: formatDateTimeNow()
      };
      this.setState((prev) => ({
        ...prev,
        managedUsers: [newUser, ...prev.managedUsers],
        notifications: [
          this.createNotification(
            "Thêm người dùng mới",
            `Quản trị viên đã thêm ${cleanName} (${cleanHandle}) với vai trò ${role}.`,
            "admin"
          ),
          ...prev.notifications
        ]
      }));
      this.showToast(`Đã thêm người dùng ${cleanName}`);
      return { ok: true };
    };
    this.handleChangeManagedUserRole = async (userId, newRole) => {
      if (!this.getRoleFlags().isOwnerRole) {
        this.showToast("Chỉ Owner mới có quyền phân quyền Super Admin");
        return;
      }
      if (this.supabaseConfigured && this.isAuthenticated) {
        const res = await apiRequest(`/api/admin/users/${userId}/role`, {
          method: "PATCH",
          body: JSON.stringify({ role: newRole })
        });
        if (!res.ok) {
          this.showToast(res.error || "Không thể cập nhật phân quyền.");
          return;
        }
        await this.loadAdminOverview(this.state.user.role, true);
        this.showToast(`Đã cập nhật vai trò thành ${newRole}`);
        return;
      }
      const target = this.state.managedUsers.find((u) => u.id === userId);
      if (!target) return;
      this.setState((prev) => ({
        ...prev,
        managedUsers: prev.managedUsers.map(
          (u) => u.id === userId ? { ...u, role: newRole } : u
        ),
        notifications: [
          this.createNotification(
            "Cập nhật phân quyền",
            `Owner đã đổi vai trò của ${target.name} (${target.handle}) thành ${newRole}.`,
            "admin"
          ),
          ...prev.notifications
        ]
      }));
      this.showToast(`Đã chuyển vai trò ${target.name} sang ${newRole}`);
    };
    this.handleSaveTopUpPackage = async (pkg) => {
      if (!this.getRoleFlags().isSuperAdminOrOwnerRole) return;
      if (this.supabaseConfigured && this.isAuthenticated) {
        const res = await apiRequest("/api/admin/packages", {
          method: "POST",
          body: JSON.stringify(pkg)
        });
        if (!res.ok) {
          this.showToast(res.error || "Không thể lưu gói nạp.");
          return;
        }
        await this.refreshBootstrap();
        this.showToast(`Đã lưu gói nạp "${pkg.label}"`);
        return;
      }
      this.setState((prev) => {
        const exists = prev.topUpPackages.some((p) => p.id === pkg.id);
        const nextPackages = exists ? prev.topUpPackages.map((p) => p.id === pkg.id ? pkg : p) : [...prev.topUpPackages, pkg];
        return { ...prev, topUpPackages: nextPackages };
      });
      this.showToast(`Đã lưu gói nạp "${pkg.label}"`);
    };
    this.handleSaveShopItem = async (item) => {
      if (!this.getRoleFlags().isSuperAdminOrOwnerRole) return;
      if (this.supabaseConfigured && this.isAuthenticated) {
        const res = await apiRequest("/api/admin/shop-items", {
          method: "POST",
          body: JSON.stringify(item)
        });
        if (!res.ok) {
          this.showToast(res.error || "Không thể lưu vật phẩm.");
          return;
        }
        await this.refreshBootstrap();
        this.showToast(`Đã lưu vật phẩm "${item.name}"`);
        return;
      }
      this.setState((prev) => {
        const exists = prev.shopItems.some((i) => i.id === item.id);
        const nextItems = exists ? prev.shopItems.map((i) => i.id === item.id ? item : i) : [item, ...prev.shopItems];
        return { ...prev, shopItems: nextItems };
      });
      this.showToast(`Đã lưu vật phẩm "${item.name}"`);
    };
    this.handleAdjustToken = async (currency, delta, reason, targetUserId) => {
      if (!this.getRoleFlags().isSuperAdminOrOwnerRole) {
        return { ok: false, error: "Chỉ Super Admin hoặc Owner mới được điều chỉnh token." };
      }
      if (this.supabaseConfigured && this.isAuthenticated) {
        const res = await apiRequest("/api/admin/tokens/adjust", {
          method: "POST",
          body: JSON.stringify({
            targetUserId: targetUserId || this.state.user.id,
            currency,
            delta,
            reason
          })
        });
        if (!res.ok) {
          return { ok: false, error: res.error || "Không thể điều chỉnh token." };
        }
        const unit2 = currency === "diamonds" ? "Kim Cương" : "Vàng";
        await this.refreshBootstrap();
        this.showToast(`Đã ${delta > 0 ? "cộng" : "trừ"} ${Math.abs(delta)} ${unit2}`);
        return { ok: true };
      }
      const cleanReason = reason.trim();
      if (!cleanReason) {
        return { ok: false, error: "Bắt buộc nhập lý do khi cộng hoặc trừ token." };
      }
      if (!Number.isInteger(delta) || delta === 0) {
        return { ok: false, error: "Số lượng token điều chỉnh không hợp lệ." };
      }
      const currentBalance = currency === "diamonds" ? this.state.wallet.diamonds : this.state.wallet.gold;
      if (currentBalance + delta < 0) {
        return {
          ok: false,
          error: `Không thể trừ vượt quá số dư hiện tại (${currentBalance.toLocaleString("vi-VN")}).`
        };
      }
      const unit = currency === "diamonds" ? "Kim Cương" : "Vàng";
      this.setState((prev) => {
        const prevBal = currency === "diamonds" ? prev.wallet.diamonds : prev.wallet.gold;
        const nextBal = Math.max(0, prevBal + delta);
        const tx = {
          id: `tx_adj_${Date.now()}`,
          code: generateTxCode(),
          createdAt: formatDateTimeNow(),
          type: "admin_adjust",
          description: `${delta > 0 ? "Cộng" : "Trừ"} ${Math.abs(delta)} ${unit} · Lý do: ${cleanReason}`,
          amountDelta: delta,
          currency,
          status: "success",
          balanceAfter: nextBal
        };
        return {
          ...prev,
          wallet: { ...prev.wallet, [currency]: nextBal },
          transactions: [tx, ...prev.transactions],
          notifications: [
            this.createNotification(
              "Biến động số dư từ Quản trị",
              `Tài khoản được ${delta > 0 ? "cộng" : "trừ"} ${Math.abs(delta)} ${unit}. Lý do: ${cleanReason}`,
              "admin"
            ),
            ...prev.notifications
          ]
        };
      });
      this.showToast(`Đã ${delta > 0 ? "cộng" : "trừ"} ${Math.abs(delta)} ${unit}`);
      return { ok: true };
    };
    this.root = root;
    this.state = localMintoriRepository.loadState().state;
  }
  mount() {
    this.root.innerHTML = renderTemplate(appShellTemplate, {
      year: String((/* @__PURE__ */ new Date()).getFullYear()),
      brandName: escapeHtml(APP_CONFIG.brandName)
    });
    this.topbarSlot = this.root.querySelector("#topbar-slot");
    this.mainSlot = this.root.querySelector("#main-slot");
    this.bottomnavSlot = this.root.querySelector("#bottomnav-slot");
    this.effectsSlot = this.root.querySelector("#effects-slot");
    this.mascotSlot = this.root.querySelector("#mascot-slot");
    this.toastSlot = this.root.querySelector("#toast-slot");
    this.charDetailSlot = this.root.querySelector("#char-detail-slot");
    this.overlaySlot = this.root.querySelector("#overlay-slot");
    this.authSlot = this.root.querySelector("#auth-slot");
    this.root.querySelector("#footer-slot")?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-footer-action]");
      const action = btn?.dataset.footerAction;
      if (action === "explore") this.handleSelectTab("explore");
      else if (action === "forum") this.openModal("forum");
      else if (action === "settings") this.openModal("settings");
    });
    window.addEventListener(
      "error",
      (event) => {
        const target = event.target;
        if (target?.tagName === "IMG" && target.hasAttribute("data-fallback-img")) {
          const fallbackSrc = target.getAttribute("data-fallback-src");
          if (fallbackSrc && target.getAttribute("data-retried") !== "1") {
            target.setAttribute("data-retried", "1");
            target.src = fallbackSrc;
            return;
          }
          target.closest(".img-wrap-fallback")?.classList.add("is-broken");
        }
      },
      true
    );
    window.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      if (this.authModalOpen) {
        this.authModalOpen = false;
        this.renderAuth();
      } else if (this.selectedCharacter) {
        this.selectedCharacter = null;
        this.renderCharDetail();
      } else if (this.activeModal !== "none") {
        this.closeActiveModal();
      }
    });
    const urlParams = new URLSearchParams(window.location.search);
    const payStatus = urlParams.get("payment_status");
    if (payStatus) {
      const tx = urlParams.get("tx") || "";
      if (payStatus === "success") {
        this.showToast(`Thanh toán VNPay thành công (Mã: ${tx})!`);
      } else {
        this.showToast("Thanh toán VNPay chưa hoàn tất hoặc bị hủy.");
      }
      window.history.replaceState(null, "", window.location.pathname);
    }
    window.addEventListener("message", (event) => {
      if (event.data?.type === "VNPAY_PAYMENT_RESULT") {
        const result = event.data.result;
        if (result?.success) {
          this.showToast(`Thanh toán VNPay thành công +${result.diamondsCredited} Kim Cương!`);
        } else {
          this.showToast(result?.message || "Thanh toán VNPay không thành công.");
        }
        void this.refreshBootstrap();
      }
    });
    this.syncThemeClass();
    this.renderAll();
    void this.bootstrapInit();
  }
  setState(updater) {
    this.state = updater(this.state);
    this.syncThemeClass();
    this.persistState();
    this.renderAll();
  }
  syncThemeClass() {
    const rootEl = document.documentElement;
    if (this.state.settings.theme === "dark") {
      rootEl.classList.add("dark");
    } else {
      rootEl.classList.remove("dark");
    }
  }
  persistState() {
    if (this.supabaseConfigured) {
      safeWriteStorage(UI_SETTINGS_STORAGE_KEY, this.state.settings);
    } else {
      localMintoriRepository.saveState(this.state);
    }
  }
  openModal(modal) {
    if (this.activeModal !== modal && this.lastRenderedModal !== "none") {
      this.closeOverlayController(this.lastRenderedModal);
    }
    this.activeModal = modal;
    this.renderOverlay();
  }
  closeOverlayController(modal) {
    const noopBool = async () => ({ ok: false });
    const noopVoid = () => {
    };
    switch (modal) {
      case "wallet":
        this.walletModal.render(this.overlaySlot, {
          open: false,
          onClose: noopVoid,
          wallet: this.state.wallet,
          transactions: [],
          onSimulateTopUp: noopVoid,
          onExchangeDiamondsToGold: noopBool
        });
        break;
      case "shop":
        this.shopModal.render(this.overlaySlot, {
          open: false,
          onClose: noopVoid,
          wallet: this.state.wallet,
          shopItems: [],
          inventoryItemIds: [],
          giftCounts: {},
          equipped: this.state.equipped,
          onBuyItem: noopBool,
          onEquipItem: noopVoid,
          onGoTopUp: noopVoid
        });
        break;
      case "vip":
        this.vipModal.render(this.overlaySlot, {
          open: false,
          onClose: noopVoid,
          wallet: this.state.wallet,
          vipExpiresAt: null,
          onPurchaseVip: noopBool,
          onGoTopUp: noopVoid
        });
        break;
      case "quests":
        this.questsModal.render(this.overlaySlot, {
          open: false,
          onClose: noopVoid,
          user: this.state.user,
          quests: this.state.quests,
          createdCharactersCount: 0,
          publicCharacters: [],
          onCheckIn: noopVoid,
          onRecommendCharacter: noopVoid,
          onSubmitInviteCode: noopBool,
          onClaimQuestReward: async () => false,
          onGoCreate: noopVoid,
          onGoMessages: noopVoid
        });
        break;
      case "creator":
        this.creatorModal.render(this.overlaySlot, {
          open: false,
          onClose: noopVoid,
          user: this.state.user,
          creator: this.state.creator,
          userRole: this.state.user.role,
          createdCharacters: [],
          allCharacters: [],
          initialView: "home",
          onApplyCreator: noopVoid,
          onApproveCreatorDemo: noopVoid,
          onClaimCreatorEarnings: async () => false,
          onGoCreate: noopVoid,
          onOpenDraftInCreate: noopVoid,
          onOpenCharacterDetail: noopVoid
        });
        break;
      case "forum":
        this.forumModal.render(this.overlaySlot, {
          open: false,
          onClose: noopVoid,
          posts: [],
          reports: [],
          onCreatePost: noopVoid,
          onToggleLikePost: noopVoid,
          onAddComment: noopVoid,
          onReportPost: noopVoid
        });
        break;
      case "couple":
        this.coupleModal.render(this.overlaySlot, {
          open: false,
          onClose: noopVoid,
          couple: this.state.couple,
          user: this.state.user,
          wallet: this.state.wallet,
          supabaseConfigured: this.supabaseConfigured,
          onRefreshCouple: noopBool,
          onSendInvite: noopBool,
          onAcceptInvite: noopBool,
          onDeclineInvite: noopBool,
          onCancelInvite: noopBool,
          onDisconnectCouple: noopBool,
          onCompleteCoupleTask: noopBool
        });
        break;
      case "notifications":
        this.notificationsDrawer.render(this.overlaySlot, {
          open: false,
          onClose: noopVoid,
          notifications: [],
          characters: [],
          onMarkAllRead: noopVoid,
          onMarkRead: noopVoid,
          onClearRead: noopVoid,
          onSelectCharacter: noopVoid
        });
        break;
      case "admin":
        this.adminModal.render(this.overlaySlot, {
          open: false,
          onClose: noopVoid,
          userRole: this.state.user.role,
          currentUserId: this.state.user.id,
          wallet: this.state.wallet,
          characters: [],
          forumPosts: [],
          forumReports: [],
          creator: this.state.creator,
          managedUsers: [],
          transactions: [],
          topUpPackages: [],
          shopItems: [],
          onToggleCharacterVisibility: noopVoid,
          onDeleteCharacter: noopVoid,
          onDeleteForumPost: noopVoid,
          onResolveReport: noopVoid,
          onSetCreatorStatus: noopVoid,
          onAddManagedUser: noopBool,
          onChangeManagedUserRole: noopVoid,
          onSaveTopUpPackage: noopVoid,
          onSaveShopItem: noopVoid,
          onAdjustToken: noopBool
        });
        break;
      case "settings":
        this.settingsDrawer.render(this.overlaySlot, {
          open: false,
          onClose: noopVoid,
          settings: this.state.settings,
          currentRole: this.state.user.role,
          isAuthenticated: false,
          onUpdateSettings: noopVoid,
          onOpenAuth: noopVoid,
          onOpenAdmin: noopVoid,
          onLogout: noopVoid
        });
        break;
      default:
        break;
    }
  }
  async bootstrapInit() {
    const hash = window.location.hash;
    let recoveryType = "";
    if (hash && hash.includes("access_token=")) {
      const params = new URLSearchParams(hash.slice(1));
      const token = params.get("access_token");
      recoveryType = params.get("type") || "";
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
      if (token) {
        setApiAccessToken(token);
        const meRes = await apiRequest("/api/auth/me");
        if (meRes.ok && meRes.data) {
          this.isAuthenticated = true;
          this.authEmail = meRes.data.email || "";
        }
      }
    }
    void testConnection();
    onAuthStateChanged(auth, (fbUser) => {
      if (!fbUser) return;
      void syncFirebaseUserProfile(fbUser).then((profile) => {
        this.oauthUser = {
          id: profile.uid,
          name: profile.name,
          email: profile.email,
          avatarUrl: profile.photoURL || null,
          provider: "google"
        };
        this.isAuthenticated = true;
        this.authEmail = profile.email || "Tài khoản Google";
        this.setState((prev) => ({
          ...prev,
          user: {
            ...prev.user,
            id: profile.uid,
            name: profile.name,
            handle: profile.handle
          }
        }));
      }).catch(() => {
        const name = fbUser.displayName?.trim() || fbUser.email?.split("@")[0] || "Thành viên Google";
        const email = fbUser.email || "";
        this.oauthUser = {
          id: fbUser.uid,
          name,
          email,
          avatarUrl: fbUser.photoURL || null,
          provider: "google"
        };
        this.isAuthenticated = true;
        this.authEmail = email || "Tài khoản Google";
        this.setState((prev) => ({
          ...prev,
          user: {
            ...prev.user,
            id: fbUser.uid,
            name,
            handle: email ? `@${email.split("@")[0]}` : "@google_user"
          }
        }));
      });
    });
    if (!this.isAuthenticated) {
      await this.loadOAuthSession();
    }
    await this.refreshBootstrap();
    if (recoveryType === "recovery" && getApiAccessToken()) {
      this.openAuth("reset");
    }
  }
  createNotification(title, message, category) {
    return {
      id: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title,
      message,
      createdAt: formatTimeNow(),
      read: false,
      category
    };
  }
  // Admin handlers
  getRoleFlags() {
    const role = this.state.user.role;
    const isOwnerRole = role === "Owner";
    const isSuperAdminOrOwnerRole = role === "Owner" || role === "Super Admin";
    const isAdminOrAboveRole = isSuperAdminOrOwnerRole || role === "Admin";
    const isModeratorOrAboveRole = isAdminOrAboveRole || role === "Moderator";
    return {
      isOwnerRole,
      isSuperAdminOrOwnerRole,
      isAdminOrAboveRole,
      isModeratorOrAboveRole
    };
  }
  // Renderers
  renderAll() {
    this.renderTopBar();
    this.renderMainPage();
    this.renderBottomNav();
    this.renderEffects();
    this.renderMascot();
    this.renderToast();
    this.renderCharDetail();
    this.renderOverlay();
    this.renderAuth();
  }
  renderTopBar() {
    const unreadCount = getUnreadCount(this.state.notifications);
    const adminAllowed = hasAdminAccess(this.state.user.role) && (!this.supabaseConfigured || this.isAuthenticated);
    this.topbar.render(this.topbarSlot, {
      activeTab: this.state.activeTab,
      wallet: this.state.wallet,
      unreadNotifications: unreadCount,
      userRole: this.state.user.role,
      hasAdminPermission: adminAllowed,
      isAuthenticated: this.supabaseConfigured ? this.isAuthenticated : true,
      onSelectTab: this.handleSelectTab,
      onLogoClick: () => this.handleSelectTab("home"),
      onOpenWallet: () => this.openWalletAt("topup"),
      onOpenNotifications: () => this.openModal("notifications"),
      onOpenAdmin: () => this.openModal("admin"),
      onOpenAuth: () => this.openAuth("login"),
      onOpenSettings: () => this.openModal("settings")
    });
  }
  renderMainPage() {
    const tab = this.state.activeTab;
    const isTabSwitch = this.lastRenderedTab !== null && this.lastRenderedTab !== tab;
    this.lastRenderedTab = tab;
    this.root.querySelector(".app-shell")?.setAttribute("data-active-tab", tab);
    this.mainSlot.classList.toggle("is-tab-entering", isTabSwitch);
    const todayClientKey = getTodayClientDateKey();
    const currentIsVip = isVipActive(this.state.user.vipExpiresAt) || this.state.user.role === "VIP";
    const dailyChatLimit = this.supabaseConfigured ? currentIsVip ? APP_CONFIG.chatLimits.dailyVip : APP_CONFIG.chatLimits.dailyStandard : this.serverDailyChatLimit ?? APP_CONFIG.chatLimits.dailyStandard;
    const todayChatCount = !this.state.quests.dailyChatDate || this.state.quests.dailyChatDate === todayClientKey ? this.state.quests.dailyChatCount : 0;
    if (tab === "home") {
      this.homePage.render(this.mainSlot, {
        characters: this.state.characters,
        forumPosts: this.state.forumPosts,
        favoriteIds: this.state.favoriteCharacterIds,
        likedIds: this.state.likedCharacterIds,
        searchQuery: this.searchQuery,
        onSelectCharacter: (c) => {
          this.selectedCharacter = c;
          this.renderCharDetail();
        },
        onStartChat: this.handleStartChat,
        onToggleFavorite: this.handleToggleFavorite,
        onToggleLike: this.handleToggleLike,
        onSelectCategory: (cat) => {
          this.explorePage.setCategory(cat);
          this.handleSelectTab("explore");
        },
        onOpenForum: () => this.openModal("forum"),
        onNavigate: this.handleSelectTab
      });
    } else if (tab === "explore") {
      this.explorePage.render(this.mainSlot, {
        characters: this.state.characters,
        favoriteIds: this.state.favoriteCharacterIds,
        likedIds: this.state.likedCharacterIds,
        forumPosts: this.state.forumPosts,
        searchQuery: this.searchQuery,
        onSearchChange: (val) => {
          this.searchQuery = val;
          this.renderMainPage();
        },
        onSelectCharacter: (c) => {
          this.selectedCharacter = c;
          this.renderCharDetail();
        },
        onStartChat: this.handleStartChat,
        onToggleFavorite: this.handleToggleFavorite,
        onToggleLike: this.handleToggleLike,
        onOpenForum: () => this.openModal("forum")
      });
    } else if (tab === "create") {
      this.createPage.render(this.mainSlot, {
        creatorId: this.state.user.id,
        creatorName: this.state.user.name,
        onUploadAvatar: this.supabaseConfigured && this.isAuthenticated ? this.handleUploadAvatar : void 0,
        onCreateCharacter: this.handleCreateCharacter,
        onOpenExplore: () => this.handleSelectTab("explore"),
        onStartChat: this.handleStartChat,
        onOpenCreatorDrafts: () => this.openCreatorAt("drafts"),
        onShowToast: (msg) => this.showToast(msg)
      });
    } else if (tab === "messages") {
      this.messagesPage.render(this.mainSlot, {
        characters: this.state.characters,
        conversations: this.state.conversations,
        activeCharacterId: this.state.activeChatCharacterId,
        user: this.state.user,
        wallet: this.state.wallet,
        chatBgId: this.state.equipped.chatBg,
        inventoryItemIds: this.state.inventoryItemIds,
        favoriteIds: this.state.favoriteCharacterIds,
        giftCounts: this.state.giftCounts,
        shopItems: this.state.shopItems,
        dailyChatCount: todayChatCount,
        dailyChatLimit,
        isVip: currentIsVip,
        onSelectConversation: (id) => {
          this.setState((prev) => ({ ...prev, activeChatCharacterId: id }));
        },
        onSendMessage: this.handleSendMessage,
        onResetConversation: this.handleResetConversation,
        onSendGift: this.handleSendGift,
        onReportChat: this.handleReportChat,
        onToggleFavorite: this.handleToggleFavorite,
        onEquipItem: this.handleEquipShopItem,
        onSelectCharacter: (c) => {
          this.selectedCharacter = c;
          this.renderCharDetail();
        },
        onOpenShop: () => this.openModal("shop"),
        onOpenWallet: () => this.openWalletAt("topup"),
        onOpenVip: () => this.openModal("vip"),
        onGoExplore: () => this.handleSelectTab("explore")
      });
    } else {
      this.profilePage.render(this.mainSlot, {
        user: this.state.user,
        wallet: this.state.wallet,
        isAuthenticated: this.supabaseConfigured ? this.isAuthenticated : true,
        characters: this.state.characters,
        favoriteIds: this.state.favoriteCharacterIds,
        likedIds: this.state.likedCharacterIds,
        avatarFrameId: this.state.equipped.avatarFrame,
        onOpenAuth: () => this.openAuth("login"),
        onLogout: this.handleLogout,
        onUpdateProfile: this.handleUpdateProfile,
        onToggleCharacterVisibility: this.handleToggleCharacterVisibility,
        onDeleteCharacter: this.handleDeleteCharacter,
        onSelectCharacter: (c) => {
          this.selectedCharacter = c;
          this.renderCharDetail();
        },
        onStartChat: this.handleStartChat,
        onToggleFavorite: this.handleToggleFavorite,
        onToggleLike: this.handleToggleLike,
        onOpenWallet: () => this.openWalletAt("topup"),
        onOpenShop: () => this.openModal("shop"),
        onOpenVip: () => this.openModal("vip"),
        onOpenQuests: () => this.openModal("quests"),
        onOpenCreator: () => this.openCreatorAt("home"),
        onOpenCouple: () => this.openModal("couple"),
        onOpenAdmin: () => this.openModal("admin"),
        onNavigate: this.handleSelectTab
      });
    }
  }
  renderBottomNav() {
    this.bottomNav.render(this.bottomnavSlot, this.state.activeTab, this.handleSelectTab);
  }
  renderEffects() {
    this.seasonalEffects.update(this.effectsSlot, {
      enabled: this.state.settings.seasonEffectsEnabled,
      seasonSetting: this.state.settings.season,
      density: this.state.settings.particleDensity,
      effectItemId: this.state.equipped.seasonEffect
    });
  }
  renderMascot() {
    this.mascotBird.update(this.mascotSlot, {
      enabled: this.state.settings.mascotEnabled,
      preferredPose: this.state.settings.mascotPose ?? "perching",
      skinId: this.state.equipped.birdSkin
    });
  }
  renderToast() {
    if (!this.toastMessage) {
      this.toastSlot.innerHTML = "";
      return;
    }
    const existing = this.toastSlot.querySelector(".toast-banner");
    if (existing) {
      existing.textContent = this.toastMessage;
      return;
    }
    this.toastSlot.innerHTML = `
      <div role="status" aria-live="polite" class="toast-banner">
        ${escapeHtml(this.toastMessage)}
      </div>
    `;
  }
  renderCharDetail() {
    const synced = this.selectedCharacter ? this.state.characters.find((c) => c.id === this.selectedCharacter?.id) ?? this.selectedCharacter : null;
    this.charDetailModal.render(this.charDetailSlot, {
      character: synced,
      isFavorite: synced ? this.state.favoriteCharacterIds.includes(synced.id) : false,
      isLiked: synced ? this.state.likedCharacterIds.includes(synced.id) : false,
      onClose: () => {
        this.selectedCharacter = null;
        this.renderCharDetail();
      },
      onStartChat: this.handleStartChat,
      onToggleFavorite: this.handleToggleFavorite,
      onToggleLike: this.handleToggleLike
    });
  }
  renderOverlay() {
    if (this.activeModal === "none") {
      if (this.lastRenderedModal !== "none") {
        this.closeOverlayController(this.lastRenderedModal);
        this.lastRenderedModal = "none";
      }
      this.overlaySlot.innerHTML = "";
      return;
    }
    this.lastRenderedModal = this.activeModal;
    const myCreatedCharacters = this.state.characters.filter(
      (c) => c.creatorId === this.state.user.id
    );
    const publicCharacters = this.state.characters.filter((c) => c.isPublic);
    switch (this.activeModal) {
      case "wallet":
        this.walletModal.render(this.overlaySlot, {
          open: true,
          initialSubTab: this.walletInitialTab,
          onClose: this.closeActiveModal,
          user: this.state.user,
          wallet: this.state.wallet,
          vipExpiresAt: this.state.user.vipExpiresAt,
          quests: this.state.quests,
          characters: this.state.characters,
          myCreatedCharacters,
          publicCharacters,
          topUpPackages: this.state.topUpPackages,
          transactions: this.state.transactions,
          onSimulateTopUp: this.handleSimulateTopUp,
          onExchangeDiamondsToGold: this.handleExchangeDiamondsToGold,
          onPurchaseVip: this.handlePurchaseVip,
          onCheckIn: this.handleQuestCheckIn,
          onRecommendCharacter: this.handleRecommendCharacter,
          onSubmitInviteCode: this.handleSubmitInviteCode,
          onClaimQuestReward: this.handleClaimQuestReward,
          onGoCreate: () => {
            this.closeActiveModal();
            this.handleSelectTab("create");
          },
          onGoMessages: () => {
            this.closeActiveModal();
            this.handleSelectTab("messages");
          },
          onShowToast: (msg) => this.showToast(msg)
        });
        break;
      case "shop":
        this.shopModal.render(this.overlaySlot, {
          open: true,
          onClose: this.closeActiveModal,
          wallet: this.state.wallet,
          shopItems: this.state.shopItems,
          inventoryItemIds: this.state.inventoryItemIds,
          giftCounts: this.state.giftCounts,
          equipped: this.state.equipped,
          onBuyItem: this.handleBuyShopItem,
          onEquipItem: this.handleEquipShopItem,
          onGoTopUp: () => this.openWalletAt("topup")
        });
        break;
      case "vip":
        this.vipModal.render(this.overlaySlot, {
          open: true,
          onClose: this.closeActiveModal,
          wallet: this.state.wallet,
          vipExpiresAt: this.state.user.vipExpiresAt,
          onPurchaseVip: this.handlePurchaseVip,
          onGoTopUp: () => this.openWalletAt("topup")
        });
        break;
      case "quests":
        this.questsModal.render(this.overlaySlot, {
          open: true,
          onClose: this.closeActiveModal,
          user: this.state.user,
          quests: this.state.quests,
          createdCharactersCount: myCreatedCharacters.length,
          publicCharacters,
          onCheckIn: this.handleQuestCheckIn,
          onRecommendCharacter: this.handleRecommendCharacter,
          onSubmitInviteCode: this.handleSubmitInviteCode,
          onClaimQuestReward: this.handleClaimQuestReward,
          onGoCreate: () => this.handleSelectTab("create"),
          onGoMessages: () => this.handleSelectTab("messages")
        });
        break;
      case "creator":
        this.creatorModal.render(this.overlaySlot, {
          open: true,
          onClose: this.closeActiveModal,
          user: this.state.user,
          creator: this.state.creator,
          userRole: this.state.user.role,
          createdCharacters: myCreatedCharacters,
          allCharacters: this.state.characters,
          initialView: this.creatorInitialView || "home",
          serverMode: this.supabaseConfigured,
          onApplyCreator: this.handleApplyCreator,
          onApproveCreatorDemo: this.handleApproveCreatorDemo,
          onClaimCreatorEarnings: this.handleClaimCreatorEarnings,
          onGoCreate: () => {
            this.closeActiveModal();
            this.handleSelectTab("create");
          },
          onOpenDraftInCreate: (draft) => {
            this.createPage.loadDraft(draft);
            this.closeActiveModal();
            this.handleSelectTab("create");
            this.showToast(`Đã mở bản nháp "${draft.name?.trim() || "Chưa đặt tên"}"`);
          },
          onOpenCharacterDetail: (charId) => {
            const found = this.state.characters.find((c) => c.id === charId);
            if (found) {
              this.selectedCharacter = found;
              this.closeActiveModal();
              this.renderCharDetail();
            }
          }
        });
        break;
      case "forum":
        this.forumModal.render(this.overlaySlot, {
          open: true,
          onClose: this.closeActiveModal,
          posts: this.state.forumPosts,
          reports: this.state.forumReports,
          onCreatePost: this.handleCreateForumPost,
          onToggleLikePost: this.handleToggleLikeForumPost,
          onAddComment: this.handleAddForumComment,
          onReportPost: this.handleReportForumPost
        });
        break;
      case "couple":
        this.coupleModal.render(this.overlaySlot, {
          open: true,
          onClose: this.closeActiveModal,
          couple: this.state.couple,
          user: this.state.user,
          wallet: this.state.wallet,
          supabaseConfigured: this.supabaseConfigured,
          onRefreshCouple: this.handleRefreshCouple,
          onSendInvite: this.handleSendCoupleInvite,
          onAcceptInvite: this.handleAcceptCoupleInvite,
          onDeclineInvite: this.handleDeclineCoupleInvite,
          onCancelInvite: this.handleCancelCoupleInvite,
          onDisconnectCouple: this.handleDisconnectCouple,
          onCompleteCoupleTask: this.handleCompleteCoupleTask
        });
        break;
      case "notifications":
        this.notificationsDrawer.render(this.overlaySlot, {
          open: true,
          onClose: this.closeActiveModal,
          notifications: this.state.notifications,
          characters: this.state.characters,
          onMarkAllRead: this.handleMarkAllRead,
          onMarkRead: this.handleMarkRead,
          onClearRead: this.handleClearReadNotifications,
          onSelectCharacter: (char) => {
            this.selectedCharacter = char;
            this.activeModal = null;
            this.render();
          }
        });
        break;
      case "admin":
        this.adminModal.render(this.overlaySlot, {
          open: true,
          onClose: this.closeActiveModal,
          userRole: this.state.user.role,
          currentUserId: this.state.user.id,
          wallet: this.state.wallet,
          characters: this.state.characters,
          forumPosts: this.state.forumPosts,
          forumReports: this.state.forumReports,
          chatReports: this.chatReports,
          creator: this.adminCreatorTarget?.profile ?? this.state.creator,
          managedUsers: this.state.managedUsers,
          transactions: this.adminTransactions ?? this.state.transactions,
          topUpPackages: this.state.topUpPackages,
          shopItems: this.state.shopItems,
          serverMode: this.supabaseConfigured,
          onToggleCharacterVisibility: this.handleToggleCharacterVisibility,
          onDeleteCharacter: this.handleDeleteCharacter,
          onDeleteForumPost: this.handleDeleteForumPost,
          onResolveReport: this.handleResolveReport,
          onResolveChatReport: this.handleResolveChatReport,
          onSetCreatorStatus: this.handleSetCreatorStatus,
          onAddManagedUser: this.handleAddManagedUser,
          onChangeManagedUserRole: this.handleChangeManagedUserRole,
          onSaveTopUpPackage: this.handleSaveTopUpPackage,
          onSaveShopItem: this.handleSaveShopItem,
          onAdjustToken: this.handleAdjustToken
        });
        break;
      case "settings":
        this.settingsDrawer.render(this.overlaySlot, {
          open: true,
          onClose: this.closeActiveModal,
          settings: this.state.settings,
          currentRole: this.state.user.role,
          isAuthenticated: this.isAuthenticated,
          userEmail: this.authEmail,
          onUpdateSettings: this.handleUpdateSettings,
          onOpenAuth: () => this.openAuth("login"),
          onOpenAdmin: () => this.openModal("admin"),
          onLogout: this.handleLogout
        });
        break;
    }
  }
  renderAuth() {
    this.authModal.render(this.authSlot, {
      open: this.authModalOpen,
      initialMode: this.authModalMode,
      supabaseConfigured: this.supabaseConfigured,
      onClose: () => {
        this.authModalOpen = false;
        this.renderAuth();
      },
      onLogin: this.handleLogin,
      onRegister: this.handleRegister,
      onSendOtp: this.handleSendOtp,
      onVerifyOtp: this.handleVerifyOtp,
      onForgotPassword: this.handleForgotPassword,
      onUpdatePassword: this.handleUpdatePassword,
      onGoogleSignIn: this.handleGoogleSignIn,
      onOAuthSuccess: this.handleOAuthSuccess
    });
  }
}
export {
  MintoriApp
};
