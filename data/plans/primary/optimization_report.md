# Winter Siege / DOV vs SUN

## Result

- Hearts removed: 303; remaining: 0
- Stars removed: 126/126
- Eliminations: 60; partially damaged: 0
- Attacks used: 680; unused: 520
- Attacker wins: 303; attacker losses: 377
- Minimum predicted winning margin: 5.043%
- Earliest finish: +14 hours (attempt recovery only)
- Runtime: 0.480 seconds
- Solver: Pattern MILP complete; restricted candidate set, not a global proof
- Candidate patterns selected from: 655
- Relaxed primary bound gap: 0.00%

The selected primary objective reaches its theoretical upper bound under the configured assumptions.
Secondary objectives, minimum attempts, and alternative route policies are not proven optimal. The bound gap is against a relaxed theoretical bound, not a certified MILP solver gap.


## Full-star-clear objective and match outlook

- Full-star-clear goal: incomplete
- SUN stars removed: 126/210; still standing: 84
- DOV stars lost in selected scenario: 126
- Projected final stars: DOV 84 vs SUN 84
- Conditional outcome: loss (equal stars; depends on the selected tiebreak)
- DOV star-loss allowance to win: 125
- Scenario: mirror

The opposing roster is optimized under the same power and budget assumptions. This is a feasible modeled response, not known intent or a certified worst case.

Preparation-power tiebreak uses the photographed roster totals as an unconfirmed proxy.

- Remove at least 1 more SUN star, or preserve that many more DOV stars, to avoid relying on an unfavorable or unknown tiebreak.
- Selected sequence cleared. 84 SUN stars remain across the full battlefield.
- 226 predicted wins sit within 2 percentage points of the configured safety margin.
- 58 DOV squads exhaust their individual budgets; 520 attempts remain, not necessarily on suitable finishers.

SUN projection: 126 DOV stars and 303 DOV hearts removed in 303 attacks. Selected stars objective reaches its upper bound.

No statistical win probability is available. Clearing the offensive objective does not itself guarantee a match win.


## Rules and assumptions

Current default: updated October 2026 handover. A defender win reduces morale by 5 points above 90%, then 2 points down to 60%. A heart drop resets morale to 100%, confirmed by the user. CSV hearts and stars override generic guide descriptions.

- Linear morale-to-power scaling is an unverified approximation.
- Route is a leadership sequencing policy, not a verified in-game unlock graph.
- Attack powers are assumed equal to the photographed garrison squad powers.
- Earliest hours account for attempt recovery only, not rally travel, battle time, or player availability.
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
  "objective": "stars",
  "route": [
    6,
    3,
    1
  ],
  "enforceStages": true,
  "seed": 42,
  "budgetPolicy": "flexible",
  "timeLimit": 5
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

The DOV baseline enforces provisional tier reservations, with unused allocations carried forward. The recommended plan can override these reservations. Neither plan pools squad budgets. The baseline uses the selected route order and requires the complete DOV 6/3/1 order for its original meaning.

## Sources

- docs/winter_siege_optimizer_spec_updated.md (supersedes the original handover)
- docs/DOV_guide.pdf
- docs/rules_guide.pdf (historical third-party reference)
- data/extracted/squads.csv and its linked source screenshots/card crops
