import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import Papa from '../.tools/node_modules/papaparse/papaparse.js';
import { DEFAULT_CONFIG, PRESETS, moraleAfterDefense, moraleLevels, simulate, validateConfig, dovBudgets, withMoraleOnlyPlayers, attackerWins } from '../app/engine.mjs';
import { optimize } from '../app/optimizer.mjs';
import solver from '../.tools/node_modules/javascript-lp-solver/dist/index.browser.mjs';
import { planRows, usageRows, enemyRows, reportMarkdown } from '../app/reporting.mjs';
import { assessPlan, assessRace, counterattackRoster, plotData } from '../app/assessment.mjs';
import { helpText } from '../app/help.mjs';
import { DEFAULT_DEPENDENCIES, legalSequences, dependenciesSatisfied } from '../app/routes.mjs';
import { replayAttempt, attemptStatistics } from '../app/experiments.mjs';
import { projectOpponent, rulesBasedRoute } from '../app/opponent.mjs';

const config = { ...DEFAULT_CONFIG, ...PRESETS.handover, safetyMargin: 0, route: [1] };
const squad = (id, team, power, extra = {}) => ({ id, team, stronghold: 1, slot: 1, player: id, squad: 1, power, hearts: 5, stars: 3, ...extra });

test('default campaign aims to remove every star across all six strongholds', () => {
  assert.equal(DEFAULT_CONFIG.objective, 'race');
  assert.deepEqual([...DEFAULT_CONFIG.route].sort(), [1, 2, 3, 4, 5, 6]);
});

test('both documented morale progressions and floors', () => {
  assert.deepEqual(moraleLevels(config), [100, 90, 80, 75, 70, 65, 60]);
  assert.deepEqual(moraleLevels(DEFAULT_CONFIG), [100, 95, 90, 88, 86, 84, 82, 80, 78, 76, 74, 72, 70, 68, 66, 64, 62, 60]);
  assert.equal(moraleAfterDefense(60, config), 60);
});

test('failed attack weakens but removes no heart; next win removes one and resets morale', () => {
  const rows = [squad('weak', 'us', 20), squad('finish', 'us', 95), squad('target', 'them', 100)];
  const result = simulate(rows, [{ attackerId: 'weak', enemyId: 'target' }, { attackerId: 'finish', enemyId: 'target' }], config);
  assert.deepEqual(result.history.map((action) => [action.won, action.heartsAfter, action.moraleAfter]), [[false, 5, 90], [true, 4, 100]]);
});

test('confirmed heart reset and stars only on elimination', () => {
  const rows = [squad('attacker', 'us', 95), squad('target', 'them', 100, { hearts: 1 })];
  const actions = [{ attackerId: 'attacker', enemyId: 'target' }, { attackerId: 'attacker', enemyId: 'target' }];
  const result = simulate(rows, actions, { ...DEFAULT_CONFIG, route: [1], safetyMargin: 0 });
  assert.equal(result.stars, 3);
  assert.throws(() => simulate(rows, [...actions, actions[0]], { ...DEFAULT_CONFIG, route: [1], safetyMargin: 0 }), /eliminated/);
  const reset = simulate([squad('attacker', 'us', 95), squad('target', 'them', 100)], actions, { ...DEFAULT_CONFIG, route: [1], safetyMargin: 0 });
  assert.equal(reset.history[1].moraleAfter, 100);
});

test('squad budgets stay separate and recovery schedule respects availability', () => {
  const rows = [squad('A1', 'us', 200), squad('A2', 'us', 200), squad('target', 'them', 100)];
  const actions = Array.from({ length: 4 }, () => ({ attackerId: 'A1', enemyId: 'target' }));
  const result = simulate(rows, actions, config);
  assert.equal(result.earliestFinish, 2);
  assert.equal(result.attackers[1].used, 0);
  assert.throws(() => simulate(rows, actions, { ...config, attempts: 3 }), /budget/);
});

