const fields = {
  preset: { label: 'Rule preset', text: 'Chooses the defender morale-loss rules. Updated October rules use 5-point drops above 90% morale, then 2-point drops down to 60%. Historical August rates are for comparison, not the current default.' },
  'drop-above': { label: 'Drop above threshold', text: 'Percentage points of morale lost when a defender wins a battle while above the threshold. For example, a 5-point drop changes 100% morale to 95%. A failed DOV attack consumes an attempt but removes no heart.' },
  'drop-threshold': { label: 'Morale threshold', text: 'The morale percentage where the smaller drop begins. Above this value, use Drop above threshold. At this value or below, use Drop at / below. Every heart lost resets morale to 100%.' },
  'drop-below': { label: 'Drop at or below threshold', text: 'Percentage points of morale lost per successful defense at or below the threshold. Under October rules, 90% becomes 88%, then 86%, down to the 60% floor.' },
  'morale-floor': { label: 'Morale floor', text: 'The lowest defender morale in the model. Repeated failed attacks cannot reduce it below 60%. Losing a heart still resets defender morale to 100%.' },
  'morale-mode': { label: 'Morale-to-power model', options: {
    linear: 'Approximates effective defender power as photographed power multiplied by morale. At 80% morale, a 1B defender is modeled as 800M. This is not a guaranteed game combat formula.',
    lookup: 'Uses your measured power multiplier for every reachable morale level. Enter values in Morale : multiplier, such as 100: 1.00. Optimization is blocked until every required value is supplied.',
    none: 'Models no reduction in defender power from morale loss. Failed attacks therefore cannot make a stronger defender beatable. This is a conservative comparison, not a confirmed game rule.',
  } },
  lookup: { label: 'Morale multiplier lookup', text: 'Enter one morale percentage and effective-power multiplier per line, separated by a colon. For example: 100: 1.00. Every reachable morale value is required; multipliers cannot increase as morale falls.' },
  margin: { label: 'Safety margin', text: 'Extra attacking power required above the modeled defender power. At 5%, an effective 1B defender requires at least 1.05B attacking power. This is a planning buffer, not a 5% chance of winning or losing.' },
  comparison: { label: 'Win comparison', text: 'Power >= threshold allows a win at exact equality after the safety margin is applied. Power > threshold requires strictly greater power. Neither rule simulates heroes, troop composition, or combat randomness.' },
  objective: { label: 'Optimization objective', options: {
    race: 'Tactical objective: clear all enemy stars, then prefer an earlier modeled full clear. While a full clear has not been found, prefer more stars removed. Further tie-breakers are more hearts, fewer attempts, then winning margin. Zero attack cadence gives recovery-only lower bounds, not actual first-clear timing. Final-star game scoring remains separate.',
    stars: 'Prioritizes removing SUN stars, with full clearance of every SUN star as the campaign goal. A squad only loses its stars when its final heart is removed. A limited target scope may prevent a full battlefield clear.',
    hearts: 'Maximizes hearts removed before considering eliminations. Removing some hearts without eliminating the defender removes no stars, so a good hearts-first result may still be a poor match-score result.',
  } },
  'random-trials': { label: 'Random trials per alliance', text: 'Additional seeded target-order trials for DOV and, only when selected, Optimized SUN. Rules-based SUN ignores this setting and makes one deterministic pass. The Attempted plans view records trial statistics and orders; these are strategy experiments, not sampled battle outcomes or win probabilities.' },
  seed: { label: 'Random seed', text: 'Controls repeatable target-order shuffles. The same seed, roster, settings, and trial count reproduce the heuristic trials. A time-limited integer solver may still return a different incumbent depending on available runtime.' },
  'dov-cadence': { label: 'DOV seconds per alliance attack', text: 'Assumed completion interval between consecutive attacks in the fixed global DOV order. This is aggregate alliance cadence, not a per-player battle timer; overlapping attacks are not simulated. Zero means attempt-recovery timing only. Use measured cadence for a more meaningful race comparison.' },
  'sun-cadence': { label: 'SUN seconds per alliance attack', text: 'The same fixed-order completion-cadence assumption for SUN. Zero gives only a recovery lower bound. Neither cadence predicts actual player availability, travel, simultaneous rallies, or combat outcomes.' },
  'optimize-routes': { label: 'Search legal stronghold orders', text: 'Compares sequences within the selected scope, respecting the confirmed unlocks: 4 or 5 before 2; 5 or 6 before 3; 2 or 3 before 1. Stage-clear policy is enforced during search. The route budget controls how many legal orders are screened with heuristics; the selected order receives the full attack search. This is not a global route/time optimality proof.' },
  'route-limit': { label: 'Routes to screen', text: 'Maximum distinct legal stronghold sequences to screen per alliance. The confirmed full six-stronghold OR graph has 176 legal orders; enter 176 or more to screen all of them. A larger budget increases runtime substantially. Route enumeration is not exhaustive attack-sequence optimization: screening still uses heuristics, then refines the best route.' },
  'dependency-mode': { label: 'Prerequisite rule', options: {
    any: 'Confirmed OR-rule: defeating any listed prerequisite unlocks the stronghold. For example, SH3 opens after either SH5 or SH6; the other need not be defeated first.',
    all: 'Hypothetical stricter scenario: every listed prerequisite must fall. This is not the user-confirmed game rule. It is available for a deliberate comparison.',
  } },
  dependencies: { label: 'Stronghold prerequisites', text: 'JSON maps a locked stronghold to its prerequisite options. Confirmed example: {"2":[4,5],"3":[5,6],"1":[2,3]} with Any selected. Omitted entries have no prerequisite. Incomplete scopes or circular graphs are rejected. Manual plans use the confirmed default links.' },
  attempts: { label: 'Attempts per squad', text: 'Maximum attacks available to each separate squad. Ten represents the full event budget: 3 initially, then up to 7 recovered. Lower values test partial availability. A CSV attempt_limit can lower an individual cap; the two squads of one player never pool attempts.' },
  'time-limit': { label: 'Solver limit', text: 'Time budget for the integer solver: DOV and, only when selected, Optimized SUN. Rules-based SUN never invokes this solver. Candidate generation and result processing add time. A longer limit may improve a searched plan but does not guarantee a full clear or prove global optimality.' },
  'extra-dov': { label: 'Extra DOV morale-only players', text: 'Hypothetical extra DOV players used only for weakening morale. Each supplies the selected one or two separate squads with the normal attempt cap. Every scheduled attack is assumed to lose and reduce morale, never remove a heart. They add no defensive squads, hearts, stars, or preparation power.' },
  'extra-sun': { label: 'Extra SUN morale-only players', text: 'The same hypothetical extra-player allowance for SUN in the enemy projection. This count is independent of DOV extras. It changes SUN attack resources only, not SUN defensive stars or power. A manual star-loss scenario does not run this enemy projection.' },
  'helper-squads': { label: 'Squads per added player', options: {
    2: 'Each added player contributes two independent morale-only squads. At ten attempts per squad, one player supplies up to twenty weakening attacks, split into two separate ten-attempt budgets. This is an explicit participation assumption for both alliances.',
    1: 'Each added player contributes one morale-only squad with the selected attempt cap. At ten attempts, one extra player supplies at most ten weakening attacks. This setting applies to DOV and SUN added players.',
  } },
  scope: { label: 'Authorized targets', options: {
    all: 'Fills Stronghold sequence with 6, 3, 1, 4, 5, 2 so all SUN strongholds are in scope. Confirmed prerequisites are enforced. If legal-order search is enabled, this list determines which strongholds to include, and the search may reorder them.',
    primary: 'Fills Stronghold sequence with 6, 3, 1, following the first part of the DOV guide. Strongholds 4, 5, and 2 are excluded. Clearing this limited route does not achieve the goal of removing all SUN stars.',
    custom: 'Keeps the current Stronghold sequence for you to edit. Enter the strongholds leadership wants to include, in order; for example, 6, 3, 1. Omitted strongholds will not be attacked. Selecting Custom alone does not change the list, grant game permissions, or bypass unlocks. With legal-order search on, the search may reorder this selected set.',
  } },
  route: { label: 'Stronghold sequence', text: 'Strongholds in scope, in the preferred order. Enter unique numbers from 1 to 6 separated by commas. Omitted strongholds are excluded. With legal-order search off, this order is used; with search on, the selected set may be reordered. Confirmed OR-links are always enforced in the app.' },
  stages: { label: 'Clear each stage before advancing', text: 'When checked, eliminate every squad in the current stronghold before moving to the next listed one. An uncleared stage blocks later stages. Legal-order search enforces this policy. Unchecking it never bypasses the separately enforced unlock links.' },
  'opponent-strategy': { label: 'SUN strategy', options: {
    rules: 'Default: DOV uses the optimizer, but SUN follows one deterministic rules pass. SUN uses a fixed legal 6/3/1/4/5/2 priority, clears weak defenders first, sends the weakest available winner, and weakens only as needed for a feasible finish. No solver, route search, random trials, or best-of-plan selection. This is a competent simple policy, not an assumption that SUN makes mistakes.',
    optimized: 'Stress test: SUN uses the same multi-start and integer-solver search machinery as DOV, including the selected route-search and trial settings. This is an optimized feasible response, not a proven worst case or SUN\'s known intent.',
  } },
  'counter-scope': { label: 'SUN target scope', options: {
    mirror: 'Uses the same set of target strongholds as DOV, with the same battle assumptions. Rules-based SUN uses its own fixed legal priority and does not copy DOV\'s optimized route. Optimized SUN can search routes when enabled. DOV squads excluded from attacking remain defenders.',
    all: 'Lets the selected SUN strategy attack all six DOV strongholds, even if DOV selected a smaller target scope. All photographed SUN squads participate with the selected extra-player count and the same attempt cap and battle assumptions. This is a scenario, not a forecast or proven worst case.',
    manual: 'Uses the DOV star losses you choose with the slider instead of treating an optimized SUN response as the selected scenario. The final score updates immediately, but the manual number has no attack-by-attack enemy plan behind it.',
  } },
  'tie-break': { label: 'Star-tie assumption', options: {
    snapshot: 'If final stars are equal, compares the full photographed power totals as a proxy for preparation-end garrison power. Those totals are not confirmed official tiebreak values. If power also ties, the later score-timing tiebreak is unknown.',
    us: 'Assumes you have confirmed DOV wins the preparation-power tiebreak. An equal-star finish is then counted as a conditional DOV win.',
    them: 'Assumes you have confirmed SUN wins the preparation-power tiebreak. An equal-star finish is then counted as a conditional DOV loss.',
    unknown: 'Makes no preparation-power assumption. An equal-star finish is reported as unresolved rather than being called a win or loss.',
  } },
  'scenario-loss': { label: 'DOV stars lost to SUN', text: 'Total stars SUN removes from DOV in this scenario, not hearts or attacks. Changing this slider selects Manual response and recalculates the score without rerunning the attack optimizer. It does not represent a probability.' },
  'export-type': { label: 'Export type', text: 'Chooses the download: DOV plan, SUN projected plan, squad usage, defender summaries, full outlook report, or JSON. The report records scenario and model assumptions. SUN attack-order exports require an optimized response, not a manual star-loss scenario.' },
};

