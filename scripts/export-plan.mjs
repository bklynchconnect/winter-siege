import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Papa from '../.tools/node_modules/papaparse/papaparse.js';
import solver from '../.tools/node_modules/javascript-lp-solver/dist/index.browser.mjs';
import { optimize } from '../app/optimizer.mjs';
import { planRows, enemyRows, usageRows, reportMarkdown } from '../app/reporting.mjs';
import { assessPlan, assessRace, counterattackRoster } from '../app/assessment.mjs';
import { attemptRows } from '../app/experiments.mjs';
import { projectOpponent } from '../app/opponent.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const parsed = Papa.parse(fs.readFileSync(path.join(root, 'data/extracted/squads.csv'), 'utf8'), { header: true, dynamicTyping: true, skipEmptyLines: true });
if (parsed.errors.length) throw new Error(JSON.stringify(parsed.errors));
const rows = parsed.data.map((row) => ({ ...row, id: `${row.team}-${row.stronghold}-${row.slot}` }));
const all = !process.argv.includes('--primary');
const argument = (flag, fallback) => process.argv.includes(flag) ? Number(process.argv[process.argv.indexOf(flag) + 1]) : fallback;
const config = { objective: 'race', route: all ? [6, 3, 1, 4, 5, 2] : [6, 3, 1], enforceDependencies: true,
  extraDovPlayers: argument('--extra-dov', 0), extraSunPlayers: argument('--extra-sun', 0), helperSquadsPerPlayer: argument('--helper-squads', 2),
  randomTrials: argument('--trials', 12), seed: argument('--seed', 42), dovAttackSeconds: argument('--dov-seconds', 0), sunAttackSeconds: argument('--sun-seconds', 0),
  optimizeRoutes: process.argv.includes('--optimize-routes'), routeLimit: argument('--route-limit', 24),
  opponentStrategy: process.argv.includes('--sun-strategy') ? process.argv[process.argv.indexOf('--sun-strategy') + 1] ?? '' : 'rules' };
const result = optimize(rows, config, (model) => solver.Solve(model));
const reverseRows = counterattackRoster(rows);
result.counterattack = projectOpponent(rows, { ...result.config }, 'mirror', (model) => solver.Solve(model));
result.outlook = { ...assessPlan(rows, result, { starsLost: result.counterattack.stars }), scenario: 'mirror' };
result.race = assessRace(result, result.counterattack);
const destination = path.join(root, 'data/plans', all ? 'all_six' : 'primary');
fs.mkdirSync(destination, { recursive: true });
for (const [file, records] of [
  ['optimized_plan.csv', planRows(result, rows)],
  ['enemy_summary.csv', enemyRows(result, rows)],
  ['squad_usage.csv', usageRows(result)],
  ['sun_projected_plan.csv', planRows(result.counterattack, reverseRows)],
  ['sun_squad_usage.csv', usageRows(result.counterattack)],
  ['dov_defense_summary.csv', enemyRows(result.counterattack, reverseRows)],
  ['attempted_plans.csv', attemptRows(result)],
  ['sun_attempted_plans.csv', attemptRows(result.counterattack)],
]) fs.writeFileSync(path.join(destination, file), '\uFEFF' + Papa.unparse(records, { escapeFormulae: true }) + '\r\n');
fs.writeFileSync(path.join(destination, 'optimization_report.md'), reportMarkdown(result));
fs.writeFileSync(path.join(destination, 'result.json'), JSON.stringify(result, null, 2) + '\n');
if (process.argv.includes('--sensitivity')) {
  const scenarios = [];
  for (const moraleMode of ['linear', 'none']) for (const safetyMargin of [0, 0.05, 0.1]) for (const attempts of [3, 10]) {
    const scenario = optimize(rows, { ...config, moraleMode, safetyMargin, attempts });
    scenarios.push({ morale_mode: moraleMode, margin_percent: safetyMargin * 100, attempts_per_squad: attempts,
      hearts: scenario.hearts, stars: scenario.stars, attacks: scenario.attemptsUsed,
      primary_bound_reached: scenario.primaryProven, method: 'multi-start heuristic; no MILP in sensitivity sweep' });
  }
  fs.writeFileSync(path.join(destination, 'sensitivity.csv'), Papa.unparse(scenarios) + '\r\n');
  console.table(scenarios);
}
console.log(`${path.relative(root, destination)}: ${result.hearts} hearts, ${result.stars} stars, ${result.attemptsUsed} attacks. ${result.primaryProven ? 'Primary upper bound reached.' : 'Best found, not proven optimal.'}`);