test('margin and strict comparison affect equality', () => {
  const rows = [squad('A', 'us', 100), squad('E', 'them', 100)];
  const actions = [{ attackerId: 'A', enemyId: 'E' }];
  assert.equal(simulate(rows, actions, config).hearts, 1);
  assert.equal(simulate(rows, actions, { ...config, comparison: '>' }).hearts, 0);
  assert.equal(simulate(rows, actions, { ...config, safetyMargin: 0.05 }).hearts, 0);
});

test('lookup calibration blocks missing values and sequencing blocks locked stages', () => {
  assert.throws(() => validateConfig({ ...config, moraleMode: 'lookup' }), /multiplier/);
  const rows = [squad('A', 'us', 200), squad('E1', 'them', 100), squad('E2', 'them', 100, { stronghold: 2 })];
  assert.throws(() => simulate(rows, [{ attackerId: 'A', enemyId: 'E2' }], { ...config, route: [1, 2] }), /must be cleared/);
  assert.deepEqual(dovBudgets(399e6), [6, 2, 2]);
  assert.deepEqual(dovBudgets(1600e6), [0, 0, 10]);
});

test('optimizer reaches the exhaustive upper bound on a small fixture', () => {
  const rows = [squad('weak', 'us', 20), squad('strong', 'us', 95), squad('E', 'them', 100, { hearts: 1 })];
  const result = optimize(rows, { ...config, attempts: 1 });
  assert.equal(result.hearts, 1);
  assert.equal(result.attemptsUsed, 2);
  assert.equal(result.scoreBoundReached, true);
  assert.equal(result.raceTimeProven, false);
  assert.equal(result.history[0].won, false);
  assert.equal(result.history[1].won, true);
});

test('independent squad budgets and seeded plans are deterministic', () => {
  const rows = [squad('A1', 'us', 200), squad('A2', 'us', 150), squad('E', 'them', 100, { hearts: 5 })];
  const first = optimize(rows, { ...config, attempts: 2 });
  const second = optimize(rows, { ...config, attempts: 2 });
  assert.equal(first.hearts, 4);
  assert.deepEqual(first.history, second.history);
  assert.ok(first.attackers.every((attacker) => attacker.used <= 2));
});

test('optimizer matches exhaustive enumeration on a stateful two-enemy case', () => {
  const rows = [squad('weak', 'us', 20), squad('strong', 'us', 95), squad('E1', 'them', 100, { hearts: 1 }), squad('E2', 'them', 90, { hearts: 1, slot: 2 })];
  const settings = { ...DEFAULT_CONFIG, safetyMargin: 0, route: [1], attempts: 2 };
  let best = 0;
  const enumerate = (actions) => {
    let result;
    try { result = simulate(rows, actions, settings); } catch { return; }
    best = Math.max(best, result.hearts);
    if (actions.length === 4) return;
    for (const attacker of rows.filter((row) => row.team === 'us')) for (const enemy of rows.filter((row) => row.team === 'them')) enumerate([...actions, { attackerId: attacker.id, enemyId: enemy.id }]);
  };
  enumerate([]);
  assert.equal(optimize(rows, settings).hearts, best);
  assert.equal(best, 2);
});

test('per-squad zero budgets, six-heart Wardens, and initial morale are supported', () => {
  const rows = [squad('off', 'us', 200, { attempt_limit: 0 }), squad('A', 'us', 91, { attempt_limit: 1 }), squad('W', 'them', 100, { hearts: 6, morale: 90 })];
  const result = optimize(rows, { ...config });
  assert.equal(result.hearts, 1);
  assert.equal(result.enemies[0].remaining, 5);
  assert.equal(result.attackers.find((attacker) => attacker.id === 'off').used, 0);
  assert.equal(result.unused, 0);
  assert.equal(result.history[0].moraleBefore, 90);
  assert.equal(result.history[0].moraleAfter, 100);
});

