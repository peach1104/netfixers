// Unit tests for the code check and progress logic.  Run: node --test tests/unit.test.mjs
// These tests use made-up codes, never the real lab codes, because this folder may be public.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

// Minimal localStorage stand-in for Node.
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};

const { normalizeCode, sha256Hex, matchCheckpoint } = await import('../js/validation.js');
const P = await import('../js/progress.js');

const TEST_CODES = { 0: 'TEST-0-ZZZ', 33: 'TEST-33-AAA', 67: 'TEST-67-BBB', 100: 'TEST-100-CCC' };
const checkpoints = await Promise.all(
  Object.entries(TEST_CODES).map(async ([percent, code]) => ({ percent: Number(percent), codeHash: await sha256Hex(code) })),
);
const lab = { id: 'lab', status: 'available', checkpoints };
const lab2 = { id: 'lab2', status: 'available', checkpoints };
const locked = { id: 'locked', status: 'locked' };
const missions = [lab, locked];

beforeEach(() => store.clear());

test('normalizeCode ignores case and spaces', () => {
  assert.equal(normalizeCode('  lab09 - 12-345 '), 'LAB09-12-345');
});

test('each code matches its own checkpoint, any case or spacing', async () => {
  assert.equal(await matchCheckpoint('TEST-33-AAA', checkpoints), 33);
  assert.equal(await matchCheckpoint(' test-67-bbb ', checkpoints), 67);
  assert.equal(await matchCheckpoint('TEST-100-CCC', checkpoints), 100);
});

test('wrong or empty codes match nothing', async () => {
  assert.equal(await matchCheckpoint('TEST-33-AAB', checkpoints), null);
  assert.equal(await matchCheckpoint('', checkpoints), null);
  assert.equal(await matchCheckpoint('TEST-33-AAA', undefined), null);
});

test('the real missions.json has the 0, 33, 67 and 100% checkpoints for Lab 1', async () => {
  const data = JSON.parse(await readFile(new URL('../data/missions.json', import.meta.url)));
  const l1 = data.missions.find((m) => m.id === 'layer1');
  assert.deepEqual(l1.checkpoints.map((c) => c.percent), [0, 33, 67, 100]);
  for (const c of l1.checkpoints) assert.match(c.codeHash, /^[0-9a-f]{64}$/);
});

test('the real missions.json has the 0, 25, 50, 75 and 100% checkpoints for Lab 2, which needs Lab 1', async () => {
  const data = JSON.parse(await readFile(new URL('../data/missions.json', import.meta.url)));
  const l2 = data.missions.find((m) => m.id === 'layer2');
  assert.equal(l2.status, 'available');
  assert.equal(l2.requires, 'layer1');
  assert.deepEqual(l2.checkpoints.map((c) => c.percent), [0, 25, 50, 75, 100]);
  for (const c of l2.checkpoints) assert.match(c.codeHash, /^[0-9a-f]{64}$/);
  const all = data.missions.flatMap((m) => (m.checkpoints || []).map((c) => c.codeHash));
  assert.equal(new Set(all).size, all.length, 'every checkpoint has its own code');
  assert.equal(P.overallPercent({ percent: { layer1: 100 }, started: [] }, data.missions), 50);
});

test('a mission that requires another is blocked until that one reaches 100%', async () => {
  const first = { id: 'first', status: 'available', checkpoints };
  const second = { id: 'second', status: 'available', requires: 'first', checkpoints };
  let p = await P.loadProgress();
  assert.equal(P.missionStatus(p, second), 'blocked');
  assert.equal(P.overallPercent(p, [first, second, locked]), 0);
  p = await P.recordCheckpoint('first', 67);
  assert.equal(P.missionStatus(p, second), 'blocked');
  p = await P.recordCheckpoint('first', 100);
  assert.equal(P.missionStatus(p, second), 'not-started');
  assert.equal(P.overallPercent(p, [first, second, locked]), 50);
  p = await P.recordCheckpoint('second', 25);
  assert.equal(P.overallPercent(p, [first, second, locked]), 63);
});

test('fresh progress: not started, 0%', async () => {
  const p = await P.loadProgress();
  assert.equal(P.missionStatus(p, lab), 'not-started');
  assert.equal(P.overallPercent(p, missions), 0);
  assert.equal(P.missionStatus(p, locked), 'locked');
});

test('checkpoints raise progress: 33, 67, then 100 completes', async () => {
  await P.recordCheckpoint('lab', 33);
  let p = await P.loadProgress();
  assert.equal(P.missionStatus(p, lab), 'in-progress');
  assert.equal(P.overallPercent(p, missions), 33);
  await P.recordCheckpoint('lab', 67);
  assert.equal(P.overallPercent(await P.loadProgress(), missions), 67);
  await P.recordCheckpoint('lab', 100);
  p = await P.loadProgress();
  assert.equal(P.missionStatus(p, lab), 'completed');
  assert.equal(P.overallPercent(p, missions), 100);
});

test('progress never goes down', async () => {
  await P.recordCheckpoint('lab', 67);
  await P.recordCheckpoint('lab', 33);
  assert.equal(P.missionPercent(await P.loadProgress(), lab), 67);
});

test('skipping straight to 100% is allowed', async () => {
  await P.recordCheckpoint('lab', 100);
  assert.equal(P.missionStatus(await P.loadProgress(), lab), 'completed');
});

test('overall percent averages available missions only', async () => {
  await P.recordCheckpoint('lab', 100);
  await P.recordCheckpoint('lab2', 33);
  assert.equal(P.overallPercent(await P.loadProgress(), [lab, lab2, locked]), 67);
});

test('hints are capped at the number the mission has', async () => {
  for (let i = 0; i < 6; i++) await P.recordHint('lab', 3);
  assert.equal((await P.loadProgress()).hintsUsed.lab, 3);
});

test('progress saved by earlier builds is dropped, so everyone starts at 0%', async () => {
  localStorage.setItem('projectHunters.progress.v1', JSON.stringify({ completed: ['lab'], started: ['lab'] }));
  localStorage.setItem('troubleQuest.progress.v2', JSON.stringify({ percent: { lab: 100 }, started: ['lab'] }));
  assert.equal(P.missionPercent(await P.loadProgress(), lab), 0);
  assert.equal(localStorage.getItem('troubleQuest.progress.v2'), null);
});

test('damaged storage falls back to empty progress', async () => {
  localStorage.setItem('netFixers.progress.v1', '{not json');
  assert.deepEqual((await P.loadProgress()).percent, {});
  localStorage.setItem('netFixers.progress.v1', '{"percent":{"lab":"oops"},"started":"x"}');
  const p = await P.loadProgress();
  assert.equal(P.missionPercent(p, lab), 0);
  assert.deepEqual(p.started, []);
});

test('reset clears progress', async () => {
  await P.recordCheckpoint('lab', 100);
  await P.resetProgress();
  assert.equal(P.overallPercent(await P.loadProgress(), missions), 0);
});

test('the 0% start code counts as reached without raising progress', async () => {
  assert.equal(await matchCheckpoint('TEST-0-ZZZ', checkpoints), 0);
  let p = await P.loadProgress();
  assert.equal(P.checkpointReached(p, lab, 0), false);
  p = await P.recordCheckpoint('lab', 0);
  assert.equal(P.missionPercent(p, lab), 0);
  assert.equal(P.checkpointReached(p, lab, 0), true);
  assert.equal(P.checkpointReached(p, lab, 33), false);
});
