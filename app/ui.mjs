import Papa from '../.tools/node_modules/papaparse/papaparse.js';
import { createIcons, Castle, Swords, Download, Upload, Play, Square, ChevronLeft, ChevronRight, Search, SlidersHorizontal, X, Heart, Star, Shield, ArrowRight, Check, CircleAlert, RotateCcw, ExternalLink, Users, GitCompareArrows, ListOrdered, FileText, Settings2, CircleCheck, ChartNoAxesCombined, CircleQuestionMark } from '../.tools/node_modules/lucide/dist/esm/lucide.mjs';
import { DEFAULT_CONFIG, PRESETS, moraleLevels, validateConfig, validateSquads } from './engine.mjs';
import { planRows, usageRows, enemyRows, reportMarkdown } from './reporting.mjs';
import { assessPlan, assessRace, counterattackRoster } from './assessment.mjs';
import { renderPlots, renderAttemptPlots, destroyPlots, plotImage } from './plots.mjs';
import { installHelp } from './help.mjs';
import { replayAttempt, attemptRows } from './experiments.mjs';

const icons = { Castle, Swords, Download, Upload, Play, Square, ChevronLeft, ChevronRight, Search, SlidersHorizontal, X, Heart, Star, Shield, ArrowRight, Check, CircleAlert, RotateCcw, ExternalLink, Users, GitCompareArrows, ListOrdered, FileText, Settings2, CircleCheck, ChartNoAxesCombined, CircleQuestionMark };
const $ = (selector) => document.querySelector(selector);
const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]));
const icon = (name, extra = '') => `<i data-lucide="${name}" ${extra}></i>`;
const format = (value) => Number(value).toLocaleString('en-US');
const power = (value) => value === 0 ? 'Morale only' : value >= 1e9 ? `${(value / 1e9).toFixed(3)}B` : `${(value / 1e6).toFixed(1)}M`;
const state = { rows: structuredClone(window.ROSTER), result: null, tab: 'overview', query: '', stronghold: 'all', team: 'us', page: 0, selected: null, worker: null, stale: false, counterScope: 'mirror', scenarioLoss: null, tieBreak: 'snapshot', runSide: 'DOV', uniqueRuns: true, inspected: null };
const refreshIcons = () => createIcons({ icons, attrs: { 'stroke-width': 1.7 } });
const rowById = (id) => state.rows.find((row) => row.id === id) ?? state.result?.attackers.find((row) => row.id === id) ?? state.result?.counterattack?.attackers.find((row) => row.id === id) ?? state.result?.counterattack?.enemies.find((row) => row.id === id);
const name = (row) => row ? escape(row.player.replace(/^\[SUN\]\s*/, '')) : '';
const targetLabel = (row) => row.moraleOnly ? 'Added morale-only attacker' : `SH${row.stronghold} / ${String(row.slot).padStart(2, '0')}`;

document.body.innerHTML = `
  <header class="topbar">
    <a class="brand" href="#" aria-label="Winter Siege home"><span class="brand-icon">${icon('castle')}</span><span>Winter Siege<small>OPERATIONS DESK</small></span></a>
    <div class="matchup"><span class="team-mark dov">DOV</span><span class="versus">vs</span><span class="team-mark sun">SUN</span><span class="snapshot">SCOUTING SNAPSHOT</span></div>
    <div class="header-actions"><button id="settings-toggle" class="icon-button mobile-only" title="Planner settings" aria-label="Planner settings">${icon('sliders-horizontal')}</button><button id="import-button" class="button quiet" title="Import squad CSV">${icon('upload')}<span>Import roster</span></button><button id="run" class="button primary">${icon('play')}<span>Optimize plan</span></button></div>
    <input id="import-file" type="file" accept=".csv,text/csv" hidden>
  </header>
  <div class="workspace">
    <aside class="settings" id="settings">
      <div class="section-title"><h2>Battle parameters</h2><button id="reset" class="icon-button" title="Reset parameters and roster" aria-label="Reset parameters and roster">${icon('rotate-ccw')}</button></div>
      <section><label class="field">Rule preset<select id="preset"><option value="dov">Updated October rules</option><option value="handover">Historical August rates - not current</option></select></label>
      <div class="confirmed">${icon('circle-check')} Morale resets after a heart drop</div>
      <div class="parameter-pair"><label class="field">Drop above threshold<input id="drop-above" type="number" min="1" max="100" value="5"></label><label class="field">Threshold (%)<input id="drop-threshold" type="number" min="61" max="100" value="90"></label></div>
      <div class="parameter-pair"><label class="field">Drop at / below<input id="drop-below" type="number" min="1" max="100" value="2"></label><label class="field">Floor (%)<input value="60" disabled aria-label="Morale floor"></label></div></section>
      <section><label class="field">Morale-to-power model<select id="morale-mode"><option value="linear">Linear approximation - unverified</option><option value="lookup">Calibrated lookup</option><option value="none">No power reduction</option></select></label><div id="lookup-fields" hidden><label class="field">Morale : multiplier<textarea id="lookup" rows="5" spellcheck="false" placeholder="100: 1.00&#10;95: 0.96&#10;90: 0.93"></textarea></label></div>
      <div class="parameter-pair"><label class="field">Safety margin (%)<input id="margin" type="number" min="0" max="100" step="1" value="5"></label><label class="field">Win comparison<select id="comparison"><option value=">=">Power &gt;= threshold</option><option value=">">Power &gt; threshold</option></select></label></div></section>
      <section><label class="field">Objective<select id="objective"><option value="race">Race: full clear, then earlier finish</option><option value="stars">Stars first - final score</option><option value="hearts">Hearts first - comparison</option></select></label><div class="parameter-pair"><label class="field">Attempts / squad<input id="attempts" type="number" min="1" max="10" value="10"></label><label class="field">Solver limit (sec)<input id="time-limit" type="number" min="1" max="30" value="5"></label></div><div class="parameter-pair"><label class="field">Random trials / side<input id="random-trials" type="number" min="0" max="100" step="1" value="12"></label><label class="field">Random seed<input id="seed" type="number" min="0" max="2147483647" step="1" value="42"></label></div><div class="parameter-pair"><label class="field">DOV sec / attack<input id="dov-cadence" type="number" min="0" max="3600" step="1" value="0"></label><label class="field">SUN sec / attack<input id="sun-cadence" type="number" min="0" max="3600" step="1" value="0"></label></div></section>
      <section><label class="field">Authorized targets<select id="scope"><option value="all">All six - full-clear goal</option><option value="primary">DOV primary only: 6 / 3 / 1</option><option value="custom">Custom authorization</option></select></label><label class="field">Stronghold sequence<input id="route" value="6, 3, 1, 4, 5, 2" aria-label="Stronghold sequence"></label><label class="check-field"><input id="stages" type="checkbox" checked>Clear each stage before advancing</label><div class="route-note">Confirmed unlocks: 4 or 5 opens 2; 5 or 6 opens 3; 2 or 3 opens 1.</div></section>
      <section><label class="check-field"><input id="optimize-routes" type="checkbox">Search legal stronghold orders</label><div id="dependency-fields" hidden><label class="field">Routes to screen (max)<input id="route-limit" type="number" min="1" max="720" step="1" value="24"></label><label class="field">Prerequisite rule<select id="dependency-mode"><option value="any">Any listed prerequisite is enough</option><option value="all">All listed prerequisites - scenario</option></select></label><label class="field">Prerequisites (JSON)<textarea id="dependencies" rows="5" spellcheck="false">{"2":[4,5],"3":[5,6],"1":[2,3]}</textarea></label><p class="route-note">User-confirmed OR-links. Later strongholds may open before the entire previous tier is cleared.</p></div></section>
      <section class="morale-only-settings"><h3>Extra morale-only players</h3><div class="parameter-pair"><label class="field">Extra DOV players<input id="extra-dov" type="number" min="0" max="200" step="1" value="0"></label><label class="field">Extra SUN players<input id="extra-sun" type="number" min="0" max="200" step="1" value="0"></label></div><label class="field">Squads per added player<select id="helper-squads"><option value="2">2 independent squads</option><option value="1">1 squad</option></select></label><p class="extra-budget" id="extra-budget"></p></section>
      <div class="roster-count"><span>${icon('users')} Active squads</span><strong id="active-count">120 / 120</strong></div>
      <div class="source-links"><a href="docs/DOV_guide.pdf" target="_blank" rel="noopener">DOV guide ${icon('external-link')}</a><a href="docs/rules_guide.pdf" target="_blank" rel="noopener">Rules guide (older) ${icon('external-link')}</a><a href="docs/winter_siege_optimizer_spec_updated.md" target="_blank" rel="noopener">Updated handover ${icon('external-link')}</a></div>
    </aside>
    <main>
      <div class="page-heading"><div><div class="eyebrow">DOV ALLIANCE / FULL-STAR-CLEAR OBJECTIVE</div><h1>Campaign outlook</h1></div><div id="plan-status" class="status-pill">Ready</div></div>
      <div id="notice" class="notice" role="status">${icon('circle-alert')}<span>Experimental power model. Confirm decay rates and route unlocks in-game.</span></div>
      <section class="outlook-band" id="outlook-band" aria-label="Full plan and match outlook">
        <div id="outlook-summary" aria-live="polite"><h2>Assessing the full battlefield</h2><p>DOV attack plan and an explicit SUN response scenario.</p></div>
        <div class="outlook-controls"><label class="field">SUN strategy<select id="opponent-strategy"><option value="rules">Rules-based - no plan search</option><option value="optimized">Optimized - stress test</option></select></label><label class="field">SUN target scope<select id="counter-scope"><option value="mirror">Same target strongholds as DOV</option><option value="all">All six strongholds</option><option value="manual">Manual DOV star-loss scenario</option></select></label><label class="field">Star-tie assumption<select id="tie-break"><option value="snapshot">Photographed power as prep-end proxy</option><option value="us">DOV wins power tiebreak (confirmed)</option><option value="them">SUN wins power tiebreak (confirmed)</option><option value="unknown">Unknown preparation power</option></select></label><label class="field scenario-slider">DOV stars lost to SUN <output id="scenario-loss-value">Not assessed</output><input id="scenario-loss" type="range" min="0" max="210" step="1" value="0" disabled></label></div>
        <div id="outlook-assumptions" class="outlook-assumptions"></div>
        <div id="race-assessment" class="race-assessment"></div>
      </section>
      <div id="metrics" class="metrics"></div>
      <div class="route-header"><h2>Campaign sequence</h2><span id="runtime"></span></div><div id="campaign" class="campaign"></div>
      <nav class="tabs" aria-label="Planner views">${[['overview','chart-no-axes-combined','Overview & plots'],['attempts','git-compare-arrows','Attempted plans'],['order','list-ordered','Attack order'],['strongholds','castle','Strongholds'],['squads','users','Squads'],['comparison','git-compare-arrows','Baselines'],['rules','file-text','Assumptions']].map(([key, glyph, label]) => `<button data-tab="${key}" class="tab ${key === 'overview' ? 'active' : ''}" aria-selected="${key === 'overview'}">${icon(glyph)}<span>${label}</span></button>`).join('')}</nav>
      <div class="view-toolbar"><label class="search">${icon('search')}<input id="search" type="search" placeholder="Search players or targets" aria-label="Search players or targets"></label><select id="stronghold-filter" aria-label="Filter by stronghold"><option value="all">All strongholds</option>${[1,2,3,4,5,6].map((node) => `<option value="${node}">Stronghold ${node}</option>`).join('')}</select><select id="team-filter" aria-label="Roster team" hidden><option value="us">DOV attackers</option><option value="them">SUN defenders</option></select><div class="export-controls"><select id="export-type" aria-label="Export type"><option value="plan">DOV recommended order CSV</option><option value="enemies">Enemy summary CSV</option><option value="usage">DOV squad usage CSV</option><option value="counter-plan">SUN projected order CSV</option><option value="counter-usage">SUN squad usage CSV</option><option value="attempts">DOV attempted-run statistics CSV</option><option value="counter-attempts">SUN attempted-run statistics CSV</option><option value="report">Full outlook report</option><option value="json">Full result JSON</option></select><button id="export" class="icon-button" title="Download selected export" aria-label="Download selected export">${icon('download')}</button></div></div>
      <div class="content-grid"><section id="view" class="view" aria-live="polite"></section><aside id="detail" class="detail" hidden></aside></div>
      <footer class="footbar"><span id="result-count"></span><div id="pagination" class="pagination"></div></footer>
    </main>
  </div>
  <div id="toast" class="toast" role="alert" hidden></div>`;