test('integer solver cannot select later-stage attacks before an uncleared stage', () => {
  const rows = [squad('A', 'us', 200), squad('E1', 'them', 100, { hearts: 5 }), squad('E2', 'them', 100, { hearts: 6, stronghold: 2 })];
  const result = optimize(rows, { ...config, attempts: 2, route: [1, 2] }, (model) => solver.Solve(model));
  assert.equal(result.hearts, 2);
  assert.ok(result.history.every((action) => action.enemyId === 'E1'));
  assert.doesNotThrow(() => simulate(rows, result.history, { ...config, attempts: 2, route: [1, 2] }));
});

test('exports retain per-squad limits, source-card links, transitions, and updated provenance', () => {
  const rows = [squad('A', 'us', 200, { attempt_limit: 1, card_image: 'data/a.png' }), squad('E', 'them', 100, { hearts: 1, card_image: 'data/e.png' })];
  const result = optimize(rows, config);
  assert.equal(planRows(result, rows)[0].target_card, 'data/e.png');
  assert.equal(planRows(result, rows)[0].morale_after, 100);
  assert.equal(usageRows(result)[0].unused_attempts, 0);
  assert.equal(enemyRows(result, rows)[0].attacks, 1);
  assert.match(reportMarkdown(result), /spec_updated\.md/);
});

test('malformed roster rows, actions, and individual attempt limits are rejected', () => {
  const rows = [squad('A', 'us', 200), squad('E', 'them', 100)];
  assert.throws(() => optimize([{ ...rows[0], player: '' }, rows[1]], config), /player name/);
  assert.throws(() => simulate(rows, [null], config), /Malformed attack/);
  assert.throws(() => optimize([{ ...rows[0], attempt_limit: 11 }, rows[1]], config), /attempt_limit/);
});

const outlookRows = [squad('D', 'us', 100, { stars: 210, active: false }), squad('S', 'them', 200, { stars: 210 })];
const outlookResult = { stars: 126, config: DEFAULT_CONFIG, enemies: [], history: [], attackers: [], unused: 0 };

test('a completed attack objective is not automatically a match win', () => {
  const noResponse = assessPlan(outlookRows, outlookResult);
  assert.equal(noResponse.outcome, 'unknown');
  assert.equal(noResponse.maxLossForLead, 125);
  const tied = assessPlan(outlookRows, outlookResult, { starsLost: 126 });
  assert.equal(tied.dovRemaining, 84);
  assert.equal(tied.sunRemaining, 84);
  assert.equal(tied.outcome, 'loss');
  assert.equal(tied.tieWinner, 'them');
  assert.equal(tied.additionalStarsNeeded, 1);
  assert.equal(assessPlan(outlookRows, outlookResult, { starsLost: 125 }).outcome, 'win');
  assert.equal(assessPlan(outlookRows, outlookResult, { starsLost: 127 }).outcome, 'loss');
});

test('unknown and confirmed tiebreak scenarios remain explicit', () => {
  assert.equal(assessPlan(outlookRows, outlookResult, { starsLost: 126, tieBreak: 'unknown' }).outcome, 'unresolved');
  const favorable = assessPlan(outlookRows, outlookResult, { starsLost: 126, tieBreak: 'us' });
  assert.equal(favorable.outcome, 'win');
  assert.equal(favorable.maxLossToWin, 126);
  assert.throws(() => assessPlan(outlookRows, outlookResult, { starsLost: 211 }), /star losses/);
});

test('counterattack roster retains inactive DOV squads as defenders', () => {
  const reverse = counterattackRoster(outlookRows);
  assert.equal(reverse.find((row) => row.id === 'counter-D').team, 'them');
  assert.equal(reverse.find((row) => row.id === 'counter-S').team, 'us');
  assert.equal(reverse.length, 2);
});

test('plot totals are derived from simulation events and independent budgets', () => {
  const rows = [squad('A', 'us', 200), squad('E', 'them', 100, { hearts: 1 })];
  const result = optimize(rows, config);
  const data = plotData(result, assessPlan(rows, result));
  assert.equal(data.progress.at(-1).hearts, result.hearts);
  assert.equal(data.progress.at(-1).stars, result.stars);
  assert.equal(data.histogram.reduce((sum, bucket) => sum + bucket.squads, 0), result.attackers.length);
});

