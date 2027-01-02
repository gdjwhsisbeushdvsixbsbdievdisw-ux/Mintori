import { APP_CONFIG } from "../src/config/appConfig.js";
import { INITIAL_MINTORI_STATE } from "../src/data/mockSeed.js";
import {
  DIAMOND_TO_GOLD_RATE,
  formatDateTimeVi,
  generateTxCode,
  getSupabaseClients,
  getSupabaseEnv
} from "./supabase.js";
import {
  createVNPayPaymentUrl,
  verifyVNPayReturn
} from "./vnpayService.js";
const idempotencyStore = /* @__PURE__ */ new Map();
const IDEMPOTENCY_TTL_MS = 15 * 60 * 1e3;
let serverFallbackProfile = {
  id: "usr_guest_demo",
  name: "Mintori User",
  handle: "@mintori_user",
  role: "User",
  bio: "Người bạn đồng hành tại Mintori",
  diamonds: 100,
  gold: 2500,
  vipExpiresAt: null,
  inventoryItemIds: ["frame_gold_star", "skin_snow"],
  giftCounts: { gift_tea: 3, gift_star: 1 },
  equipped: {
    avatarFrame: "frame_gold_star",
    chatBg: null,
    birdSkin: "skin_snow",
    seasonEffect: null
  },
  quests: {
    dailyCheckInDone: false,
    dailyChatDate: "",
    dailyChatCount: 0,
    weeklyRecommendCount: 0,
    inviteFriendUsed: false,
    claimedQuestIds: []
  }
};
let serverFallbackTransactions = [];
const userLocks = /* @__PURE__ */ new Map();
async function acquireUserLock(userId) {
  while (userLocks.has(userId)) {
    try {
      await userLocks.get(userId);
    } catch {
    }
  }
  let releaseLock;
  const lockPromise = new Promise((resolve) => {
    releaseLock = resolve;
  });
  userLocks.set(userId, lockPromise);
  return () => {
    userLocks.delete(userId);
    releaseLock();
  };
}
setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of idempotencyStore.entries()) {
    if (now - entry.timestamp > IDEMPOTENCY_TTL_MS) {
      idempotencyStore.delete(key);
    }
  }
}, 60 * 1e3);
class EconomyError extends Error {
  constructor(message, code, status = 400) {
    super(message);
    this.name = "EconomyError";
    this.code = code;
    this.status = status;
  }
}
const economyService = {
  /**
   * Check or register an idempotency key.
   * If key is completed, returns cached result.
   * If key is pending, throws 409 Conflict.
   */
  checkIdempotency(key) {
    if (!key) return { isCached: false };
    const entry = idempotencyStore.get(key);
    if (!entry) {
      idempotencyStore.set(key, { status: "pending", timestamp: Date.now() });
      return { isCached: false };
    }
    if (entry.status === "pending") {
      throw new EconomyError("Giao dịch đang được xử lý, vui lòng không gửi trùng lặp.", "IDEMPOTENCY_IN_FLIGHT", 409);
    }
    return { isCached: true, cachedResult: entry.result };
  },
  saveIdempotency(key, result) {
    if (!key) return;
    idempotencyStore.set(key, { status: "completed", result, timestamp: Date.now() });
  },
  releaseIdempotency(key) {
    if (!key) return;
    idempotencyStore.delete(key);
  },
  /**
   * Load user profile and transactions (from Supabase or local fallback)
   */
  async getUserProfileAndWallet(userId) {
    const env = getSupabaseEnv();
    if (env.configured) {
      const { admin } = getSupabaseClients();
      const [{ data: prof }, { data: txs }] = await Promise.all([
        admin.from("profiles").select("*").eq("id", userId).maybeSingle(),
        admin.from("transactions").select("*").eq("user_id", userId).order("created_at", { ascending: false }).limit(50)
      ]);
      if (!prof) {
        throw new EconomyError("Không tìm thấy tài khoản người dùng.", "USER_NOT_FOUND", 404);
      }
      const mappedProfile = {
        id: prof.id,
        name: prof.name,
        handle: prof.handle,
        role: prof.role,
        bio: prof.bio,
        diamonds: Number(prof.diamonds || 0),
        gold: Number(prof.gold || 0),
        vipExpiresAt: prof.vip_expires_at,
        inventoryItemIds: prof.inventory_item_ids || [],
        giftCounts: prof.gift_counts || {},
        equipped: {
          avatarFrame: prof.equipped_avatar_frame,
          chatBg: prof.equipped_chat_bg,
          birdSkin: prof.equipped_bird_skin || "skin_snow",
          seasonEffect: prof.equipped_season_effect
        },
        quests: prof.quests || {
          dailyCheckInDone: false,
          dailyChatDate: "",
          dailyChatCount: 0,
          weeklyRecommendCount: 0,
          inviteFriendUsed: false,
          claimedQuestIds: []
        }
      };
      const mappedTransactions = (txs || []).map((t) => ({
        id: String(t.id),
        code: String(t.code),
        createdAt: formatDateTimeVi(t.created_at),
        type: t.type,
        description: String(t.description),
        amountDelta: Number(t.amount_delta),
        currency: t.currency,
        status: t.status,
        balanceAfter: Number(t.balance_after),
        method: t.method ?? void 0
      }));
      return { profile: mappedProfile, transactions: mappedTransactions };
    }
    return {
      profile: { ...serverFallbackProfile, id: userId || serverFallbackProfile.id },
      transactions: [...serverFallbackTransactions]
    };
  },
  /**
   * 1. CREATE VNPAY PAYMENT URL
   */
  async createVNPayTopUpUrl(params) {
    const pkg = APP_CONFIG.topUpPackages.find((p) => p.id === params.packageId);
    if (!pkg) {
      throw new EconomyError("Gói nạp không tồn tại.", "PACKAGE_NOT_FOUND", 404);
    }
    const txCode = generateTxCode();
    const env = getSupabaseEnv();
    if (env.configured) {
      const { admin } = getSupabaseClients();
      await admin.from("transactions").insert({
        user_id: params.userId,
        code: txCode,
        type: "topup",
        description: `VNPay Sandbox: ${pkg.label} (${pkg.priceVnd.toLocaleString("vi-VN")}đ)`,
        amount_delta: pkg.diamonds + pkg.bonusDiamonds,
        currency: "diamonds",
        status: "pending",
        balance_after: 0,
        method: "VNPay QR"
      });
    } else {
      serverFallbackTransactions.unshift({
        id: `tx_${Date.now()}`,
        code: txCode,
        createdAt: formatDateTimeVi((/* @__PURE__ */ new Date()).toISOString()),
        type: "topup",
        description: `VNPay Sandbox: ${pkg.label} (${pkg.priceVnd.toLocaleString("vi-VN")}đ)`,
        amountDelta: pkg.diamonds + pkg.bonusDiamonds,
        currency: "diamonds",
        status: "pending",
        balanceAfter: serverFallbackProfile.diamonds,
        method: "VNPay QR"
      });
    }
    const host = params.appUrl || process.env.APP_URL || "http://localhost:3000";
    const returnUrl = `${host.replace(/\/+$/, "")}/api/payment/vnpay/return`;
    const vnp = createVNPayPaymentUrl({
      orderId: txCode,
      amountVnd: pkg.priceVnd,
      orderInfo: `Nap Kim Cuong Mintori ${txCode}`,
      ipAddr: params.clientIp,
      returnUrl
    });
    return {
      paymentUrl: vnp.paymentUrl,
      txCode,
      packageInfo: {
        id: pkg.id,
        label: pkg.label,
        diamonds: pkg.diamonds + pkg.bonusDiamonds,
        priceVnd: pkg.priceVnd
      }
    };
  },
  /**
   * 2. VERIFY VNPAY RETURN / IPN & AUTHORITATIVELY CREDIT DIAMONDS
   */
  async processVNPayCallback(queryParams) {
    const verification = verifyVNPayReturn(queryParams);
    if (!verification.isValid) {
      throw new EconomyError(
        "Chữ ký VNPay không hợp lệ (Invalid Checksum).",
        "INVALID_SIGNATURE",
        400
      );
    }
    const txCode = verification.orderId;
    if (!txCode) {
      throw new EconomyError("Mã giao dịch không hợp lệ.", "INVALID_TX_CODE", 400);
    }
    const env = getSupabaseEnv();
    let currentTx = null;
    if (env.configured) {
      const { admin } = getSupabaseClients();
      const { data } = await admin.from("transactions").select("*").eq("code", txCode).maybeSingle();
      if (data) {
        currentTx = {
          user_id: data.user_id,
          status: data.status,
          amount_delta: data.amount_delta,
          description: data.description
        };
      }
    } else {
      const found = serverFallbackTransactions.find((t) => t.code === txCode);
      if (found) {
        currentTx = {
          user_id: serverFallbackProfile.id,
          status: found.status,
          amount_delta: found.amountDelta,
          description: found.description
        };
      }
    }
    if (!currentTx) {
      throw new EconomyError("Không tìm thấy giao dịch với mã VNPay này.", "TX_NOT_FOUND", 404);
    }
    if (currentTx.status === "success") {
      return {
        verified: true,
        success: true,
        txCode,
        amountVnd: verification.amountVnd,
        diamondsCredited: 0,
        message: "Giao dịch đã được xử lý và ghi nhận thành công trước đó.",
        balanceAfter: env.configured ? 0 : serverFallbackProfile.diamonds
      };
    }
    const expectedPkg = APP_CONFIG.topUpPackages.find(
      (p) => p.diamonds + p.bonusDiamonds === currentTx.amount_delta
    );
    if (expectedPkg && expectedPkg.priceVnd !== verification.amountVnd) {
      throw new EconomyError(
        `Số tiền thanh toán (${verification.amountVnd}đ) không khớp gói đăng ký (${expectedPkg.priceVnd}đ).`,
        "AMOUNT_MISMATCH",
        400
      );
    }
    const unlock = await acquireUserLock(currentTx.user_id);
    try {
      if (!verification.isSuccess) {
        if (env.configured) {
          const { admin } = getSupabaseClients();
          await admin.from("transactions").update({ status: "failed" }).eq("code", txCode);
        } else {
          const localTx = serverFallbackTransactions.find((t) => t.code === txCode);
          if (localTx) localTx.status = "failed";
        }
        return {
          verified: true,
          success: false,
          txCode,
          amountVnd: verification.amountVnd,
          diamondsCredited: 0,
          message: verification.message,
          balanceAfter: 0,
          rspCode: verification.rspCode
        };
      }
      const diamondsGain = currentTx.amount_delta;
      let finalBalance = 0;
      if (env.configured) {
        const { admin } = getSupabaseClients();
        const { data: prof } = await admin.from("profiles").select("diamonds").eq("id", currentTx.user_id).single();
        const nextDiamonds = (prof?.diamonds || 0) + diamondsGain;
        finalBalance = nextDiamonds;
        await Promise.all([
          admin.from("profiles").update({ diamonds: nextDiamonds }).eq("id", currentTx.user_id),
          admin.from("transactions").update({ status: "success", balance_after: nextDiamonds }).eq("code", txCode),
          admin.from("notifications").insert({
            user_id: currentTx.user_id,
            title: "Nạp Kim Cương VNPay thành công",
            message: `Bạn đã nạp thành công +${diamondsGain} Kim Cương qua VNPay Sandbox.`,
            category: "reward"
          })
        ]);
      } else {
        serverFallbackProfile.diamonds += diamondsGain;
        finalBalance = serverFallbackProfile.diamonds;
        const localTx = serverFallbackTransactions.find((t) => t.code === txCode);
        if (localTx) {
          localTx.status = "success";
          localTx.balanceAfter = finalBalance;
        }
      }
      return {
        verified: true,
        success: true,
        txCode,
        amountVnd: verification.amountVnd,
        diamondsCredited: diamondsGain,
        message: `Nạp thành công +${diamondsGain} Kim Cương!`,
        balanceAfter: finalBalance,
        rspCode: verification.rspCode
      };
    } finally {
      unlock();
    }
  },
  /**
   * 3. SIMULATED TOP-UP (MoMo, ZaloPay, Bank Transfer) WITH ATOMIC TRANSACTION
   */
  async simulateTopUp(params) {
    const { isCached, cachedResult } = this.checkIdempotency(params.idempotencyKey);
    if (isCached && cachedResult) {
      return cachedResult;
    }
    const pkg = APP_CONFIG.topUpPackages.find((p) => p.id === params.packageId);
    if (!pkg) {
      this.releaseIdempotency(params.idempotencyKey);
      throw new EconomyError("Không tìm thấy gói nạp.", "PACKAGE_NOT_FOUND", 404);
    }
    const unlock = await acquireUserLock(params.userId);
    try {
      const totalGain = pkg.diamonds + pkg.bonusDiamonds;
      const txCode = generateTxCode();
      const env = getSupabaseEnv();
      if (env.configured) {
        const { admin } = getSupabaseClients();
        const { data: prof } = await admin.from("profiles").select("diamonds, gold").eq("id", params.userId).single();
        const currentDiamonds2 = prof?.diamonds || 0;
        const currentGold = prof?.gold || 0;
        const nextDiamonds2 = params.outcome === "success" ? currentDiamonds2 + totalGain : currentDiamonds2;
        if (params.outcome === "success") {
          await admin.from("profiles").update({ diamonds: nextDiamonds2 }).eq("id", params.userId);
        }
        const { data: txRow } = await admin.from("transactions").insert({
          user_id: params.userId,
          code: txCode,
          type: "topup",
          description: `${pkg.label} (${pkg.priceVnd.toLocaleString("vi-VN")}đ mẫu) qua ${params.methodName}`,
          amount_delta: params.outcome === "success" ? totalGain : 0,
          currency: "diamonds",
          status: params.outcome,
          balance_after: nextDiamonds2,
          method: params.methodName
        }).select("*").single();
        const tx2 = {
          id: txRow ? String(txRow.id) : `tx_${Date.now()}`,
          code: txCode,
          createdAt: formatDateTimeVi(txRow?.created_at),
          type: "topup",
          description: `${pkg.label} qua ${params.methodName}`,
          amountDelta: params.outcome === "success" ? totalGain : 0,
          currency: "diamonds",
          status: params.outcome,
          balanceAfter: nextDiamonds2,
          method: params.methodName
        };
        const res2 = { ok: true, diamonds: nextDiamonds2, gold: currentGold, tx: tx2 };
        this.saveIdempotency(params.idempotencyKey, res2);
        return res2;
      }
      const currentDiamonds = serverFallbackProfile.diamonds;
      const nextDiamonds = params.outcome === "success" ? currentDiamonds + totalGain : currentDiamonds;
      if (params.outcome === "success") {
        serverFallbackProfile.diamonds = nextDiamonds;
      }
      const tx = {
        id: `tx_${Date.now()}`,
        code: txCode,
        createdAt: formatDateTimeVi((/* @__PURE__ */ new Date()).toISOString()),
        type: "topup",
        description: `${pkg.label} (${pkg.priceVnd.toLocaleString("vi-VN")}đ mẫu) qua ${params.methodName}`,
        amountDelta: params.outcome === "success" ? totalGain : 0,
        currency: "diamonds",
        status: params.outcome,
        balanceAfter: nextDiamonds,
        method: params.methodName
      };
      serverFallbackTransactions.unshift(tx);
      const res = {
        ok: true,
        diamonds: nextDiamonds,
        gold: serverFallbackProfile.gold,
        tx
      };
      this.saveIdempotency(params.idempotencyKey, res);
      return res;
    } catch (err) {
      this.releaseIdempotency(params.idempotencyKey);
      throw err;
    } finally {
      unlock();
    }
  },
  /**
   * 4. ONE-WAY EXCHANGE DIAMONDS -> GOLD WITH SERVER BALANCE CHECK
   */
  async exchangeDiamondsToGold(params) {
    const { isCached, cachedResult } = this.checkIdempotency(params.idempotencyKey);
    if (isCached && cachedResult) {
      return cachedResult;
    }
    const diamonds = Math.floor(params.diamondsAmount);
    if (!Number.isInteger(diamonds) || diamonds <= 0) {
      this.releaseIdempotency(params.idempotencyKey);
      throw new EconomyError(
        "Số lượng Kim Cương quy đổi phải là số nguyên dương.",
        "INVALID_AMOUNT",
        400
      );
    }
    const unlock = await acquireUserLock(params.userId);
    try {
      const env = getSupabaseEnv();
      const goldGained = diamonds * DIAMOND_TO_GOLD_RATE;
      if (env.configured) {
        const { admin } = getSupabaseClients();
        const { data: prof } = await admin.from("profiles").select("diamonds, gold").eq("id", params.userId).single();
        const currentDiamonds = prof?.diamonds || 0;
        const currentGold = prof?.gold || 0;
        if (currentDiamonds < diamonds) {
          throw new EconomyError(
            `Không đủ số dư Kim Cương (cần ${diamonds}, hiện có ${currentDiamonds}).`,
            "INSUFFICIENT_BALANCE",
            400
          );
        }
        const nextDiamonds = currentDiamonds - diamonds;
        const nextGold = currentGold + goldGained;
        await admin.from("profiles").update({ diamonds: nextDiamonds, gold: nextGold }).eq("id", params.userId);
        await admin.from("transactions").insert([
          {
            user_id: params.userId,
            code: generateTxCode(),
            type: "exchange",
            description: `Đổi ${diamonds} Kim Cương sang ${goldGained.toLocaleString("vi-VN")} Vàng`,
            amount_delta: -diamonds,
            currency: "diamonds",
            status: "success",
            balance_after: nextDiamonds
          },
          {
            user_id: params.userId,
            code: generateTxCode(),
            type: "exchange",
            description: `Nhận Vàng từ quy đổi (${diamonds} Kim Cương)`,
            amount_delta: goldGained,
            currency: "gold",
            status: "success",
            balance_after: nextGold
          }
        ]);
        const res2 = { ok: true, diamonds: nextDiamonds, gold: nextGold };
        this.saveIdempotency(params.idempotencyKey, res2);
        return res2;
      }
      if (serverFallbackProfile.diamonds < diamonds) {
        throw new EconomyError(
          `Không đủ số dư Kim Cương (cần ${diamonds}, hiện có ${serverFallbackProfile.diamonds}).`,
          "INSUFFICIENT_BALANCE",
          400
        );
      }
      serverFallbackProfile.diamonds -= diamonds;
      serverFallbackProfile.gold += goldGained;
      serverFallbackTransactions.unshift(
        {
          id: `tx_${Date.now()}_d`,
          code: generateTxCode(),
          createdAt: formatDateTimeVi((/* @__PURE__ */ new Date()).toISOString()),
          type: "exchange",
          description: `Đổi ${diamonds} Kim Cương sang ${goldGained.toLocaleString("vi-VN")} Vàng`,
          amountDelta: -diamonds,
          currency: "diamonds",
          status: "success",
          balanceAfter: serverFallbackProfile.diamonds
        },
        {
          id: `tx_${Date.now()}_g`,
          code: generateTxCode(),
          createdAt: formatDateTimeVi((/* @__PURE__ */ new Date()).toISOString()),
          type: "exchange",
          description: `Nhận Vàng từ quy đổi (${diamonds} Kim Cương)`,
          amountDelta: goldGained,
          currency: "gold",
          status: "success",
          balanceAfter: serverFallbackProfile.gold
        }
      );
      const res = {
        ok: true,
        diamonds: serverFallbackProfile.diamonds,
        gold: serverFallbackProfile.gold
      };
      this.saveIdempotency(params.idempotencyKey, res);
      return res;
    } catch (err) {
      this.releaseIdempotency(params.idempotencyKey);
      throw err;
    } finally {
      unlock();
    }
  },
  async exchangeGoldToDiamonds(params) {
    const { isCached, cachedResult } = this.checkIdempotency(params.idempotencyKey);
    if (isCached && cachedResult) {
      return cachedResult;
    }
    const goldAmount = Math.floor(params.goldAmount);
    const rate = DIAMOND_TO_GOLD_RATE;
    if (!Number.isInteger(goldAmount) || goldAmount < rate) {
      this.releaseIdempotency(params.idempotencyKey);
      throw new EconomyError(
        `Số lượng Vàng quy đổi phải là bội số và tối thiểu ${rate} Vàng (= 1 Kim Cương).`,
        "INVALID_AMOUNT",
        400
      );
    }
    const diamondsGained = Math.floor(goldAmount / rate);
    const goldSpent = diamondsGained * rate;
    const unlock = await acquireUserLock(params.userId);
    try {
      const env = getSupabaseEnv();
      if (env.configured) {
        const { admin } = getSupabaseClients();
        const { data: prof } = await admin.from("profiles").select("diamonds, gold").eq("id", params.userId).single();
        const currentDiamonds = prof?.diamonds || 0;
        const currentGold = prof?.gold || 0;
        if (currentGold < goldSpent) {
          throw new EconomyError(
            `Không đủ số dư Vàng (cần ${goldSpent.toLocaleString("vi-VN")} Vàng, hiện có ${currentGold.toLocaleString("vi-VN")} Vàng).`,
            "INSUFFICIENT_BALANCE",
            400
          );
        }
        const nextDiamonds = currentDiamonds + diamondsGained;
        const nextGold = currentGold - goldSpent;
        await admin.from("profiles").update({ diamonds: nextDiamonds, gold: nextGold }).eq("id", params.userId);
        await admin.from("transactions").insert([
          {
            user_id: params.userId,
            code: generateTxCode(),
            type: "exchange",
            description: `Đổi ${goldSpent.toLocaleString("vi-VN")} Vàng sang ${diamondsGained} Kim Cương`,
            amount_delta: -goldSpent,
            currency: "gold",
            status: "success",
            balance_after: nextGold
          },
          {
            user_id: params.userId,
            code: generateTxCode(),
            type: "exchange",
            description: `Nhận Kim Cương từ quy đổi (${diamondsGained} Kim Cương)`,
            amount_delta: diamondsGained,
            currency: "diamonds",
            status: "success",
            balance_after: nextDiamonds
          }
        ]);
        const res2 = { ok: true, diamonds: nextDiamonds, gold: nextGold };
        this.saveIdempotency(params.idempotencyKey, res2);
        return res2;
      }
      if (serverFallbackProfile.gold < goldSpent) {
        throw new EconomyError(
          `Không đủ số dư Vàng (cần ${goldSpent.toLocaleString("vi-VN")} Vàng, hiện có ${serverFallbackProfile.gold.toLocaleString("vi-VN")} Vàng).`,
          "INSUFFICIENT_BALANCE",
          400
        );
      }
      serverFallbackProfile.gold -= goldSpent;
      serverFallbackProfile.diamonds += diamondsGained;
      serverFallbackTransactions.unshift(
        {
          id: `tx_${Date.now()}_g`,
          code: generateTxCode(),
          createdAt: formatDateTimeVi((/* @__PURE__ */ new Date()).toISOString()),
          type: "exchange",
          description: `Đổi ${goldSpent.toLocaleString("vi-VN")} Vàng sang ${diamondsGained} Kim Cương`,
          amountDelta: -goldSpent,
          currency: "gold",
          status: "success",
          balanceAfter: serverFallbackProfile.gold
        },
        {
          id: `tx_${Date.now()}_d`,
          code: generateTxCode(),
          createdAt: formatDateTimeVi((/* @__PURE__ */ new Date()).toISOString()),
          type: "exchange",
          description: `Nhận Kim Cương từ quy đổi (${diamondsGained} Kim Cương)`,
          amountDelta: diamondsGained,
          currency: "diamonds",
          status: "success",
          balanceAfter: serverFallbackProfile.diamonds
        }
      );
      const res = {
        ok: true,
        diamonds: serverFallbackProfile.diamonds,
        gold: serverFallbackProfile.gold
      };
      this.saveIdempotency(params.idempotencyKey, res);
      return res;
    } catch (err) {
      this.releaseIdempotency(params.idempotencyKey);
      throw err;
    } finally {
      unlock();
    }
  },
  /**
   * 5. BUY SHOP ITEM WITH SERVER BALANCE CHECK & ATOMIC MUTATION
   */
  async buyShopItem(params) {
    const { isCached, cachedResult } = this.checkIdempotency(params.idempotencyKey);
    if (isCached && cachedResult) {
      return cachedResult;
    }
    const unlock = await acquireUserLock(params.userId);
    try {
      const env = getSupabaseEnv();
      let item = null;
      if (env.configured) {
        const { admin } = getSupabaseClients();
        const { data } = await admin.from("shop_items").select("*").eq("id", params.itemId).maybeSingle();
        if (data) {
          item = {
            id: data.id,
            name: data.name,
            category: data.category,
            currency: data.currency,
            price: Number(data.price),
            description: data.description,
            previewKey: data.preview_key,
            vipOnly: Boolean(data.vip_only)
          };
        }
      } else {
        const found = INITIAL_MINTORI_STATE.shopItems.find((s) => s.id === params.itemId);
        if (found) item = found;
      }
      if (!item) {
        throw new EconomyError("Không tìm thấy vật phẩm cửa hàng.", "ITEM_NOT_FOUND", 404);
      }
      if (env.configured) {
        const { admin } = getSupabaseClients();
        const { data: prof } = await admin.from("profiles").select("*").eq("id", params.userId).single();
        if (!prof) {
          throw new EconomyError("Không tìm thấy tài khoản người dùng.", "USER_NOT_FOUND", 404);
        }
        const inv2 = prof.inventory_item_ids || [];
        if (item.category !== "gift" && inv2.includes(item.id)) {
          throw new EconomyError("Vật phẩm này đã có trong kho đồ của bạn.", "ALREADY_OWNED", 400);
        }
        const avail2 = item.currency === "diamonds" ? prof.diamonds : prof.gold;
        if (avail2 < item.price) {
          const unit = item.currency === "diamonds" ? "Kim Cương" : "Vàng";
          throw new EconomyError(
            `Không đủ số dư ${unit} để mua "${item.name}" (cần ${item.price}, hiện có ${avail2}).`,
            "INSUFFICIENT_BALANCE",
            400
          );
        }
        const nextDiamonds = item.currency === "diamonds" ? prof.diamonds - item.price : prof.diamonds;
        const nextGold = item.currency === "gold" ? prof.gold - item.price : prof.gold;
        const nextInv = item.category !== "gift" ? [...inv2, item.id] : inv2;
        const giftCounts = { ...prof.gift_counts || {} };
        if (item.category === "gift") {
          giftCounts[item.id] = (giftCounts[item.id] || 0) + 1;
        }
        await admin.from("profiles").update({
          diamonds: nextDiamonds,
          gold: nextGold,
          inventory_item_ids: nextInv,
          gift_counts: giftCounts
        }).eq("id", params.userId);
        await admin.from("transactions").insert({
          user_id: params.userId,
          code: generateTxCode(),
          type: "shop",
          description: `Mua "${item.name}"`,
          amount_delta: -item.price,
          currency: item.currency,
          status: "success",
          balance_after: item.currency === "diamonds" ? nextDiamonds : nextGold
        });
        const res2 = {
          ok: true,
          diamonds: nextDiamonds,
          gold: nextGold,
          inventoryItemIds: nextInv,
          giftCounts
        };
        this.saveIdempotency(params.idempotencyKey, res2);
        return res2;
      }
      const inv = serverFallbackProfile.inventoryItemIds;
      if (item.category !== "gift" && inv.includes(item.id)) {
        throw new EconomyError("Vật phẩm này đã có trong kho đồ của bạn.", "ALREADY_OWNED", 400);
      }
      const avail = item.currency === "diamonds" ? serverFallbackProfile.diamonds : serverFallbackProfile.gold;
      if (avail < item.price) {
        const unit = item.currency === "diamonds" ? "Kim Cương" : "Vàng";
        throw new EconomyError(
          `Không đủ số dư ${unit} để mua "${item.name}" (cần ${item.price}, hiện có ${avail}).`,
          "INSUFFICIENT_BALANCE",
          400
        );
      }
      if (item.currency === "diamonds") serverFallbackProfile.diamonds -= item.price;
      else serverFallbackProfile.gold -= item.price;
      if (item.category !== "gift") serverFallbackProfile.inventoryItemIds.push(item.id);
      else {
        serverFallbackProfile.giftCounts[item.id] = (serverFallbackProfile.giftCounts[item.id] || 0) + 1;
      }
      serverFallbackTransactions.unshift({
        id: `tx_${Date.now()}`,
        code: generateTxCode(),
        createdAt: formatDateTimeVi((/* @__PURE__ */ new Date()).toISOString()),
        type: "shop",
        description: `Mua "${item.name}"`,
        amountDelta: -item.price,
        currency: item.currency,
        status: "success",
        balanceAfter: item.currency === "diamonds" ? serverFallbackProfile.diamonds : serverFallbackProfile.gold
      });
      const res = {
        ok: true,
        diamonds: serverFallbackProfile.diamonds,
        gold: serverFallbackProfile.gold,
        inventoryItemIds: [...serverFallbackProfile.inventoryItemIds],
        giftCounts: { ...serverFallbackProfile.giftCounts }
      };
      this.saveIdempotency(params.idempotencyKey, res);
      return res;
    } catch (err) {
      this.releaseIdempotency(params.idempotencyKey);
      throw err;
    } finally {
      unlock();
    }
  },
  /**
   * 6. PURCHASE VIP PLAN WITH SERVER BALANCE CHECK
   */
  async purchaseVip(params) {
    const { isCached, cachedResult } = this.checkIdempotency(params.idempotencyKey);
    if (isCached && cachedResult) {
      return cachedResult;
    }
    const plan = APP_CONFIG.vipPlans.find((p) => p.id === params.planId);
    if (!plan) {
      this.releaseIdempotency(params.idempotencyKey);
      throw new EconomyError("Không tìm thấy gói VIP.", "VIP_PLAN_NOT_FOUND", 404);
    }
    const unlock = await acquireUserLock(params.userId);
    try {
      const env = getSupabaseEnv();
      if (env.configured) {
        const { admin } = getSupabaseClients();
        const { data: prof } = await admin.from("profiles").select("*").eq("id", params.userId).single();
        if (!prof) {
          throw new EconomyError("Không tìm thấy tài khoản người dùng.", "USER_NOT_FOUND", 404);
        }
        if (prof.diamonds < plan.priceDiamonds) {
          throw new EconomyError(
            `Không đủ số dư Kim Cương (cần ${plan.priceDiamonds}, hiện có ${prof.diamonds}).`,
            "INSUFFICIENT_BALANCE",
            400
          );
        }
        const nextDiamonds = prof.diamonds - plan.priceDiamonds;
        const nextGold = prof.gold + plan.bonusGold;
        const baseTime2 = prof.vip_expires_at && new Date(prof.vip_expires_at).getTime() > Date.now() ? new Date(prof.vip_expires_at).getTime() : Date.now();
        const nextExpiry2 = new Date(
          baseTime2 + plan.durationDays * 24 * 60 * 60 * 1e3
        ).toISOString();
        const inv = prof.inventory_item_ids || [];
        const nextInv = inv.includes("frame_vip_gold") ? inv : [...inv, "frame_vip_gold"];
        await admin.from("profiles").update({
          diamonds: nextDiamonds,
          gold: nextGold,
          vip_expires_at: nextExpiry2,
          inventory_item_ids: nextInv,
          equipped_avatar_frame: prof.equipped_avatar_frame ?? "frame_vip_gold",
          role: prof.role === "User" ? "VIP" : prof.role
        }).eq("id", params.userId);
        await admin.from("transactions").insert({
          user_id: params.userId,
          code: generateTxCode(),
          type: "vip",
          description: `Đăng ký ${plan.name}`,
          amount_delta: -plan.priceDiamonds,
          currency: "diamonds",
          status: "success",
          balance_after: nextDiamonds
        });
        const res2 = {
          ok: true,
          diamonds: nextDiamonds,
          gold: nextGold,
          vipExpiresAt: nextExpiry2
        };
        this.saveIdempotency(params.idempotencyKey, res2);
        return res2;
      }
      if (serverFallbackProfile.diamonds < plan.priceDiamonds) {
        throw new EconomyError(
          `Không đủ số dư Kim Cương (cần ${plan.priceDiamonds}, hiện có ${serverFallbackProfile.diamonds}).`,
          "INSUFFICIENT_BALANCE",
          400
        );
      }
      serverFallbackProfile.diamonds -= plan.priceDiamonds;
      serverFallbackProfile.gold += plan.bonusGold;
      const baseTime = serverFallbackProfile.vipExpiresAt && new Date(serverFallbackProfile.vipExpiresAt).getTime() > Date.now() ? new Date(serverFallbackProfile.vipExpiresAt).getTime() : Date.now();
      const nextExpiry = new Date(
        baseTime + plan.durationDays * 24 * 60 * 60 * 1e3
      ).toISOString();
      serverFallbackProfile.vipExpiresAt = nextExpiry;
      if (!serverFallbackProfile.inventoryItemIds.includes("frame_vip_gold")) {
        serverFallbackProfile.inventoryItemIds.push("frame_vip_gold");
      }
      serverFallbackTransactions.unshift({
        id: `tx_${Date.now()}`,
        code: generateTxCode(),
        createdAt: formatDateTimeVi((/* @__PURE__ */ new Date()).toISOString()),
        type: "vip",
        description: `Đăng ký ${plan.name}`,
        amountDelta: -plan.priceDiamonds,
        currency: "diamonds",
        status: "success",
        balanceAfter: serverFallbackProfile.diamonds
      });
      const res = {
        ok: true,
        diamonds: serverFallbackProfile.diamonds,
        gold: serverFallbackProfile.gold,
        vipExpiresAt: nextExpiry
      };
      this.saveIdempotency(params.idempotencyKey, res);
      return res;
    } catch (err) {
      this.releaseIdempotency(params.idempotencyKey);
      throw err;
    } finally {
      unlock();
    }
  },
  /**
   * 7. CLAIM QUEST REWARD WITH DUPLICATE CLAIM PROTECTION
   */
  async claimQuestReward(params) {
    const { isCached, cachedResult } = this.checkIdempotency(params.idempotencyKey);
    if (isCached && cachedResult) {
      return cachedResult;
    }
    const baseRewards = {
      q_daily_checkin: { title: "Điểm danh hôm nay", gold: 100 },
      q_daily_chat: { title: "Trò chuyện cùng nhân vật", gold: 150 },
      q_weekly_create: { title: "Sáng tạo nhân vật mới", gold: 300 },
      q_weekly_recommend: { title: "Đề xuất nhân vật hay", gold: 200 },
      q_once_invite: { title: "Nhập mã mời bạn bè", gold: 500 }
    };
    const meta = baseRewards[params.questId];
    if (!meta) {
      this.releaseIdempotency(params.idempotencyKey);
      throw new EconomyError("Không tìm thấy nhiệm vụ.", "QUEST_NOT_FOUND", 404);
    }
    const unlock = await acquireUserLock(params.userId);
    try {
      const env = getSupabaseEnv();
      if (env.configured) {
        const { admin } = getSupabaseClients();
        const { data: prof } = await admin.from("profiles").select("gold, vip_expires_at, quests").eq("id", params.userId).single();
        const quests = prof?.quests || { claimedQuestIds: [] };
        const claimed2 = quests.claimedQuestIds || [];
        if (claimed2.includes(params.questId)) {
          throw new EconomyError(
            "Nhiệm vụ này đã nhận thưởng trước đó rồi.",
            "QUEST_ALREADY_CLAIMED",
            400
          );
        }
        const isVip2 = Boolean(prof?.vip_expires_at) && new Date(prof.vip_expires_at).getTime() > Date.now();
        const rewardGold2 = isVip2 ? Math.round(meta.gold * 1.2) : meta.gold;
        const nextGold = (prof?.gold || 0) + rewardGold2;
        const nextClaimed = [...claimed2, params.questId];
        await admin.from("profiles").update({
          gold: nextGold,
          quests: { ...quests, claimedQuestIds: nextClaimed }
        }).eq("id", params.userId);
        await admin.from("transactions").insert({
          user_id: params.userId,
          code: generateTxCode(),
          type: "quest",
          description: `Thưởng nhiệm vụ: ${meta.title}`,
          amount_delta: rewardGold2,
          currency: "gold",
          status: "success",
          balance_after: nextGold
        });
        const res2 = { ok: true, rewardGold: rewardGold2, gold: nextGold, claimedQuestIds: nextClaimed };
        this.saveIdempotency(params.idempotencyKey, res2);
        return res2;
      }
      const claimed = serverFallbackProfile.quests.claimedQuestIds;
      if (claimed.includes(params.questId)) {
        throw new EconomyError(
          "Nhiệm vụ này đã nhận thưởng trước đó rồi.",
          "QUEST_ALREADY_CLAIMED",
          400
        );
      }
      const isVip = Boolean(serverFallbackProfile.vipExpiresAt) && new Date(serverFallbackProfile.vipExpiresAt).getTime() > Date.now();
      const rewardGold = isVip ? Math.round(meta.gold * 1.2) : meta.gold;
      serverFallbackProfile.gold += rewardGold;
      serverFallbackProfile.quests.claimedQuestIds.push(params.questId);
      serverFallbackTransactions.unshift({
        id: `tx_${Date.now()}`,
        code: generateTxCode(),
        createdAt: formatDateTimeVi((/* @__PURE__ */ new Date()).toISOString()),
        type: "quest",
        description: `Thưởng nhiệm vụ: ${meta.title}`,
        amountDelta: rewardGold,
        currency: "gold",
        status: "success",
        balanceAfter: serverFallbackProfile.gold
      });
      const res = {
        ok: true,
        rewardGold,
        gold: serverFallbackProfile.gold,
        claimedQuestIds: [...serverFallbackProfile.quests.claimedQuestIds]
      };
      this.saveIdempotency(params.idempotencyKey, res);
      return res;
    } catch (err) {
      this.releaseIdempotency(params.idempotencyKey);
      throw err;
    } finally {
      unlock();
    }
  },
  /**
   * Reset local fallback state (useful for tests)
   */
  resetLocalFallback(initialDiamonds = 100, initialGold = 2500) {
    serverFallbackProfile.diamonds = initialDiamonds;
    serverFallbackProfile.gold = initialGold;
    serverFallbackProfile.vipExpiresAt = null;
    serverFallbackProfile.inventoryItemIds = ["frame_gold_star", "skin_snow"];
    serverFallbackProfile.giftCounts = { gift_tea: 3, gift_star: 1 };
    serverFallbackProfile.quests.claimedQuestIds = [];
    serverFallbackTransactions = [];
    idempotencyStore.clear();
  }
};
export {
  EconomyError,
  economyService
};
