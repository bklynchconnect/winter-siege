import { DEFAULT_DEPENDENCIES, validateDependencies, dependenciesSatisfied } from './routes.mjs';

export const PRESETS = {
  dov: { label: 'Updated October rules', dropThreshold: 90, dropAbove: 5, dropBelow: 2, resetOnHeart: true },
  handover: { label: 'Historical August rates (not current)', dropThreshold: 80, dropAbove: 10, dropBelow: 5, resetOnHeart: true },
};

export const DEFAULT_CONFIG = {
  ...PRESETS.dov, preset: 'dov', moraleMode: 'linear', lookup: {}, safetyMargin: 0.05,
  comparison: '>=', attempts: 10, initialAttempts: 3, recoveryHours: 2,
  moraleFloor: 60, objective: 'race', route: [6, 3, 1, 4, 5, 2], enforceStages: true,
  seed: 42, budgetPolicy: 'flexible', timeLimit: 5,
  extraDovPlayers: 0, extraSunPlayers: 0, helperSquadsPerPlayer: 2, attackingSide: 'DOV',
  randomTrials: 12, dovAttackSeconds: 0, sunAttackSeconds: 0,
  optimizeRoutes: false, routeLimit: 24, dependencies: DEFAULT_DEPENDENCIES, dependencyMode: 'any',
  opponentStrategy: 'rules',
};

export function moraleAfterDefense(morale, config) {
  return Math.max(config.moraleFloor, morale - (morale > config.dropThreshold ? config.dropAbove : config.dropBelow));
}

export function moraleLevels(config) {
  const levels = [100];
  while (levels.at(-1) > config.moraleFloor) {
    const next = moraleAfterDefense(levels.at(-1), config);
    if (next >= levels.at(-1)) throw new Error('Morale must decrease toward its floor.');
    levels.push(next);
  }
  return levels;
}

export function validateConfig(config) {
  if (!Number.isInteger(config.attempts) || config.attempts < 1 || config.attempts > 10) throw new Error('Attempts must be between 1 and 10 per squad.');
  for (const key of ['extraDovPlayers', 'extraSunPlayers']) if (!Number.isInteger(config[key] ?? 0) || (config[key] ?? 0) < 0 || (config[key] ?? 0) > 200) throw new Error('Extra morale-only players must be whole numbers from 0 to 200 for each alliance.');
  if (![1, 2].includes(config.helperSquadsPerPlayer ?? 2)) throw new Error('Each added player must have one or two morale-only squads.');
  if (!['DOV', 'SUN'].includes(config.attackingSide ?? 'DOV')) throw new Error('Invalid attacking alliance.');
  if (!['rules', 'optimized'].includes(config.opponentStrategy ?? 'rules')) throw new Error('SUN strategy must be rules-based or optimized.');
  if (!Number.isInteger(config.randomTrials ?? 12) || (config.randomTrials ?? 12) < 0 || (config.randomTrials ?? 12) > 100) throw new Error('Random trials must be a whole number from 0 to 100 per alliance.');
  if (!Number.isInteger(config.routeLimit ?? 24) || (config.routeLimit ?? 24) < 1 || (config.routeLimit ?? 24) > 720) throw new Error('Route screening limit must be a whole number from 1 to 720.');
  for (const key of ['dovAttackSeconds', 'sunAttackSeconds']) if (!Number.isFinite(config[key] ?? 0) || (config[key] ?? 0) < 0 || (config[key] ?? 0) > 3600) throw new Error('Attack cadence must be between 0 and 3600 seconds per alliance attack.');
  if (!Number.isFinite(config.safetyMargin) || config.safetyMargin < 0 || config.safetyMargin > 1) throw new Error('Safety margin must be between 0% and 100%.');
  if (![config.dropAbove, config.dropBelow, config.dropThreshold, config.moraleFloor].every(Number.isInteger) || config.dropAbove <= 0 || config.dropBelow <= 0 || config.moraleFloor < 1 || config.moraleFloor > 99 || config.dropThreshold <= config.moraleFloor || config.dropThreshold > 100) throw new Error('Invalid morale thresholds or drop sizes.');
  if (!['race', 'hearts', 'stars'].includes(config.objective)) throw new Error('Unsupported optimization objective.');
  if (!['>=', '>'].includes(config.comparison)) throw new Error('Unsupported battle comparison.');
  if (!['linear', 'lookup', 'none'].includes(config.moraleMode)) throw new Error('Choose a morale-power model.');
  if (!Array.isArray(config.route) || !config.route.length || new Set(config.route).size !== config.route.length || config.route.some((node) => !Number.isInteger(node) || node < 1 || node > 6)) throw new Error('Route must contain unique stronghold numbers from 1 to 6.');
  if (config.optimizeRoutes || config.enforceDependencies) validateDependencies(config.route, config.dependencies ?? DEFAULT_DEPENDENCIES, config.dependencyMode ?? 'any');
  if (config.moraleMode === 'lookup') {
    let previous = Infinity;
    for (const morale of moraleLevels(config)) {
      const value = Number(config.lookup[morale]);
      if (config.lookup[morale] === '' || !Number.isFinite(value) || value <= 0 || value > 1 || value > previous) throw new Error(`Missing or invalid multiplier for ${morale}% morale. Multipliers must not increase as morale falls.`);
      if (morale === 100 && value !== 1) throw new Error('The 100% morale multiplier must be 1.');
      previous = value;
    }
  }
}