test('even a full offensive star clear can lose an equal-stars power tiebreak', () => {
  const result = { ...outlookResult, stars: 210 };
  const outlook = assessPlan(outlookRows, result, { starsLost: 210 });
  assert.equal(outlook.fullClear, true);
  assert.equal(outlook.dovRemaining, 0);
  assert.equal(outlook.sunRemaining, 0);
  assert.equal(outlook.outcome, 'loss');
});

test('SUN projection optimizes against DOV hearts with separate SUN budgets', () => {
  const rows = [squad('D', 'us', 100, { hearts: 2, active: false }), squad('S', 'them', 200, { attempt_limit: 2 })];
  const reverseRows = counterattackRoster(rows);
  const response = optimize(reverseRows, { ...DEFAULT_CONFIG, route: [1], safetyMargin: 0 });
  assert.equal(response.hearts, 2);
  assert.equal(response.stars, 3);
  assert.equal(response.history[0].attackerId, 'counter-S');
  assert.equal(response.history[0].enemyId, 'counter-D');
  assert.equal(response.attackers[0].used, 2);
});

test('planning report exports full-clear and conditional opponent outlook', () => {
  const rows = [squad('A', 'us', 200), squad('E', 'them', 100, { hearts: 1 })];
  const result = optimize(rows, config);
  result.outlook = { ...assessPlan(rows, result, { starsLost: 0 }), scenario: 'manual' };
  assert.match(reportMarkdown(result), /Full-star-clear goal: reached/);
  assert.match(reportMarkdown(result), /Conditional outcome: win/);
  assert.match(reportMarkdown(result), /No statistical win probability/);
});

test('custom authorization help matches the keep-current-list behavior', () => {
  const text = helpText('scope', 'custom');
  assert.match(text, /Keeps the current Stronghold sequence/);
  assert.match(text, /for example, 6, 3, 1/);
  assert.match(text, /does not change the list, grant game permissions, or bypass unlocks/);
  assert.match(helpText('scope', 'primary'), /does not achieve the goal/);
});

test('option-specific help distinguishes approximation, calibration, and manual scenarios', () => {
  assert.match(helpText('morale-mode', 'linear'), /not a guaranteed game combat formula/);
  assert.match(helpText('morale-mode', 'lookup'), /blocked until every required value/);
  assert.match(helpText('counter-scope', 'manual'), /no attack-by-attack enemy plan/);
  assert.match(helpText('margin'), /not a 5% chance/);
});

test('added morale players create separate squad budgets, never defenders or finishing power', () => {
  const rows = [squad('D', 'us', 95), squad('E', 'them', 100, { hearts: 1 })];
  const settings = { ...DEFAULT_CONFIG, route: [1], safetyMargin: 0, attempts: 1, extraDovPlayers: 1, helperSquadsPerPlayer: 2 };
  const expanded = withMoraleOnlyPlayers(rows, settings);
  assert.equal(expanded.filter((row) => row.moraleOnly).length, 2);
  assert.equal(expanded.filter((row) => row.team === 'them').length, 1);
  assert.equal(withMoraleOnlyPlayers(expanded, settings).length, expanded.length);
  const result = optimize(rows, settings);
  assert.equal(result.hearts, 1);
  assert.equal(result.upperHearts, 1);
  assert.ok(result.history.some((action) => action.moraleOnly));
  assert.ok(result.history.filter((action) => action.moraleOnly).every((action) => !action.won && action.heartsBefore === action.heartsAfter));
  assert.ok(result.attackers.every((attacker) => attacker.used <= 1));
  assert.doesNotThrow(() => simulate(rows, result.history, result.config));
  assert.equal(attackerWins({ power: 9999, moraleOnly: true }, { power: 1 }, 60, settings), false);
});

