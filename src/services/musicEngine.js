// Original copyright-free upbeat Web Audio API music engine (works offline)

export const SYNTH_TRACKS = [
  {
    id: "orbit_funk",
    title: "Orbit Funk",
    bpm: 116,
    chords: [
      [261.63, 329.63, 392.0, 493.88], // Cmaj7
      [220.0, 261.63, 329.63, 392.0],  // Am7
      [174.61, 220.0, 261.63, 329.63], // Fmaj7
      [196.0, 246.94, 293.66, 349.23]  // G7
    ],
    bass: [65.41, 65.41, 55.0, 55.0, 43.65, 43.65, 49.0, 55.0]
  },
  {
    id: "mintori_pop",
    title: "Mintori Pop Sôi Động",
    bpm: 124,
    chords: [
      [293.66, 369.99, 440.0, 523.25], // D7
      [246.94, 293.66, 369.99, 440.0], // Bm7
      [196.0, 246.94, 293.66, 369.99], // Gmaj7
      [220.0, 277.18, 329.63, 440.0]   // A
    ],
    bass: [73.42, 73.42, 61.74, 61.74, 49.0, 49.0, 55.0, 61.74]
  },
  {
    id: "arcade_pulse",
    title: "Arcade Năng Động",
    bpm: 132,
    chords: [
      [329.63, 392.0, 493.88], // Em
      [261.63, 329.63, 392.0], // C
      [293.66, 369.99, 440.0], // D
      [246.94, 293.66, 369.99] // Bm
    ],
    bass: [82.41, 82.41, 65.41, 65.41, 73.42, 73.42, 61.74, 73.42]
  }
];

let ctx = null;
let masterGain = null;
let timerId = null;
let step = 0;
let activeTrackId = null;
let volume = 0.75;

function ensureContext() {
  if (typeof window === "undefined") return null;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  if (!ctx) {
    ctx = new AudioCtx();
    masterGain = ctx.createGain();
    masterGain.gain.value = volume;
    masterGain.connect(ctx.destination);
  }
  if (ctx.state === "suspended") {
    ctx.resume().catch(() => {});
  }
  return ctx;
}

function triggerKick(now) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(155, now);
  osc.frequency.exponentialRampToValueAtTime(44, now + 0.14);
  gain.gain.setValueAtTime(0.65, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
  osc.connect(gain);
  gain.connect(masterGain);
  osc.start(now);
  osc.stop(now + 0.19);
}

function triggerSnare(now) {
  const bufferSize = Math.floor(ctx.sampleRate * 0.09);
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
  }
  const noise = ctx.createBufferSource();
  noise.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = "highpass";
  filter.frequency.value = 1100;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.32, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
  noise.connect(filter);
  filter.connect(gain);
  gain.connect(masterGain);
  noise.start(now);
}

function triggerHat(now, accent = false) {
  const bufferSize = Math.floor(ctx.sampleRate * 0.035);
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
  }
  const noise = ctx.createBufferSource();
  noise.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = "highpass";
  filter.frequency.value = 6000;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(accent ? 0.16 : 0.09, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
  noise.connect(filter);
  filter.connect(gain);
  gain.connect(masterGain);
  noise.start(now);
}

function triggerBass(now, freq, dur) {
  const osc = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(freq, now);
  filter.type = "lowpass";
  filter.frequency.value = 520;
  gain.gain.setValueAtTime(0.45, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
  osc.connect(filter);
  filter.connect(gain);
  gain.connect(masterGain);
  osc.start(now);
  osc.stop(now + dur + 0.02);
}

function triggerChord(now, freqs, dur) {
  freqs.forEach((f, idx) => {
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = idx % 2 === 0 ? "triangle" : "sine";
    osc.frequency.setValueAtTime(f, now);
    filter.type = "lowpass";
    filter.frequency.value = 2200;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  });
}

export function setSynthVolume(v) {
  volume = Math.max(0, Math.min(1, Number(v) || 0));
  if (masterGain && ctx) {
    masterGain.gain.setTargetAtTime(volume, ctx.currentTime, 0.03);
  }
}

export function stopSynthTrack() {
  if (timerId) {
    window.clearInterval(timerId);
    timerId = null;
  }
  activeTrackId = null;
}

export function playSynthTrack(trackId) {
  stopSynthTrack();
  const track = SYNTH_TRACKS.find((t) => t.id === trackId) || SYNTH_TRACKS[0];
  if (!ensureContext()) return null;

  activeTrackId = track.id;
  step = 0;
  const eighthMs = (60 / track.bpm / 2) * 1000;

  const tick = () => {
    if (!ctx || !masterGain || !activeTrackId) return;
    const now = ctx.currentTime + 0.015;
    const beatInBar = step % 8;
    const barIdx = Math.floor(step / 8) % track.chords.length;

    if (beatInBar === 0 || beatInBar === 4 || (track.id === "orbit_funk" && beatInBar === 6)) {
      triggerKick(now);
    }
    if (beatInBar === 2 || beatInBar === 6) {
      triggerSnare(now);
    }
    triggerHat(now, beatInBar % 2 === 1);

    if (beatInBar === 0 || beatInBar === 3 || beatInBar === 6) {
      const bassFreq = track.bass[(barIdx * 2 + (beatInBar >= 4 ? 1 : 0)) % track.bass.length];
      triggerBass(now, bassFreq, (eighthMs / 1000) * 1.9);
    }

    if (beatInBar === 0 || beatInBar === 3 || (track.id === "mintori_pop" && beatInBar === 5)) {
      triggerChord(now, track.chords[barIdx], (eighthMs / 1000) * (beatInBar === 0 ? 2.4 : 1.5));
    }

    step++;
  };

  tick();
  timerId = window.setInterval(tick, eighthMs);
  return track;
}

export function isSynthPlaying() {
  return Boolean(activeTrackId && timerId);
}