function getConfig() {
  const preset = $('#preset').value;
  const lookup = {};
  if ($('#morale-mode').value === 'lookup') for (const line of $('#lookup').value.split(/[\n,]+/).filter((entry) => entry.trim())) {
    const [key, value] = line.split(':').map((entry) => entry.trim());
    if (!key || !value) throw new Error('Lookup entries must be morale: multiplier.');
    lookup[key] = Number(value);
  }
  const config = { ...DEFAULT_CONFIG, ...PRESETS[preset], preset, resetOnHeart: true,
    dropAbove: Number($('#drop-above').value), dropThreshold: Number($('#drop-threshold').value), dropBelow: Number($('#drop-below').value),
    moraleMode: $('#morale-mode').value, lookup, safetyMargin: Number($('#margin').value) / 100,
    comparison: $('#comparison').value, objective: $('#objective').value, attempts: Number($('#attempts').value),
    timeLimit: Number($('#time-limit').value), route: $('#route').value.split(/[,\s]+/).filter(Boolean).map(Number), enforceStages: $('#stages').checked,
    extraDovPlayers: Number($('#extra-dov').value), extraSunPlayers: Number($('#extra-sun').value), helperSquadsPerPlayer: Number($('#helper-squads').value),
    randomTrials: Number($('#random-trials').value), seed: Number($('#seed').value), dovAttackSeconds: Number($('#dov-cadence').value), sunAttackSeconds: Number($('#sun-cadence').value),
    optimizeRoutes: $('#optimize-routes').checked, routeLimit: Number($('#route-limit').value), enforceDependencies: true, dependencyMode: $('#optimize-routes').checked ? $('#dependency-mode').value : 'any',
    dependencies: $('#optimize-routes').checked ? JSON.parse($('#dependencies').value) : DEFAULT_CONFIG.dependencies,
    opponentStrategy: $('#opponent-strategy').value };
  if (config.optimizeRoutes) config.enforceStages = true;
  if (!Number.isInteger(config.seed) || config.seed < 0 || config.seed > 2147483647) throw new Error('Random seed must be a whole number between 0 and 2147483647.');
  if (![config.dropAbove, config.dropBelow, config.dropThreshold].every(Number.isInteger) || config.dropAbove < 1 || config.dropAbove > 100 || config.dropBelow < 1 || config.dropBelow > 100 || config.dropThreshold < 61 || config.dropThreshold > 100) throw new Error('Check morale drop values and threshold.');
  if (!Number.isFinite(config.timeLimit) || config.timeLimit < 1 || config.timeLimit > 30) throw new Error('Solver limit must be 1-30 seconds.');
  validateConfig(config);
  return config;
}

function showError(message) {
  $('#toast').textContent = message;
  $('#toast').hidden = false;
  window.clearTimeout(state.toastTimer);
  state.toastTimer = window.setTimeout(() => { $('#toast').hidden = true; }, 9000);
}

