import { safeReadStorage, safeWriteStorage } from "../services/storageService";

const PROGRESS_KEY = "mintori_games_progress_v1";

function loadAll() {
  const data = safeReadStorage(PROGRESS_KEY, {}).data;
  return data && typeof data === "object" && !Array.isArray(data) ? data : {};
}

function saveAll(data) {
  safeWriteStorage(PROGRESS_KEY, data);
}

export function getGameProgress(gameId) {
  const all = loadAll();
  const entry = all[gameId];
  return {
    level: Math.max(1, Number(entry?.level) || 1),
    bestScore: Math.max(0, Number(entry?.bestScore) || 0),
    wins: Math.max(0, Number(entry?.wins) || 0),
    losses: Math.max(0, Number(entry?.losses) || 0),
    streak: Math.max(0, Number(entry?.streak) || 0)
  };
}

export function saveGameProgress(gameId, patch) {
  const all = loadAll();
  const cur = getGameProgress(gameId);
  const next = {
    level: Math.max(1, Number(patch.level ?? cur.level) || 1),
    bestScore: Math.max(cur.bestScore, Number(patch.bestScore ?? cur.bestScore) || 0),
    wins: Math.max(0, Number(patch.wins ?? cur.wins) || 0),
    losses: Math.max(0, Number(patch.losses ?? cur.losses) || 0),
    streak: Math.max(0, Number(patch.streak ?? cur.streak) || 0)
  };
  all[gameId] = next;
  saveAll(all);
  return next;
}

export function recordGameResult(gameId, { won, score = 0, advanceLevel = true }) {
  const cur = getGameProgress(gameId);
  return saveGameProgress(gameId, {
    level: won && advanceLevel ? cur.level + 1 : cur.level,
    bestScore: Math.max(cur.bestScore, score),
    wins: won ? cur.wins + 1 : cur.wins,
    losses: won ? cur.losses : cur.losses + 1,
    streak: won ? cur.streak + 1 : 0
  });
}

export function resetGameProgress(gameId) {
  const all = loadAll();
  delete all[gameId];
  saveAll(all);
  return getGameProgress(gameId);
}
