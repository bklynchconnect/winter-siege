# Winter Siege / DOV vs SUN

## Result

- Hearts removed: 303; remaining: 0
- Stars removed: 126/126
- Eliminations: 60; partially damaged: 0
- Attacks used: 479; unused: 721
- Attacker wins: 303; attacker losses: 176
- Minimum predicted winning margin: 5.015%
- Fixed-order modeled finish: +14.000 hours (attempt recovery plus configured alliance cadence)
- Runtime: 0.835 seconds
- Solver: Pattern MILP complete; restricted candidate set, not a global proof
- Candidate patterns selected from: 656
- Relaxed primary bound gap: 0.00%

Race objective: full battlefield clear; stars removed; earlier full-clear time; hearts removed; fewer attacks; winning margin. A star-ceiling match is not a fastest-clear proof.
Secondary objectives, minimum attempts, and alternative route policies are not proven optimal. The bound gap is against a relaxed theoretical bound, not a certified MILP solver gap.


## Full-star-clear objective and match outlook

- Full-star-clear goal: incomplete
- SUN stars removed: 126/210; still standing: 84
- DOV stars lost in selected scenario: 126
- Projected final stars: DOV 84 vs SUN 84
- Conditional outcome: loss (equal stars; depends on the selected tiebreak)
- DOV star-loss allowance to win: 125
- Scenario: mirror

DOV uses the optimizer; SUN follows a single deterministic rules pass under the same power and budget assumptions. SUN does not use a solver, random trials, or route search.

Preparation-power tiebreak uses the photographed roster totals as an unconfirmed proxy.

- Remove at least 1 more SUN star, or preserve that many more DOV stars, to avoid relying on an unfavorable or unknown tiebreak.
- Selected sequence cleared. 84 SUN stars remain across the full battlefield.
- 232 predicted wins sit within 2 percentage points of the configured safety margin.
- 35 DOV squads exhaust their individual budgets; 721 attempts remain, not necessarily on suitable finishers.

SUN projection: 126 DOV stars and 303 DOV hearts removed in 303 attacks. Strategy: Rules-based SUN (not optimized). One fixed rules-based pass, not an optimized plan or a claim of enemy mistakes.

No statistical win probability is available. Clearing the offensive objective does not itself guarantee a match win.


## First-clear race

- Status: neither-clears
- DOV full-clear time: no full clear found
- SUN full-clear time: no full clear found
- DOV cadence: 0 seconds per alliance attack
- SUN cadence: 0 seconds per alliance attack

Recovery-only lower bounds: no actual first-clear winner is established without attack-cadence assumptions.

Clearing first is the tactical objective. It is not treated as an automatic game victory; final-star and tiebreak rules remain separate.

## Attempted plans and route search

21 generated runs; 21 distinct orders. Stars: min 18, median 126, max 126; mean 117.57, standard deviation 26.67. 0 distinct full clears.

These are deterministic strategy trials, not sampled battle outcomes or probabilities of winning. Duplicate attack traces are excluded from distribution statistics. The recommended run is run-13.

Stronghold sequence was fixed; optional route search was disabled.

Confirmed OR-links: 4 or 5 before 2; 5 or 6 before 3; 2 or 3 before 1. Every displayed and accepted plan is replayed through its dependency and budget constraints.

## Rules and assumptions

SUN opponent model: Rules-based SUN (not optimized). Rules-based SUN follows a fixed legal route, attacks weak defenders first, uses the weakest suitable winner, and weakens only as needed for a feasible finishing cycle. It performs no best-of-plan selection. Timing remains the same simplified cadence/recovery model; opponent strategy selection does not make the race timing more realistic.

Current default: updated October 2026 handover. A defender win reduces morale by 5 points above 90%, then 2 points down to 60%. A heart drop resets morale to 100%, confirmed by the user. CSV hearts and stars override generic guide descriptions.

Additional morale-only players: DOV 0; SUN 0. Each added player supplies 2 separate squads, each capped at 10 attacks. Their attacks are assumed losses that reduce morale, never remove hearts, and cannot be scheduled at the morale floor. They add no defensive squads, hearts, stars, or preparation-power contribution. These are hypothetical resources, not measured squad powers.