function updateRosterCount() {
  const active = state.rows.filter((row) => row.team === 'us' && row.active !== false).length;
  const total = state.rows.filter((row) => row.team === 'us').length;
  const perPlayer = Number($('#helper-squads').value);
  const attempts = Number($('#attempts').value);
  const dov = Math.max(0, Number($('#extra-dov').value)) * perPlayer;
  const sun = Math.max(0, Number($('#extra-sun').value)) * perPlayer;
  $('#active-count').textContent = `${active} / ${total}${dov ? ` + ${dov} extra` : ''}`;
  $('#extra-budget').textContent = `DOV: ${dov} extra squads / ${dov * attempts} attempts. SUN: ${sun} extra squads / ${sun * attempts} attempts. No extra defensive hearts or stars.`;
}

function markStale() {
  state.inspected = null;
  state.revision = (state.revision ?? 0) + 1;
  state.stale = true;
  $('#plan-status').textContent = 'Inputs changed';
  $('#plan-status').className = 'status-pill warning';
  $('#export').disabled = true;
  updateRosterCount();
  renderOutlook();
  document.querySelectorAll('[data-chart-export]').forEach((button) => { button.disabled = true; });
}

function setBusy(busy) {
  $('#run').innerHTML = `${icon(busy ? 'square' : 'play')}<span>${busy ? 'Cancel' : 'Optimize plan'}</span>`;
  $('#run').classList.toggle('running', busy);
  $('#import-button').disabled = busy;
  $('#export').disabled = busy || !state.result || state.stale;
  $('#counter-scope').disabled = busy;
  $('#opponent-strategy').disabled = busy;
  $('#tie-break').disabled = busy;
  $('#scenario-loss').disabled = busy || !state.result || state.stale;
  document.querySelectorAll('[data-chart-export]').forEach((button) => { button.disabled = busy || state.stale; });
  refreshIcons();
}

function optimizePlan() {
  if (state.worker) {
    state.worker.terminate(); state.worker = null; markStale(); setBusy(false); return;
  }
  try {
    const config = getConfig();
    const revision = state.revision ?? 0;
    const rows = state.rows.filter((row) => row.team === 'them' || row.active !== false);
    validateSquads(rows);
    const blob = new Blob([window.WORKER_SOURCE], { type: 'text/javascript' });
    const url = URL.createObjectURL(blob);
    const worker = new Worker(url);
    URL.revokeObjectURL(url);
    state.worker = worker;
    setBusy(true);
    $('#plan-status').textContent = 'Calculating';
    $('#plan-status').className = 'status-pill calculating';
    renderOutlook();
    worker.onmessage = ({ data }) => {
      if (data.type === 'progress') $('#runtime').textContent = data.message;
      else if (data.type === 'result') {
        state.result = data.result; state.stale = revision !== (state.revision ?? 0); state.page = 0; state.inspected = null;
        worker.terminate(); state.worker = null; setBusy(false); render();
      } else {
        worker.terminate(); state.worker = null; markStale(); setBusy(false); showError(data.message);
      }
    };
    worker.onerror = (error) => { worker.terminate(); state.worker = null; markStale(); setBusy(false); showError(error.message || 'Optimizer could not start.'); };
    worker.postMessage({ rows, config, defenseRows: state.rows, counterScope: state.counterScope });
  } catch (error) { showError(error.message); }
}

function currentAssessment() {
  if (!state.result) return null;
  const starsLost = state.counterScope === 'manual' ? state.scenarioLoss : state.result.counterattack?.scope === state.counterScope ? state.result.counterattack.stars : null;
  return assessPlan(state.rows, state.result, { starsLost, tieBreak: state.tieBreak });
}

function renderOutlook() {
  const assessment = currentAssessment();
  const summary = $('#outlook-summary');
  const band = $('#outlook-band');
  if (!assessment) {
    summary.innerHTML = `<h2>${state.worker ? 'Planning the full-star-clear campaign' : 'Full battlefield not yet assessed'}</h2><p>DOV attack plan and an explicit SUN response scenario.</p>`;
    return;
  }
  const outdated = state.stale || !!state.worker;
  const labels = { win: 'Conditional DOV win', loss: 'Conditional DOV loss', unresolved: 'Star tie - outcome unresolved', unknown: 'Match outlook unknown' };
  const title = state.worker ? 'Recalculating campaign and response' : state.stale ? 'Assessment out of date' : labels[assessment.outcome];
  band.className = `outlook-band ${outdated ? 'outdated' : assessment.outcome}`;
  const score = outdated ? '-' : assessment.dovRemaining ?? '?';
  const tieNote = assessment.tied ? assessment.tieWinner ? `${assessment.tieWinner === 'us' ? 'DOV' : 'SUN'} wins the assumed preparation-power tiebreak` : 'Preparation-power or score-timing tiebreak is unknown' : 'Final stars remaining in the selected response scenario';
  summary.innerHTML = `<div class="outlook-heading"><div><div class="eyebrow">FULL CAMPAIGN ASSESSMENT / CONDITIONAL SCENARIO</div><h2>${escape(title)}</h2><p>${escape(outdated ? 'Recalculate after input changes; previous projections are not current.' : tieNote)}</p></div><div class="scoreboard" aria-label="Projected stars remaining"><span><small>DOV</small><strong>${score}</strong></span><b>:</b><span><small>SUN</small><strong>${outdated ? '-' : assessment.sunRemaining}</strong></span></div></div><div class="goal-row"><div><span class="goal-label">Remove every SUN star</span><strong>${assessment.starsRemoved}<small> / ${assessment.start.them}</small></strong></div><div class="goal-status ${assessment.fullClear ? 'complete' : ''}">${icon(assessment.fullClear ? 'circle-check' : 'circle-alert')}<span>${assessment.fullClear ? 'Full-star-clear goal reached' : `${assessment.sunRemaining} SUN stars still standing - goal incomplete`}</span></div><div class="loss-allowance"><span>DOV star-loss allowance to win</span><strong>${assessment.maxLossToWin < 0 ? 'None' : `Up to ${assessment.maxLossToWin}`}</strong></div></div>`;
  $('#scenario-loss').max = assessment.start.us;
  $('#scenario-loss').value = assessment.lost ?? 0;
  $('#scenario-loss').disabled = outdated;
  $('#scenario-loss-value').textContent = assessment.lost === null ? 'Not assessed' : `${assessment.lost} / ${assessment.start.us}`;
  const counter = state.result.counterattack;
  const strategy = counter?.strategy === 'rules'
    ? 'One deterministic pass: fixed legal route, weakest defenders first, weakest suitable winner, and only enough weakening for a feasible finish. No solver, route search, random trials, or selection among candidate plans.'
    : 'Optimized SUN stress test: the same search machinery as DOV, not a proven worst case.';
  const response = state.counterScope === 'manual' ? 'Manual DOV star-loss scenario; no opponent intent is inferred.' : counter?.scope === state.counterScope ? `DOV uses the optimizer. SUN: ${strategy} SUN route: ${counter.route.map((node) => `SH${node}`).join(' / ')}. All photographed SUN squads participate with the selected extra-player count, attempt cap, and battle assumptions. This scenario is not SUN\'s known strategy.` : state.result.counterattackError ? `SUN response unavailable: ${state.result.counterattackError}` : 'SUN response has not been assessed for this scenario.';
  const tieAssumption = state.tieBreak === 'snapshot' ? `Preparation-power proxy: DOV ${power(assessment.powers.us)} versus SUN ${power(assessment.powers.them)}. Photograph totals are not confirmed preparation-end tiebreak values.` : state.tieBreak === 'unknown' ? 'Preparation-power tiebreak is unknown; equal stars are unresolved.' : `${state.tieBreak === 'us' ? 'DOV' : 'SUN'} is assumed to win the preparation-power tiebreak.`;
  const helpers = `Added morale-only players in this result: DOV ${state.result.config.extraDovPlayers ?? 0}, SUN ${state.result.config.extraSunPlayers ?? 0}; ${state.result.config.helperSquadsPerPlayer ?? 2} separate squads each. Assumed losses only; no added defenders or stars.`;
  $('#outlook-assumptions').innerHTML = `<p>${escape(response)}</p><p>${escape(helpers)}</p><p>${escape(tieAssumption)} No statistical win probability is available; morale scaling and attack cadence remain assumptions.</p>`;
  state.result.outlook = { ...assessment, scenario: state.counterScope, outdated, responseAssumption: response, tieAssumption };
  const race = assessRace(state.result, state.counterScope === 'manual' ? null : state.result.counterattack);
  state.result.race = race;
  const timing = (hour) => hour === null ? 'No full clear found' : `+${hour.toFixed(2)}h`;
  const raceLabels = { unassessed: 'SUN race not assessed', 'neither-clears': 'Neither selected plan clears all stars', 'sun-only-clear': 'Only SUN has a full-clear plan', 'dov-only-clear': 'Only DOV has a full-clear plan', 'same-modeled-time': 'Both clear at the same modeled time', 'dov-earlier': 'DOV clears earlier in this model', 'sun-earlier': 'SUN clears earlier in this model' };
  $('#race-assessment').innerHTML = `<h3>First-clear race: ${outdated ? 'assessment out of date' : raceLabels[race.status]}</h3><div class="race-times"><span>DOV <strong>${outdated ? '-' : timing(race.dovClearHour)}</strong></span><span>SUN <strong>${outdated ? '-' : timing(race.sunClearHour)}</strong></span></div><p>${escape(race.explanation)}</p><p>${escape(race.gameRuleCaveat)}</p>`;
}

