import { DEFAULT_CONFIG, validateConfig, validateSquads, moraleLevels, moraleAfterDefense, attackerWins, dovBudgets, simulate, attemptLimit } from './engine.mjs';

function randomGenerator(seed) {
  return () => {
    seed |= 0;
    seed = seed + 0x6D2B79F5 | 0;
    let value = Math.imul(seed ^ seed >>> 15, 1 | seed);
    value = value + Math.imul(value ^ value >>> 7, 61 | value) ^ value;
    return ((value ^ value >>> 14) >>> 0) / 4294967296;
  };
}

function stageCapacity(attacker, used, stronghold, config, dov) {
  const limit = attemptLimit(attacker, config);
  if (!dov) return limit - used;
  const stage = [6, 3, 1].indexOf(stronghold);
  if (stage < 0) return limit - used;
  const allowance = dovBudgets(attacker.power, config.attempts).slice(0, stage + 1).reduce((sum, value) => sum + value, 0);
  return Math.max(0, Math.min(limit - used, allowance - used));
}

function targetPattern(attackers, enemy, available, stopMorale, config) {
  const remaining = [...available];
  const actions = [];
  let hearts = 0;
  let morale = enemy.morale ?? 100;
  for (let heart = 0; heart < enemy.hearts; heart++) {
    const saved = [...remaining];
    const start = actions.length;
    while (true) {
      let finisher = attackers.findIndex((attacker, index) => remaining[index] > 0 && attackerWins(attacker, enemy, morale, config));
      if (config.strongestFirst) for (let index = attackers.length - 1; index >= 0; index--) {
        if (remaining[index] > 0 && attackerWins(attackers[index], enemy, morale, config)) { finisher = index; break; }
      }
      const weakener = attackers.findIndex((attacker, index) => remaining[index] > 0 && !attackerWins(attacker, enemy, morale, config));
      if (finisher >= 0 && (morale <= stopMorale || weakener < 0)) {
        remaining[finisher]--;
        actions.push({ attackerId: attackers[finisher].id, enemyId: enemy.id });
        hearts++;
        if (config.resetOnHeart && hearts < enemy.hearts) morale = 100;
        break;
      }
      const next = moraleAfterDefense(morale, config);
      if (weakener < 0 || next === morale) {
        if (finisher >= 0) {
          remaining[finisher]--;
          actions.push({ attackerId: attackers[finisher].id, enemyId: enemy.id });
          hearts++;
          if (config.resetOnHeart && hearts < enemy.hearts) morale = 100;
          break;
        }
        remaining.splice(0, remaining.length, ...saved);
        actions.length = start;
        return { enemyId: enemy.id, actions, hearts, stars: 0, eliminated: 0, usage: available.map((value, index) => value - remaining[index]) };
      }
      remaining[weakener]--;
      actions.push({ attackerId: attackers[weakener].id, enemyId: enemy.id });
      morale = next;
    }
  }
  return { enemyId: enemy.id, actions, hearts, stars: enemy.stars, eliminated: 1, usage: available.map((value, index) => value - remaining[index]) };
}

function resultScore(result, objective) {
  return objective === 'stars'
    ? [result.stars, result.hearts, result.eliminated, result.minWinningMargin, -result.attemptsUsed]
    : [result.hearts, result.eliminated, result.minWinningMargin, -result.attemptsUsed];
}

function better(left, right, objective) {
  if (!right) return true;
  const leftScore = resultScore(left, objective);
  const rightScore = resultScore(right, objective);
  for (let index = 0; index < leftScore.length; index++) {
    if (leftScore[index] !== rightScore[index]) return leftScore[index] > rightScore[index];
  }
  return false;
}