test('morale-only attacks consume attempts, cannot exceed budgets, and cannot attack at the floor', () => {
  const rows = [squad('D', 'us', 95), squad('E', 'them', 100)];
  const settings = { ...DEFAULT_CONFIG, route: [1], attempts: 1, extraDovPlayers: 1, helperSquadsPerPlayer: 1 };
  const action = { attackerId: 'morale-dov-1-1', enemyId: 'E' };
  const result = simulate(rows, [action], settings);
  assert.equal(result.history[0].moraleAfter, 95);
  assert.equal(result.history[0].heartsAfter, 5);
  assert.throws(() => simulate(rows, [action, action], settings), /budget/);
  assert.throws(() => simulate([rows[0], { ...rows[1], morale: 60 }], [action], settings), /morale floor/);
});

test('DOV and SUN have independent added-player counts; reversing adds no defenders', () => {
  const rows = [squad('D', 'us', 95), squad('S', 'them', 100)];
  const settings = { ...DEFAULT_CONFIG, route: [1], extraDovPlayers: 2, extraSunPlayers: 3, helperSquadsPerPlayer: 2 };
  const dov = withMoraleOnlyPlayers(rows, settings);
  assert.equal(dov.filter((row) => row.moraleOnly).length, 4);
  const reversed = counterattackRoster(dov);
  assert.equal(reversed.length, 2);
  const sun = withMoraleOnlyPlayers(reversed, { ...settings, attackingSide: 'SUN' });
  assert.equal(sun.filter((row) => row.moraleOnly).length, 6);
  assert.equal(sun.filter((row) => row.team === 'them').length, 1);
  assert.ok(sun.filter((row) => row.moraleOnly).every((row) => row.id.startsWith('morale-sun-')));
  assert.throws(() => optimize(rows, { ...settings, extraSunPlayers: -1 }), /whole numbers/);
});

test('synthetic morale-only actions export without invented power or card links', () => {
  const rows = [squad('D', 'us', 95), squad('E', 'them', 100, { hearts: 1 })];
  const result = optimize(rows, { ...DEFAULT_CONFIG, route: [1], safetyMargin: 0, attempts: 1, extraDovPlayers: 1 });
  const helpers = planRows(result, rows).filter((row) => row.squad_role === 'morale_only_assumed_loss');
  assert.ok(helpers.length > 0);
  assert.ok(helpers.every((row) => row.attacker_power === '' && row.attacker_card === '' && row.outcome === 'attacker_loses'));
  assert.equal(usageRows(result).filter((row) => row.squad_role === 'morale_only_assumed_loss').length, 2);
  assert.match(reportMarkdown(result), /Additional morale-only players: DOV 1; SUN 0/);
});

test('SUN optimization uses SUN extras rather than DOV extras', () => {
  const rows = [squad('D', 'us', 100, { hearts: 1 }), squad('S', 'them', 95)];
  const result = optimize(counterattackRoster(rows), { ...DEFAULT_CONFIG, route: [1], safetyMargin: 0, attempts: 1,
    attackingSide: 'SUN', extraDovPlayers: 0, extraSunPlayers: 1, helperSquadsPerPlayer: 1 });
  assert.equal(result.hearts, 1);
  assert.equal(result.attackers.filter((row) => row.moraleOnly).length, 1);
  assert.ok(result.history.some((action) => action.attackerId === 'morale-sun-1-1'));
});

test('adding optional morale players cannot discard the real-roster no-extra-player incumbent', () => {
  const parsed = Papa.parse(fs.readFileSync(new URL('../data/extracted/squads.csv', import.meta.url), 'utf8'), { header: true, dynamicTyping: true, skipEmptyLines: true });
  const rows = parsed.data.map((row) => ({ ...row, id: `${row.team}-${row.stronghold}-${row.slot}` }));
  const baseline = optimize(rows);
  const expanded = optimize(rows, { extraDovPlayers: 3 });
  assert.ok(expanded.stars >= baseline.stars);
  assert.ok(expanded.benchmarks.some((run) => run.strategy === 'no-extras' && run.stars === baseline.stars));
  assert.doesNotThrow(() => simulate(rows, expanded.history, expanded.config));
});

