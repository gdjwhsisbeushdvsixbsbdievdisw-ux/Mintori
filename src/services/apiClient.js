let inMemoryAccessToken = null;

export function setApiAccessToken(token) {
  inMemoryAccessToken = token;
}

export function getApiAccessToken() {
  return inMemoryAccessToken;
}

export async function apiRequest(path, options = {}) {
  try {
    const headers = new Headers(options.headers || {});
    if (!headers.has("Content-Type") && options.body) {
      headers.set("Content-Type", "application/json");
    }
    if (inMemoryAccessToken && !headers.has("Authorization")) {
      headers.set("Authorization", `Bearer ${inMemoryAccessToken}`);
    }

    const res = await fetch(path, {
      ...options,
      credentials: options.credentials ?? "include",
      headers
    });

    const contentType = res.headers.get("content-type") || "";
    const payload = contentType.includes("application/json")
      ? await res.json()
      : null;

    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        error:
          (payload && typeof payload.error === "string" && payload.error) ||
          `Yêu cầu thất bại (${res.status}).`,
        code:
          payload && typeof payload.code === "string" ? payload.code : undefined
      };
    }

    return {
      ok: true,
      status: res.status,
      data: payload
    };
  } catch {
    return {
      ok: false,
      status: 0,
      error: "Không thể kết nối tới máy chủ Mintori.",
      code: "NETWORK_ERROR"
    };
  }
}
