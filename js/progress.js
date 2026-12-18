// Player progress.
// This is the ONLY file that touches storage. Every function that reads or writes
// is async, so switching from localStorage to Firebase later means rewriting this
// file only; the pages keep calling the same functions.
//
// Each mission's progress is the highest checkpoint reached (0 to 100).

const KEY = 'netFixers.progress.v1';
// Saved by earlier test builds. Progress from them is deliberately dropped, so everyone starts at 0%.
const OLD_KEYS = ['troubleQuest.progress.v3', 'troubleQuest.progress.v2', 'projectHunters.progress.v1'];

function emptyProgress() {
  return { percent: {}, started: [], hintsUsed: {}, entered: {}, updatedAt: null };
}

function clean(saved) {
  const p = { ...emptyProgress(), ...saved };
  // Guard against a damaged or hand-edited entry.
  if (typeof p.percent !== 'object' || p.percent === null || Array.isArray(p.percent)) p.percent = {};
  for (const [id, v] of Object.entries(p.percent)) {
    const n = Number(v);
    if (!Number.isFinite(n)) delete p.percent[id];
    else p.percent[id] = Math.max(0, Math.min(100, n));
  }
  if (!Array.isArray(p.started)) p.started = [];
  if (typeof p.hintsUsed !== 'object' || p.hintsUsed === null) p.hintsUsed = {};
  if (typeof p.entered !== 'object' || p.entered === null || Array.isArray(p.entered)) p.entered = {};
  return p;
}

function read() {
  try {
    for (const k of OLD_KEYS) localStorage.removeItem(k);
    const raw = localStorage.getItem(KEY);
    if (raw) return clean(JSON.parse(raw));
  } catch {
    /* fall through to empty */
  }
  return emptyProgress();
}

function write(p) {
  p.updatedAt = new Date().toISOString();
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    // Storage blocked (private mode, full disk): progress lasts until the page closes.
  }
  return p;
}

export async function loadProgress() {
  return read();
}

export async function markStarted(missionId) {
  const p = read();
  if (!p.started.includes(missionId)) p.started.push(missionId);
  return write(p);
}

// Records a checkpoint. Progress never goes down: entering the 33% code after
// the 67% one keeps 67%. Returns the saved progress.
export async function recordCheckpoint(missionId, percent) {
  const p = read();
  if (!p.started.includes(missionId)) p.started.push(missionId);
  p.percent[missionId] = Math.max(p.percent[missionId] || 0, Math.min(100, percent));
  const entered = Array.isArray(p.entered[missionId]) ? p.entered[missionId] : [];
  if (!entered.includes(percent)) entered.push(percent);
  p.entered[missionId] = entered;
  return write(p);
}

export async function markComplete(missionId) {
  return recordCheckpoint(missionId, 100);
}

// Reveals one more hint, never more than the mission has. Returns the new count.
export async function recordHint(missionId, maxHints) {
  const p = read();
  const used = p.hintsUsed[missionId] || 0;
  p.hintsUsed[missionId] = Math.min(used + 1, maxHints);
  write(p);
  return p.hintsUsed[missionId];
}

export async function resetProgress() {
  try {
    localStorage.removeItem(KEY);
    for (const k of OLD_KEYS) localStorage.removeItem(k);
  } catch {
    /* nothing to clear */
  }
  return emptyProgress();
}

// --- Pure helpers (no storage) ---

export function missionPercent(progress, mission) {
  if (mission.status !== 'available') return 0;
  return progress.percent[mission.id] || 0;
}

// A mission with "requires": "layer1" stays closed until that mission reaches 100%.
export function isBlocked(progress, mission) {
  return Boolean(mission.requires) && (progress.percent[mission.requires] || 0) < 100;
}

// 'locked' | 'blocked' | 'completed' | 'in-progress' | 'not-started'
// locked: not released yet (status in missions.json). blocked: released, but the layer below is not restored.
export function missionStatus(progress, mission) {
  if (mission.status !== 'available') return 'locked';
  if (isBlocked(progress, mission)) return 'blocked';
  const pct = missionPercent(progress, mission);
  if (pct >= 100) return 'completed';
  if (pct > 0 || progress.started.includes(mission.id)) return 'in-progress';
  return 'not-started';
}

// Average completion of the AVAILABLE missions (blocked ones count as 0%), as a whole percentage.
// One mission at 67% gives 67%; later, two missions at 100% and 33% give 67%.
export function overallPercent(progress, missions) {
  const available = missions.filter((m) => m.status === 'available');
  if (available.length === 0) return 0;
  const total = available.reduce((sum, m) => sum + missionPercent(progress, m), 0);
  return Math.round(total / available.length);
}

// True once the player has entered the code for this checkpoint (or passed it).
// The 0% start code can only be known this way, since it does not raise the percentage.
export function checkpointReached(progress, mission, percent) {
  const pct = missionPercent(progress, mission);
  if (percent > 0) return pct >= percent;
  return pct > 0 || (progress.entered?.[mission.id] || []).includes(0);
}
