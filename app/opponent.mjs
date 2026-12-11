import { DEFAULT_CONFIG, validateConfig } from './engine.mjs';
import { counterattackRoster } from './assessment.mjs';
import { DEFAULT_DEPENDENCIES, validateDependencies, dependenciesSatisfied } from './routes.mjs';
import { optimize, rulesBasedPlan } from './optimizer.mjs';

const SUN_ROUTE_PRIORITY = [6, 3, 1, 4, 5, 2];

export function rulesBasedRoute(nodes, dependencies = DEFAULT_DEPENDENCIES, mode = 'any') {
  validateDependencies(nodes, dependencies, mode);
  const route = [];
  while (route.length < nodes.length) {
    const cleared = new Set(route);
    const next = SUN_ROUTE_PRIORITY.find((node) => nodes.includes(node) && !cleared.has(node) && dependenciesSatisfied(node, cleared, dependencies, mode));
    if (next === undefined) throw new Error('No legal rules-based SUN route exists; check prerequisite links.');
    route.push(next);
  }
  return route;
}

export function projectOpponent(rows, inputConfig, scope = 'mirror', solve = null, progress = () => {}) {
  const config = { ...DEFAULT_CONFIG, ...inputConfig };
  validateConfig(config);
  const strategy = config.opponentStrategy;
  const nodes = scope === 'all' ? SUN_ROUTE_PRIORITY : [...config.route];
  const counterConfig = { ...config, attackingSide: 'SUN', objective: config.objective === 'race' ? 'race' : 'stars', enforceDependencies: true };
  let response;
  if (strategy === 'rules') {
    counterConfig.route = rulesBasedRoute(nodes, config.dependencies, config.dependencyMode);
    counterConfig.enforceStages = true;
    counterConfig.optimizeRoutes = false;
    counterConfig.randomTrials = 0;
    progress('Applying fixed SUN rules: weakest targets, weakest suitable squads');
    response = rulesBasedPlan(counterattackRoster(rows), counterConfig);
  } else {
    counterConfig.route = nodes;
    response = optimize(counterattackRoster(rows), counterConfig, solve, progress);
  }
  return { ...response, route: response.config.route, scope, objective: counterConfig.objective,
    strategy, strategyLabel: strategy === 'rules' ? 'Rules-based SUN (not optimized)' : 'Optimized SUN stress test',
    opponentModel: { strategy, usesSolver: strategy === 'optimized' && !!solve,
      usesRandomTrials: strategy === 'optimized' && config.randomTrials > 0,
      usesRouteSearch: strategy === 'optimized' && config.optimizeRoutes,
      routePolicy: strategy === 'rules' ? 'Fixed 6/3/1/4/5/2 priority, skipping locked or out-of-scope strongholds until eligible' : 'Same route-search settings as DOV' },
    participation: `All photographed SUN squads plus ${config.extraSunPlayers} hypothetical morale-only players` };
}