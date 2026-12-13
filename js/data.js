// Loads mission content from data/missions.json.

let cache = null;

export async function loadMissions() {
  if (cache) return cache;
  const res = await fetch('data/missions.json', { cache: 'no-cache' });
  if (!res.ok) throw new Error(`Could not load missions (HTTP ${res.status})`);
  const data = await res.json();
  if (!Array.isArray(data.missions)) throw new Error('missions.json has no "missions" list');
  cache = data.missions;
  return cache;
}

export async function getMission(id) {
  const missions = await loadMissions();
  return missions.find((m) => m.id === id) || null;
}
