import solver from '../.tools/node_modules/javascript-lp-solver/dist/index.browser.mjs';
import { optimize } from './optimizer.mjs';
import { projectOpponent } from './opponent.mjs';

self.onmessage = ({ data }) => {
  try {
    const result = optimize(data.rows, { ...data.config, attackingSide: 'DOV' }, (model) => solver.Solve(model), (message) => self.postMessage({ type: 'progress', message: `DOV: ${message}` }));
    if (data.counterScope && data.counterScope !== 'manual') {
      try {
        result.counterattack = projectOpponent(data.defenseRows ?? data.rows, { ...data.config, route: result.config.route }, data.counterScope,
          (model) => solver.Solve(model), (message) => self.postMessage({ type: 'progress', message: `SUN scenario: ${message}` }));
      } catch (error) { result.counterattackError = error.message; }
    }
    self.postMessage({ type: 'result', result });
  } catch (error) { self.postMessage({ type: 'error', message: error.message }); }
};