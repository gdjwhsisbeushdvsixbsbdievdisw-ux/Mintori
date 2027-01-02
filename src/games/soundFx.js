import { safeReadStorage, safeWriteStorage } from "../services/storageService";

const MUTE_KEY = "mintori_games_muted_v1";
let audioCtx = null;

export function isSoundMuted() {
  return Boolean(safeReadStorage(MUTE_KEY, { muted: false }).data?.muted);
}

export function toggleSoundMuted() {
  const next = !isSoundMuted();
  safeWriteStorage(MUTE_KEY, { muted: next });
  return next;
}

function playTone(freq, duration = 0.08, type = "sine", gainVal = 0.06, delay = 0) {
  if (isSoundMuted() || typeof window === "undefined") return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!audioCtx) audioCtx = new AudioCtx();
    if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
    const now = audioCtx.currentTime + delay;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  } catch {
    // Audio unavailable or blocked
  }
}

export const sfx = {
  move: () => playTone(440, 0.045, "sine", 0.035),
  tap: () => playTone(520, 0.04, "triangle", 0.04),
  capture: () => {
    playTone(330, 0.07, "triangle", 0.055);
    playTone(494, 0.09, "triangle", 0.05, 0.05);
  },
  score: () => {
    playTone(523, 0.08, "sine", 0.055);
    playTone(659, 0.1, "sine", 0.055, 0.06);
  },
  levelUp: () => {
    playTone(523, 0.09, "triangle", 0.06);
    playTone(659, 0.09, "triangle", 0.06, 0.08);
    playTone(784, 0.16, "triangle", 0.065, 0.16);
  },
  win: () => {
    playTone(523, 0.1, "sine", 0.06);
    playTone(659, 0.1, "sine", 0.06, 0.09);
    playTone(784, 0.12, "sine", 0.06, 0.18);
    playTone(1046, 0.24, "sine", 0.065, 0.28);
  },
  lose: () => {
    playTone(320, 0.14, "sawtooth", 0.035);
    playTone(230, 0.24, "sawtooth", 0.035, 0.12);
  }
};
