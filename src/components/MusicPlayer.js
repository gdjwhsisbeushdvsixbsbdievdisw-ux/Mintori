import { escapeAttr, escapeHtml } from "../app/dom";
import { iconSvg } from "../app/icons";
import { playSynthTrack, setSynthVolume, stopSynthTrack, SYNTH_TRACKS } from "../services/musicEngine";
import { safeReadStorage, safeWriteStorage } from "../services/storageService";

const MUSIC_PREFS_KEY = "mintori_music_prefs_v2";

const FEATURED_TIKTOK_TRACKS = [
  {
    id: "7705773915452280065",
    title: "Tinh Vệ",
    url: "https://www.tiktok.com/@midnightmusicvn/video/7705773915452280065"
  }
];

function extractTikTokId(input) {
  const s = String(input || "").trim();
  if (/^\d{15,22}$/.test(s)) return { id: s, isShortLink: false };
  try {
    const url = new URL(s);
    const host = url.hostname.replace(/^www\./, "").toLowerCase();
    if (host === "vt.tiktok.com" || host === "vm.tiktok.com") {
      return { id: null, isShortLink: true };
    }
    if (host === "tiktok.com" || host === "m.tiktok.com") {
      const m = url.pathname.match(/\/(?:video|v|embed\/v2|player\/v1)\/(\d{15,22})/);
      if (m?.[1]) return { id: m[1], isShortLink: false };
    }
  } catch {
    return { id: null, isShortLink: false };
  }
  return { id: null, isShortLink: false };
}

