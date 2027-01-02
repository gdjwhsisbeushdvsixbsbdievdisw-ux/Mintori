import { registerSW } from "virtual:pwa-register";

let deferredPrompt = null;
let isInstalled = false;
let isIOS = false;
let isOnline = typeof navigator !== "undefined" ? navigator.onLine : true;
let initialized = false;
const listeners = new Set();

function notify() {
  const snapshot = getPwaState();
  for (const listener of listeners) {
    listener(snapshot);
  }
}

export function getPwaState() {
  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isIOS,
    isOnline
  };
}

export function subscribePwa(listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export async function promptPwaInstall() {
  if (!deferredPrompt) return false;
  await deferredPrompt.prompt();
  const { outcome } = await deferredPrompt.userChoice;
  if (outcome === "accepted") {
    isInstalled = true;
    deferredPrompt = null;
    notify();
    return true;
  }
  return false;
}

function updateOfflineBanner() {
  if (typeof document === "undefined") return;
  const existing = document.getElementById("pwa-offline-banner");
  if (isOnline) {
    if (existing) existing.remove();
    return;
  }
  if (existing) return;
  const banner = document.createElement("div");
  banner.id = "pwa-offline-banner";
  banner.setAttribute("role", "status");
  banner.className = "pwa-offline-banner";
  banner.innerHTML = `<span class="pwa-offline-dot" aria-hidden="true"></span><span>Đang ngoại tuyến — dùng dữ liệu đã lưu</span>`;
  document.body.appendChild(banner);
}

export function initPwa() {
  if (initialized || typeof window === "undefined") return;
  initialized = true;

  const standaloneMedia = window.matchMedia?.("(display-mode: standalone)").matches;
  const iosStandalone = window.navigator.standalone === true;
  isInstalled = Boolean(standaloneMedia || iosStandalone);
  isIOS = /iphone|ipad|ipod/.test(window.navigator.userAgent.toLowerCase());
  isOnline = window.navigator.onLine;

  try {
    registerSW({ immediate: true });
  } catch {
    // Ignore registration errors in restricted preview contexts
  }

  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e;
    notify();
  });

  window.addEventListener("appinstalled", () => {
    isInstalled = true;
    deferredPrompt = null;
    notify();
  });

  window.addEventListener("online", () => {
    isOnline = true;
    updateOfflineBanner();
    notify();
  });

  window.addEventListener("offline", () => {
    isOnline = false;
    updateOfflineBanner();
    notify();
  });

  updateOfflineBanner();
  notify();
}
