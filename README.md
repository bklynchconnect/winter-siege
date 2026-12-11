# Winter Siege / DOV vs SUN

Open [winter-siege.html](winter-siege.html) in a browser. It runs locally without a server or runtime network dependencies. Keep it beside the `data` and `docs` folders so card crops and source documents remain available.

## Planning model

The current source is [the updated optimizer handover](docs/winter_siege_optimizer_spec_updated.md), together with the DOV guide and user-confirmed heart resets:

- Defender victories lower morale: 100, 95, 90, 88, ... 60.
- Attacker victories remove one heart and reset defender morale to 100%.
- Normal squads have five hearts; slot-one Wardens have six, as photographed.
- Stars disappear only when a defending squad loses its final heart.
- Each attacking squad has its own budget of up to ten attempts. No player-level pooling.
- The campaign goal is to remove every SUN star. Stars-first optimization across all six strongholds is the default; hearts-first remains a comparison mode.
- The default DOV sequence is SH6, SH3, SH1, SH4, SH5, SH2. The original DOV primary sequence remains selectable as a limited scope, not a full campaign clear. Full clearance before advancing is an editable leadership policy, not a verified map-unlock graph.

Linear scaling of displayed power by morale and the default 5% safety margin are planning assumptions, not guaranteed combat rules. Garrison powers are assumed usable as attack powers. Rally composition, actual unlock dependencies, player availability, battle time, and enemy counterattacks are not known.

The older August morale preset is retained only for historical comparison. It is not the current default. Source PDFs are third-party material, not official game rules.

## Optimizer

The simulator was implemented and tested before the optimizer. Multiple resource-aware heuristics generate per-enemy sequences. A bounded candidate set is passed to `javascript-lp-solver` as a binary, multiple-choice resource-allocation model. Every accepted plan is replayed through the independent simulator. Fractional timeout results are rejected, and a valid heuristic incumbent is retained if needed.

The DOV comparison treats its proposed tier budgets as strict reservations with unused allocations carried forward. The recommended plan can override them. The original DOV primary sequence must be used for that baseline to retain its original meaning.

The Python/OR-Tools/CLI implementation language in the handover is superseded by your request for a standalone HTML app. This implementation uses a JavaScript MILP solver in a background worker; it is not CP-SAT. Candidate generation is restricted, so a solver completion is not a global optimality proof. The app claims primary optimality only when a feasible plan reaches a theoretical upper bound. Minimum attempts and secondary tie-breakers are not proven optimal.

## Inputs and outputs

The app embeds [the extracted roster](data/extracted/squads.csv). It accepts replacement combined-roster CSVs with the same columns. Optional `attempt_limit` and `morale` columns override individual squad budgets and initial defender morale. Attempt limits must not exceed the selected global cap. Malformed input is rejected. Player names need not be exact because team/stronghold/slot IDs and card paths identify squads.

You can activate/deactivate attacking squads, edit powers, change assumptions, and export the ordered attack CSV, enemy summaries, squad usage, Markdown report, or full JSON result. Changes mark existing results stale until recalculated. Earliest attack hours account only for 3 initial attempts and recovery of 1 attempt every 2 hours.

## Plots and match outlook

The opening overview includes five locally rendered Chart.js plots: full-star-clear progress by stronghold, win/loss star-loss boundary, cumulative hearts/stars by attack order, attack cost by stronghold, and DOV-versus-SUN star removal. Plots support hover inspection and PNG export; summaries remain available as text and tables.

The enemy projection reverses the roster and optimizes SUN against DOV with the same mechanics and attempt cap. SUN is assumed to field all photographed squads; DOV squads excluded from attacking remain in the defensive roster. Choose a mirrored route or an all-six response, or enter a manual DOV star-loss scenario. The model exposes SUN hearts/stars removed, attacks spent, source-linked projected attack order, and squad usage.

The headline compares **stars remaining** across the entire battlefield. It distinguishes full offensive clearance from a conditional match win. Equal-star scenarios use a configurable preparation-power tiebreak assumption; roster power is only an unconfirmed proxy. Equal power leaves the result unresolved because the subsequent score-timing tiebreak is unknown. A feasible SUN response is neither SUN's known intent nor a certified worst case. No statistical win probability is claimed.

Current default-model snapshot: DOV removes 202/210 SUN stars; the SUN projection removes 210/210 DOV stars. This produces a conditional 0-8 loss, not an actual event forecast. Battle calibration, participation, route dependencies, and better plans can change the outlook.

Saved plan snapshots live under `data/plans/primary/` and optionally `data/plans/all_six/`. They are model predictions, not live event state.

## Development

Local build dependencies live in the ignored `.tools` folder:

```powershell
npm install --prefix .tools --no-save --package-lock=false tesseract.js sharp pdfjs-dist esbuild lucide papaparse javascript-lp-solver chart.js
node --test tests/optimizer.test.mjs
node scripts/build-app.cjs
node scripts/export-plan.mjs --sensitivity
node scripts/export-plan.mjs --primary
```

The sensitivity sweep compares 0%, 5%, and 10% margins; 3 versus 10 attempts; and linear versus no morale-power reduction. Sweep rows are heuristic comparisons, not global proofs. The app exposes a calibrated lookup mode for measured morale multipliers.

Snapshot export defaults to the all-six campaign. `--primary` produces the original 6/3/1 scope. Both include SUN's mirrored-route plan, DOV defensive summary, and conditional outlook in the report and JSON.

The build embeds JavaScript, the solver worker, styles, and roster data into the HTML. Rebuild after source or roster changes. Original extraction scripts and data provenance are mapped in [FEATURE_MAP.md](FEATURE_MAP.md).