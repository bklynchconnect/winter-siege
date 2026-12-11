# Winter Siege / DOV vs SUN

## Result

- Hearts removed: 590; remaining: 16
- Stars removed: 202/210
- Eliminations: 117; partially damaged: 0
- Attacks used: 1130; unused: 70
- Attacker wins: 590; attacker losses: 540
- Minimum predicted winning margin: 5.015%
- Earliest finish: +14 hours (attempt recovery only)
- Runtime: 5.516 seconds
- Solver: No feasible pattern incumbent
- Candidate patterns selected from: 1222
- Relaxed primary bound gap: 3.81%

Best found feasible plan. Global optimality is not established.
Secondary objectives, minimum attempts, and alternative route policies are not proven optimal. The bound gap is against a relaxed theoretical bound, not a certified MILP solver gap.


## Full-star-clear objective and match outlook

- Full-star-clear goal: incomplete
- SUN stars removed: 202/210; still standing: 8
- DOV stars lost in selected scenario: 210
- Projected final stars: DOV 0 vs SUN 8
- Conditional outcome: loss
- DOV star-loss allowance to win: 201
- Scenario: mirror

The opposing roster is optimized under the same power and budget assumptions. This is a feasible modeled response, not known intent or a certified worst case.

Preparation-power tiebreak uses the photographed roster totals as an unconfirmed proxy.

- This scenario cannot be won on stars alone, even if every SUN defender is cleared.
- SH2 has 16 hearts remaining and prevents later stages under the selected clear-first policy.
- 355 predicted wins sit within 2 percentage points of the configured safety margin.
- 111 DOV squads exhaust their individual budgets; 70 attempts remain, not necessarily on suitable finishers.

SUN projection: 210 DOV stars and 606 DOV hearts removed in 606 attacks. Selected stars objective reaches its upper bound.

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
    1,
    4,
    5,
    2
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
- weakening: 499 hearts, 166 stars, 99 eliminations, 790 attacks; blocked at SH5
- greedy: 499 hearts, 166 stars, 99 eliminations, 794 attacks; blocked at SH5
- value: 499 hearts, 166 stars, 99 eliminations, 790 attacks; blocked at SH5
- Random 1: 499 hearts, 166 stars, 99 eliminations, 818 attacks; blocked at SH5
- Random 2: 499 hearts, 166 stars, 99 eliminations, 796 attacks; blocked at SH5
- Random 3: 499 hearts, 166 stars, 99 eliminations, 792 attacks; blocked at SH5
- Random 4: 499 hearts, 166 stars, 99 eliminations, 821 attacks; blocked at SH5

The DOV baseline enforces provisional tier reservations, with unused allocations carried forward. The recommended plan can override these reservations. Neither plan pools squad budgets. The baseline uses the selected route order and requires the complete DOV 6/3/1 order for its original meaning.

## Sources

- docs/winter_siege_optimizer_spec_updated.md (supersedes the original handover)
- docs/DOV_guide.pdf
- docs/rules_guide.pdf (historical third-party reference)
- data/extracted/squads.csv and its linked source screenshots/card crops
