import { Router } from "express";
import {
  SESSION_COOKIE_NAME,
  STATE_COOKIE_NAME,
  buildCookieHeader,
  consumeOAuthState,
  createOAuthSession,
  createOAuthState,
  deleteOAuthSession,
  getOAuthRedirectUri,
  getOAuthSession,
  isAllowedRequestOrigin,
  parseCookies,
  renderOAuthCallbackHtml
} from "../oauthHelpers.js";
import { getSupabaseEnv } from "../supabase.ts";
const oauthApiRouter = Router();
const oauthCallbackRouter = Router();
function getGoogleCreds() {
  const clientId = (process.env["GOOGLE_CLIENT_ID"] || "").trim();
  const clientSecret = (process.env["GOOGLE_CLIENT_SECRET"] || "").trim();
  const configured = Boolean(clientId && clientSecret);
  const validFormat = !configured || clientId.endsWith(".apps.googleusercontent.com");
  return { clientId, clientSecret, configured, validFormat };
}
function getFacebookCreds() {
  const clientId = (process.env["FACEBOOK_CLIENT_ID"] || "").trim();
  const clientSecret = (process.env["FACEBOOK_CLIENT_SECRET"] || "").trim();
  const configured = Boolean(clientId && clientSecret);
  const validFormat = !configured || /^\d+$/.test(clientId);
  return { clientId, clientSecret, configured, validFormat };
}
function setStateCookie(res, provider, nonce) {
  res.append(
    "Set-Cookie",
    buildCookieHeader(STATE_COOKIE_NAME, nonce, {
      path: `/auth/callback/${provider}`,
      maxAge: 600,
      httpOnly: true,
      secure: true,
      sameSite: "None"
    })
  );
}
function clearStateCookie(res, provider) {
  res.append(
    "Set-Cookie",
    buildCookieHeader(STATE_COOKIE_NAME, "", {
      path: `/auth/callback/${provider}`,
      maxAge: 0,
      httpOnly: true,
      secure: true,
      sameSite: "None"
    })
  );
}
function setSessionCookie(res, sessionId) {
  res.append(
    "Set-Cookie",
    buildCookieHeader(SESSION_COOKIE_NAME, sessionId, {
      path: "/",
      maxAge: 7 * 24 * 60 * 60,
      httpOnly: true,
      secure: true,
      sameSite: "None"
    })
  );
}
function clearSessionCookie(res) {
  res.append(
    "Set-Cookie",
    buildCookieHeader(SESSION_COOKIE_NAME, "", {
      path: "/",
      maxAge: 0,
      httpOnly: true,
      secure: true,
      sameSite: "None"
    })
  );
}
oauthApiRouter.get("/providers", (_req, res) => {
  const google = getGoogleCreds();
  const facebook = getFacebookCreds();
  res.json({
    supabaseConfigured: getSupabaseEnv().configured,
    googleConfigured: google.configured && google.validFormat,
    facebookConfigured: facebook.configured && facebook.validFormat,
    redirectUris: {
      google: getOAuthRedirectUri("google"),
      facebook: getOAuthRedirectUri("facebook")
    }
  });
});
oauthApiRouter.get("/session", (req, res) => {
  const cookies = parseCookies(req);
  const session = getOAuthSession(cookies[SESSION_COOKIE_NAME]);
  if (!session) {
    res.json({ authenticated: false, user: null });
    return;
  }
  res.json({
    authenticated: true,
    user: {
      id: session.userId,
      name: session.name,
      email: session.email,
      avatarUrl: session.avatarUrl,
      provider: session.provider
    }
  });
});
oauthApiRouter.post("/logout", (req, res) => {
  const cookies = parseCookies(req);
  const sessionId = cookies[SESSION_COOKIE_NAME];
  if (sessionId) {
    const originHeader = typeof req.headers.origin === "string" ? req.headers.origin : void 0;
    if (!isAllowedRequestOrigin(originHeader, req)) {
      res.status(403).json({ error: "Yêu cầu đăng xuất không hợp lệ (Origin mismatch)." });
      return;
    }
    deleteOAuthSession(sessionId);
    clearSessionCookie(res);
  }
  res.json({ ok: true });
});
oauthApiRouter.get("/oauth/google/url", (_req, res) => {
  const creds = getGoogleCreds();
  if (!creds.configured) {
    res.status(400).json({
      error: "Chưa cấu hình GOOGLE_CLIENT_ID và GOOGLE_CLIENT_SECRET trên máy chủ.",
      code: "GOOGLE_NOT_CONFIGURED"
    });
    return;
  }
  if (!creds.validFormat) {
    res.status(400).json({
      error: "GOOGLE_CLIENT_ID chưa đúng định dạng. Vui lòng dùng OAuth 2.0 Client ID từ Google Cloud Console (kết thúc bằng .apps.googleusercontent.com).",
      code: "GOOGLE_INVALID_CLIENT_ID"
    });
    return;
  }
  const redirectUri = getOAuthRedirectUri("google");
  const { state, nonce, codeChallenge } = createOAuthState("google", true);
  setStateCookie(res, "google", nonce);
  const params = new URLSearchParams({
    client_id: creds.clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid email profile",
    state,
    prompt: "select_account",
    access_type: "online"
  });
  if (codeChallenge) {
    params.set("code_challenge", codeChallenge);
    params.set("code_challenge_method", "S256");
  }
  res.json({ url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}` });
});
oauthApiRouter.get("/oauth/facebook/url", (_req, res) => {
  const creds = getFacebookCreds();
  if (!creds.configured) {
    res.status(400).json({
      error: "Chưa cấu hình FACEBOOK_CLIENT_ID và FACEBOOK_CLIENT_SECRET trên máy chủ.",
      code: "FACEBOOK_NOT_CONFIGURED"
    });
    return;
  }
  if (!creds.validFormat) {
    res.status(400).json({
      error: "FACEBOOK_CLIENT_ID chưa đúng định dạng. Vui lòng dùng App ID dạng số từ Meta for Developers.",
      code: "FACEBOOK_INVALID_CLIENT_ID"
    });
    return;
  }
  const redirectUri = getOAuthRedirectUri("facebook");
  const { state, nonce } = createOAuthState("facebook", false);
  setStateCookie(res, "facebook", nonce);
  const params = new URLSearchParams({
    client_id: creds.clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "email,public_profile",
    state
  });
  res.json({ url: `https://www.facebook.com/v20.0/dialog/oauth?${params.toString()}` });
});
async function handleGoogleCallback(req, res) {
  const cookies = parseCookies(req);
  const incomingState = typeof req.query.state === "string" ? req.query.state : void 0;
  const code = typeof req.query.code === "string" ? req.query.code : void 0;
  const oauthError = typeof req.query.error === "string" ? req.query.error : void 0;
  const nonceCookie = cookies[STATE_COOKIE_NAME];
  clearStateCookie(res, "google");
  if (oauthError) {
    res.status(400).type("html").send(renderOAuthCallbackHtml(false, "Bạn đã hủy đăng nhập Google."));
    return;
  }
  const stateCheck = consumeOAuthState("google", incomingState, nonceCookie);
  if (!stateCheck.valid || !code) {
    res.status(400).type("html").send(renderOAuthCallbackHtml(false, "Phiên xác thực Google không hợp lệ hoặc đã hết hạn."));
    return;
  }
  const creds = getGoogleCreds();
  if (!creds.configured) {
    res.status(400).type("html").send(renderOAuthCallbackHtml(false, "Thiếu cấu hình Google OAuth trên máy chủ."));
    return;
  }
  try {
    const body = new URLSearchParams({
      client_id: creds.clientId,
      client_secret: creds.clientSecret,
      code,
      grant_type: "authorization_code",
      redirect_uri: getOAuthRedirectUri("google")
    });
    if (stateCheck.codeVerifier) {
      body.set("code_verifier", stateCheck.codeVerifier);
    }
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString()
    });
    const tokenJson = await tokenRes.json().catch(() => null);
    if (!tokenRes.ok || !tokenJson?.access_token) {
      res.status(400).type("html").send(renderOAuthCallbackHtml(false, "Không thể xác thực mã đăng nhập Google."));
      return;
    }
    const profileRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: `Bearer ${tokenJson.access_token}` }
    });
    const profileJson = await profileRes.json().catch(() => null);
    if (!profileRes.ok || !profileJson?.sub) {
      res.status(400).type("html").send(renderOAuthCallbackHtml(false, "Không thể lấy thông tin tài khoản Google."));
      return;
    }
    const sessionId = createOAuthSession({
      userId: `google_${profileJson.sub}`,
      provider: "google",
      name: profileJson.name || profileJson.email?.split("@")[0] || "Thành viên Google",
      email: profileJson.email || "",
      avatarUrl: profileJson.picture || null
    });
    setSessionCookie(res, sessionId);
    res.status(200).type("html").send(renderOAuthCallbackHtml(true));
  } catch (err) {
    console.error("Google OAuth callback error:", err);
    res.status(500).type("html").send(renderOAuthCallbackHtml(false, "Lỗi kết nối khi đăng nhập Google."));
  }
}
async function handleFacebookCallback(req, res) {
  const cookies = parseCookies(req);
  const incomingState = typeof req.query.state === "string" ? req.query.state : void 0;
  const code = typeof req.query.code === "string" ? req.query.code : void 0;
  const oauthError = typeof req.query.error === "string" ? req.query.error : void 0;
  const nonceCookie = cookies[STATE_COOKIE_NAME];
  clearStateCookie(res, "facebook");
  if (oauthError) {
    res.status(400).type("html").send(renderOAuthCallbackHtml(false, "Bạn đã hủy đăng nhập Facebook."));
    return;
  }
  const stateCheck = consumeOAuthState("facebook", incomingState, nonceCookie);
  if (!stateCheck.valid || !code) {
    res.status(400).type("html").send(renderOAuthCallbackHtml(false, "Phiên xác thực Facebook không hợp lệ hoặc đã hết hạn."));
    return;
  }
  const creds = getFacebookCreds();
  if (!creds.configured) {
    res.status(400).type("html").send(renderOAuthCallbackHtml(false, "Thiếu cấu hình Facebook OAuth trên máy chủ."));
    return;
  }
  try {
    const tokenParams = new URLSearchParams({
      client_id: creds.clientId,
      client_secret: creds.clientSecret,
      redirect_uri: getOAuthRedirectUri("facebook"),
      code
    });
    const tokenRes = await fetch(
      `https://graph.facebook.com/v20.0/oauth/access_token?${tokenParams.toString()}`
    );
    const tokenJson = await tokenRes.json().catch(() => null);
    if (!tokenRes.ok || !tokenJson?.access_token) {
      res.status(400).type("html").send(renderOAuthCallbackHtml(false, "Không thể xác thực mã đăng nhập Facebook."));
      return;
    }
    const meParams = new URLSearchParams({
      fields: "id,name,email,picture.type(large)",
      access_token: tokenJson.access_token
    });
    const profileRes = await fetch(`https://graph.facebook.com/v20.0/me?${meParams.toString()}`);
    const profileJson = await profileRes.json().catch(() => null);
    if (!profileRes.ok || !profileJson?.id) {
      res.status(400).type("html").send(renderOAuthCallbackHtml(false, "Không thể lấy thông tin tài khoản Facebook."));
      return;
    }
    const sessionId = createOAuthSession({
      userId: `facebook_${profileJson.id}`,
      provider: "facebook",
      name: profileJson.name || "Thành viên Facebook",
      email: profileJson.email || "",
      avatarUrl: profileJson.picture?.data?.url || null
    });
    setSessionCookie(res, sessionId);
    res.status(200).type("html").send(renderOAuthCallbackHtml(true));
  } catch (err) {
    console.error("Facebook OAuth callback error:", err);
    res.status(500).type("html").send(renderOAuthCallbackHtml(false, "Lỗi kết nối khi đăng nhập Facebook."));
  }
}
oauthCallbackRouter.get("/google", handleGoogleCallback);
oauthCallbackRouter.get("/google/", handleGoogleCallback);
oauthCallbackRouter.get("/facebook", handleFacebookCallback);
oauthCallbackRouter.get("/facebook/", handleFacebookCallback);
export {
  oauthApiRouter,
  oauthCallbackRouter
};