function renderOverview() {
  $('#pagination').innerHTML = '';
  $('#result-count').textContent = 'Full battlefield / all six strongholds / model predictions';
  const result = state.result;
  const assessment = currentAssessment();
  if (!result || !assessment) {
    $('#view').innerHTML = `<div class="empty">${icon('chart-no-axes-combined')}<h3>Building campaign assessment</h3></div>`;
    return;
  }
  const plots = [
    ['stars', 'Full-star-clear progress', `${assessment.sunRemaining} SUN stars remain across all six strongholds.`],
    ['outlook', 'Win / loss boundary', `An outright star lead requires DOV to lose no more than ${assessment.maxLossForLead < 0 ? 'zero stars; the current attack plan cannot create a lead' : assessment.maxLossForLead + ' stars'}. Equal remaining stars invoke tiebreak rules.`],
    ['progress', 'Campaign progress by attack', `${result.hearts} hearts and ${result.stars} stars removed over ${result.attemptsUsed} attacks.`],
    ['attacks', 'Attack cost by stronghold', `${result.failures} attacks reduce morale without removing a heart; ${result.hearts} remove hearts.`],
  ];
  const counter = state.counterScope !== 'manual' && result.counterattack?.scope === state.counterScope ? result.counterattack : null;
  if (counter) plots.push(['comparison', 'Projected star removal by side', `DOV removes ${result.stars} SUN stars; SUN removes ${counter.stars} DOV stars under the selected modeled response.`]);
  const response = `<div class="response-summary"><div><h3>DOV optimized offense</h3><strong>${result.stars}<small> stars removed</small></strong><p>${result.hearts} hearts / ${format(result.attemptsUsed)} attacks / ${assessment.sunRemaining} SUN stars retained</p></div><div><h3>${counter?.strategy === 'rules' ? 'SUN rules-based offense' : 'SUN projected offense'}</h3><strong>${assessment.lost ?? '?'}<small> DOV stars removed</small></strong><p>${counter ? `${counter.hearts} hearts / ${format(counter.attemptsUsed)} attacks / ${assessment.dovRemaining} DOV stars retained` : 'Manual or unavailable response; no attack-by-attack projection.'}</p></div></div>`;
  $('#view').innerHTML = `<div class="plan-verdict"><h2>${assessment.fullClear ? 'Full-star-clear schedule found' : `Full clear not yet achieved: ${assessment.sunRemaining} SUN stars remain`}</h2><p>${result.primaryProven ? assessment.fullClear ? 'The all-stars objective is reached under the configured model. This does not by itself guarantee the match outcome.' : 'The selected target scope is exhausted, but the full battlefield is not cleared. Additional strongholds must be included.' : 'This is the best feasible plan found, not proof that the remaining stars are impossible to remove.'}</p><ul>${assessment.notes.map((note) => `<li>${escape(note)}</li>`).join('')}</ul></div>${response}<div class="plot-grid">${plots.map(([id, title, caption]) => `<section class="plot-section"><div class="plot-heading"><h3>${title}</h3><button class="icon-button" data-chart-export="${id}" title="Download ${title.toLowerCase()} plot" aria-label="Download ${title.toLowerCase()} plot" ${state.stale ? 'disabled' : ''}>${icon('download')}</button></div><div class="plot-frame"><canvas id="plot-${id}" role="img" aria-label="${escape(title + '. ' + caption)}">${escape(caption)}</canvas></div><p class="plot-caption">${escape(caption)}</p></section>`).join('')}</div><div class="battlefield-heading"><h2>Remaining SUN defenses</h2><span>Zero stars remaining is the campaign goal</span></div><div class="table-scroll"><table><thead><tr><th>Stronghold</th><th>Scope</th><th>Squads cleared</th><th>Hearts left</th><th>Stars left</th><th>Attacks spent</th></tr></thead><tbody>${assessment.phases.map((phase) => `<tr><td><button class="text-button" data-node="${phase.stronghold}">Stronghold ${phase.stronghold}</button></td><td>${phase.authorized ? 'Included' : 'Outside selected scope'}</td><td>${phase.cleared} / ${phase.targets}</td><td>${phase.heartsRemaining}</td><td class="${phase.starsRemaining ? 'stars-standing' : 'stars-cleared'}">${phase.starsRemaining}</td><td>${phase.wins + phase.losses}</td></tr>`).join('')}</tbody></table></div>`;
  renderPlots(result, assessment);
}

function renderMetrics() {
  const result = state.result;
  const hearts = result?.hearts ?? 0;
  const totalHearts = result?.upperHearts ?? state.rows.filter((row) => row.team === 'them').reduce((sum, row) => sum + row.hearts, 0);
  const stars = result?.stars ?? 0;
  const totalStars = state.rows.filter((row) => row.team === 'them' && row.hearts > 0).reduce((sum, row) => sum + row.stars, 0);
  $('#metrics').innerHTML = [
    ['heart', 'Hearts removed', `${hearts}<span> / ${totalHearts}</span>`, `${result?.eliminated ?? 0} squads eliminated`, 'coral'],
    ['star', 'Full-clear progress', `${stars}<span> / ${totalStars}</span>`, `${totalStars - stars} SUN stars still standing`, 'gold'],
    ['swords', 'Attacks planned', format(result?.attemptsUsed ?? 0), `${format(result?.failures ?? 0)} morale-reduction attacks`, 'green'],
    ['shield', 'Attempts in reserve', format(result?.unused ?? 0), `Earliest finish +${result?.earliestFinish ?? 0}h`, 'neutral'],
  ].map(([glyph, label, value, note, color]) => `<div class="metric ${color}"><div class="metric-label">${icon(glyph)}${label}</div><div class="metric-value">${value}</div><div class="metric-note">${note}</div></div>`).join('');
  if (!result) { $('#campaign').innerHTML = ''; return; }
  $('#plan-status').textContent = state.stale ? 'Inputs changed' : stars === totalStars ? 'Full-star-clear goal reached' : result.primaryProven ? 'Scoped optimum / full clear incomplete' : 'Best found / full clear incomplete';
  $('#plan-status').className = `status-pill ${!state.stale && stars === totalStars ? 'success' : 'warning'}`;
  $('#runtime').textContent = `${((result.runtimeMs + (result.counterattack?.runtimeMs ?? 0)) / 1000).toFixed(2)}s / ${format(result.patterns)} DOV patterns`;
  $('#notice').className = `notice ${result.config.moraleMode === 'lookup' ? 'calibrated' : ''}`;
  $('#notice').innerHTML = `${icon('circle-alert')}<span>${escape(result.warnings[0])} Heart drops reset morale. Confirmed OR-links are enforced; attack cadence remains an assumption.</span>`;
  $('#campaign').innerHTML = result.config.route.map((node, index) => {
    const targets = result.enemies.filter((enemy) => enemy.stronghold === node);
    const cleared = targets.filter((enemy) => enemy.remaining === 0).length;
    const starsRemoved = targets.filter((enemy) => enemy.remaining === 0).reduce((sum, enemy) => sum + enemy.stars, 0);
    return `<button class="campaign-stage ${cleared === targets.length ? 'complete' : ''}" data-node="${node}" title="Filter Stronghold ${node}"><span class="stage-number">${String(index + 1).padStart(2, '0')}</span><span><strong>Stronghold ${node}</strong><small>${cleared} / ${targets.length} cleared</small></span><span class="stage-stars">${icon('star')}${starsRemoved}</span></button>${index < result.config.route.length - 1 ? `<span class="route-arrow">${icon('arrow-right')}</span>` : ''}`;
  }).join('');
}