function construct(rows, config, policy, seed, collect, powerPrice = 0.65) {
  const attackers = rows.filter((row) => row.team === 'us').sort((left, right) => left.power - right.power || left.id.localeCompare(right.id));
  const used = attackers.map(() => 0);
  const actions = [];
  const random = randomGenerator(seed);
  const levels = moraleLevels(config);
  let blockedAt = null;
  for (const stronghold of config.route) {
    let targets = rows.filter((row) => row.team === 'them' && row.stronghold === stronghold && row.hearts > 0);
    if (policy === 'strongest' || policy === 'weakening') targets.sort((left, right) => right.power - left.power);
    else if (policy === 'value') targets.sort((left, right) => right.stars / right.hearts - left.stars / left.hearts || left.power - right.power);
    else if (policy === 'random') targets = targets.map((enemy) => ({ enemy, rank: random() })).sort((left, right) => left.rank - right.rank).map(({ enemy }) => enemy);
    else targets.sort((left, right) => left.power - right.power);
    let eliminated = 0;
    for (const enemy of targets) {
      const available = attackers.map((attacker, index) => stageCapacity(attacker, used[index], stronghold, config, policy === 'dov'));
      let candidate = null;
      const stops = policy === 'strongest' || policy === 'dov' ? [100] : policy === 'weakening' ? [60, 100] : levels;
      for (const stop of stops) {
        const pattern = targetPattern(attackers, enemy, available, stop, { ...config, strongestFirst: policy === 'strongest' });
        if (pattern.hearts) collect?.(pattern, attackers);
        const cost = pattern.actions.length + pattern.usage.reduce((sum, count, index) => sum + count * (attackers[index].power / 1e9) ** 3 * (policy === 'random' ? powerPrice * (0.5 + random() * 1.5) : powerPrice), 0);
        const score = [pattern.hearts, pattern.eliminated, -cost];
        if (!candidate || score.some((value, index) => value !== candidate.score[index] && score.slice(0, index).every((previous, before) => previous === candidate.score[before]) && value > candidate.score[index])) candidate = { ...pattern, score };
      }
      if (candidate?.hearts) {
        actions.push(...candidate.actions);
        candidate.usage.forEach((value, index) => { used[index] += value; });
        eliminated += candidate.eliminated;
      }
    }
    if (eliminated < targets.length && config.enforceStages) { blockedAt = stronghold; break; }
  }
  return { ...simulate(rows, actions, config), label: policy, blockedAt };
}

function selectPatterns(rows, config, patterns, solve) {
  const attackers = rows.filter((row) => row.team === 'us').sort((left, right) => left.power - right.power || left.id.localeCompare(right.id));
  const targets = rows.filter((row) => row.team === 'them' && config.route.includes(row.stronghold) && row.hearts > 0);
  const model = { optimize: 'value', opType: 'max', constraints: {}, variables: {}, binaries: {}, timeout: Math.max(100, config.timeLimit * 1000), tolerance: 0.001 };
  for (const attacker of attackers) model.constraints[`a:${attacker.id}`] = { max: attemptLimit(attacker, config) };
  for (const target of targets) model.constraints[`e:${target.id}`] = { max: 1 };
  patterns.forEach((pattern, index) => {
    const variable = { value: config.objective === 'stars' ? pattern.stars * 1e6 + pattern.hearts * 1000 + pattern.eliminated * 10 - pattern.actions.length / 100 : pattern.hearts * 1e6 + pattern.eliminated * 1000 + pattern.stars - pattern.actions.length / 1000, [`e:${pattern.enemyId}`]: 1 };
    pattern.usage.forEach((count, attackerIndex) => { if (count) variable[`a:${attackers[attackerIndex].id}`] = count; });
    if (config.enforceStages) {
      const target = targets.find((enemy) => enemy.id === pattern.enemyId);
      const stage = config.route.indexOf(target.stronghold);
      if (stage > 0) variable[`stage:${stage}`] = 1;
      if (pattern.eliminated) for (let later = stage + 1; later < config.route.length; later++) variable[`unlock:${later}:${target.id}`] = -1;
    }
    model.variables[`p${index}`] = variable;
    model.binaries[`p${index}`] = 1;
  });
  if (config.enforceStages) for (let stage = 1; stage < config.route.length; stage++) {
    const variable = { value: 0, [`stage:${stage}`]: -targets.length };
    model.constraints[`stage:${stage}`] = { max: 0 };
    for (const target of targets.filter((enemy) => config.route.indexOf(enemy.stronghold) < stage)) {
      const name = `unlock:${stage}:${target.id}`;
      model.constraints[name] = { max: 0 };
      variable[name] = 1;
    }
    model.variables[`z${stage}`] = variable;
    model.binaries[`z${stage}`] = 1;
  }
  const solution = solve(model);
  if (!solution.feasible) return { result: null, status: 'No feasible pattern incumbent' };
  if (Object.entries(solution).some(([key, value]) => /^[pz]\d+$/.test(key) && Math.abs(value - Math.round(value)) > 1e-5)) return { result: null, status: 'MILP time limit reached without an integer incumbent; valid heuristic plan retained' };
  const selected = patterns.filter((pattern, index) => solution[`p${index}`] > 0.5).sort((left, right) => {
    const leftTarget = targets.find((enemy) => enemy.id === left.enemyId);
    const rightTarget = targets.find((enemy) => enemy.id === right.enemyId);
    return config.route.indexOf(leftTarget.stronghold) - config.route.indexOf(rightTarget.stronghold) || leftTarget.slot - rightTarget.slot;
  });
  return { result: simulate(rows, selected.flatMap((pattern) => pattern.actions), config), status: 'Pattern MILP complete; restricted candidate set, not a global proof' };
}