export function helpText(id, value = '') {
  const field = fields[id];
  return field?.options?.[value] ?? field?.text ?? '';
}

let active = null;
let listening = false;

function closeHelp() {
  if (!active) return;
  active.tooltip.hidden = true;
  active.button.setAttribute('aria-expanded', 'false');
  active = null;
}

function positionHelp() {
  if (!active) return;
  const { button, tooltip } = active;
  const anchor = button.getBoundingClientRect();
  const box = tooltip.getBoundingClientRect();
  const left = Math.max(12, Math.min(anchor.left, window.innerWidth - box.width - 12));
  const below = anchor.bottom + 9;
  const top = below + box.height <= window.innerHeight - 12 ? below : Math.max(12, anchor.top - box.height - 9);
  tooltip.style.left = `${left}px`;
  tooltip.style.top = `${top}px`;
}

function showHelp(button, tooltip, pinned = false) {
  closeHelp();
  active = { button, tooltip, pinned };
  tooltip.hidden = false;
  tooltip.classList.toggle('pinned', pinned);
  button.setAttribute('aria-expanded', 'true');
  positionHelp();
}

function attachHelp(container, id, label, text, inline = false) {
  let tooltip = document.getElementById(`help-${id}`);
  if (!tooltip) {
    tooltip = document.createElement('div');
    tooltip.id = `help-${id}`;
    tooltip.className = 'control-help';
    tooltip.setAttribute('role', 'tooltip');
    tooltip.hidden = true;
    document.body.append(tooltip);
  }
  tooltip.textContent = text;
  let button = container.querySelector(`[data-help-for="${id}"]`);
  if (!button) {
    button = document.createElement('button');
    button.type = 'button';
    button.className = `help-trigger${inline ? ' inline-help' : ''}`;
    button.dataset.helpFor = id;
    button.setAttribute('aria-label', `Help: ${label}`);
    button.setAttribute('aria-describedby', tooltip.id);
    button.setAttribute('aria-controls', tooltip.id);
    button.setAttribute('aria-expanded', 'false');
    button.innerHTML = '<i data-lucide="circle-question-mark"></i>';
    button.addEventListener('pointerenter', (event) => { if (event.pointerType !== 'touch') showHelp(button, tooltip); });
    button.addEventListener('pointerleave', () => { if (active?.button === button && !active.pinned && document.activeElement !== button) closeHelp(); });
    button.addEventListener('focus', () => showHelp(button, tooltip));
    button.addEventListener('blur', () => { if (active?.button === button) closeHelp(); });
    button.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (active?.button === button && active.pinned) closeHelp();
      else showHelp(button, tooltip, true);
    });
    container.append(button);
  }
  return tooltip;
}