function matches(row) {
  const query = state.query.toLowerCase();
  return (state.stronghold === 'all' || (!row.moraleOnly && row.stronghold === Number(state.stronghold))) && (!query || `${row.player} ${row.id} ${targetLabel(row)}`.toLowerCase().includes(query));
}

function pageRows(rows, pageSize = 25) {
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  state.page = Math.min(state.page, pages - 1);
  const start = state.page * pageSize;
  $('#result-count').textContent = rows.length ? `${format(start + 1)}-${format(Math.min(start + pageSize, rows.length))} of ${format(rows.length)}` : 'No matching records';
  $('#pagination').innerHTML = pages > 1 ? `<button class="icon-button" data-page="-1" title="Previous page" aria-label="Previous page" ${state.page === 0 ? 'disabled' : ''}>${icon('chevron-left')}</button><span>${state.page + 1} / ${pages}</span><button class="icon-button" data-page="1" title="Next page" aria-label="Next page" ${state.page >= pages - 1 ? 'disabled' : ''}>${icon('chevron-right')}</button>` : '';
  return rows.slice(start, start + pageSize);
}

function renderOrder() {
  const plan = state.inspected?.result ?? state.result;
  const sun = state.inspected?.side === 'SUN';
  const rows = (plan?.history ?? []).filter((action) => {
    const attacker = rowById(action.attackerId);
    const enemy = rowById(action.enemyId);
    return (state.stronghold === 'all' || enemy.stronghold === Number(state.stronghold)) && (!state.query || `${attacker.player} ${enemy.player} ${targetLabel(enemy)}`.toLowerCase().includes(state.query.toLowerCase()));
  });
  const visible = pageRows(rows);
  $('#view').innerHTML = rows.length ? `<div class="table-scroll"><table><thead><tr><th>#</th><th>${sun ? 'SUN' : 'DOV'} attacker</th><th>${sun ? 'DOV' : 'SUN'} target</th><th>Result</th><th>Morale</th><th>Hearts</th><th>Earliest</th></tr></thead><tbody>${visible.map((action) => {
    const attacker = rowById(action.attackerId);
    const enemy = rowById(action.enemyId);
    return `<tr class="clickable ${state.selected === enemy.id ? 'selected' : ''}" data-target="${escape(enemy.id)}" tabindex="0"><td class="order-number">${action.order}</td><td><strong>${name(attacker)}</strong><small>S${attacker.squad} <span class="dot">/</span> ${power(attacker.power)} <span class="dot">/</span> hit ${action.squadAttempt}</small></td><td><strong>${name(enemy)}</strong><small>${targetLabel(enemy)} <span class="dot">/</span> ${power(enemy.power)}</small></td><td><span class="outcome ${action.won ? 'win' : 'weaken'}">${icon(action.won ? 'heart' : 'swords')}${action.won ? action.heartsAfter === 0 ? 'Eliminate' : 'Heart' : 'Weaken'}</span></td><td class="numeric">${action.moraleBefore}<span class="muted"> &rarr; </span>${action.moraleAfter}%</td><td class="numeric">${action.heartsBefore}<span class="muted"> &rarr; </span>${action.heartsAfter}</td><td class="numeric">+${action.earliestHour}h</td></tr>`;
  }).join('')}</tbody></table></div>` : `<div class="empty">${icon('list-ordered')}<h3>${state.result ? 'No matching attacks' : 'Preparing attack plan'}</h3></div>`;
  if (state.inspected) {
    const banner = document.createElement('div');
    banner.className = 'trial-banner';
    banner.innerHTML = `<div><strong>Inspecting ${state.inspected.side} / ${escape(state.inspected.attempt.label)}</strong><p>${plan.stars} stars / ${plan.hearts} hearts / ${plan.attemptsUsed} attacks. Headline outlook remains the recommendation, not this trial.</p></div><button class="button quiet" id="download-trial">${icon('download')}Export this order</button><button class="button quiet" id="close-trial">Recommended order</button>`;
    $('#view').prepend(banner);
  }
}

function renderAttempts() {
  const result = state.runSide === 'SUN' ? state.result?.counterattack : state.result;
  $('#result-count').textContent = 'Deterministic strategy trials, not probabilities of winning';
  $('#pagination').innerHTML = '';
  if (!result?.attemptedPlans?.length) { $('#view').innerHTML = '<div class="attempt-toolbar"><label class="field">Alliance<select id="attempt-side"><option value="DOV">DOV attacks</option><option value="SUN" selected>SUN projected attacks</option></select></label></div><div class="empty"><h3>No attempted plans available for this side</h3></div>'; return; }
  const stats = result.attemptStatistics;
  const attempts = result.attemptedPlans.filter((run) => !state.uniqueRuns || !run.duplicateOf);
  const visible = pageRows(attempts);
  const stat = (value) => Number(value).toFixed(1).replace(/\.0$/, '');
  const search = result.routeSearch;
  const strategyNote = state.runSide === 'SUN' && result.strategy === 'rules' ? 'SUN is rules-based: one fixed pass, so only one run is expected. Switch SUN strategy to Optimized stress test to compare searched SUN candidates.' : 'Multiple candidate plans are evaluated under the selected search settings.';
  $('#view').innerHTML = `<div class="attempt-toolbar"><label class="field">Alliance<select id="attempt-side"><option value="DOV" ${state.runSide === 'DOV' ? 'selected' : ''}>DOV attacks</option><option value="SUN" ${state.runSide === 'SUN' ? 'selected' : ''}>SUN projected attacks</option></select></label><label class="check-field"><input id="unique-runs" type="checkbox" ${state.uniqueRuns ? 'checked' : ''}>Distinct orders only</label><span>${stats.generated} trials / ${stats.duplicates} duplicate orders</span></div><div class="attempt-stats"><div><span>Distinct orders</span><strong>${stats.unique}</strong></div><div><span>Stars: min / median / max</span><strong>${stats.minStars} / ${stat(stats.medianStars)} / ${stats.maxStars}</strong></div><div><span>Mean / standard deviation</span><strong>${stat(stats.meanStars)} / ${stat(stats.standardDeviation)}</strong></div><div><span>Full clears found</span><strong>${stats.fullClears} / ${stats.unique}</strong></div></div><div class="trial-notes"><p>These are outcomes of different valid attack orders under the same deterministic model, not repeated random battles or a win probability. Duplicate traces are excluded from distribution statistics.</p>${search ? `<p>Route search examined ${search.examined} of ${search.totalLegal} legal sequences. ${escape(search.note)}</p>` : '<p>Stronghold order is fixed for this run. Enable legal-order search to compare different dependency-valid routes.</p>'}</div><div class="plot-grid"><section class="plot-section"><div class="plot-heading"><h3>Distribution of stars removed</h3></div><div class="plot-frame"><canvas id="plot-run-distribution" role="img" aria-label="Distribution of stars removed by distinct attempted orders"></canvas></div></section><section class="plot-section"><div class="plot-heading"><h3>Attack cost versus stars removed</h3></div><div class="plot-frame"><canvas id="plot-run-cost" role="img" aria-label="Attack cost versus stars removed for attempted orders"></canvas></div></section></div><div class="table-scroll"><table><thead><tr><th>Trial / method</th><th>Sequence</th><th>Stars</th><th>Hearts</th><th>Attacks / losses</th><th>Full-clear time</th><th>Seed</th><th>Order</th></tr></thead><tbody>${visible.map((run) => `<tr class="${run.id === result.recommendedRunId ? 'recommended' : ''}"><td><strong>${escape(run.label)}</strong><small>${escape(run.id)}${run.id === result.recommendedRunId ? ' / recommended' : ''}${run.duplicateOf ? ' / duplicate of ' + escape(run.duplicateOf) : ''}</small></td><td>${run.route.join(' / ')}</td><td>${run.stars}</td><td>${run.hearts}</td><td>${run.attacks} / ${run.failures}</td><td>${run.fullClear ? '+' + run.clearHour.toFixed(2) + 'h' : 'No full clear'}</td><td>${run.seed}</td><td><button class="button quiet" data-inspect-run="${escape(run.id)}">${icon('list-ordered')}Inspect</button></td></tr>`).join('')}</tbody></table></div>`;
  const explanation = document.createElement('p');
  explanation.textContent = strategyNote;
  if (state.runSide === 'SUN' && result.strategy === 'rules') $('#view .trial-notes').lastElementChild.textContent = 'SUN deliberately uses a fixed legal priority. DOV trial-count and route-search settings do not optimize this rules-based opponent.';
  $('#view .trial-notes').prepend(explanation);
  renderAttemptPlots(result);
}

