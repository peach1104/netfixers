// Validation code check.
// The site stores only a SHA-256 hash of each code, never the code itself.
// Both the page and tools/hash-code.mjs use these functions, so hashes always match.

// Ignore case and all spaces, so "lab09-12-345 " and "LAB09-12-345" are the same code.
export function normalizeCode(input) {
  return String(input ?? '').replace(/\s+/g, '').toUpperCase();
}

export async function sha256Hex(text) {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function checkCode(input, expectedHash) {
  const code = normalizeCode(input);
  if (!code || !expectedHash) return false;
  return (await sha256Hex(code)) === String(expectedHash).toLowerCase();
}

// A mission has checkpoints, e.g. [{percent: 33, codeHash}, {percent: 67, ...}, {percent: 100, ...}].
// Returns the percent of the checkpoint the code belongs to, or null if it matches none.
export async function matchCheckpoint(input, checkpoints) {
  const code = normalizeCode(input);
  if (!code || !Array.isArray(checkpoints)) return null;
  const hash = await sha256Hex(code);
  const hit = checkpoints.find((c) => String(c.codeHash).toLowerCase() === hash);
  return hit ? Number(hit.percent) : null;
}