export function optimize(rows, inputConfig = {}, solve = null, progress = () => {}) {
  const started = performance.now();
  const config = { ...DEFAULT_CONFIG, ...inputConfig };
  validateConfig(config);
  validateSquads(rows);
  const candidates = new Map();
  const collect = (pattern) => {
    const key = `${pattern.enemyId}|${pattern.hearts}|${pattern.usage.join(',')}`;
    if (!candidates.has(key)) candidates.set(key, pattern);
  };
  const benchmarks = [];
  let best = null;
  for (const [index, policy] of ['dov', 'strongest', 'weakening', 'greedy', 'value', 'random', 'random', 'random', 'random'].entries()) {
    progress(`Evaluating ${policy === 'dov' ? 'DOV reservations' : policy} (${index + 1}/9)`);
    const result = construct(rows, config, policy, config.seed + index, policy === 'dov' ? null : collect);
    benchmarks.push({ strategy: policy === 'random' ? `Random ${index - 4}` : policy, hearts: result.hearts, stars: result.stars, eliminated: result.eliminated, attempts: result.attemptsUsed, blockedAt: result.blockedAt });
    if (better(result, best, config.objective)) best = result;
  }
  for (const [index, price] of [2, 6, 15].entries()) {
    progress(`Preserving high-power finishers (${index + 1}/3)`);
    const result = construct(rows, config, 'random', config.seed + 20 + index, collect, price);
    if (better(result, best, config.objective)) best = result;
    if (config.enforceStages) construct(rows, { ...config, enforceStages: false }, 'random', config.seed + 50 + index, collect, price);
  }
  let solverStatus = 'Heuristic search';
  const grouped = new Map();
  for (const pattern of candidates.values()) {
    if (!grouped.has(pattern.enemyId)) grouped.set(pattern.enemyId, []);
    grouped.get(pattern.enemyId).push(pattern);
  }
  const patterns = [];
  for (const group of grouped.values()) {
    group.sort((left, right) => right.hearts - left.hearts || left.actions.length - right.actions.length);
    const selected = new Set(group.slice(0, 3));
    for (let sample = 0; sample < 9; sample++) selected.add(group[Math.floor(sample * (group.length - 1) / 8)]);
    patterns.push(...selected);
  }
  if (solve && patterns.length) {
    progress(`Allocating ${patterns.length} attack patterns`);
    try {
      const selection = selectPatterns(rows, config, patterns, solve);
      solverStatus = selection.status;
      if (selection.result && better(selection.result, best, config.objective)) best = selection.result;
    } catch (error) { solverStatus = `Heuristic incumbent retained: ${error.message}`; }
  }
  const targets = rows.filter((row) => row.team === 'them' && config.route.includes(row.stronghold));
  const upperHearts = Math.min(targets.reduce((sum, target) => sum + target.hearts, 0), rows.filter((row) => row.team === 'us').reduce((sum, attacker) => sum + attemptLimit(attacker, config), 0));
  const upperStars = targets.reduce((sum, target) => sum + (target.hearts > 0 ? target.stars : 0), 0);
  const primary = config.objective === 'hearts' ? best.hearts : best.stars;
  const upper = config.objective === 'hearts' ? upperHearts : upperStars;
  return { ...best, config, benchmarks, patterns: patterns.length, solverStatus,
    runtimeMs: performance.now() - started, upperHearts, upperStars,
    primaryProven: primary === upper, boundGap: upper ? (upper - primary) / upper : 0,
    warnings: [config.moraleMode === 'linear' ? 'Linear morale-to-power scaling is an unverified approximation.' : config.moraleMode === 'none' ? 'Morale has no modeled effect on power; conservative scenario.' : 'Lookup multipliers are user-supplied calibration.',
      'Route is a leadership sequencing policy, not a verified in-game unlock graph.',
      'Attack powers are assumed equal to the photographed garrison squad powers.',
      'Earliest hours account for attempt recovery only, not rally travel, battle time, or player availability.',
      'DOV baseline treats the proposed tier budgets as strict reservations; leadership overrides are allowed in the recommended plan.'] };
}