function isDirectAudioUrl(input) {
  try {
    const u = new URL(String(input || "").trim());
    if (u.protocol !== "https:" && u.protocol !== "http:") return false;
    return /\.(mp3|m4a|ogg|wav|aac|flac)(\?|#|$)/i.test(u.pathname + u.search);
  } catch {
    return false;
  }
}

function loadMusicPrefs() {
  const fallback = { volume: 0.75, customInput: "", savedTracks: [] };
  const res = safeReadStorage(MUSIC_PREFS_KEY, fallback);
  const data = res?.data && typeof res.data === "object" ? res.data : fallback;
  const vol = Number(data.volume);
  const safeVol = Number.isFinite(vol) && vol > 0 && vol <= 1 ? vol : 0.75;
  const customInput = typeof data.customInput === "string" && data.customInput !== "[object Object]" ? data.customInput : "";
  const savedTracks = Array.isArray(data.savedTracks)
    ? data.savedTracks
        .filter((item) => item && /^\d{15,22}$/.test(String(item.id || "")))
        .slice(0, 6)
        .map((item) => ({
          id: String(item.id),
          title: String(item.title || `Nhạc TikTok (${String(item.id).slice(-6)})`),
          url: String(item.url || `https://www.tiktok.com/video/${item.id}`)
        }))
    : [];
  return { volume: safeVol, customInput, savedTracks };
}

function saveMusicPrefs(prefs) {
  safeWriteStorage(MUSIC_PREFS_KEY, {
    volume: prefs.volume,
    customInput: prefs.customInput,
    savedTracks: prefs.savedTracks
  });
}

export function mountMusicPlayer() {
  if (typeof document === "undefined" || document.getElementById("mintori-music-widget")) return;

  let expanded = false;
  let mode = "idle"; // idle | synth | tiktok | local | url
  let activeId = null;
  let activeLabel = "Chưa phát nhạc";
  let mountedEmbedId = null;

  const initialPrefs = loadMusicPrefs();
  let volume = initialPrefs.volume;
  setSynthVolume(volume);

  let savedCustomInput = initialPrefs.customInput;
  let savedTikTokList = initialPrefs.savedTracks;
  let localAudio = null;
  let localUrl = null;
  let ttError = "";
  let ttLoading = false;

  const root = document.createElement("div");
  root.id = "mintori-music-widget";
  root.className = "mp-widget";

  const uiHost = document.createElement("div");
  uiHost.className = "mp-ui-host";

  const embedHost = document.createElement("div");
  embedHost.className = "mp-embed-hidden";
  embedHost.setAttribute("aria-hidden", "true");

  root.appendChild(embedHost);
  root.appendChild(uiHost);
  document.body.appendChild(root);

  function persistPrefs() {
    saveMusicPrefs({ volume, customInput: savedCustomInput, savedTracks: savedTikTokList });
  }

  function syncEmbedHost() {
    if (mode !== "tiktok" || !activeId) {
      if (mountedEmbedId !== null) {
        embedHost.innerHTML = "";
        mountedEmbedId = null;
      }
      embedHost.className = "mp-embed-hidden";
      embedHost.setAttribute("aria-hidden", "true");
      root.classList.remove("has-fallback");
      return;
    }

    if (mountedEmbedId !== activeId) {
      embedHost.innerHTML = `
        <iframe
          src="https://www.tiktok.com/player/v1/${escapeAttr(activeId)}?autoplay=0&loop=1&controls=1&progress_bar=1&play_button=1&volume_control=1&fullscreen_button=0&description=0&music_info=0&rel=0"
          title="${escapeAttr(activeLabel)}"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          referrerpolicy="strict-origin-when-cross-origin"
        ></iframe>
      `;
      mountedEmbedId = activeId;
    }

    if (expanded) {
      embedHost.className = "mp-audio-fallback-bar";
      embedHost.setAttribute("aria-hidden", "false");
      root.classList.add("has-fallback");
    } else {
      embedHost.className = "mp-embed-hidden";
      embedHost.setAttribute("aria-hidden", "true");
      root.classList.remove("has-fallback");
    }
  }

  function saveTikTokItem(id, title, url) {
    if (FEATURED_TIKTOK_TRACKS.some((f) => f.id === id)) return;
    const next = [
      { id, title: title || `Nhạc TikTok (${id.slice(-6)})`, url: url || `https://www.tiktok.com/video/${id}` },
      ...savedTikTokList.filter((x) => x.id !== id)
    ].slice(0, 6);
    savedTikTokList = next;
    persistPrefs();
  }

  function stopAll() {
    stopSynthTrack();
    if (localAudio) {
      localAudio.pause();
      localAudio.currentTime = 0;
    }
    mode = "idle";
    activeId = null;
    activeLabel = "Đã tạm dừng";
  }

  function startSynth(trackId) {
    if (localAudio) localAudio.pause();
    setSynthVolume(volume);
    const t = playSynthTrack(trackId);
    if (!t) return;
    mode = "synth";
    activeId = t.id;
    activeLabel = t.title;
    ttError = "";
    render();
  }

  function startTikTok(id, label, originalUrl) {
    stopSynthTrack();
    if (localAudio) localAudio.pause();
    mode = "tiktok";
    activeId = id;
    activeLabel = label || `Nhạc TikTok (${id.slice(-6)})`;
    ttError = "";
    ttLoading = false;
    saveTikTokItem(id, activeLabel, originalUrl);
    render();
  }

  function startDirectAudioUrl(audioUrl) {
    stopSynthTrack();
    if (localUrl) {
      URL.revokeObjectURL(localUrl);
      localUrl = null;
    }
    if (!localAudio) {
      localAudio = new Audio();
      localAudio.loop = true;
    }
    localAudio.src = audioUrl;
    localAudio.volume = volume;
    localAudio.play().catch(() => {
      ttError = "Không phát được file âm thanh từ đường dẫn này.";
      render();
    });
    mode = "url";
    activeId = audioUrl;
    try {
      const name = decodeURIComponent(new URL(audioUrl).pathname.split("/").pop() || "Nhạc trực tuyến");
      activeLabel = name.replace(/\.[^.]+$/, "");
    } catch {
      activeLabel = "Nhạc trực tuyến";
    }
    ttError = "";
    render();
  }

  function handleLocalFile(file) {
    if (!file) return;
    stopSynthTrack();
    if (localUrl) {
      URL.revokeObjectURL(localUrl);
      localUrl = null;
    }
    localUrl = URL.createObjectURL(file);
    if (!localAudio) {
      localAudio = new Audio();
      localAudio.loop = true;
    }
    localAudio.src = localUrl;
    localAudio.volume = volume;
    localAudio.play().catch(() => {});
    mode = "local";
    activeId = "local";
    activeLabel = file.name.replace(/\.[^.]+$/, "");
    ttError = "";
    render();
  }

  function render() {
    const isPlaying = mode !== "idle";

    const nowBarHtml = isPlaying
      ? `<div class="mp-now-bar">
          ${mode === "tiktok" ? `<span>${iconSvg("music", 14)}</span>` : `<div class="mp-eq" aria-hidden="true"><span></span><span></span><span></span></div>`}
          <span class="mp-now-bar-title">${escapeHtml(mode === "tiktok" ? `${activeLabel} — bấm Play ở khung trên` : activeLabel)}</span>
          <button type="button" class="btn btn-outline btn-sm" data-mp-action="stop" aria-label="Đóng bài">${iconSvg("x", 13)}</button>
        </div>`
      : "";

    const featuredHtml = FEATURED_TIKTOK_TRACKS.map(
      (item) => `<button type="button" class="mp-track-btn ${mode === "tiktok" && activeId === item.id ? "is-active" : ""}" data-mp-tt="${escapeAttr(item.id)}" data-mp-tt-url="${escapeAttr(item.url)}" data-mp-label="${escapeAttr(item.title)}">
        <span>${iconSvg(mode === "tiktok" && activeId === item.id ? "pause" : "play", 13)}</span>
        <span class="mp-track-name">${escapeHtml(item.title)}</span>
      </button>`
    ).join("");

    const savedPresetHtml = savedTikTokList
      .map(
        (item) => `<button type="button" class="mp-track-btn ${mode === "tiktok" && activeId === item.id ? "is-active" : ""}" data-mp-tt="${escapeAttr(item.id)}" data-mp-tt-url="${escapeAttr(item.url)}" data-mp-label="${escapeAttr(item.title)}">
          <span>${iconSvg(mode === "tiktok" && activeId === item.id ? "pause" : "play", 13)}</span>
          <span class="mp-track-name">${escapeHtml(item.title)}</span>
        </button>`
      )
      .join("");

    const synthHtml = SYNTH_TRACKS.map(
      (t) => `<button type="button" class="mp-track-btn ${mode === "synth" && activeId === t.id ? "is-active" : ""}" data-mp-synth="${escapeAttr(t.id)}">
        <span>${iconSvg(mode === "synth" && activeId === t.id ? "pause" : "play", 13)}</span>
        <span class="mp-track-name">${escapeHtml(t.title)}</span>
        <span class="mp-track-bpm font-mono-num">${t.bpm}</span>
      </button>`
    ).join("");

    uiHost.innerHTML = `
      ${
        expanded
          ? `<section class="mp-panel stack-3" aria-label="Trình phát nhạc Mintori">
              <div class="mp-panel-head">
                <div class="mp-title-wrap">
                  <strong class="mp-heading">Nghe nhạc Mintori</strong>
                  <span class="mp-now-playing">${mode === "tiktok" ? "Video nhúng TikTok" : "Phát âm thanh nền"}</span>
                </div>
                <button type="button" class="btn btn-outline btn-sm" data-mp-action="close" aria-label="Thu gọn">${iconSvg("x", 14)}</button>
              </div>

              ${nowBarHtml}
              ${
                mode === "tiktok"
                  ? `<p class="text-xs-muted no-margin">Chạm trực tiếp vào khung TikTok phía trên để hiện nút Play / loa và phát nhạc có tiếng. Muốn nghe nền không hình thì dùng <strong>Chọn MP3</strong> hoặc dán link <code>.mp3</code>.</p>`
                  : ""
              }

              <div class="stack-2">
                <span class="field-label-sm no-margin">Nhạc có lời</span>
                ${featuredHtml}
                ${savedPresetHtml}
                <form class="mp-yt-form" data-mp-tt-form>
                  <input class="input-field input-compact" data-mp-tt-input placeholder="Dán link TikTok hoặc link .mp3..." value="${escapeAttr(savedCustomInput)}" />
                  <button type="submit" class="btn btn-primary btn-sm" ${ttLoading ? "disabled" : ""}>${ttLoading ? "..." : "Phát"}</button>
                </form>
                ${ttError ? `<p class="text-danger text-xs-muted no-margin">${escapeHtml(ttError)}</p>` : ""}
              </div>

              <div class="stack-2">
                <span class="field-label-sm no-margin">Beat không lời (offline)</span>
                ${synthHtml}
              </div>

              <div class="mp-foot">
                <label class="mp-vol-wrap">
                  <span class="text-xs-muted">Âm lượng</span>
                  <input type="range" min="0" max="1" step="0.05" value="${volume}" data-mp-vol aria-label="Âm lượng nhạc nền" />
                </label>
                <label class="btn btn-outline btn-sm cursor-pointer">
                  ${iconSvg("upload", 13)}
                  <span>Chọn MP3</span>
                  <input type="file" accept="audio/*" hidden data-mp-file />
                </label>
              </div>
            </section>`
          : ""
      }
      <button type="button" class="mp-fab ${isPlaying ? "is-playing" : ""}" data-mp-action="toggle" aria-label="Mở trình phát nhạc" title="Nghe nhạc Mintori">
        ${iconSvg("music", 18)}
        <span class="mp-fab-label">${isPlaying ? "Đang phát" : "Nhạc"}</span>
      </button>
    `;

    syncEmbedHost();
  }

  root.addEventListener("click", (e) => {
    const target = e.target;
    const act = target.closest("[data-mp-action]")?.dataset.mpAction;
    if (act === "toggle") {
      expanded = !expanded;
      render();
      return;
    }
    if (act === "close") {
      expanded = false;
      render();
      return;
    }
    if (act === "stop") {
      stopAll();
      render();
      return;
    }
    const ttBtn = target.closest("[data-mp-tt]");
    if (ttBtn?.dataset.mpTt) {
      if (mode === "tiktok" && activeId === ttBtn.dataset.mpTt) {
        stopAll();
        render();
      } else {
        startTikTok(ttBtn.dataset.mpTt, ttBtn.dataset.mpLabel, ttBtn.dataset.mpTtUrl);
      }
      return;
    }
    const synthBtn = target.closest("[data-mp-synth]");
    if (synthBtn?.dataset.mpSynth) {
      if (mode === "synth" && activeId === synthBtn.dataset.mpSynth) {
        stopAll();
        render();
      } else {
        startSynth(synthBtn.dataset.mpSynth);
      }
    }
  });

  root.addEventListener("submit", async (e) => {
    if (!e.target.closest("[data-mp-tt-form]")) return;
    e.preventDefault();
    const input = root.querySelector("[data-mp-tt-input]");
    const raw = (input?.value || "").trim();
    savedCustomInput = raw;
    persistPrefs();

    if (isDirectAudioUrl(raw)) {
      startDirectAudioUrl(raw);
      return;
    }
    const { id, isShortLink } = extractTikTokId(raw);
    if (id) {
      const fullUrl = /^https?:\/\//i.test(raw) ? raw : `https://www.tiktok.com/video/${id}`;
      startTikTok(id, `Nhạc TikTok (${id.slice(-6)})`, fullUrl);
      return;
    }
    if (isShortLink) {
      ttLoading = true;
      ttError = "";
      render();
      try {
        const res = await fetch(`/api/tiktok-resolve?url=${encodeURIComponent(raw)}`);
        const data = await res.json().catch(() => ({}));
        if (res.ok && data?.id) {
          startTikTok(String(data.id), `Nhạc TikTok (${String(data.id).slice(-6)})`, String(data.url || raw));
          return;
        }
        ttLoading = false;
        ttError = data?.error || "Chưa lấy được mã ID từ link rút gọn.";
        render();
      } catch {
        ttLoading = false;
        ttError = "Không kết nối được máy chủ để đổi link rút gọn.";
        render();
      }
      return;
    }
    ttError = "Link không hợp lệ. Dán link TikTok, mã ID video hoặc link file .mp3/.m4a/.ogg.";
    render();
  });

  root.addEventListener("input", (e) => {
    if (e.target.matches("[data-mp-vol]")) {
      volume = Number(e.target.value);
      setSynthVolume(volume);
      if (localAudio) localAudio.volume = volume;
      persistPrefs();
    }
  });

  root.addEventListener("change", (e) => {
    if (e.target.matches("[data-mp-file]")) {
      const file = e.target.files?.[0];
      if (file) handleLocalFile(file);
    }
  });

  render();
}
