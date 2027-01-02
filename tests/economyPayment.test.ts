import assert from 'assert';
import { economyService, EconomyError } from '../server/economyService.js';
import {
  createVNPayPaymentUrl,
  createVNPayHmacSha512,
  sortVNPayObject,
  buildVNPayQueryString,
  DEFAULT_VNPAY_CONFIG,
} from '../server/vnpayService.js';
import { APP_CONFIG } from '../src/config/appConfig.ts';

async function runTests() {
  console.log('--- BẮT ĐẦU KIỂM THỬ: TOKEN & THANH TOÁN THỬ (GIAI ĐOẠN 9) ---\n');
  let passed = 0;
  let failed = 0;

  function report(name: string, ok: boolean, detail = '') {
    if (ok) {
      console.log(`✅ [PASS] ${name}`);
      passed++;
    } else {
      console.error(`❌ [FAIL] ${name} ${detail}`);
      failed++;
    }
  }

  // =========================================================================
  // TEST BỘ 1: SAI CHỮ KÝ (INVALID SIGNATURE & TAMPERED PAYLOAD)
  // =========================================================================
  console.log('\n--- Test Bộ 1: Kiểm tra sai chữ ký và gian lận tham số ---');
  economyService.resetLocalFallback(100, 2500);

  // 1.1 Tạo URL VNPay hợp lệ cho gói Khởi Đầu (20k VND -> 20 diamonds)
  const topUpOrder = await economyService.createVNPayTopUpUrl({
    userId: 'usr_guest_demo',
    packageId: 'pack_20',
    clientIp: '127.0.0.1',
  });

  const parsedUrl = new URL(topUpOrder.paymentUrl);
  const validQueryParams: Record<string, string> = {};
  parsedUrl.searchParams.forEach((val, key) => {
    validQueryParams[key] = val;
  });
  // Simulate VNPay appending success response codes
  validQueryParams.vnp_ResponseCode = '00';
  validQueryParams.vnp_TransactionStatus = '00';
  validQueryParams.vnp_PayDate = '20261230190000';
  validQueryParams.vnp_TransactionNo = '14598211';

  // Recalculate valid hash with the new response params
  delete validQueryParams.vnp_SecureHash;
  const sortedValid = sortVNPayObject(validQueryParams);
  const signDataValid = buildVNPayQueryString(sortedValid);
  const validHash = createVNPayHmacSha512(signDataValid, DEFAULT_VNPAY_CONFIG.hashSecret);
  validQueryParams.vnp_SecureHash = validHash;

  // 1.2 Test với chữ ký giả mạo (Fake SecureHash)
  try {
    const tamperedQuery = {
      ...validQueryParams,
      vnp_SecureHash: 'abcdef0123456789deadbeefcafe999999999999999999999999999999999999',
    };
    await economyService.processVNPayCallback(tamperedQuery);
    report('Từ chối giao dịch có chữ ký giả mạo (Fake Hash)', false, 'Lẽ ra phải throw INVALID_SIGNATURE');
  } catch (err) {
    const isExpected = err instanceof EconomyError && err.code === 'INVALID_SIGNATURE';
    report('Từ chối giao dịch có chữ ký giả mạo (Fake Hash)', isExpected);
  }

  // 1.3 Test kẻ gian sửa số tiền (Tampered Amount) từ 20,000 VND sang 200 VND mà giữ nguyên chữ ký
  try {
    const tamperedAmountQuery = {
      ...validQueryParams,
      vnp_Amount: '20000', // Đã bị sửa lén
    };
    await economyService.processVNPayCallback(tamperedAmountQuery);
    report('Từ chối giao dịch khi số tiền bị can thiệp trái phép', false, 'Lẽ ra phải kiểm tra sai chữ ký do chuỗi băm thay đổi');
  } catch (err) {
    const isExpected = err instanceof EconomyError && err.code === 'INVALID_SIGNATURE';
    report('Từ chối giao dịch khi số tiền bị can thiệp trái phép', isExpected);
  }

  // =========================================================================
  // TEST BỘ 2: THANH TOÁN TRÙNG & CHỐNG DOUBLE SPENDING (IDEMPOTENCY)
  // =========================================================================
  console.log('\n--- Test Bộ 2: Kiểm tra thanh toán trùng & chống chi tiêu lặp ---');
  economyService.resetLocalFallback(100, 2500);

  // 2.1 Tạo đơn mới cho gói Nhỏ Xinh (50 + 5 bonus = 55 diamonds, giá 50k VND)
  const order50 = await economyService.createVNPayTopUpUrl({
    userId: 'usr_guest_demo',
    packageId: 'pack_50',
    clientIp: '127.0.0.1',
  });

  const query50: Record<string, string> = {
    vnp_Amount: String(50000 * 100),
    vnp_Command: 'pay',
    vnp_CreateDate: '20261230190000',
    vnp_CurrCode: 'VND',
    vnp_IpAddr: '127.0.0.1',
    vnp_Locale: 'vn',
    vnp_OrderInfo: 'Nap Kim Cuong',
    vnp_OrderType: 'other',
    vnp_PayDate: '20261230190100',
    vnp_ResponseCode: '00',
    vnp_TmnCode: DEFAULT_VNPAY_CONFIG.tmnCode,
    vnp_TransactionNo: '99887766',
    vnp_TransactionStatus: '00',
    vnp_TxnRef: order50.txCode,
    vnp_Version: '2.1.0',
  };

  const sign50 = buildVNPayQueryString(sortVNPayObject(query50));
  query50.vnp_SecureHash = createVNPayHmacSha512(sign50, DEFAULT_VNPAY_CONFIG.hashSecret);

  // Lần 1: Thanh toán thành công, cộng 55 diamonds (100 -> 155)
  const firstCallback = await economyService.processVNPayCallback(query50);
  report('Thanh toán VNPay lần đầu thành công và cộng đúng 55 Kim Cương', firstCallback.success && firstCallback.balanceAfter === 155);

  // Lần 2 (Replay attack / Webhook IPN gửi trùng cùng mã đơn):
  // Máy chủ phải phát hiện giao dịch đã được ghi nhận trước đó, KHÔNG cộng thêm Kim Cương lần 2!
  const secondCallback = await economyService.processVNPayCallback(query50);
  report(
    'Chống thanh toán trùng (Replay): Không cộng thêm Kim Cương khi nhận callback lần 2',
    secondCallback.diamondsCredited === 0 && secondCallback.balanceAfter === 155
  );

  // 2.2 Chống nhận thưởng nhiệm vụ 2 lần (No double claim)
  const claim1 = await economyService.claimQuestReward({
    userId: 'usr_guest_demo',
    questId: 'q_daily_checkin',
  });
  report('Nhận thưởng nhiệm vụ lần 1 thành công (+100 Vàng)', claim1.ok && claim1.rewardGold === 100);

  try {
    // Bấm nhận thưởng nhiệm vụ cùng ID lần 2
    await economyService.claimQuestReward({
      userId: 'usr_guest_demo',
      questId: 'q_daily_checkin',
    });
    report('Chống nhận thưởng nhiệm vụ 2 lần', false, 'Lẽ ra phải từ chối QUEST_ALREADY_CLAIMED');
  } catch (err) {
    const isExpected = err instanceof EconomyError && err.code === 'QUEST_ALREADY_CLAIMED';
    report('Chống nhận thưởng nhiệm vụ 2 lần: Từ chối nhận lại nhiệm vụ đã hoàn thành', isExpected);
  }

  // 2.3 Chống yêu cầu trùng bằng Idempotency Key
  const idempKey = 'idemp_req_unique_999';
  const exch1 = await economyService.exchangeDiamondsToGold({
    userId: 'usr_guest_demo',
    diamondsAmount: 10,
    idempotencyKey: idempKey,
  });
  const balanceAfterExch1 = exch1.diamonds;

  // Gửi lại cùng idempotencyKey (mô phỏng click đúp hoặc mạng retry)
  const exch2 = await economyService.exchangeDiamondsToGold({
    userId: 'usr_guest_demo',
    diamondsAmount: 10,
    idempotencyKey: idempKey,
  });
  report(
    'Chống yêu cầu trùng bằng Idempotency Key: Trả về kết quả trước đó mà không trừ tiền lần 2',
    exch2.diamonds === balanceAfterExch1
  );

  // =========================================================================
  // TEST BỘ 3: KHÔNG ĐỦ SỐ DƯ (INSUFFICIENT BALANCE)
  // =========================================================================
  console.log('\n--- Test Bộ 3: Kiểm tra xử lý khi không đủ số dư ---');
  // Reset số dư về cực thấp: 5 Kim Cương, 100 Vàng
  economyService.resetLocalFallback(5, 100);

  // 3.1 Đổi Kim Cương sang Vàng khi không đủ Kim Cương (cần 50, chỉ có 5)
  try {
    await economyService.exchangeDiamondsToGold({
      userId: 'usr_guest_demo',
      diamondsAmount: 50,
    });
    report('Từ chối đổi token khi Kim Cương không đủ', false, 'Lẽ ra phải báo INSUFFICIENT_BALANCE');
  } catch (err) {
    const isExpected = err instanceof EconomyError && err.code === 'INSUFFICIENT_BALANCE';
    report('Từ chối đổi token khi Kim Cương không đủ (Cần 50, có 5)', isExpected);
  }

  // 3.2 Mua vật phẩm cửa hàng khi không đủ Vàng (Ánh Sao Lấp Lánh giá 600 Vàng, hiện chỉ có 100 Vàng)
  try {
    await economyService.buyShopItem({
      userId: 'usr_guest_demo',
      itemId: 'effect_sparkle', // Giá 600 Vàng, hiện chỉ có 100 Vàng
    });
    report('Từ chối mua vật phẩm khi không đủ Vàng', false, 'Lẽ ra phải báo INSUFFICIENT_BALANCE');
  } catch (err) {
    const isExpected = err instanceof EconomyError && err.code === 'INSUFFICIENT_BALANCE';
    report('Từ chối mua vật phẩm khi không đủ Vàng (Cần 600, có 100)', isExpected);
  }

  // 3.3 Mua vật phẩm trả bằng Kim Cương khi không đủ Kim Cương (Mino Ánh Nắng Vàng giá 40 Kim Cương, hiện có 5 Kim Cương)
  try {
    await economyService.buyShopItem({
      userId: 'usr_guest_demo',
      itemId: 'skin_golden', // Giá 40 Kim Cương, hiện có 5 Kim Cương
    });
    report('Từ chối mua vật phẩm khi không đủ Kim Cương', false, 'Lẽ ra phải báo INSUFFICIENT_BALANCE');
  } catch (err) {
    const isExpected = err instanceof EconomyError && err.code === 'INSUFFICIENT_BALANCE';
    report('Từ chối mua vật phẩm khi không đủ Kim Cương (Cần 40, có 5)', isExpected);
  }

  // 3.4 Đăng ký VIP khi không đủ Kim Cương (Gói tháng giá 80 Kim Cương)
  try {
    await economyService.purchaseVip({
      userId: 'usr_guest_demo',
      planId: 'monthly', // Cần 80 Kim Cương, có 5 Kim Cương
    });
    report('Từ chối kích hoạt VIP khi không đủ Kim Cương', false, 'Lẽ ra phải báo INSUFFICIENT_BALANCE');
  } catch (err) {
    const isExpected = err instanceof EconomyError && err.code === 'INSUFFICIENT_BALANCE';
    report('Từ chối kích hoạt VIP khi không đủ Kim Cương (Cần 80, có 5)', isExpected);
  }

  console.log('\n======================================================');
  console.log(`TỔNG KẾT KIỂM THỬ: ${passed} ĐẠT, ${failed} THẤT BẠI`);
  console.log('======================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch((err) => {
  console.error('Lỗi khi chạy bộ kiểm thử:', err);
  process.exit(1);
});
