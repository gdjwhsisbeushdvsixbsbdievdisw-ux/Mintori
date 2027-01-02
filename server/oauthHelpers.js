import crypto from "node:crypto";
const STATE_TTL_MS = 10 * 60 * 1e3;
const MAX_PENDING_STATES = 1e3;
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1e3;
const MAX_SESSIONS = 5e3;
const globalStore = globalThis;
const pendingStates = globalStore.__mintoriOAuthStates ??= /* @__PURE__ */ new Map();
const oauthSessions = globalStore.__mintoriOAuthSessions ??= /* @__PURE__ */ new Map();
const STATE_COOKIE_NAME = "oauth_state_nonce";
const SESSION_COOKIE_NAME = "oauth_session";
function getAppUrl() {
  const raw = process.env["APP_URL"] || process.env["SHARED_APP_URL"] || (process.env["VERCEL_URL"] ? `https://${process.env["VERCEL_URL"]}` : "") || "http://localhost:3000";
  return raw.replace(/\/+$/, "");
}
function getExpectedOrigin() {
  try {
    return new URL(getAppUrl()).origin;
  } catch {
    return "http://localhost:3000";
  }
}
function isAllowedRequestOrigin(originHeader, req) {
  if (!originHeader) return false;
  if (originHeader === getExpectedOrigin()) return true;
  for (const candidate of [
    process.env["SHARED_APP_URL"],
    process.env["VERCEL_URL"] ? `https://${process.env["VERCEL_URL"]}` : void 0
  ]) {
    if (candidate) {
      try {
        if (originHeader === new URL(candidate).origin) return true;
      } catch {
      }
    }
  }
  if (req) {
    const host = req.get("host");
    if (host) {
      const proto = req.protocol === "https" ? "https" : "http";
      if (originHeader === `${proto}://${host}` || originHeader === `https://${host}`) {
        return true;
      }
    }
  }
  return false;
}
function getOAuthRedirectUri(provider) {
  return `${getAppUrl()}/auth/callback/${provider}`;
}
function parseCookies(req) {
  const header = req.headers.cookie;
  const result = {};
  if (!header) return result;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const rawVal = part.slice(idx + 1).trim();
    try {
      result[key] = decodeURIComponent(rawVal);
    } catch {
      result[key] = rawVal;
    }
  }
  return result;
}
function sha256Hex(value) {
  return crypto.createHash("sha256").update(value, "utf8").digest("hex");
}
function base64Url(buf) {
  return buf.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function createOAuthState(provider, usePkce = false) {
  const now = Date.now();
  for (const [key, entry] of pendingStates.entries()) {
    if (entry.expiresAt <= now) pendingStates.delete(key);
  }
  while (pendingStates.size >= MAX_PENDING_STATES) {
    const oldestKey = pendingStates.keys().next().value;
    if (!oldestKey) break;
    pendingStates.delete(oldestKey);
  }
  const state = crypto.randomBytes(32).toString("hex");
  const nonce = crypto.randomBytes(32).toString("hex");
  const codeVerifier = usePkce ? base64Url(crypto.randomBytes(32)) : void 0;
  const codeChallenge = codeVerifier ? base64Url(crypto.createHash("sha256").update(codeVerifier, "ascii").digest()) : void 0;
  pendingStates.set(state, {
    provider,
    nonceHash: sha256Hex(nonce),
    codeVerifier,
    expiresAt: now + STATE_TTL_MS
  });
  return { state, nonce, codeChallenge };
}
function consumeOAuthState(expectedProvider, incomingState, cookieNonce) {
  if (!incomingState || !cookieNonce) return { valid: false };
  const entry = pendingStates.get(incomingState);
  if (!entry) return { valid: false };
  pendingStates.delete(incomingState);
  if (entry.provider !== expectedProvider || entry.expiresAt <= Date.now()) {
    return { valid: false };
  }
  const expectedBuf = Buffer.from(entry.nonceHash, "utf8");
  const actualBuf = Buffer.from(sha256Hex(cookieNonce), "utf8");
  const matches = expectedBuf.length === actualBuf.length && crypto.timingSafeEqual(expectedBuf, actualBuf);
  return matches ? { valid: true, codeVerifier: entry.codeVerifier } : { valid: false };
}
function createOAuthSession(user) {
  const now = Date.now();
  for (const [key, entry] of oauthSessions.entries()) {
    if (entry.expiresAt <= now) oauthSessions.delete(key);
  }
  while (oauthSessions.size >= MAX_SESSIONS) {
    const oldestKey = oauthSessions.keys().next().value;
    if (!oldestKey) break;
    oauthSessions.delete(oldestKey);
  }
  const sessionId = crypto.randomBytes(32).toString("hex");
  oauthSessions.set(sessionId, {
    ...user,
    expiresAt: now + SESSION_TTL_MS
  });
  return sessionId;
}
function getOAuthSession(sessionId) {
  if (!sessionId) return null;
  const entry = oauthSessions.get(sessionId);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    oauthSessions.delete(sessionId);
    return null;
  }
  return entry;
}
function deleteOAuthSession(sessionId) {
  if (sessionId) oauthSessions.delete(sessionId);
}
function buildCookieHeader(name, value, options) {
  const parts = [`${name}=${encodeURIComponent(value)}`, `Path=${options.path}`, `Max-Age=${options.maxAge}`];
  if (options.httpOnly !== false) parts.push("HttpOnly");
  if (options.secure !== false) parts.push("Secure");
  parts.push(`SameSite=${options.sameSite ?? "None"}`);
  return parts.join("; ");
}
function renderOAuthCallbackHtml(success, errorMessage) {
  const payload = success ? { type: "OAUTH_AUTH_SUCCESS" } : { type: "OAUTH_AUTH_ERROR", error: errorMessage || "Đăng nhập mạng xã hội thất bại." };
  const safeJson = JSON.stringify(payload).replace(/</g, "\\u003c");
  const statusText = success ? "Đăng nhập thành công! Cửa sổ này sẽ tự động đóng." : errorMessage ? String(errorMessage).replace(
    /[&<>"']/g,
    (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch] || ch
  ) : "Đăng nhập không thành công. Bạn có thể đóng cửa sổ này và thử lại.";
  return `<!doctype html>
<html lang="vi">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Xác thực Mintori</title>
    <style>
      body { font-family: system-ui, sans-serif; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; background: #f0f9ff; color: #0f293d; text-align: center; padding: 24px; }
      .card { background: #fff; padding: 24px 28px; border-radius: 16px; border: 1px solid #d5e8f2; max-width: 360px; box-shadow: 0 10px 28px rgba(2,65,108,0.1); }
    </style>
  </head>
  <body>
    <div class="card"><p>${statusText}</p></div>
    <script>
      (function () {
        var msg = ${safeJson};
        if (window.opener) {
          window.opener.postMessage(msg, window.location.origin);
          window.close();
        } else {
          window.location.href = '/';
        }
      })();
    <\/script>
  </body>
</html>`;
}
export {
  SESSION_COOKIE_NAME,
  STATE_COOKIE_NAME,
  buildCookieHeader,
  consumeOAuthState,
  createOAuthSession,
  createOAuthState,
  deleteOAuthSession,
  getAppUrl,
  getExpectedOrigin,
  getOAuthRedirectUri,
  getOAuthSession,
  isAllowedRequestOrigin,
  parseCookies,
  renderOAuthCallbackHtml
};
