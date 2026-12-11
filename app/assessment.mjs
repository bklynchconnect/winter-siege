import { attemptLimit } from './engine.mjs';

export function counterattackRoster(rows) {
  return rows.filter((row) => row.moraleOnly !== true).map((row) => ({ ...row, id: `counter-${row.id}`, team: row.team === 'us' ? 'them' : 'us', active: true }));
}

export function assessPlan(rows, result, options = {}) {
  const start = { us: 0, them: 0 };
  const powers = { us: 0, them: 0 };
  for (const row of rows) {
    if (row.hearts > 0) start[row.team] += row.stars;
    powers[row.team] += row.power;
  }
  const tiePolicy = options.tieBreak ?? 'snapshot';
  if (!['snapshot', 'us', 'them', 'unknown'].includes(tiePolicy)) throw new Error('Invalid tiebreak assumption.');
  const tieWinner = tiePolicy === 'snapshot' ? powers.us > powers.them ? 'us' : powers.us < powers.them ? 'them' : null : tiePolicy === 'unknown' ? null : tiePolicy;
  if (!Number.isInteger(result.stars) || result.stars < 0 || result.stars > start.them) throw new Error('Planned star removal is outside the roster total.');
  const lost = options.starsLost ?? null;
  if (lost !== null && (!Number.isInteger(lost) || lost < 0 || lost > start.us)) throw new Error(`DOV star losses must be between 0 and ${start.us}.`);
  const sunRemaining = start.them - result.stars;
  const dovRemaining = lost === null ? null : start.us - lost;
  const starLead = dovRemaining === null ? null : dovRemaining - sunRemaining;
  const tied = starLead === 0;
  const outcome = starLead === null ? 'unknown' : starLead > 0 ? 'win' : starLead < 0 ? 'loss' : tieWinner === 'us' ? 'win' : tieWinner === 'them' ? 'loss' : 'unresolved';
  const maxLossForLead = Math.min(start.us, start.us - sunRemaining - 1);
  const maxLossToWin = tieWinner === 'us' ? Math.min(start.us, start.us - sunRemaining) : maxLossForLead;
  const starsRequired = dovRemaining === null ? null : Math.max(0, start.them - dovRemaining + (tieWinner === 'us' ? 0 : 1));
  const additionalStarsNeeded = starsRequired === null ? null : Math.max(0, starsRequired - result.stars);
  const phases = [...new Set([...result.config.route, ...rows.filter((row) => row.team === 'them').map((row) => row.stronghold).sort((left, right) => left - right)])].map((stronghold) => {
    const enemies = result.enemies.filter((enemy) => enemy.stronghold === stronghold && enemy.hearts > 0);
    const targetIds = new Set(enemies.map((enemy) => enemy.id));
    const attacks = result.history.filter((action) => targetIds.has(action.enemyId));
    return { stronghold, authorized: result.config.route.includes(stronghold), heartsRemaining: enemies.reduce((sum, enemy) => sum + enemy.remaining, 0),
      starsRemaining: enemies.filter((enemy) => enemy.remaining > 0).reduce((sum, enemy) => sum + enemy.stars, 0),
      starsRemoved: enemies.filter((enemy) => enemy.remaining === 0).reduce((sum, enemy) => sum + enemy.stars, 0),
      cleared: enemies.filter((enemy) => enemy.remaining === 0).length, targets: enemies.length,
      wins: attacks.filter((action) => action.won).length, losses: attacks.filter((action) => !action.won).length };
  });
  const blocked = result.config.enforceStages ? phases.find((phase) => phase.authorized && phase.heartsRemaining > 0) : null;
  const fragileWins = result.history.filter((action) => action.won && action.margin - result.config.safetyMargin < 0.02).length;
  const exhausted = result.attackers.filter((attacker) => attemptLimit(attacker, result.config) > 0 && attacker.used === attemptLimit(attacker, result.config)).length;
  const moraleOnlySquads = result.attackers.filter((attacker) => attacker.moraleOnly === true).length;
  const moraleOnlyAttacks = result.history.filter((action) => action.moraleOnly === true).length;
  const notes = [];
  if (lost === null) notes.push('No defensive-loss scenario selected; match outcome is unknown.');
  else if (additionalStarsNeeded > 0) notes.push(starsRequired > start.them ? 'This scenario cannot be won on stars alone, even if every SUN defender is cleared.' : `Remove at least ${additionalStarsNeeded} more SUN star${additionalStarsNeeded === 1 ? '' : 's'}, or preserve that many more DOV stars, to avoid relying on an unfavorable or unknown tiebreak.`);
  else notes.push(`DOV can concede ${Math.max(0, maxLossToWin - lost)} more star${maxLossToWin - lost === 1 ? '' : 's'} before this scenario stops predicting a win.`);
  if (blocked) notes.push(`SH${blocked.stronghold} has ${blocked.heartsRemaining} hearts remaining and prevents later stages under the selected clear-first policy.`);
  else notes.push(`Selected sequence cleared. ${sunRemaining} SUN stars remain across the full battlefield.`);
  if (fragileWins) notes.push(`${fragileWins} predicted wins sit within 2 percentage points of the configured safety margin.`);
  notes.push(`${exhausted} DOV squads exhaust their individual budgets; ${result.unused} attempts remain, not necessarily on suitable finishers.`);
  if (moraleOnlySquads) notes.push(`${moraleOnlySquads} hypothetical DOV morale-only squads supply ${moraleOnlyAttacks} planned weakening attacks. They cannot remove hearts or contribute defensive stars.`);
  return { start, powers, tiePolicy, tieWinner, lost, sunRemaining, dovRemaining, starLead, tied, outcome,
    fullClear: sunRemaining === 0, starsRemoved: result.stars, moraleOnlySquads, moraleOnlyAttacks,
    maxLossForLead, maxLossToWin, starsRequired, additionalStarsNeeded, phases, fragileWins, exhausted, notes };
}