function safeLocalPath(value) {
  return typeof value === 'string' && /^data\/[a-zA-Z0-9_./-]+\.(png|jpg|jpeg)$/i.test(value) && !value.includes('..') ? value : '';
}

function renderStrongholds() {
  const rows = (state.result?.enemies ?? []).filter((enemy) => matches(enemy));
  const visible = pageRows(rows, 12);
  $('#view').innerHTML = `<div class="defender-grid">${visible.map((enemy) => `<button class="defender-card ${state.selected === enemy.id ? 'selected' : ''}" data-target="${escape(enemy.id)}"><div class="defender-title"><span>${targetLabel(enemy)}</span><span class="tiny-status ${enemy.remaining === 0 ? 'cleared' : ''}">${enemy.remaining === 0 ? 'Cleared' : `${enemy.remaining} hearts`}</span></div>${safeLocalPath(enemy.card_image) ? `<img src="${escape(enemy.card_image)}" alt="${escape(enemy.player)} squad card" loading="lazy">` : '<div class="no-image">No card crop</div>'}<div class="defender-name">${name(enemy)}</div><div class="defender-footer"><span>${power(enemy.power)}</span><span>${icon('star')}${enemy.stars}</span></div></button>`).join('')}</div>`;
}

function renderSquads() {
  const rows = [...state.rows, ...(state.team === 'us' ? state.result?.attackers.filter((row) => row.moraleOnly) ?? [] : [])].filter((row) => row.team === state.team && matches(row));
  const visible = pageRows(rows);
  $('#view').innerHTML = `<div class="table-scroll"><table><thead><tr><th>${state.team === 'us' ? 'Active' : 'Slot'}</th><th>Player</th><th>Squad</th><th>Power</th><th>Hearts</th><th>Stars</th><th>Plan usage</th></tr></thead><tbody>${visible.map((row) => {
    const usage = state.result?.attackers.find((attacker) => attacker.id === row.id);
    return `<tr><td>${row.moraleOnly ? 'Assumed' : state.team === 'us' ? `<input type="checkbox" data-active="${escape(row.id)}" ${row.active !== false ? 'checked' : ''} aria-label="Activate ${escape(row.player)} squad ${row.squad}">` : row.slot}</td><td><button class="text-button" data-target="${escape(row.id)}">${name(row)}</button><small>${targetLabel(row)}</small></td><td>S${row.squad}</td><td>${row.moraleOnly ? '<span class="morale-only-role">Assumed loss only</span>' : `<input class="power-input" data-power="${escape(row.id)}" type="number" min="1" step="1" value="${row.power}" aria-label="Power for ${escape(row.player)} squad ${row.squad}">`}</td><td>${row.hearts}</td><td>${row.stars}</td><td>${usage ? `${usage.used} / ${usage.attempt_limit ?? state.result.config.attempts}` : '-'}</td></tr>`;
  }).join('')}</tbody></table></div>`;
}

function renderComparison() {
  const result = state.result;
  $('#pagination').innerHTML = '';
  $('#result-count').textContent = 'Same battle model, independent squad budgets';
  if (!result) { $('#view').innerHTML = ''; return; }
  const labels = { dov: 'DOV tier reservations', strongest: 'Strongest targets first', weakening: 'Weakening then finishing', greedy: 'Greedy target order', value: 'Star-value order' };
  $('#view').innerHTML = `<div class="table-scroll"><table><thead><tr><th>Strategy</th><th>Hearts</th><th>Stars</th><th>Eliminated</th><th>Attempts</th><th>Progress</th></tr></thead><tbody><tr class="recommended"><td><strong>Recommended plan</strong><small>Multi-start + pattern MILP</small></td><td>${result.hearts}</td><td>${result.stars}</td><td>${result.eliminated}</td><td>${result.attemptsUsed}</td><td>${result.primaryProven ? 'Primary upper bound reached' : 'Best found'}</td></tr>${result.benchmarks.map((item) => `<tr><td><strong>${labels[item.strategy] || escape(item.strategy)}</strong></td><td>${item.hearts}</td><td>${item.stars}</td><td>${item.eliminated}</td><td>${item.attempts}</td><td>${item.blockedAt ? `Blocked at SH${item.blockedAt}` : 'Sequence completed'}</td></tr>`).join('')}</tbody></table></div><div class="analysis-note"><h3>DOV budget interpretation</h3><p>The baseline enforces the guide's provisional power-tier reservations. Unused allocations carry forward. The recommended plan can override them; it does not pool squad budgets.</p><p>${escape(result.solverStatus)}. The primary bound gap is ${(result.boundGap * 100).toFixed(1)}% against a relaxed upper bound. Minimum attempts and secondary objectives are not proven optimal.</p></div>`;
}

