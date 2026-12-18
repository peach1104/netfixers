// Main menu: "Start shift" becomes "Continue shift" once the player has progress.
import { loadMissions } from './data.js?v=6';
import { loadProgress, overallPercent } from './progress.js?v=6';

async function init() {
  const progress = await loadProgress();
  const hasProgress = progress.started.length > 0 || Object.keys(progress.percent).length > 0;
  if (!hasProgress) return;

  document.getElementById('start-btn').textContent = 'Continue shift';
  try {
    const percent = overallPercent(progress, await loadMissions());
    document.getElementById('resume-note').textContent = `Network ${percent}% restored`;
  } catch {
    /* the button still works without the figure */
  }
}

init();
