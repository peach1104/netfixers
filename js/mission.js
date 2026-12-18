// Mission page: renders one mission from missions.json (mission.html?id=layer1),
// handles hints, checks checkpoint codes and records progress.
import { loadMissions } from './data.js?v=5';
import { loadProgress, markStarted, recordCheckpoint, recordHint, missionStatus, missionPercent, checkpointReached, isBlocked } from './progress.js?v=5';
import { matchCheckpoint } from './validation.js?v=5';

const $ = (id) => document.getElementById(id);

const STATUS_TEXT = {
  'not-started': 'Unresolved',
  'in-progress': 'In progress',
  completed: 'Resolved',
};

// Missions written for the first prototype had one code; treat it as a single 100% checkpoint.
function checkpointsOf(mission) {
  if (Array.isArray(mission.checkpoints) && mission.checkpoints.length) {
    return [...mission.checkpoints].sort((a, b) => a.percent - b.percent);
  }
  return mission.codeHash ? [{ percent: 100, codeHash: mission.codeHash }] : [];
}

function showLoadError(message) {
  $('loading').hidden = true;
  $('mission').hidden = true;
  $('load-error-text').textContent = message;
  $('load-error').hidden = false;
  document.title = 'Incident not found · NetFixers';
}

function setStatusBadge(status, pct) {
  const badge = $('m-status');
  badge.textContent = status === 'in-progress' && pct > 0 ? `In progress · ${pct}%` : STATUS_TEXT[status] || status;
  badge.className = `badge ${status === 'completed' ? 'ok' : 'warn'}`;
}

let progressNow = null; // latest saved progress, for the checkpoint dots

function renderCheckpoints(mission, pct) {
  $('cp-percent').textContent = `${pct}%`;
  const fill = $('cp-fill');
  fill.style.width = `${pct}%`;
  fill.classList.toggle('full', pct >= 100);
  $('cp-bar').setAttribute('aria-valuenow', String(pct));
  $('cp-steps').replaceChildren(
    ...checkpointsOf(mission).map((c) => {
      const li = document.createElement('li');
      li.textContent = `${c.percent}%`;
      const done = c.percent === 0 ? pct > 0 || (progressNow && checkpointReached(progressNow, mission, 0)) : pct >= c.percent;
      if (done) li.classList.add('reached');
      if (c.percent >= 100) li.classList.add('final');
      return li;
    }),
  );
}

function setMessage(kind, text) {
  const msg = $('code-msg');
  msg.className = `code-msg ${kind}`;
  msg.textContent = text;
}

function renderHints(mission, used) {
  const hints = mission.hints || [];
  const list = $('hint-list');
  list.replaceChildren(
    ...hints.slice(0, used).map((text) => {
      const li = document.createElement('li');
      li.textContent = text;
      return li;
    }),
  );
  list.hidden = used === 0;
  list.style.marginBottom = used > 0 ? '12px' : '0';
  $('hint-count').textContent = `${used} / ${hints.length} used`;
  $('hint-intro').hidden = used > 0;

  const btn = $('hint-btn');
  if (hints.length === 0) {
    btn.hidden = true;
    $('hint-intro').textContent = 'No hints for this incident.';
  } else if (used >= hints.length) {
    btn.disabled = true;
    btn.textContent = 'All hints used';
  } else {
    btn.disabled = false;
    btn.textContent = `Request hint ${used + 1}`;
  }
}

function showResolved(mission) {
  setStatusBadge('completed', 100);
  renderCheckpoints(mission, 100);
  $('code-panel').classList.remove('active');
  $('code-panel').classList.add('success');
  $('code-input').disabled = true;
  $('code-submit').disabled = true;
  $('code-submit').textContent = 'Incident closed';
  setMessage('ok', 'OK  Final checkpoint reached. Layer restored.');

  const debrief = $('debrief');
  debrief.classList.remove('dashed');
  debrief.classList.add('success');
  $('debrief-locked').hidden = true;
  $('debrief-text').textContent = mission.debrief || '';
  $('debrief-text').hidden = false;
  $('debrief-back').hidden = false;
}