function renderRules() {
  const result = state.result;
  const config = result?.config ?? DEFAULT_CONFIG;
  $('#pagination').innerHTML = '';
  $('#result-count').textContent = 'User-confirmed mechanics take precedence';
  const entries = [
    ['Heart reset', 'Confirmed by you: morale resets to 100% after every heart drop.'],
    ['Morale decay', `${config.dropAbove} points above ${config.dropThreshold}%; ${config.dropBelow} points at or below it. Floor 60%.`],
    ['Battle outcome', `Attacker power ${config.comparison} effective defender power multiplied by ${(1 + config.safetyMargin).toFixed(2)}. ${config.moraleMode === 'linear' ? 'Displayed power multiplied by morale is a scalar approximation, not a guaranteed combat formula.' : config.moraleMode === 'lookup' ? 'Multipliers use your calibrated lookup.' : 'Morale has no modeled combat benefit.'}`],
    ['Scoring', 'A win removes one heart. A failed attack retains the heart and reduces morale. All squad stars are removed on its final heart.'],
    ['Budget', `Up to ${config.attempts} attempts per squad; CSV attempt_limit can set a lower individual cap. Three initially; one per two hours, up to seven recovered. Budgets never pool.`],
    ['Sequence', `${config.route.map((node) => `SH${node}`).join(' → ')}. ${config.enforceStages ? 'Each stage must be fully cleared before advancing.' : 'Stage gating is disabled by leadership.'} Confirmed OR-links: 4/5 before 2, 5/6 before 3, 2/3 before 1.`],
    ['Objective', config.objective === 'race' ? 'Lexicographic: full battlefield clear; stars removed; earlier full-clear time; hearts removed; fewer attacks; winning margin. Timing uses configured alliance attack cadence plus attempt recovery. Candidate comparisons do not prove globally fastest clearance.' : `${config.objective === 'hearts' ? 'Hearts, then eliminations' : 'Stars, then hearts and eliminations'}, then winning-margin preference and fewer attacks. Secondary objectives are not globally proven.`],
    ['Unmodeled factors', 'Rally strength, travel and battle duration, player availability, enemy counterattacks, heroes, troops, and combat variance. Photographed garrison powers are used as attacking powers.'],
    ['SUN strategy', state.result?.counterattack?.strategy === 'rules' ? 'Single deterministic rules pass: fixed legal route, weakest defenders first, weakest suitable finisher, enough weakening only when needed. No solver, random trials, route search, or best-of-plan selection.' : 'Optimized SUN stress test. Same optimizer machinery as DOV, not known enemy intent or a certified worst case.'],
  ];
  $('#view').innerHTML = `<div class="assumptions"><h2>Model & provenance</h2><dl>${entries.map(([term, description]) => `<div><dt>${escape(term)}</dt><dd>${escape(description)}</dd></div>`).join('')}</dl><h3>Morale progression</h3><div class="morale-strip">${moraleLevels(config).map((value) => `<span>${value}%</span>`).join('')}</div><h3>Source priority</h3><p>The updated October handover supersedes the older handover and August guide thresholds. Heart reset is user-confirmed; photographed hearts and stars are authoritative. Historical rates are retained only for scenario comparison.</p></div>`;
}

function renderDetail() {
  const panel = $('#detail');
  const row = rowById(state.selected);
  if (!row) { panel.hidden = true; return; }
  panel.hidden = false;
  const plan = state.inspected?.result ?? state.result;
  const outcome = plan?.enemies.find((enemy) => enemy.id === row.id);
  const actions = plan?.history.filter((action) => action.enemyId === row.id || action.attackerId === row.id) ?? [];
  if (row.moraleOnly) {
    const usage = plan.attackers.find((attacker) => attacker.id === row.id);
    panel.innerHTML = `<div class="detail-heading"><span>HYPOTHETICAL MORALE-ONLY ATTACKER</span><button class="icon-button" id="close-detail" title="Close card" aria-label="Close card">${icon('x')}</button></div><h2>${name(row)}</h2><p class="muted">Squad ${row.squad} / ${usage.used} of ${state.result.config.attempts} attempts used</p><p class="review-note">No measured power or card crop. This squad is assumed to lose each scheduled battle and reduce defender morale. It cannot remove hearts and contributes no defensive hearts, stars, or preparation power.</p><h3>Assigned attacks</h3><div class="mini-history">${actions.map((action) => `<div><span class="history-dot"></span><span><strong>#${action.order} ${targetLabel(rowById(action.enemyId))}</strong><small>Morale ${action.moraleBefore}% → ${action.moraleAfter}%</small></span></div>`).join('') || '<p class="muted">No assigned attacks</p>'}</div>`;
    $('.content-grid').classList.add('with-detail');
    return;
  }
  panel.innerHTML = `<div class="detail-heading"><span>${row.team === 'us' ? 'DOV SQUAD' : 'SUN DEFENDER'}</span><button class="icon-button" id="close-detail" title="Close card" aria-label="Close card">${icon('x')}</button></div><h2>${name(row)}</h2><p class="muted">${targetLabel(row)} / Squad ${row.squad}</p>${safeLocalPath(row.card_image) ? `<a href="${escape(row.card_image)}" target="_blank" rel="noopener"><img class="card-crop" src="${escape(row.card_image)}" alt="Original card for ${escape(row.player)}"></a>` : '<div class="no-image">No card crop supplied</div>'}<dl class="detail-stats"><div><dt>Squad power</dt><dd>${format(row.power)}</dd></div><div><dt>Hearts</dt><dd>${outcome ? outcome.remaining : row.hearts} / ${row.hearts}</dd></div><div><dt>Stars</dt><dd>${row.stars}</dd></div><div><dt>Planned attacks</dt><dd>${actions.length}</dd></div></dl>${row.review_notes ? `<p class="review-note">${escape(row.review_notes)}</p>` : ''}${safeLocalPath(row.source_screenshot) ? `<a class="source-link" href="${escape(row.source_screenshot)}" target="_blank" rel="noopener">Source screenshot ${icon('external-link')}</a>` : ''}<h3>Attack history</h3><div class="mini-history">${actions.length ? actions.map((action) => `<div><span class="history-dot ${action.won ? 'win' : ''}"></span><span><strong>#${action.order} ${row.team === 'them' ? name(rowById(action.attackerId)) : targetLabel(rowById(action.enemyId))}</strong><small>${action.won ? 'Heart removed' : 'Morale reduction'} / ${action.moraleBefore}% → ${action.moraleAfter}%</small></span></div>`).join('') : '<p class="muted">No assigned attacks</p>'}</div>`;
  $('.content-grid').classList.add('with-detail');
}

function render() {
  destroyPlots();
  updateRosterCount();
  renderMetrics();
  renderOutlook();
  $('h1').textContent = state.tab === 'overview' ? 'Campaign outlook' : 'Attack planner';
  $('#team-filter').hidden = state.tab !== 'squads';
  const records = ['order', 'strongholds', 'squads'].includes(state.tab);
  $('#search').closest('.search').hidden = !records;
  $('#stronghold-filter').hidden = !records;
  $('#search').disabled = !records;
  $('#stronghold-filter').disabled = !records;
  ({ overview: renderOverview, attempts: renderAttempts, order: renderOrder, strongholds: renderStrongholds, squads: renderSquads, comparison: renderComparison, rules: renderRules })[state.tab]();
  $('.content-grid').classList.toggle('with-detail', !!state.selected);
  renderDetail(); installHelp(); refreshIcons();
}

