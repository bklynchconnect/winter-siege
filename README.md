# Winter Siege / DOV vs SUN

Open [winter-siege.html](winter-siege.html) in a browser. It runs locally without a server or runtime network dependencies. Keep it beside the `data` and `docs` folders so card crops and source documents remain available.

## Getting Started (No Installation Needed)

You only need a web browser. You do not need Python, coding tools, or any extra software.

1. **Download:** On this project's GitHub page, click the green **Code** button, then choose **Download ZIP**.
2. **Unzip:** Find the downloaded ZIP file, usually in your Downloads folder. On Windows, right-click it and choose **Extract All**, then **Extract**. On a Mac, double-click the ZIP file to unzip it.
3. **Open the extracted folder:** Open the new folder and look for [winter-siege.html](winter-siege.html). You may need to open one more folder inside it. Windows may show the name as **winter-siege** if file extensions are hidden.
4. **Launch the app:** Double-click [winter-siege.html](winter-siege.html) to open it in your browser. If it opens in another program, right-click it, choose **Open with**, and select your browser, such as Chrome or Edge.
5. **Wait for the calculations:** The app starts calculating automatically. Once it finishes, you can explore the plans, plots, and settings.

**Important:** Extract the whole ZIP before opening the page. Do not open it from inside the ZIP or move the HTML out of its folder; keep the other files and folders with it so the squad images and guides work. After downloading, the app works offline.

## Planning model

The current source is [the updated optimizer handover](docs/winter_siege_optimizer_spec_updated.md), together with the DOV guide and user-confirmed heart resets:

- Defender victories lower morale: 100, 95, 90, 88, ... 60.
- Attacker victories remove one heart and reset defender morale to 100%.
- Normal squads have five hearts; slot-one Wardens have six, as photographed.
- Stars disappear only when a defending squad loses its final heart.
- Each attacking squad has its own budget of up to ten attempts. No player-level pooling.
- The tactical objective is to eliminate every SUN star before SUN eliminates every DOV star. The default race objective compares feasible plans lexicographically: full battlefield clear, stars removed, earlier modeled full-clear time, hearts removed, fewer attacks, then winning margin. Stars-first and hearts-first remain comparison modes.
- User-confirmed OR-links: **4 or 5 before 2; 5 or 6 before 3; 2 or 3 before 1**. Thus 6/3/1, 5/2/1, and 4/2/1 are legal paths. Clearing whole tiers is not required.
- The fixed default DOV sequence is SH6, SH3, SH1, SH4, SH5, SH2. Optional legal-order search may reorder the selected scope. The original DOV primary sequence remains a limited scope, not a full battlefield clear. Manual app plans also enforce the confirmed OR-links.

Linear scaling of displayed power by morale and the default 5% safety margin are planning assumptions, not guaranteed combat rules. Garrison powers are assumed usable as attack powers. Rally composition, player availability, actual battle duration, and enemy decisions are not known.

The older August morale preset is retained only for historical comparison. It is not the current default. Source PDFs are third-party material, not official game rules.

## Optimizer

The simulator was implemented and tested before the optimizer. Multiple resource-aware heuristics generate per-enemy sequences. A bounded candidate set is passed to `javascript-lp-solver` as a binary, multiple-choice resource-allocation model. Every accepted plan is replayed through the independent simulator. Fractional timeout results are rejected, and a valid heuristic incumbent is retained if needed.

The DOV comparison treats its proposed tier budgets as strict reservations with unused allocations carried forward. The recommended plan can override them. The original DOV primary sequence must be used for that baseline to retain its original meaning.

The Python/OR-Tools/CLI implementation language in the handover is superseded by your request for a standalone HTML app. This implementation uses a JavaScript MILP solver in a background worker; it is not CP-SAT. Candidate generation is restricted, so a solver completion is not a global optimality proof. Matching a stars/hearts ceiling is not proof of fastest clearance. Race-time optimality and secondary tie-breakers are not globally proven; the MILP allocates attack patterns while the independent simulator scores timing.

## Inputs and outputs

The app embeds [the extracted roster](data/extracted/squads.csv). It accepts replacement combined-roster CSVs with the same columns. Optional `attempt_limit` and `morale` columns override individual squad budgets and initial defender morale. Attempt limits must not exceed the selected global cap. Malformed input is rejected. Player names need not be exact because team/stronghold/slot IDs and card paths identify squads.

You can activate/deactivate attacking squads, edit powers, change assumptions, and export the ordered attack CSV, enemy summaries, squad usage, Markdown report, or full JSON result. Changes mark existing results stale until recalculated. Modeled attack hours combine 3 initial attempts, recovery of 1 attempt every 2 hours, and the selected per-alliance attack cadence. Zero cadence gives recovery-only lower bounds.

## Help and additional players

Question-mark buttons explain controls on hover, keyboard focus, or click/tap. Clicking pins the tooltip; Escape or clicking outside dismisses it. Help updates with the selected option. For example, Custom authorization keeps the current sequence for manual editing; it does not grant game permissions or bypass prerequisites.

Separate Extra DOV players and Extra SUN players inputs add hypothetical morale-only attackers. Each added player supplies two independent squads by default; one squad is selectable. Each squad has its own selected attempt cap and recovery schedule. These attacks are assumed losses that reduce morale, never remove hearts, and cannot be scheduled at the morale floor. Extras add no defenders, hearts, stars, photographed power, or tiebreak contribution. Synthetic roles are labeled in schedules and exports rather than assigned invented power or card crops. The no-extra-player incumbent remains available when extra players are added.