export function plotData(result, assessment) {
  let hearts = 0;
  let stars = 0;
  const progress = [{ order: 0, hearts: 0, stars: 0 }];
  for (const action of result.history) {
    if (action.won) hearts++;
    stars += action.starsRemoved;
    progress.push({ order: action.order, hearts, stars });
  }
  const histogram = Array.from({ length: result.config.attempts + 1 }, (_, used) => ({ used, squads: result.attackers.filter((attacker) => attacker.used === used).length }));
  const outlook = Array.from({ length: assessment.start.us + 1 }, (_, losses) => ({ losses, dov: assessment.start.us - losses, sun: assessment.sunRemaining }));
  return { progress, histogram, outlook, phases: assessment.phases };
}

export function assessRace(result, response = null) {
  const dovClearHour = result.fullClear ? result.clearHour : null;
  const sunClearHour = response?.fullClear ? response.clearHour : null;
  const calibratedCadence = (result.config.dovAttackSeconds ?? 0) > 0 && (result.config.sunAttackSeconds ?? 0) > 0;
  const status = !response ? 'unassessed' : dovClearHour === null && sunClearHour === null ? 'neither-clears'
    : dovClearHour === null ? 'sun-only-clear' : sunClearHour === null ? 'dov-only-clear'
      : Math.abs(dovClearHour - sunClearHour) < 1e-9 ? 'same-modeled-time' : dovClearHour < sunClearHour ? 'dov-earlier' : 'sun-earlier';
  return { status, dovClearHour, sunClearHour, calibratedCadence,
    explanation: calibratedCadence ? 'Fixed-order projection using the configured per-alliance attack cadence and squad attempt recovery. Actual availability, travel, routes, and battle outcomes remain assumptions.' : 'Recovery-only lower bounds: no actual first-clear winner is established without attack-cadence assumptions.',
    gameRuleCaveat: 'Clearing first is the tactical objective. It is not treated as an automatic game victory; final-star and tiebreak rules remain separate.' };
}