test('race timing adds assumed completion cadence after attempt release', () => {
  const rows = [squad('D', 'us', 200), squad('E', 'them', 100, { hearts: 4 })];
  const actions = Array.from({ length: 4 }, () => ({ attackerId: 'D', enemyId: 'E' }));
  const result = simulate(rows, actions, { ...DEFAULT_CONFIG, route: [1], dovAttackSeconds: 60 });
  assert.equal(result.fullClear, true);
  assert.ok(Math.abs(result.clearHour - (2 + 1 / 60)) < 1e-9);
  assert.equal(simulate(rows, actions.slice(0, 3), { ...DEFAULT_CONFIG, route: [1] }).clearHour, null);
});

test('first-clear outlook distinguishes lower bounds, missing clears, and cadence assumptions', () => {
  const base = { config: DEFAULT_CONFIG, fullClear: true, clearHour: 4 };
  const lower = assessRace(base, { fullClear: true, clearHour: 5 });
  assert.equal(lower.status, 'dov-earlier');
  assert.equal(lower.calibratedCadence, false);
  assert.match(lower.explanation, /no actual first-clear winner/);
  const modeled = assessRace({ ...base, config: { ...DEFAULT_CONFIG, dovAttackSeconds: 30, sunAttackSeconds: 45 } }, { fullClear: true, clearHour: 3 });
  assert.equal(modeled.status, 'sun-earlier');
  assert.equal(modeled.calibratedCadence, true);
  assert.equal(assessRace({ ...base, fullClear: false }, { fullClear: true, clearHour: 5 }).status, 'sun-only-clear');
});

test('confirmed OR-links allow partial paths and interleaved full routes', () => {
  const routes = legalSequences([1, 2, 3, 4, 5, 6]);
  assert.ok(routes.length > 12);
  for (const route of routes) {
    for (const [index, node] of route.entries()) assert.equal(dependenciesSatisfied(node, new Set(route.slice(0, index)), DEFAULT_DEPENDENCIES, 'any'), true);
  }
  assert.deepEqual(legalSequences([6, 3, 1]), [[6, 3, 1]]);
  assert.deepEqual(legalSequences([5, 2, 1]), [[5, 2, 1]]);
  assert.deepEqual(legalSequences([4, 2, 1]), [[4, 2, 1]]);
  assert.equal(dependenciesSatisfied(2, new Set([6]), DEFAULT_DEPENDENCIES, 'all'), false);
  assert.equal(dependenciesSatisfied(2, new Set([6]), DEFAULT_DEPENDENCIES, 'any'), false);
  assert.equal(dependenciesSatisfied(3, new Set([6]), DEFAULT_DEPENDENCIES, 'any'), true);
  assert.throws(() => legalSequences([6, 2, 1]), /Include the prerequisite/);
  assert.throws(() => legalSequences([1, 2], { 1: [2], 2: [1] }), /No legal/);
});

test('simulator enforces route prerequisites independently of the stage-order toggle', () => {
  const rows = [squad('D', 'us', 200), squad('E4', 'them', 100, { stronghold: 4, hearts: 1 }), squad('E2', 'them', 100, { stronghold: 2, hearts: 1 })];
  const settings = { ...DEFAULT_CONFIG, route: [4, 2], optimizeRoutes: true, enforceStages: false, dependencies: { 4: [], 2: [4] } };
  assert.throws(() => simulate(rows, [{ attackerId: 'D', enemyId: 'E2' }], settings), /Prerequisite/);
  assert.equal(simulate(rows, [{ attackerId: 'D', enemyId: 'E4' }, { attackerId: 'D', enemyId: 'E2' }], settings).stars, 6);
});

test('attempted plans preserve replayable orders and deduplicate distribution statistics', () => {
  const rows = [squad('D', 'us', 200), squad('E', 'them', 100, { hearts: 2 })];
  const result = optimize(rows, { ...DEFAULT_CONFIG, route: [1], randomTrials: 4 });
  assert.ok(result.attemptedPlans.length >= 12);
  assert.ok(result.recommendedRunId);
  for (const run of result.attemptedPlans) {
    const replay = replayAttempt(rows, result, run);
    assert.equal(replay.stars, run.stars);
    assert.equal(replay.attemptsUsed, run.attacks);
  }
  const stats = attemptStatistics(result.attemptedPlans);
  assert.equal(stats.unique + stats.duplicates, stats.generated);
  assert.ok(stats.fullClears <= stats.unique);
});

