import solver from '../.tools/node_modules/javascript-lp-solver/dist/index.browser.mjs';
import { optimize } from './optimizer.mjs';
import { counterattackRoster } from './assessment.mjs';

self.onmessage = ({ data }) => {
  try {
    const result = optimize(data.rows, { ...data.config, attackingSide: 'DOV' }, (model) => solver.Solve(model), (message) => self.postMessage({ type: 'progress', message: `DOV: ${message}` }));
    if (data.counterScope && data.counterScope !== 'manual') {
      try {
        const counterConfig = { ...data.config, attackingSide: 'SUN', objective: data.config.objective === 'race' ? 'race' : 'stars', route: data.counterScope === 'all' ? [6, 3, 1, 4, 5, 2] : result.config.route };
        const response = optimize(counterattackRoster(data.defenseRows ?? data.rows), counterConfig, (model) => solver.Solve(model), (message) => self.postMessage({ type: 'progress', message: `SUN scenario: ${message}` }));
        result.counterattack = { ...response,
          route: counterConfig.route, scope: data.counterScope, objective: 'stars', participation: `All photographed SUN squads plus ${data.config.extraSunPlayers ?? 0} hypothetical morale-only players` };
      } catch (error) { result.counterattackError = error.message; }
    }
    self.postMessage({ type: 'result', result });
  } catch (error) { self.postMessage({ type: 'error', message: error.message }); }
};