export function installHelp() {
  if (active && !active.button.isConnected) closeHelp();
  const floor = document.querySelector('[aria-label="Morale floor"]');
  if (floor && !floor.id) floor.id = 'morale-floor';
  for (const [id, field] of Object.entries(fields)) {
    const control = document.getElementById(id);
    if (!control) continue;
    const text = helpText(id, control.value);
    control.title = text;
    for (const option of control.options ?? []) option.title = helpText(id, option.value);
    const label = control.closest('label.field, label.check-field');
    if (!label) continue;
    let container = label.parentElement;
    if (!container.classList.contains('help-field')) {
      container = document.createElement('div');
      container.className = `help-field${label.classList.contains('scenario-slider') ? ' help-slider' : ''}`;
      label.before(container);
      container.append(label);
      if (label.classList.contains('field')) {
        const heading = document.createElement('span');
        heading.className = 'help-label';
        for (const node of [...label.childNodes]) if (node.nodeType === Node.TEXT_NODE) heading.append(node);
        label.prepend(heading);
      }
    }
    const tooltip = attachHelp(container, id, field.label, text);
    control.setAttribute('aria-describedby', tooltip.id);
  }
  for (const [kind, label, text] of [
    ['coral', 'Hearts removed', 'Successful attacks remove one heart each. A defender keeps all its stars until its final heart is removed. The denominator is the heart objective for the selected scope and available attack budget.'],
    ['gold', 'Full-clear progress', 'Stars removed from the full SUN roster, not just the selected target scope. The campaign goal is every SUN star. Stars are awarded only when a defending squad is eliminated.'],
    ['green', 'Attacks planned', 'Total scheduled attacks, including both heart-removing wins and failed attacks used to reduce morale. One attack always consumes one attempt from its assigned squad.'],
    ['neutral', 'Attempts in reserve', 'Unused attempts across participating DOV squads. They may be on squads too weak to finish the remaining defenders, so unused attempts do not guarantee more stars. Earliest finish accounts for recovery only, not combat time or availability.'],
  ]) {
    const anchor = document.querySelector(`.metric.${kind} .metric-label`);
    if (anchor) attachHelp(anchor, `metric-${kind}`, label, text, true);
  }
  const status = document.getElementById('plan-status');
  if (status) status.title = 'Full-star-clear goal reached means no SUN stars remain under the model. A scoped optimum applies only to selected targets. Best found does not prove a better plan is impossible. None of these labels guarantees a match win.';
  if (listening) return;
  listening = true;
  document.addEventListener('change', (event) => {
    const field = fields[event.target.id];
    if (!field) return;
    const text = helpText(event.target.id, event.target.value);
    event.target.title = text;
    const tooltip = document.getElementById(`help-${event.target.id}`);
    if (tooltip) tooltip.textContent = text;
    positionHelp();
  });
  document.addEventListener('click', (event) => { if (active && !active.button.contains(event.target) && !active.tooltip.contains(event.target)) closeHelp(); });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && active) {
      closeHelp();
      event.stopImmediatePropagation();
    }
  }, true);
  window.addEventListener('resize', closeHelp);
  document.addEventListener('scroll', (event) => {
    if (!active || active.tooltip.contains(event.target)) return;
    if (active.pinned || document.activeElement === active.button) positionHelp();
    else closeHelp();
  }, true);
}