test('optional route search compares and replays legal OR-dependent routes on a tiny roster', () => {
  const rows = [squad('D', 'us', 200), ...[1, 2, 3, 4, 5, 6].map((stronghold) => squad(`E${stronghold}`, 'them', 100, { hearts: 1, stronghold }))];
  const result = optimize(rows, { ...DEFAULT_CONFIG, optimizeRoutes: true, randomTrials: 0 });
  assert.equal(result.routeSearch.examined, Math.min(24, legalSequences([1, 2, 3, 4, 5, 6]).length));
  assert.equal(result.attemptedPlans.filter((run) => run.policy === 'route-screen').length, result.routeSearch.examined);
  for (const [index, node] of result.config.route.entries()) assert.equal(dependenciesSatisfied(node, new Set(result.config.route.slice(0, index)), DEFAULT_DEPENDENCIES, 'any'), true);
  assert.doesNotThrow(() => simulate(rows, result.history, result.config));
});

test('isolated pattern generation cannot leak attacks past an uncleared prerequisite', () => {
  const rows = [squad('D', 'us', 95), squad('E6', 'them', 1000, { stronghold: 6, hearts: 1 }),
    squad('E3', 'them', 80, { stronghold: 3, hearts: 1 }), squad('E1', 'them', 50, { stronghold: 1, hearts: 1 })];
  const result = optimize(rows, { ...DEFAULT_CONFIG, route: [6, 3, 1], optimizeRoutes: true, enforceDependencies: true, randomTrials: 0 });
  assert.equal(result.stars, 0);
  assert.equal(result.history.length, 0);
  assert.doesNotThrow(() => simulate(rows, result.history, result.config));
});

test('route budget is explicit and retains the preferred legal sequence', () => {
  const rows = [squad('D', 'us', 200), ...[1, 2, 3, 4, 5, 6].map((stronghold) => squad(`E${stronghold}`, 'them', 100, { hearts: 1, stronghold }))];
  const result = optimize(rows, { ...DEFAULT_CONFIG, optimizeRoutes: true, routeLimit: 1, randomTrials: 0 });
  assert.equal(result.routeSearch.examined, 1);
  assert.deepEqual(result.config.route, DEFAULT_CONFIG.route);
  assert.equal(legalSequences([1, 2, 3, 4, 5, 6]).length, 176);
});

test('trial replay retains the original participating-squad set', () => {
  const active = squad('D', 'us', 200);
  const inactive = squad('off', 'us', 250, { active: false });
  const enemy = squad('E', 'them', 100, { hearts: 1 });
  const result = optimize([active, enemy], { ...DEFAULT_CONFIG, route: [1], randomTrials: 0 });
  const replay = replayAttempt([active, inactive, enemy], result, result.attemptedPlans[0]);
  assert.equal(replay.attackers.length, result.attackers.length);
  assert.equal(replay.unused, result.config.attempts - replay.attemptsUsed);
  assert.ok(replay.attackers.every((row) => row.id !== 'off'));
});

test('rules-based SUN uses one deterministic pass without solver or route optimization', () => {
  const rows = [squad('SUN', 'them', 200), ...[1, 2, 3, 4, 5, 6].map((stronghold) => squad(`D${stronghold}`, 'us', 100, { hearts: 1, stronghold }))];
  let solverCalls = 0;
  const settings = { ...DEFAULT_CONFIG, optimizeRoutes: true, randomTrials: 100, opponentStrategy: 'rules' };
  const first = projectOpponent(rows, settings, 'mirror', () => { solverCalls++; throw new Error('Rules must not call solver'); });
  const second = projectOpponent(rows, { ...settings, seed: 999 }, 'mirror');
  assert.equal(solverCalls, 0);
  assert.equal(first.attemptedPlans.length, 1);
  assert.deepEqual(first.history, second.history);
  assert.deepEqual(first.route, [6, 3, 1, 4, 5, 2]);
  assert.equal(first.config.optimizeRoutes, false);
  assert.equal(first.opponentModel.usesSolver, false);
  assert.equal(first.opponentModel.usesRandomTrials, false);
  assert.equal(first.opponentModel.usesRouteSearch, false);
  assert.doesNotThrow(() => simulate(counterattackRoster(rows), first.history, first.config));
});