- Linear morale-to-power scaling is an unverified approximation.
- User-confirmed OR-links: 4 or 5 unlocks 2; 5 or 6 unlocks 3; 2 or 3 unlocks 1. Route search screens legal sequences but does not prove a globally fastest plan.
- Attack powers are assumed equal to the photographed garrison squad powers.
- 0 hypothetical DOV morale-only players; 2 separate squads each, up to 10 attempts per squad. Their attacks are assumed losses, never remove hearts, and add no defenders or stars.
- Projected hours use squad attempt recovery and 0 assumed seconds per alliance attack. Zero means recovery-only lower bounds, not actual race timing.
- DOV baseline treats the proposed tier budgets as strict reservations; leadership overrides are allowed in the recommended plan.

Predicted outcomes are not guaranteed in-game results. Historical August rates, if selected, are a scenario only and are not the current default.

## Configuration

```json
{
  "label": "Updated October rules",
  "dropThreshold": 90,
  "dropAbove": 5,
  "dropBelow": 2,
  "resetOnHeart": true,
  "preset": "dov",
  "moraleMode": "linear",
  "lookup": {},
  "safetyMargin": 0.05,
  "comparison": ">=",
  "attempts": 10,
  "initialAttempts": 3,
  "recoveryHours": 2,
  "moraleFloor": 60,
  "objective": "race",
  "route": [
    6,
    3,
    1
  ],
  "enforceStages": true,
  "seed": 42,
  "budgetPolicy": "flexible",
  "timeLimit": 5,
  "extraDovPlayers": 0,
  "extraSunPlayers": 0,
  "helperSquadsPerPlayer": 2,
  "attackingSide": "DOV",
  "randomTrials": 12,
  "dovAttackSeconds": 0,
  "sunAttackSeconds": 0,
  "optimizeRoutes": false,
  "routeLimit": 24,
  "dependencies": {
    "1": [
      2,
      3
    ],
    "2": [
      4,
      5
    ],
    "3": [
      5,
      6
    ],
    "4": [],
    "5": [],
    "6": []
  },
  "dependencyMode": "any",
  "opponentStrategy": "rules",
  "enforceDependencies": true
}
```

## Baseline comparison

- dov: 90 hearts, 18 stars, 18 eliminations, 134 attacks; blocked at SH6
- strongest: 191 hearts, 57 stars, 38 eliminations, 289 attacks; blocked at SH3
- weakening: 303 hearts, 126 stars, 60 eliminations, 481 attacks
- greedy: 303 hearts, 126 stars, 60 eliminations, 485 attacks
- value: 303 hearts, 126 stars, 60 eliminations, 481 attacks
- Random 1: 303 hearts, 126 stars, 60 eliminations, 504 attacks
- Random 2: 303 hearts, 126 stars, 60 eliminations, 487 attacks
- Random 3: 303 hearts, 126 stars, 60 eliminations, 509 attacks
- Random 4: 303 hearts, 126 stars, 60 eliminations, 507 attacks
- Random 5: 303 hearts, 126 stars, 60 eliminations, 497 attacks
- Random 6: 303 hearts, 126 stars, 60 eliminations, 519 attacks
- Random 7: 303 hearts, 126 stars, 60 eliminations, 489 attacks
- Random 8: 303 hearts, 126 stars, 60 eliminations, 479 attacks
- Random 9: 303 hearts, 126 stars, 60 eliminations, 506 attacks
- Random 10: 303 hearts, 126 stars, 60 eliminations, 506 attacks
- Random 11: 303 hearts, 126 stars, 60 eliminations, 516 attacks
- Random 12: 303 hearts, 126 stars, 60 eliminations, 511 attacks

The DOV baseline enforces provisional tier reservations, with unused allocations carried forward. The recommended plan can override these reservations. Neither plan pools squad budgets. The baseline uses the selected route order and requires the complete DOV 6/3/1 order for its original meaning.

## Sources

- docs/winter_siege_optimizer_spec_updated.md (supersedes the original handover)
- docs/DOV_guide.pdf
- docs/rules_guide.pdf (historical third-party reference)
- data/extracted/squads.csv and its linked source screenshots/card crops
