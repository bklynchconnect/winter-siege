import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_CONFIG, PRESETS, moraleAfterDefense, moraleLevels, simulate, validateConfig, dovBudgets } from '../app/engine.mjs';
import { optimize } from '../app/optimizer.mjs';
import solver from '../.tools/node_modules/javascript-lp-solver/dist/index.browser.mjs';
import { planRows, usageRows, enemyRows, reportMarkdown } from '../app/reporting.mjs';
import { assessPlan, counterattackRoster, plotData } from '../app/assessment.mjs';

const config = { ...DEFAULT_CONFIG, ...PRESETS.handover, safetyMargin: 0, route: [1] };
const squad = (id, team, power, extra = {}) => ({ id, team, stronghold: 1, slot: 1, player: id, squad: 1, power, hearts: 5, stars: 3, ...extra });

test('default campaign aims to remove every star across all six strongholds', () => {
  assert.equal(DEFAULT_CONFIG.objective, 'stars');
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
  assert.equal(result.primaryProven, true);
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