import { simulate } from './engine.mjs';

export function captureAttempt(result, metadata) {
  return { ...metadata, stars: result.stars, hearts: result.hearts, eliminated: result.eliminated,
    attacks: result.attemptsUsed, failures: result.failures, unused: result.unused,
    fullClear: result.fullClear, clearHour: result.clearHour, finishHour: result.earliestFinish,
    margin: result.minWinningMargin, trace: result.history.map((action) => [action.attackerId, action.enemyId]) };
}

export function attemptStatistics(attempts) {
  const unique = attempts.filter((run) => !run.duplicateOf);
  const values = unique.map((run) => run.stars).sort((left, right) => left - right);
  const mean = values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
  const quantile = (fraction) => {
    if (!values.length) return 0;
    const index = (values.length - 1) * fraction;
    return values[Math.floor(index)] + (values[Math.ceil(index)] - values[Math.floor(index)]) * (index % 1);
  };
  return { generated: attempts.length, unique: unique.length, duplicates: attempts.length - unique.length,
    minStars: values[0] ?? 0, maxStars: values.at(-1) ?? 0, meanStars: mean, medianStars: quantile(0.5),
    p10Stars: quantile(0.1), p90Stars: quantile(0.9),
    standardDeviation: values.length ? Math.sqrt(values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length) : 0,
    fullClears: unique.filter((run) => run.fullClear).length };
}

export function replayAttempt(rows, result, attempt) {
  const participants = new Set([...result.attackers, ...result.enemies].map((row) => row.id));
  const source = rows.filter((row) => participants.has(row.id));
  return { ...simulate(source, attempt.trace.map(([attackerId, enemyId]) => ({ attackerId, enemyId })), { ...result.config, route: attempt.route }),
    config: { ...result.config, route: attempt.route } };
}

export function attemptRows(result) {
  return (result.attemptedPlans ?? []).map(({ trace, route, ...run }) => ({ ...run, route: route.join(' > '), recommended: run.id === result.recommendedRunId }));
}