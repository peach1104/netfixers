// Dashboard: TCP/IP stack, overall progress and the next open incident.
import { loadMissions } from './data.js?v=5';
import { loadProgress, missionStatus, missionPercent, overallPercent } from './progress.js?v=5';

const $ = (id) => document.getElementById(id);

const LOCK_ICON =
  '<svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" role="img" aria-label="Locked"><rect x="4" y="9" width="12" height="8" rx="1.5"/><path d="M7 9V6.5a3 3 0 0 1 6 0V9"/></svg>';
const CHECK_ICON =
  '<svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="#34d399" stroke-width="1.75" role="img" aria-label="Restored"><path d="M4 10.5l4 4 8-9"/></svg>';

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function layerItem(mission, status, pct, missions) {
  const li = el('li');
  const row = el('div', 'layer');
  row.append(el('span', 'layer-tag', `L${mission.layerNumber}`));

  const body = el('div', 'layer-body');
  body.append(el('div', 'layer-name', mission.layer));
  const state = el('div', 'layer-state');

  if (status === 'locked' || status === 'blocked') {
    if (status === 'blocked') {
      const below = missions.find((m) => m.id === mission.requires);
      state.textContent = below ? `Offline · restore L${below.layerNumber} ${below.layer} first` : 'Offline · restore the layer below first';
    } else {
      state.textContent = 'Offline · coming in CEIT 436';
    }
    row.append(body);
    body.append(state);
    const icon = el('span', 'quiet');
    icon.innerHTML = LOCK_ICON; // static markup only
    row.append(icon);
  } else if (status === 'completed') {
    row.classList.add('done');
    state.append(el('span', 'dot'), 'Link up · restored');
    body.append(state);
    row.append(body);
    const icon = el('span');
    icon.innerHTML = CHECK_ICON; // static markup only
    const review = el('a', 'btn ghost', 'Review');
    review.href = `mission.html?id=${encodeURIComponent(mission.id)}`;
    row.append(icon, review);
  } else {
    row.classList.add('open');
    let text = 'Link down · 1 incident';
    if (pct > 0) text = `Link down · ${pct}% restored`;
    else if (status === 'in-progress') text = 'Link down · investigation open';
    state.append(el('span', 'dot'), text);
    body.append(state);
    row.append(body);
    const go = el('a', 'btn', status === 'in-progress' ? 'Continue' : 'Investigate');
    go.href = `mission.html?id=${encodeURIComponent(mission.id)}`;
    row.append(go);
    if (pct > 0) {
      const meter = el('div', 'layer-meter');
      meter.setAttribute('aria-hidden', 'true');
      const fill = el('div');
      fill.style.width = `${pct}%`;
      meter.append(fill);
      row.append(meter);
    }
  }

  li.append(row);
  return li;
}

function logLine(time, kind, cls, text) {
  const line = el('div');
  line.append(el('span', 't', `[${time}]`), ' ', el('span', cls, kind.padEnd(4, ' ')), ' ', text);
  return line;
}

function render(missions, progress) {
  const byLayer = [...missions].sort((a, b) => b.layerNumber - a.layerNumber); // L4 at the top
  $('layer-stack').replaceChildren(...byLayer.map((m) => layerItem(m, missionStatus(progress, m), missionPercent(progress, m), missions)));

  const available = missions.filter((m) => m.status === 'available');
  const done = available.filter((m) => missionPercent(progress, m) >= 100);
  const percent = overallPercent(progress, missions);
  const pct = $('progress-percent');
  pct.replaceChildren(String(percent), el('small', '', '%'));
  $('progress-count').textContent = `${done.length} / ${available.length} layers restored`;

  const byNumber = [...missions].sort((a, b) => a.layerNumber - b.layerNumber);
  $('segments').replaceChildren(
    ...byNumber.map((m) => {
      const s = missionStatus(progress, m);
      const seg = el('div', `segment${s === 'completed' ? ' done' : s === 'locked' || s === 'blocked' ? '' : ' open'}`);
      const pct = missionPercent(progress, m);
      if (pct > 0) {
        const fill = el('div', 'fill');
        fill.style.width = `${pct}%`;
        seg.append(fill);
      }
      return seg;
    }),
  );

  const open = byNumber.filter((m) => missionStatus(progress, m) === 'not-started' || missionStatus(progress, m) === 'in-progress');
  $('d-eyebrow').textContent = `Shift 01 // ${missions.length} layers // ${open.length} open incident${open.length === 1 ? '' : 's'}`;

  const next = open[0];
  const log = [logLine('00:00', 'SYS', 'sys', `Shift started. ${open.length} ticket${open.length === 1 ? '' : 's'} in queue.`)];
  if (next) {
    $('incident-card').hidden = false;
    $('incident-number').textContent = `Incident #${next.incident || '—'}`;
    $('incident-priority').textContent = `Priority ${next.priority || 'normal'}`;
    $('incident-title').textContent = next.title;
    const nextPct = missionPercent(progress, next);
    $('incident-story').textContent = nextPct > 0 ? `${next.story || ''} Progress so far: ${nextPct}%.`.trim() : next.story || '';
    $('incident-link').textContent = nextPct > 0 ? 'Continue ticket' : 'Open ticket';
    $('incident-link').href = `mission.html?id=${encodeURIComponent(next.id)}`;
    log.push(logLine('00:01', 'ALRT', 'alrt', `Fault reported on ${next.layer}.`));
    log.push(logLine('00:01', 'TASK', 'task', 'Ticket assigned to you.'));
  } else {
    $('incident-card').hidden = true;
    log.push(logLine('--:--', 'SYS', 'sys', 'All available layers restored. Good work.'));
  }
  $('log-lines').replaceChildren(...log);
}

async function init() {
  try {
    const [missions, progress] = await Promise.all([loadMissions(), loadProgress()]);
    render(missions, progress);
  } catch (err) {
    $('dash').hidden = true;
    $('load-error-text').textContent = `Mission data could not be loaded. ${err.message}`;
    $('load-error').hidden = false;
  }
}

// Re-render when the player comes back with the browser's Back button.
window.addEventListener('pageshow', (e) => { if (e.persisted) init(); });
init();