export function attemptLimit(attacker, config) {
  const limit = attacker.attempt_limit ?? config.attempts;
  if (!Number.isInteger(limit) || limit < 0 || limit > config.attempts) throw new Error(`Invalid attempt_limit for ${attacker.id}: maximum ${config.attempts}.`);
  return limit;
}

export function withMoraleOnlyPlayers(rows, config) {
  const side = config.attackingSide ?? 'DOV';
  const players = (side === 'SUN' ? config.extraSunPlayers : config.extraDovPlayers) ?? 0;
  const squads = config.helperSquadsPerPlayer ?? 2;
  const expanded = rows.filter((row) => !(row.synthetic === true && row.moraleOnly === true));
  for (let player = 1; player <= players; player++) for (let squad = 1; squad <= squads; squad++) {
    expanded.push({ id: `morale-${side.toLowerCase()}-${player}-${squad}`, player: `${side} morale player ${player}`,
      squad, team: 'us', stronghold: 1, slot: 2000 + (player - 1) * squads + squad,
      power: 0, hearts: 0, stars: 0, moraleOnly: true, synthetic: true,
      card_image: '', source_screenshot: '', review_notes: 'Hypothetical attacker: assumed to lose and reduce morale only. Not a defending squad.' });
  }
  return expanded;
}

export function effectivePower(enemy, morale, config) {
  const multiplier = config.moraleMode === 'none' ? 1 : config.moraleMode === 'linear' ? morale / 100 : Number(config.lookup[morale]);
  if (!Number.isFinite(multiplier)) throw new Error(`No calibrated multiplier for ${morale}% morale.`);
  return enemy.power * multiplier;
}

export function attackerWins(attacker, enemy, morale, config) {
  if (attacker.moraleOnly === true) return false;
  const threshold = effectivePower(enemy, morale, config) * (1 + config.safetyMargin);
  return config.comparison === '>' ? attacker.power > threshold : attacker.power >= threshold;
}

export function dovBudgets(power, attempts = 10) {
  const budget = power < 400e6 ? [6, 2, 2] : power < 600e6 ? [4, 3, 3] : power < 800e6 ? [2, 3, 5] : power <= 1500e6 ? [0, 2, 8] : [0, 0, 10];
  return budget.map((value) => Math.floor(value * attempts / 10));
}

export function validateSquads(rows) {
  const seen = new Set();
  for (const row of rows) {
    if (typeof row.id !== 'string' || !row.id.trim()) throw new Error('Each squad needs a nonempty ID.');
    if (typeof row.player !== 'string' || !row.player.trim()) throw new Error(`Missing player name for ${row.id}.`);
    if (!Number.isInteger(row.squad) || row.squad < 1 || row.squad > 2) throw new Error(`Squad number must be 1 or 2 for ${row.id}.`);
    if (!['us', 'them'].includes(row.team)) throw new Error('Each row needs team us or them.');
    if (!Number.isInteger(row.stronghold) || row.stronghold < 1 || row.stronghold > 6 || !Number.isInteger(row.slot) || row.slot < 1) throw new Error('Invalid stronghold or slot.');
    if (!Number.isSafeInteger(row.power) || (row.moraleOnly === true ? row.power !== 0 : row.power <= 0)) throw new Error(`Invalid power for ${row.id}.`);
    if (row.moraleOnly === true && (row.team !== 'us' || row.hearts !== 0 || row.stars !== 0)) throw new Error('Morale-only squads must be attackers with no defensive hearts or stars.');
    if (!Number.isInteger(row.hearts) || row.hearts < 0 || !Number.isInteger(row.stars) || row.stars < 0) throw new Error(`Invalid hearts or stars for ${row.id}.`);
    if (seen.has(row.id)) throw new Error(`Duplicate squad ID: ${row.id}.`);
    seen.add(row.id);
  }
  if (!rows.some((row) => row.team === 'us') || !rows.some((row) => row.team === 'them')) throw new Error('Both us and them squads are required.');
}

