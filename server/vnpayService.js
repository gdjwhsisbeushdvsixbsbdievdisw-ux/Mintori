import crypto from "crypto";
const DEFAULT_VNPAY_CONFIG = {
  tmnCode: process.env.VNP_TMN_CODE || "",
  hashSecret: process.env.VNP_HASH_SECRET || "",
  url: process.env.VNP_URL || "https://sandbox.vnpayment.vn/paymentv2/vpcpay.html",
  returnUrl: process.env.VNP_RETURN_URL || ""
};
function sortVNPayObject(obj) {
  const sorted = {};
  const keys = [];
  for (const key in obj) {
    if (Object.prototype.hasOwnProperty.call(obj, key)) {
      const val = obj[key];
      if (val !== void 0 && val !== null && val !== "") {
        keys.push(encodeURIComponent(key));
      }
    }
  }
  keys.sort();
  for (const k of keys) {
    const rawVal = String(obj[decodeURIComponent(k)]);
    sorted[k] = encodeURIComponent(rawVal).replace(/%20/g, "+");
  }
  return sorted;
}
function buildVNPayQueryString(sortedObj) {
  return Object.keys(sortedObj).map((k) => `${k}=${sortedObj[k]}`).join("&");
}
function createVNPayHmacSha512(signData, secretKey) {
  const hmac = crypto.createHmac("sha512", secretKey);
  return hmac.update(Buffer.from(signData, "utf-8")).digest("hex");
}
function formatVNPayDate(d = /* @__PURE__ */ new Date()) {
  const utc = d.getTime() + d.getTimezoneOffset() * 6e4;
  const vnTime = new Date(utc + 7 * 36e5);
  const y = vnTime.getFullYear();
  const m = String(vnTime.getMonth() + 1).padStart(2, "0");
  const day = String(vnTime.getDate()).padStart(2, "0");
  const h = String(vnTime.getHours()).padStart(2, "0");
  const min = String(vnTime.getMinutes()).padStart(2, "0");
  const s = String(vnTime.getSeconds()).padStart(2, "0");
  return `${y}${m}${day}${h}${min}${s}`;
}
function createVNPayPaymentUrl(params) {
  const cfg = { ...DEFAULT_VNPAY_CONFIG, ...params.config };
  if (!cfg.tmnCode || !cfg.hashSecret) {
    throw new Error("VNPay chưa được cấu hình (VNP_TMN_CODE, VNP_HASH_SECRET).");
  }
  const createDate = formatVNPayDate();
  const returnUrl = params.returnUrl || cfg.returnUrl || "http://localhost:3000/api/payment/vnpay/return";
  const vnpParams = {
    vnp_Version: "2.1.0",
    vnp_Command: "pay",
    vnp_TmnCode: cfg.tmnCode,
    vnp_Locale: "vn",
    vnp_CurrCode: "VND",
    vnp_TxnRef: params.orderId,
    vnp_OrderInfo: params.orderInfo.slice(0, 255),
    vnp_OrderType: "other",
    vnp_Amount: Math.round(params.amountVnd * 100),
    // VNPay requirement: amount * 100
    vnp_ReturnUrl: returnUrl,
    vnp_IpAddr: params.ipAddr || "127.0.0.1",
    vnp_CreateDate: createDate
  };
  const sorted = sortVNPayObject(vnpParams);
  const signData = buildVNPayQueryString(sorted);
  const secureHash = createVNPayHmacSha512(signData, cfg.hashSecret);
  const fullUrl = `${cfg.url}?${signData}&vnp_SecureHash=${secureHash}`;
  return {
    paymentUrl: fullUrl,
    txnRef: params.orderId,
    signData,
    secureHash
  };
}
function verifyVNPayReturn(query, configSecret = DEFAULT_VNPAY_CONFIG.hashSecret) {
  const secureHash = Array.isArray(query.vnp_SecureHash) ? query.vnp_SecureHash[0] : query.vnp_SecureHash;
  if (!secureHash || !configSecret) {
    return {
      isValid: false,
      isSuccess: false,
      rspCode: "97",
      orderId: String(query.vnp_TxnRef || ""),
      amountVnd: 0,
      message: "Thiếu chữ ký xác thực vnp_SecureHash."
    };
  }
  const verifyParams = {};
  for (const k in query) {
    if (k !== "vnp_SecureHash" && k !== "vnp_SecureHashType" && query[k] !== void 0) {
      const val = query[k];
      verifyParams[k] = Array.isArray(val) ? val[0] : String(val);
    }
  }
  const sorted = sortVNPayObject(verifyParams);
  const signData = buildVNPayQueryString(sorted);
  const calculatedHash = createVNPayHmacSha512(signData, configSecret);
  const isValid = calculatedHash.toLowerCase() === secureHash.toLowerCase();
  const rspCode = String(query.vnp_ResponseCode || "99");
  const isSuccess = isValid && rspCode === "00";
  const amountRaw = Number(query.vnp_Amount) || 0;
  const amountVnd = Math.round(amountRaw / 100);
  let message = "Giao dịch thành công.";
  if (!isValid) {
    message = "Sai chữ ký bảo mật (Invalid Checksum).";
  } else if (rspCode !== "00") {
    message = `Giao dịch không thành công (Mã phản hồi: ${rspCode}).`;
  }
  return {
    isValid,
    isSuccess,
    rspCode,
    orderId: String(query.vnp_TxnRef || ""),
    amountVnd,
    bankCode: typeof query.vnp_BankCode === "string" ? query.vnp_BankCode : void 0,
    payDate: typeof query.vnp_PayDate === "string" ? query.vnp_PayDate : void 0,
    vnpTransactionNo: typeof query.vnp_TransactionNo === "string" ? query.vnp_TransactionNo : void 0,
    message
  };
}
export {
  DEFAULT_VNPAY_CONFIG,
  buildVNPayQueryString,
  createVNPayHmacSha512,
  createVNPayPaymentUrl,
  formatVNPayDate,
  sortVNPayObject,
  verifyVNPayReturn
};