function download(content, file, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a'); link.href = url; link.download = file;
  document.body.append(link); link.click(); link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportResult() {
  const result = state.result;
  if (!result || state.stale) return;
  const kind = $('#export-type').value;
  if (kind === 'attempts' || kind === 'counter-attempts') {
    const selected = kind === 'attempts' ? result : result.counterattack;
    if (!selected?.attemptedPlans) return showError('No attempted-run statistics are available for this side.');
    return download('\uFEFF' + Papa.unparse(attemptRows(selected), { escapeFormulae: true }), kind === 'attempts' ? 'dov-attempted-plans.csv' : 'sun-attempted-plans.csv', 'text/csv;charset=utf-8');
  }
  if (kind.startsWith('counter-')) {
    if (!result.counterattack || state.counterScope === 'manual') return showError('No simulated SUN attack sequence is available for a manual star-loss scenario.');
    const records = kind === 'counter-plan' ? planRows(result.counterattack, counterattackRoster(state.rows)) : usageRows(result.counterattack);
    return download('\uFEFF' + Papa.unparse(records, { escapeFormulae: true }), kind === 'counter-plan' ? 'sun-projected-plan.csv' : 'sun-squad-usage.csv', 'text/csv;charset=utf-8');
  }
  if (kind === 'json') return download(JSON.stringify(result, null, 2), 'winter-siege-result.json', 'application/json');
  if (kind === 'report') return download(reportMarkdown(result), 'optimization-report.md', 'text/markdown');
  const rows = kind === 'plan' ? planRows(result, state.rows) : kind === 'usage' ? usageRows(result) : enemyRows(result, state.rows);
  download('\uFEFF' + Papa.unparse(rows, { escapeFormulae: true }), `${kind === 'plan' ? 'optimized-plan' : kind === 'usage' ? 'squad-usage' : 'enemy-summary'}.csv`, 'text/csv;charset=utf-8');
}

$('#run').addEventListener('click', optimizePlan);
$('#export').addEventListener('click', exportResult);
$('#settings-toggle').addEventListener('click', () => $('#settings').classList.toggle('mobile-open'));
$('#import-button').addEventListener('click', () => $('#import-file').click());
$('#import-file').addEventListener('change', async (event) => {
  const file = event.target.files[0]; if (!file) return;
  try {
    const parsed = Papa.parse(await file.text(), { header: true, skipEmptyLines: true });
    if (parsed.errors.length) throw new Error(parsed.errors[0].message);
    const rows = parsed.data.map((row) => ({ ...row, stronghold: Number(row.stronghold), slot: Number(row.slot), squad: Number(row.squad), power: Number(row.power), hearts: Number(row.hearts), stars: Number(row.stars), ...(row.attempt_limit !== undefined && row.attempt_limit !== '' ? { attempt_limit: Number(row.attempt_limit) } : {}), ...(row.morale !== undefined && row.morale !== '' ? { morale: Number(row.morale) } : {}), id: `${row.team}-${row.stronghold}-${row.slot}`, active: true }));
    validateSquads(rows); state.rows = rows; state.result = null; state.selected = null; markStale(); render(); optimizePlan();
  } catch (error) { showError(`Import rejected: ${error.message}`); }
  event.target.value = '';
});
$('#preset').addEventListener('change', () => {
  const preset = PRESETS[$('#preset').value];
  $('#drop-above').value = preset.dropAbove; $('#drop-below').value = preset.dropBelow; $('#drop-threshold').value = preset.dropThreshold;
});
$('#scope').addEventListener('change', () => {
  if ($('#scope').value !== 'custom') $('#route').value = $('#scope').value === 'all' ? '6, 3, 1, 4, 5, 2' : '6, 3, 1';
});
$('#morale-mode').addEventListener('change', () => { $('#lookup-fields').hidden = $('#morale-mode').value !== 'lookup'; });
$('#optimize-routes').addEventListener('change', () => {
  const enabled = $('#optimize-routes').checked;
  $('#dependency-fields').hidden = !enabled;
  $('#stages').disabled = enabled;
  if (enabled) $('#stages').checked = true;
});
$('#settings').addEventListener('change', markStale);
$('#settings').addEventListener('input', markStale);
$('#reset').addEventListener('click', () => window.location.reload());
$('#search').addEventListener('input', (event) => { state.query = event.target.value; state.page = 0; render(); });
$('#stronghold-filter').addEventListener('change', (event) => { state.stronghold = event.target.value; state.page = 0; render(); });
$('#team-filter').addEventListener('change', (event) => { state.team = event.target.value; state.page = 0; render(); });
$('#counter-scope').addEventListener('change', (event) => {
  state.counterScope = event.target.value;
  if (state.counterScope === 'manual') {
    state.scenarioLoss = state.result?.counterattack?.stars ?? Number($('#scenario-loss').value);
    render();
  } else {
    state.scenarioLoss = null;
    markStale();
    optimizePlan();
  }
});
$('#opponent-strategy').addEventListener('change', () => {
  markStale();
  if (state.counterScope !== 'manual') optimizePlan();
  else render();
});
$('#tie-break').addEventListener('change', (event) => { state.tieBreak = event.target.value; render(); });
$('#scenario-loss').addEventListener('input', (event) => {
  state.scenarioLoss = Number(event.target.value);
  state.counterScope = 'manual';
  $('#counter-scope').value = 'manual';
  renderOutlook();
  if (state.tab === 'overview') renderOverview();
  refreshIcons();
});
document.addEventListener('click', (event) => {
  const tab = event.target.closest('[data-tab]');
  const target = event.target.closest('[data-target]');
  const page = event.target.closest('[data-page]');
  const node = event.target.closest('[data-node]');
  const plot = event.target.closest('[data-chart-export]');
  const inspect = event.target.closest('[data-inspect-run]');
  if (inspect && !state.stale && !state.worker) {
    const result = state.runSide === 'SUN' ? state.result.counterattack : state.result;
    const attempt = result.attemptedPlans.find((run) => run.id === inspect.dataset.inspectRun);
    const rows = state.runSide === 'SUN' ? counterattackRoster(state.rows) : state.rows;
    state.inspected = { side: state.runSide, attempt, result: replayAttempt(rows, result, attempt) };
    state.tab = 'order'; state.page = 0; state.stronghold = 'all'; state.query = ''; state.selected = null;
    $('#stronghold-filter').value = 'all'; $('#search').value = '';
    document.querySelectorAll('[data-tab]').forEach((item) => { item.classList.toggle('active', item.dataset.tab === 'order'); item.setAttribute('aria-selected', item.dataset.tab === 'order'); });
    render();
  }
  if (event.target.closest('#close-trial')) { state.inspected = null; state.page = 0; render(); }
  if (event.target.closest('#download-trial') && state.inspected && !state.stale) {
    const rows = state.inspected.side === 'SUN' ? counterattackRoster(state.rows) : state.rows;
    download('\uFEFF' + Papa.unparse(planRows(state.inspected.result, rows), { escapeFormulae: true }), `${state.inspected.side.toLowerCase()}-${state.inspected.attempt.id}.csv`, 'text/csv;charset=utf-8');
  }
  if (tab) { state.tab = tab.dataset.tab; state.page = 0; state.selected = null; document.querySelectorAll('[data-tab]').forEach((item) => { item.classList.toggle('active', item === tab); item.setAttribute('aria-selected', item === tab); }); render(); }
  if (target) { state.selected = target.dataset.target; render(); }
  if (page) { state.page += Number(page.dataset.page); render(); }
  if (node) {
    state.stronghold = String(node.dataset.node); $('#stronghold-filter').value = state.stronghold; state.page = 0;
    if (state.tab === 'overview') {
      state.tab = 'strongholds';
      document.querySelectorAll('[data-tab]').forEach((item) => { item.classList.toggle('active', item.dataset.tab === state.tab); item.setAttribute('aria-selected', item.dataset.tab === state.tab); });
    }
    render();
  }
  if (plot && !state.stale && !state.worker) {
    const image = plotImage(plot.dataset.chartExport);
    if (image) { const link = document.createElement('a'); link.href = image; link.download = `winter-siege-${plot.dataset.chartExport}.png`; document.body.append(link); link.click(); link.remove(); }
  }
  if (event.target.closest('#close-detail')) { state.selected = null; render(); }
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && event.target.matches('tr[data-target]')) { state.selected = event.target.dataset.target; render(); }
  if (event.key === 'Escape') { state.selected = null; render(); }
});
document.addEventListener('change', (event) => {
  if (event.target.id === 'attempt-side') { state.runSide = event.target.value; state.page = 0; render(); }
  if (event.target.id === 'unique-runs') { state.uniqueRuns = event.target.checked; state.page = 0; render(); }
  if (event.target.dataset.active) { rowById(event.target.dataset.active).active = event.target.checked; markStale(); }
  if (event.target.dataset.power) {
    const value = Number(event.target.value);
    if (!Number.isSafeInteger(value) || value <= 0) { showError('Power must be a positive whole number.'); event.target.value = rowById(event.target.dataset.power).power; return; }
    rowById(event.target.dataset.power).power = value; markStale();
  }
});
render();
window.setTimeout(optimizePlan, 50);