test('rules-based route obeys OR-links without copying a DOV optimized order', () => {
  assert.deepEqual(rulesBasedRoute([5, 2, 1]), [5, 2, 1]);
  assert.deepEqual(rulesBasedRoute([4, 2, 1]), [4, 2, 1]);
  assert.deepEqual(rulesBasedRoute([4, 5, 2, 1, 6, 3]), [6, 3, 1, 4, 5, 2]);
  assert.throws(() => rulesBasedRoute([6, 2, 1]), /prerequisite/);
});

test('rules-based SUN targets weakest defender and uses weakest suitable attacker', () => {
  const rows = [squad('strongSUN', 'them', 300), squad('weakSUN', 'them', 200),
    squad('strongDOV', 'us', 150, { hearts: 1, stronghold: 6 }), squad('weakDOV', 'us', 100, { hearts: 1, stronghold: 6, slot: 2 })];
  const response = projectOpponent(rows, { ...DEFAULT_CONFIG, route: [6], safetyMargin: 0, opponentStrategy: 'rules' });
  assert.equal(response.history[0].enemyId, 'counter-weakDOV');
  assert.equal(response.history[0].attackerId, 'counter-weakSUN');
  assert.equal(response.stars, 6);
});

test('rules-based SUN supports SUN morale extras without adding DOV defenders', () => {
  const rows = [squad('SUN', 'them', 95), squad('DOV', 'us', 100, { hearts: 1, stronghold: 6 })];
  const response = projectOpponent(rows, { ...DEFAULT_CONFIG, route: [6], attempts: 1, safetyMargin: 0, extraDovPlayers: 3, extraSunPlayers: 1, helperSquadsPerPlayer: 1 });
  assert.equal(response.enemies.length, 1);
  assert.equal(response.attackers.filter((row) => row.moraleOnly).length, 1);
  assert.equal(response.history[0].attackerId, 'morale-sun-1-1');
  assert.equal(response.history[0].won, false);
  assert.equal(response.history[1].won, true);
});

test('optimized SUN remains an explicit solver-enabled stress-test option', () => {
  const rows = [squad('SUN', 'them', 200), squad('DOV', 'us', 100, { hearts: 1, stronghold: 6 })];
  let solverCalls = 0;
  const result = projectOpponent(rows, { ...DEFAULT_CONFIG, route: [6], opponentStrategy: 'optimized', randomTrials: 0 }, 'mirror', () => { solverCalls++; return { feasible: false }; });
  assert.equal(result.strategy, 'optimized');
  assert.equal(result.opponentModel.usesSolver, true);
  assert.ok(solverCalls > 0);
  assert.ok(result.attemptedPlans.length > 1);
  assert.equal(result.stars, 3);
});

test('opponent model is recorded in help and exported reports', () => {
  const rows = [squad('SUN', 'them', 200), squad('DOV', 'us', 100, { hearts: 1, stronghold: 6 })];
  const response = projectOpponent(rows, { ...DEFAULT_CONFIG, route: [6] });
  const dov = optimize(rows, { ...DEFAULT_CONFIG, route: [6], randomTrials: 0 });
  dov.counterattack = response;
  dov.outlook = { ...assessPlan(rows, dov, { starsLost: response.stars }), scenario: 'mirror' };
  assert.match(reportMarkdown(dov), /Rules-based SUN \(not optimized\)/);
  assert.match(helpText('opponent-strategy', 'rules'), /No solver, route search, random trials/);
  assert.match(helpText('random-trials'), /Rules-based SUN ignores/);
});