## Attempted plans and route search

Attempted plans displays DOV and SUN run archives, unique-order counts, mean/median/range/standard deviation of stars removed, full clears found, outcome distributions, and attack-cost scatter plots. Seeded random target orders are mixed with fixed baselines, finisher-reservation heuristics, route-screen candidates, and feasible MILP results. Duplicate attack traces are excluded from distribution statistics. These statistics describe strategy trials under one deterministic model, not probabilities of winning or random battle outcomes.

Use Inspect to replay a candidate and export its exact attack order without replacing the recommended headline assessment. DOV and SUN trial statistics can also be exported as CSV; JSON retains compact replay traces. Random trials and seed are configurable. Heuristic trials repeat with the same inputs; time-limited solver incumbents can vary with available runtime.

Search legal stronghold orders is optional. It enumerates the confirmed prerequisite graph and screens up to the configured route budget with heuristics, then refines the best route. The full six-stronghold OR graph has 176 legal orders. Default screening is 24; select 176 or more to screen all. The preferred legal order is retained in limited screening. This is exhaustive route enumeration only when all routes are screened, not exhaustive attack allocation or a fastest-clear proof. Full-stage clearance is enforced during route search. The graph editor can model alternative scenarios; Any listed prerequisite is the confirmed default.

## First-clear timing

DOV/SUN seconds per attack specify an assumed aggregate completion interval between consecutive attacks in each side's fixed global order. The simulator combines that cadence with squad attempt recovery. Parallel rallies, travel, and real player availability are not simulated. Zero seconds is the default and means recovery-only lower bounds; it does **not** establish an actual first-clear race winner.

The race panel distinguishes full-clear times from plans that never clear everything. Clearing first remains a tactical objective, not an invented automatic game-victory rule: the separately displayed final-star and preparation-power tiebreak assessment remains in place.

## Plots and match outlook

The opening overview includes five locally rendered Chart.js plots: full-star-clear progress by stronghold, win/loss star-loss boundary, cumulative hearts/stars by attack order, attack cost by stronghold, and DOV-versus-SUN star removal. Plots support hover inspection and PNG export; summaries remain available as text and tables.

The default comparison is **optimized DOV versus rules-based SUN**, not two optimized alliances. Select **SUN strategy** to change this assumption:

- **Rules-based - no plan search (default):** one deterministic pass. SUN follows a fixed 6/3/1/4/5/2 priority, choosing only currently eligible strongholds within its target scope. Within each stronghold it attacks the weakest defenders first, sends the weakest available winning squad, and weakens only when no immediate win is available and a finishing cycle can be completed. Unfinishable standalone weakening cycles are not retained. SUN does not use a solver, random trials, route search, or best-of-plan selection, and does not inherit DOV's optimized order.
- **Optimized - stress test:** SUN uses the same search machinery as DOV, including the selected trial and route-search settings. This is a stronger planning assumption, not a proven worst case.

Both policies use the same battle/morale model, safety margin, squad budgets, and selected cadence. Rules-based means a competent simple heuristic, not random targeting or intentionally wasted attacks; a stronger SUN roster may still clear everything. Its Attempted plans view therefore contains one pass, while DOV retains its searched candidates. The chosen policy is recorded in JSON and Markdown exports.

The enemy projection reverses the roster and assumes all photographed SUN squads participate; DOV squads excluded from attacking remain in the defensive roster. SUN's extra morale-only players remain independently configurable. Choose the same target-stronghold set, all six strongholds, or manual DOV star losses. For rules-based SUN, target scope does not copy DOV's route: SUN uses its own fixed legal priority. Optimized SUN searches routes only when enabled. The model exposes SUN hearts/stars removed, attacks spent, source-linked projected attack order, and squad usage. Neither policy is SUN's known intent.

The headline compares **stars remaining** across the entire battlefield, while the race panel compares first-clear times under the selected cadence. It distinguishes full offensive clearance from a conditional match win. Equal-star scenarios use a configurable preparation-power tiebreak assumption; roster power is only an unconfirmed proxy. Equal power leaves the result unresolved because the subsequent score-timing tiebreak is unknown. A feasible SUN response is neither SUN's known intent nor a certified worst case. No statistical win probability is claimed.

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
node scripts/export-plan.mjs --optimize-routes --route-limit 24 --extra-dov 3 --extra-sun 2 --trials 12 --dov-seconds 30 --sun-seconds 30
node scripts/export-plan.mjs --sun-strategy optimized
```

The sensitivity sweep compares 0%, 5%, and 10% margins; 3 versus 10 attempts; and linear versus no morale-power reduction. Sweep rows are heuristic comparisons, not global proofs. The app exposes a calibrated lookup mode for measured morale multipliers.

Snapshot export defaults to the all-six campaign. `--primary` produces the original 6/3/1 scope. Both include SUN's same-scope projection, DOV defensive summary, and conditional outlook in the report and JSON.

Snapshots also export `attempted_plans.csv` and `sun_attempted_plans.csv`. Options include `--sun-strategy rules|optimized` (default `rules`), `--helper-squads`, `--seed`, the extra-player counts, trial count, route budget, and per-side cadence shown above. Running an export refreshes the selected snapshot folder with that scenario's assumptions.

The build embeds JavaScript, the solver worker, styles, and roster data into the HTML. Rebuild after source or roster changes. Original extraction scripts and data provenance are mapped in [FEATURE_MAP.md](FEATURE_MAP.md).