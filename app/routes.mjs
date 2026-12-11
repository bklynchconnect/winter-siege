export const DEFAULT_DEPENDENCIES = { 1: [2, 3], 2: [4, 5], 3: [5, 6], 4: [], 5: [], 6: [] };

export function validateDependencies(nodes, dependencies, mode) {
  if (!['all', 'any'].includes(mode)) throw new Error('Prerequisite mode must be all or any.');
  if (!dependencies || typeof dependencies !== 'object' || Array.isArray(dependencies)) throw new Error('Stronghold prerequisites must be an object.');
  for (const [node, parents] of Object.entries(dependencies)) {
    if (!/^[1-6]$/.test(node) || !Array.isArray(parents) || new Set(parents).size !== parents.length || parents.some((parent) => !Number.isInteger(parent) || parent < 1 || parent > 6 || parent === Number(node))) throw new Error('Prerequisites must list distinct stronghold numbers from 1 to 6, without self-dependencies.');
  }
  for (const node of nodes) {
    const parents = dependencies[node] ?? [];
    if (parents.length && (mode === 'all' ? parents.some((parent) => !nodes.includes(parent)) : !parents.some((parent) => nodes.includes(parent)))) throw new Error(`Include the prerequisite strongholds for SH${node} in the target scope before searching routes.`);
  }
}

export function dependenciesSatisfied(node, cleared, dependencies, mode) {
  const parents = dependencies[node] ?? [];
  return parents.length === 0 || (mode === 'any' ? parents.some((parent) => cleared.has(parent)) : parents.every((parent) => cleared.has(parent)));
}

export function legalSequences(nodes, dependencies = DEFAULT_DEPENDENCIES, mode = 'any') {
  validateDependencies(nodes, dependencies, mode);
  const orders = [];
  const visit = (prefix) => {
    if (prefix.length === nodes.length) { orders.push(prefix); return; }
    const cleared = new Set(prefix);
    for (const node of [...nodes].sort((left, right) => left - right)) if (!cleared.has(node) && dependenciesSatisfied(node, cleared, dependencies, mode)) visit([...prefix, node]);
  };
  visit([]);
  if (!orders.length) throw new Error('No legal stronghold sequence exists. Check for circular or unreachable prerequisites.');
  return orders;
}