function renderMission(mission, progress) {
  document.title = `${mission.title} · NetFixers`;
  const lab = mission.lab ? ` // ${mission.lab}` : '';
  $('m-eyebrow').textContent = `Incident #${mission.incident || '—'} // L${mission.layerNumber} ${mission.layer}${lab}`;
  $('m-title').textContent = mission.title;
  $('m-priority').textContent = `Priority ${mission.priority || 'normal'}`;
  $('m-story').textContent = mission.story || '';
  $('code-input').placeholder = `LAB${String(mission.layerNumber).padStart(2, '0')}-00-000`;
  $('m-affected').textContent = mission.affected || '—';

  $('m-objectives').replaceChildren(
    ...(mission.objectives || []).map((text) => {
      const li = document.createElement('li');
      li.textContent = text;
      return li;
    }),
  );

  // Topology image, with a clear placeholder when the file is not there yet.
  const img = $('m-topology');
  if (mission.topologyImage) {
    img.alt = mission.topologyAlt || 'Starting network topology';
    img.addEventListener('error', () => {
      img.hidden = true;
      $('m-topology-missing').hidden = false;
    });
    img.src = mission.topologyImage;
  } else {
    img.hidden = true;
    $('m-topology-missing').hidden = false;
  }

  const download = $('m-download');
  download.href = mission.pkaFile;
  $('m-file-name').textContent = mission.pkaFile.split('/').pop();
  download.addEventListener('click', async () => {
    const p = await markStarted(mission.id);
    const status = missionStatus(p, mission);
    if (status !== 'completed') setStatusBadge(status, missionPercent(p, mission));
  });

  progressNow = progress;
  const status = missionStatus(progress, mission);
  const pct = missionPercent(progress, mission);
  setStatusBadge(status, pct);
  renderCheckpoints(mission, pct);
  renderHints(mission, progress.hintsUsed[mission.id] || 0);
  if (status === 'completed') showResolved(mission);

  $('loading').hidden = true;
  $('mission').hidden = false;
}

function wireHints(mission) {
  $('hint-btn').addEventListener('click', async () => {
    const used = await recordHint(mission.id, (mission.hints || []).length);
    renderHints(mission, used);
  });
}

function wireCodeForm(mission) {
  const form = $('code-form');
  const input = $('code-input');
  const submit = $('code-submit');
  const checkpoints = checkpointsOf(mission);

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!input.value.trim()) {
      setMessage('error', 'ERR  Enter the code from Packet Tracer first.');
      input.focus();
      return;
    }

    submit.disabled = true;
    let reached;
    try {
      reached = await matchCheckpoint(input.value, checkpoints);
    } catch {
      // crypto.subtle needs http://localhost or https; opening the file directly fails here.
      setMessage('error', 'ERR  Code check unavailable. Open the site through a web server, not as a file.');
      submit.disabled = false;
      return;
    }

    if (reached === null) {
      submit.disabled = false;
      setMessage('error', "ERR  That code doesn't match. Check the network and try again.");
      input.select();
      return;
    }

    const beforeProgress = await loadProgress();
    const before = missionPercent(beforeProgress, mission);
    const wasReached = checkpointReached(beforeProgress, mission, reached);
    const saved = await recordCheckpoint(mission.id, reached);
    progressNow = saved;
    const now = missionPercent(saved, mission);
    input.value = '';

    if (now >= 100) {
      showResolved(mission);
      $('debrief').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      return;
    }

    submit.disabled = false;
    setStatusBadge('in-progress', now);
    renderCheckpoints(mission, now);
    if (reached === 0 && !wasReached) {
      const next = checkpoints.find((c) => c.percent > 0);
      setMessage('ok', `OK  Start code accepted. Lab started at 0%.${next ? ` Next checkpoint ${next.percent}%.` : ''}`);
    } else if (reached <= before) {
      setMessage('ok', `OK  Checkpoint ${reached}% was already recorded. You are at ${now}%.`);
    } else {
      const next = checkpoints.find((c) => c.percent > now);
      setMessage('ok', `OK  Checkpoint ${reached}% reached.${next ? ` Keep going: next checkpoint ${next.percent}%.` : ''}`);
    }
  });
}

async function init() {
  const id = new URLSearchParams(window.location.search).get('id');
  if (!id) {
    showLoadError('No incident was chosen. Open one from the dashboard.');
    return;
  }

  let mission;
  let missions;
  try {
    missions = await loadMissions();
    mission = missions.find((m) => m.id === id) || null;
  } catch (err) {
    showLoadError(`The incident data could not be loaded. ${err.message}`);
    return;
  }
  if (!mission) {
    showLoadError(`There is no incident with the id "${id}".`);
    return;
  }
  if (mission.status !== 'available') {
    showLoadError(`The ${mission.layer} layer is still locked.`);
    return;
  }

  try {
    const progress = await loadProgress();
    if (isBlocked(progress, mission)) {
      const below = missions.find((m) => m.id === mission.requires);
      showLoadError(`This incident opens once the ${below ? below.layer : 'previous'} layer is restored. Finish that incident first.`);
      return;
    }
    renderMission(mission, progress);
    wireHints(mission);
    wireCodeForm(mission);
  } catch (err) {
    showLoadError(`This incident could not be displayed. ${err.message}`);
  }
}

init().catch((err) => showLoadError(`Something went wrong. ${err.message}`));
