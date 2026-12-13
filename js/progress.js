// Player progress.
// This is the ONLY file that touches storage. Every function that reads or writes
// is async, so switching from localStorage to Firebase later means rewriting this
// file only; the pages keep calling the same functions.
//
// Each mission's progress is the highest checkpoint reached (0 to 100).

const KEY = 'troubleQuest.progress.v2';
const OLD_KEY = 'projectHunters.progress.v1'; // earlier prototype: whole missions only

function emptyProgress() {
  return { percent: {}, started: [], hintsUsed: {}, updatedAt: null };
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
  return p;
}

function read() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return clean(JSON.parse(raw));
    // Carry over progress saved by the earlier prototype: a completed mission is 100%.
    const old = localStorage.getItem(OLD_KEY);
    if (old) {
      const o = JSON.parse(old);
      const percent = {};
      for (const id of Array.isArray(o.completed) ? o.completed : []) percent[id] = 100;
      return clean({ percent, started: o.started, hintsUsed: o.hintsUsed });
    }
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
    localStorage.removeItem(OLD_KEY);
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

// 'locked' | 'completed' | 'in-progress' | 'not-started'
export function missionStatus(progress, mission) {
  if (mission.status !== 'available') return 'locked';
  const pct = missionPercent(progress, mission);
  if (pct >= 100) return 'completed';
  if (pct > 0 || progress.started.includes(mission.id)) return 'in-progress';
  return 'not-started';
}

// Average completion of the AVAILABLE missions, as a whole percentage.
// One mission at 67% gives 67%; later, two missions at 100% and 33% give 67%.
export function overallPercent(progress, missions) {
  const available = missions.filter((m) => m.status === 'available');
  if (available.length === 0) return 0;
  const total = available.reduce((sum, m) => sum + missionPercent(progress, m), 0);
  return Math.round(total / available.length);
}
