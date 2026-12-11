import { attemptLimit } from './engine.mjs';

export function planRows(result, rows) {
  const roster = new Map(rows.map((row) => [row.id, row]));
  return result.history.map((action) => {
    const attacker = roster.get(action.attackerId);
    const enemy = roster.get(action.enemyId);
    return { order: action.order, attacker_id: attacker.id, player: attacker.player, squad: attacker.squad,
      attacker_power: attacker.power, target_id: enemy.id, target_player: enemy.player, stronghold: enemy.stronghold,
      slot: enemy.slot, target_power: enemy.power, outcome: action.won ? 'attacker_wins' : 'attacker_loses',
      morale_before: action.moraleBefore, morale_after: action.moraleAfter, hearts_before: action.heartsBefore,
      hearts_after: action.heartsAfter, stars_removed: action.starsRemoved, effective_power_before: action.effectivePowerBefore,
      effective_power_after: action.effectivePowerAfter, winning_margin_percent: action.won ? +(action.margin * 100).toFixed(3) : '',
      earliest_hour: action.earliestHour, squad_attempt: action.squadAttempt,
      attacker_card: attacker.card_image ?? '', target_card: enemy.card_image ?? '' };
  });
}

export function usageRows(result) {
  return result.attackers.map((attacker) => ({ squad_id: attacker.id, player: attacker.player, squad: attacker.squad,
    power: attacker.power, attempt_limit: attemptLimit(attacker, result.config), attempts_used: attacker.used,
    unused_attempts: attemptLimit(attacker, result.config) - attacker.used, card_image: attacker.card_image ?? '' }));
}

export function enemyRows(result, rows) {
  const initial = new Map(rows.map((row) => [row.id, row]));
  return result.enemies.map((enemy) => {
    const attacks = result.history.filter((action) => action.enemyId === enemy.id);
    return { enemy_id: enemy.id, player: enemy.player, stronghold: enemy.stronghold, slot: enemy.slot,
      power: enemy.power, hearts_start: enemy.hearts, hearts_remaining: enemy.remaining,
      morale_start: initial.get(enemy.id).morale ?? 100, morale_final: enemy.morale,
      attacks: attacks.length, attacker_wins: attacks.filter((action) => action.won).length,
      attacker_losses: attacks.filter((action) => !action.won).length, eliminated: enemy.remaining === 0,
      stars_removed: enemy.hearts > 0 && enemy.remaining === 0 ? enemy.stars : 0, card_image: enemy.card_image ?? '' };
  });
}

export function reportMarkdown(result) {
  const remaining = result.enemies.filter((enemy) => result.config.route.includes(enemy.stronghold)).reduce((sum, enemy) => sum + enemy.remaining, 0);
  const partial = result.enemies.filter((enemy) => enemy.remaining > 0 && enemy.remaining < enemy.hearts).length;
  const outlook = result.outlook;
  const assessment = outlook ? `
## Full-star-clear objective and match outlook

- Full-star-clear goal: ${outlook.fullClear ? 'reached under the model' : 'incomplete'}
- SUN stars removed: ${outlook.starsRemoved}/${outlook.start.them}; still standing: ${outlook.sunRemaining}
- DOV stars lost in selected scenario: ${outlook.lost ?? 'not assessed'}
- Projected final stars: DOV ${outlook.dovRemaining ?? 'unknown'} vs SUN ${outlook.sunRemaining}
- Conditional outcome: ${outlook.outcome}${outlook.tied ? ' (equal stars; depends on the selected tiebreak)' : ''}
- DOV star-loss allowance to win: ${outlook.maxLossToWin < 0 ? 'none' : outlook.maxLossToWin}
- Scenario: ${outlook.scenario ?? 'configured opponent response'}

${outlook.responseAssumption ?? 'The opposing roster is optimized under the same power and budget assumptions. This is a feasible modeled response, not known intent or a certified worst case.'}

${outlook.tieAssumption ?? 'Preparation-power tiebreak uses the photographed roster totals as an unconfirmed proxy.'}

${outlook.notes.map((note) => '- ' + note).join('\n')}

${result.counterattack && outlook.scenario !== 'manual' ? `SUN projection: ${result.counterattack.stars} DOV stars and ${result.counterattack.hearts} DOV hearts removed in ${result.counterattack.attemptsUsed} attacks. ${result.counterattack.primaryProven ? 'Selected stars objective reaches its upper bound.' : 'Best found, not proven optimal.'}` : 'No attack-by-attack opponent projection is attached to this scenario.'}

No statistical win probability is available. Clearing the offensive objective does not itself guarantee a match win.
` : '\n## Match outlook\n\nNot assessed. This report contains an offensive plan only; it does not establish a match win.\n';
  return `# Winter Siege / DOV vs SUN

## Result

- Hearts removed: ${result.hearts}; remaining: ${remaining}
- Stars removed: ${result.stars}/${result.upperStars}
- Eliminations: ${result.eliminated}; partially damaged: ${partial}
- Attacks used: ${result.attemptsUsed}; unused: ${result.unused}
- Attacker wins: ${result.hearts}; attacker losses: ${result.failures}
- Minimum predicted winning margin: ${(result.minWinningMargin * 100).toFixed(3)}%
- Earliest finish: +${result.earliestFinish} hours (attempt recovery only)
- Runtime: ${(result.runtimeMs / 1000).toFixed(3)} seconds
- Solver: ${result.solverStatus}
- Candidate patterns selected from: ${result.patterns}
- Relaxed primary bound gap: ${(result.boundGap * 100).toFixed(2)}%

${result.primaryProven ? 'The selected primary objective reaches its theoretical upper bound under the configured assumptions.' : 'Best found feasible plan. Global optimality is not established.'}
Secondary objectives, minimum attempts, and alternative route policies are not proven optimal. The bound gap is against a relaxed theoretical bound, not a certified MILP solver gap.

${assessment}

## Rules and assumptions

Current default: updated October 2026 handover. A defender win reduces morale by 5 points above 90%, then 2 points down to 60%. A heart drop resets morale to 100%, confirmed by the user. CSV hearts and stars override generic guide descriptions.

${result.warnings.map((warning) => '- ' + warning).join('\n')}

Predicted outcomes are not guaranteed in-game results. Historical August rates, if selected, are a scenario only and are not the current default.

## Configuration

\`\`\`json
${JSON.stringify(result.config, null, 2)}
\`\`\`

## Baseline comparison

${result.benchmarks.map((item) => `- ${item.strategy}: ${item.hearts} hearts, ${item.stars} stars, ${item.eliminated} eliminations, ${item.attempts} attacks${item.blockedAt ? '; blocked at SH' + item.blockedAt : ''}`).join('\n')}

The DOV baseline enforces provisional tier reservations, with unused allocations carried forward. The recommended plan can override these reservations. Neither plan pools squad budgets. The baseline uses the selected route order and requires the complete DOV 6/3/1 order for its original meaning.

## Sources

- docs/winter_siege_optimizer_spec_updated.md (supersedes the original handover)
- docs/DOV_guide.pdf
- docs/rules_guide.pdf (historical third-party reference)
- data/extracted/squads.csv and its linked source screenshots/card crops
`;
}