export function simulate(rows, actions, config) {
  validateConfig(config);
  rows = withMoraleOnlyPlayers(rows, config);
  validateSquads(rows);
  const attackers = new Map(rows.filter((row) => row.team === 'us').map((row) => [row.id, { ...row, used: 0 }]));
  const enemies = new Map(rows.filter((row) => row.team === 'them').map((row) => [row.id, { ...row, remaining: row.hearts, morale: row.morale ?? 100 }]));
  for (const attacker of attackers.values()) attemptLimit(attacker, config);
  for (const enemy of enemies.values()) if (!Number.isInteger(enemy.morale) || enemy.morale < config.moraleFloor || enemy.morale > 100) throw new Error(`Invalid morale for ${enemy.id}.`);
  const history = [];
  let time = 0;
  const attackSeconds = (config.attackingSide === 'SUN' ? config.sunAttackSeconds : config.dovAttackSeconds) ?? 0;
  for (const action of actions) {
    if (!action || typeof action.attackerId !== 'string' || typeof action.enemyId !== 'string') throw new Error('Malformed attack: attackerId and enemyId are required.');
    const attacker = attackers.get(action.attackerId);
    const enemy = enemies.get(action.enemyId);
    if (!attacker || !enemy) throw new Error('Unknown attacking or defending squad.');
    if (attacker.used >= attemptLimit(attacker, config)) throw new Error(`Attack budget exceeded: ${attacker.id}.`);
    if (enemy.remaining <= 0) throw new Error(`Attack against eliminated squad: ${enemy.id}.`);
    if (attacker.moraleOnly === true && enemy.morale === config.moraleFloor) throw new Error('Morale-only attacks cannot weaken a defender already at the morale floor.');
    if (!config.route.includes(enemy.stronghold)) throw new Error('Target is outside the authorized route.');
    if (config.optimizeRoutes || config.enforceDependencies) {
      const cleared = new Set(config.route.filter((node) => [...enemies.values()].some((target) => target.stronghold === node) && [...enemies.values()].filter((target) => target.stronghold === node).every((target) => target.remaining === 0)));
      if (!dependenciesSatisfied(enemy.stronghold, cleared, config.dependencies ?? DEFAULT_DEPENDENCIES, config.dependencyMode ?? 'any')) throw new Error(`Prerequisite strongholds must be cleared before SH${enemy.stronghold}.`);
    }
    if (config.enforceStages) {
      const stage = config.route.indexOf(enemy.stronghold);
      for (const previous of config.route.slice(0, stage)) {
        if ([...enemies.values()].some((target) => target.stronghold === previous && target.remaining > 0)) throw new Error(`SH${previous} must be cleared before SH${enemy.stronghold} under the selected sequencing policy.`);
      }
    }
    const powerBefore = effectivePower(enemy, enemy.morale, config);
    const moraleBefore = enemy.morale;
    const heartsBefore = enemy.remaining;
    const won = attackerWins(attacker, enemy, enemy.morale, config);
    attacker.used++;
    time = Math.max(time, Math.max(0, attacker.used - config.initialAttempts) * config.recoveryHours) + attackSeconds / 3600;
    let starsRemoved = 0;
    if (won) {
      enemy.remaining--;
      if (!enemy.remaining) starsRemoved = enemy.stars;
      if (config.resetOnHeart) enemy.morale = 100;
    } else enemy.morale = moraleAfterDefense(enemy.morale, config);
    history.push({ order: history.length + 1, attackerId: attacker.id, enemyId: enemy.id, won,
      moraleBefore, moraleAfter: enemy.morale, heartsBefore, heartsAfter: enemy.remaining,
      effectivePowerBefore: powerBefore, effectivePowerAfter: effectivePower(enemy, enemy.morale, config),
      margin: attacker.moraleOnly === true ? null : attacker.power / powerBefore - 1,
      moraleOnly: attacker.moraleOnly === true, starsRemoved, earliestHour: time, squadAttempt: attacker.used });
  }
  const targetEnemies = [...enemies.values()].filter((enemy) => config.route.includes(enemy.stronghold));
  const hearts = targetEnemies.reduce((sum, enemy) => sum + enemy.hearts - enemy.remaining, 0);
  const stars = targetEnemies.reduce((sum, enemy) => sum + (enemy.hearts > 0 && enemy.remaining === 0 ? enemy.stars : 0), 0);
  const winningMargins = history.filter((attack) => attack.won).map((attack) => attack.margin);
  const fullClear = [...enemies.values()].every((enemy) => enemy.remaining === 0);
  return { history, attackers: [...attackers.values()], enemies: [...enemies.values()], hearts, stars,
    fullClear, clearHour: fullClear ? time : null,
    eliminated: targetEnemies.filter((enemy) => enemy.hearts > 0 && enemy.remaining === 0).length,
    minWinningMargin: winningMargins.length ? Math.min(...winningMargins) : 0,
    attemptsUsed: history.length, unused: [...attackers.values()].reduce((sum, attacker) => sum + attemptLimit(attacker, config) - attacker.used, 0),
    failures: history.filter((attack) => !attack.won).length, earliestFinish: time };
}