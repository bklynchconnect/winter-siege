# Whiteout Survival --- Winter Siege Attack Optimizer

## Project goal

Build a local Python optimizer that accepts attacking squad powers and
enemy garrison powers, then produces a coordinated attack schedule for
Winter Siege.

The optimizer must account for the fact that attacks against an enemy
are sequential and stateful:

-   If the attacker wins, the enemy loses one Heart and its Morale
    resets to 100%.
-   If the defender wins, the enemy keeps its Heart but loses Morale,
    making it weaker for subsequent attacks.
-   Each attacking squad has a limited number of attempts.
-   Attacks against different enemies are independent except for the
    shared attempt budgets of the attacking squads.

The primary objective is to maximize total enemy Hearts removed. The
optimizer should also report full eliminations, attack attempts
consumed, unused attempts, predicted margins, and all modeling
assumptions.

This is a deterministic combinatorial optimization problem. Do not start
with reinforcement learning. Build and validate a simulator first, then
compare exact optimization and heuristic approaches.

------------------------------------------------------------------------

## 1. Winter Siege mechanics and references

The following third-party guides describe the October 2026 Winter Siege
rules/update. They are not official game documentation; if the live
in-game rules panel contradicts them, the game takes precedence.

-   [WoS Tools --- Winter
    Siege](https://wostools.net/wiki/events/winter-siege)
-   [WoS Guru --- Winter Siege](https://wosguru.com/winter-siege)
-   [Waldo and Wilma's Knowledge Book --- Winter
    Siege](https://greenwh.github.io/wos-knowledge/events/winter-siege)
-   [Heaven Guardian --- Winter Siege
    Guide](https://heaven-guardian.com/whiteout-survival-winter-siege-guide/)
    --- older guide; do not use its August morale thresholds as the
    current model without rechecking.

### 1.1 Morale

The updated morale progression described by the newer references is:

-   Defender starts at 100% Morale.
-   Each successful defense reduces Morale by 5 percentage points while
    Morale is above 90%.
-   At 90% or below, each successful defense reduces Morale by 2
    percentage points.
-   Morale cannot fall below 60%.
-   A successful attacker victory removes one Heart and resets the
    defender's Morale to 100%.
-   The attacker squad remains at 100% Morale under the described
    mechanic.

Terminology is important:

-   **Attacker win / successful attack:** attacker wins the battle,
    removes one enemy Heart, and defender Morale resets to 100%.
-   **Defender win / successful defense / failed attack:** defender
    retains its Heart, but its Morale decreases.

Expected progression from a fresh 100% Morale enemy, assuming every
attack is a successful defense:

``` text
100 -> 95 -> 90 -> 88 -> 86 -> 84 -> 82 -> 80
    -> 78 -> 76 -> 74 -> 72 -> 70 -> 68 -> 66
    -> 64 -> 62 -> 60 -> 60 ...
```

Implement this transition as a pure function:

``` python
def morale_after_defender_win(morale: int) -> int:
    if morale > 90:
        return max(60, morale - 5)
    return max(60, morale - 2)
```

Use integer percentage points, not floating-point values, for Morale
state.

After an attacker win:

``` python
def morale_after_attacker_win() -> int:
    return 100
```

**Critical modeling consequence:** Morale does not continuously decline
across all Hearts. Every Heart removed resets Morale to 100%. To remove
multiple Hearts from one enemy, the attacking alliance must weaken the
defender again after each Heart-loss reset.

### 1.2 Hearts

The newer references describe:

  Enemy type       Starting Hearts
  -------------- -----------------
  Normal squad                   5
  Warden squad                   6

Make Heart count an explicit per-enemy input. Do not hardcode five
Hearts for every enemy. The user's current dataset may use five for all
120 enemies if that matches the in-game roster, but the data model must
support six-Heart Wardens and other values.

### 1.3 Attack attempts

The described event structure is:

-   Each deployed squad starts with 3 attempts.
-   One additional attempt recovers every 2 hours.
-   Up to 7 additional attempts can recover.
-   Maximum: 10 attempts per deployed squad.
-   A player can deploy up to two squads, giving up to 20 attempts total
    if both squads reach their cap.

**Do not treat the 20 attempts as one pooled budget in the faithful
event model.** Each of the player's two squads has its own 10-attempt
limit. A squad's power and attempt budget must remain associated with
that squad.

If the user supplies only one power value per player, support a
simplified one-squad-per-player mode, but label it clearly as a modeling
approximation. Do not fabricate the second squad's power.

### 1.4 Defender power and Morale

The newer guides describe Morale as reducing the defender's combat
stats. They describe the defender's stats as scaling with Morale. For a
first approximation, model:

``` python
effective_enemy_power = base_enemy_power * morale / 100.0
```

For example, if baseline enemy power is 10,000,000:

    Morale   Approximate effective power
  -------- -----------------------------
      100%                    10,000,000
       95%                     9,500,000
       90%                     9,000,000
       80%                     8,000,000
       70%                     7,000,000
       60%                     6,000,000

**Important caveat:** the game battle is based on combat stats, troops,
and heroes, not necessarily a single displayed aggregate power number.
Multiplying displayed power by Morale is a practical scalar
approximation for this optimizer, not a guarantee that every real battle
resolves exactly this way. Keep this relationship configurable and
expose it in every report. Calibrate it against observed in-game battles
if possible.

### 1.5 Battle outcome simplification

The user's requested initial assumption is that greater attacking power
wins, with a configurable safety margin to avoid modeling close-power
battle complexity.

Use:

``` python
attacker_wins = (
    attacker_power >= effective_enemy_power * (1.0 + safety_margin)
)
```

Make the comparison operator configurable (`>=` or `>`). The margin is
an optimizer assumption, not a confirmed game rule.

If the attacker wins: 1. Consume one attempt from that attacking squad.
2. Remove one Heart from the enemy. 3. Reset enemy Morale to 100%. 4. If
Hearts reach zero, mark the enemy eliminated and prohibit further
attacks against it.

If the attacker loses: 1. Consume one attempt from that attacking squad.
2. Remove no Hearts. 3. Reduce enemy Morale using the transition above.
4. Recalculate effective enemy power. 5. The enemy may be vulnerable to
a later attack.

Do not reduce Morale on an attacker win in addition to resetting it. Do
not remove a Heart on an attacker loss.

------------------------------------------------------------------------

## 2. Problem definition

Let:

-   `M` be the number of attacking squads.
-   `J` be the number of enemy garrisons (the current use case has 120).
-   `P[i]` be attacking squad `i`'s power.
-   `B[i]` be attacking squad `i`'s attempt budget, normally at most 10.
-   `H[j]` be enemy `j`'s initial Heart count.
-   `E[j]` be enemy `j`'s baseline power.
-   `morale[j]` be enemy `j`'s current Morale.

Each attack is an assignment of one available attacking squad to one
non-eliminated enemy. An attack consumes one attempt regardless of
outcome.

### Enemy state

At minimum:

``` python
EnemyState(
    enemy_id,
    base_power,
    morale,
    hearts_remaining,
)
```

Derived:

``` python
effective_power = morale_power_function(base_power, morale)
```

### Attacking squad state

At minimum:

``` python
AttackingSquad(
    squad_id,
    player_id,
    squad_name,
    power,
    attempt_limit,
    attempts_used,
)
```

Keep squad budgets separate. If both squads belong to one player, they
are still distinct resources.

### Sequential enemy state transitions

For each enemy, attacks form a sequence. A typical cycle can look like:

``` text
Fresh enemy: 5 Hearts, 100% Morale
  weak squad attacks -> defender wins -> 95% Morale, 5 Hearts
  weak squad attacks -> defender wins -> 90% Morale, 5 Hearts
  stronger squad attacks -> attacker wins -> 100% Morale, 4 Hearts
  weak squad attacks -> defender wins -> 95% Morale, 4 Hearts
  ...
```

The optimizer must simulate this sequence exactly under the configured
deterministic model. The same attacking squad may attack the same enemy
more than once if it has attempts remaining and doing so is beneficial.

------------------------------------------------------------------------

## 3. Inputs and configuration

Use CSV input for the squads and enemies, plus a YAML or JSON
configuration file. Do not bury game assumptions in optimizer code.

### 3.1 `attack_squads.csv`

Recommended columns:

``` csv
squad_id,player_id,squad_name,power,attempt_limit
P01-A,P01,Alpha,7000000,10
P01-B,P01,Bravo,6500000,10
P02-A,P02,Alpha,8500000,10
P02-B,P02,Bravo,8200000,10
```

The normal event model uses two rows per player when two squads are
deployed.

### 3.2 `enemies.csv`

``` csv
enemy_id,enemy_name,enemy_type,base_power,hearts,morale
E001,Enemy 001,normal,10000000,5,100
E002,Enemy 002,warden,12500000,6,100
E003,Enemy 003,normal,9000000,5,100
```

The user currently expects to provide 120 enemy rows. Do not hardcode
the number of enemies.

Validate: - IDs are unique. - Powers are positive. - Hearts are
nonnegative integers. - Morale is between the configured floor and
100. - Attempt limits are nonnegative integers and do not exceed the
configured maximum unless an explicit override is enabled. - Every squad
has a unique ID. - Report missing or malformed values clearly.

### 3.3 Suggested `config.yaml`

``` yaml
battle:
  safety_margin: 0.05
  comparison: ">="
  morale_start: 100
  morale_floor: 60
  morale_drop_above_90: 5
  morale_drop_at_or_below_90: 2
  reset_morale_after_attacker_win: true

attacks:
  initial_attempts_per_squad: 3
  recovery_attempts_per_squad: 7
  recovery_interval_hours: 2
  max_attempts_per_squad: 10

morale_power:
  mode: "linear"
  # linear is a scalar approximation: base_power * morale / 100.
  # Keep this mode explicitly labeled as an approximation.
  # Allow a lookup mode for empirical calibration.

optimization:
  objective: "hearts_removed"
  prioritize_full_eliminations: true
  deterministic_seed: 42
```

If attack recovery timing is not relevant because the user already
supplies the final available attempts, allow `attempt_limit` in the CSV
to override the default. The initial version need not schedule attacks
over time, but the model should be extensible to time-dependent
recovery.

------------------------------------------------------------------------

## 4. Simulator: build this before the optimizer

Implement a deterministic simulator that accepts an ordered list of
`(squad_id, enemy_id)` attacks and returns the complete state transition
for every attack.

For every attack, record: - Global attack order. - Squad and player. -
Enemy. - Attacker power. - Enemy Morale before attack. - Enemy effective
power before attack. - Predicted outcome. - Safety margin / power
ratio. - Enemy Morale after attack. - Hearts before and after. -
Attempts used by the attacking squad.

Reject invalid plans: - Squad has no attempts remaining. - Enemy has
already been eliminated. - Unknown squad or enemy ID. - Malformed
action. - Any attack sequence that violates a configured constraint.

The simulator must be independent of OR-Tools or any optimizer library.
Any optimizer candidate must be evaluated by this same simulator.

### Required mechanics unit tests

1.  Morale transition: 100 → 95.
2.  Morale transition: 95 → 90.
3.  Morale transition: 90 → 88.
4.  Morale transition: 62 → 60.
5.  Morale remains 60 after another defender win.
6.  Attacker win removes exactly one Heart.
7.  Attacker win resets Morale to 100%.
8.  Attacker loss removes no Hearts.
9.  Attacker loss reduces Morale by the correct amount.
10. An eliminated enemy cannot be attacked.
11. A squad cannot exceed its attempt limit.
12. Two squads belonging to one player have separate attempt budgets.
13. A weak attack can be useful by lowering Morale for a later attack.
14. After a Heart is removed, the next attack must use the reset 100%
    Morale state.
15. Safety margin changes outcomes as expected.
16. Normal and Warden enemies can have different Heart counts.

------------------------------------------------------------------------

## 5. Optimization approach

### 5.1 Structure of the problem

Enemies are independent except for the global attempt budgets of
attacking squads. For each enemy, an attack sequence determines: - Which
squads spend attempts. - How many Hearts are removed. - How many failed
attacks (defender wins) are needed to weaken the enemy before each Heart
removal.

The global optimizer chooses a sequence for each enemy while respecting
each squad's attempt budget across all enemies.

This suggests a pattern-based decomposition.

### 5.2 Recommended strategy: pattern generation + CP-SAT

For each enemy, generate candidate attack sequences (patterns). Each
pattern is an ordered sequence of attacking squad IDs applied to that
enemy.

Simulate each pattern to calculate: - Hearts removed. - Attempts
consumed from each squad. - Final enemy state. - Attack-by-attack
history.

Then select at most one pattern per enemy while enforcing each squad's
total attempt budget.

This becomes a multiple-choice, multidimensional resource-allocation
problem.

Use OR-Tools CP-SAT to choose patterns. The basic selection model is:

-   Binary variable `x[j, k]` means candidate pattern `k` is selected
    for enemy `j`.
-   At most one pattern is selected for each enemy.
-   For every attacking squad `i`, total attempts consumed across
    selected patterns cannot exceed `B[i]`.
-   Maximize total Hearts removed.

Do not naively enumerate every possible sequence. The sequence space
grows rapidly. Use: - Dynamic programming over enemy state and per-squad
attempt counts for small instances. - Dominance pruning. - Beam
search. - Column generation or iterative pattern generation. - A
restricted candidate pool followed by local improvement.

A pattern is dominated if another pattern removes at least as many
Hearts while consuming no more attempts from every squad, with at least
one strict improvement and equivalent relevant final state. Be careful:
for a single enemy, final state matters if patterns can be extended; in
the initial one-pattern-per-enemy model, patterns should represent
complete sequences and their final Hearts removed.

For small test cases, compare the optimizer result with exhaustive
enumeration to establish correctness.

### 5.3 Baseline strategies

Implement baselines before CP-SAT:

1.  **Strongest-first:** assign the strongest available squads to
    enemies they can defeat at current Morale.
2.  **Weakening then finishing:** use weaker squads to reduce Morale,
    then stronger squads to remove Hearts.
3.  **Greedy marginal value:** at each step, select the attack with the
    highest estimated immediate or downstream value.
4.  **Random feasible plans:** use fixed seeds and many trials to
    establish a baseline distribution.

Greedy must use the current simulated enemy state, not initial enemy
power.

### 5.4 Metaheuristics if needed

If exact pattern optimization is too slow, add: - Simulated annealing. -
Large-neighborhood search. - A genetic algorithm, if a useful
representation and repair operator can be designed.

Use the same simulator to score all candidate plans. Seed initial
candidates with greedy and CP-SAT solutions. Mutations can reassign
attacks, move a sequence to another enemy, change squad choices, or
reorder attacks within an enemy's sequence.

Do not let a GA silently violate squad attempt budgets. Repair invalid
candidates or use an encoding that guarantees feasibility.

### 5.5 Why not reinforcement learning initially?

The current model is deterministic, finite, and explicitly constrained.
RL would add state/reward/training complexity without an obvious
benefit. Reconsider it only if the actual battle outcome becomes
stochastic, partially observable, or too complex to represent
explicitly.

------------------------------------------------------------------------

## 6. Objective function

Primary objective:

``` text
maximize total Hearts removed across all enemies
```

Subject to: - Each attacking squad uses no more than its available
attempts. - No enemy loses more Hearts than it has. - No attacks occur
after an enemy is eliminated. - Each attack outcome follows the
configured deterministic model.

Use lexicographic priorities if supported:

1.  Maximize total Hearts removed.
2.  Maximize number of enemies fully eliminated.
3.  Prefer plans with larger winning margins / fewer fragile wins.
4.  Minimize unnecessary attacks.

Do not let lower-priority criteria reduce the primary objective.
Maximizing the minimum win margin should be a tie-breaker, not the
primary objective.

Report: - Total Hearts removed. - Total Hearts remaining. - Number of
enemies fully eliminated. - Number of enemies partially damaged. -
Attacks used and unused per squad. - Number of attacker wins and
attacker losses. - Solver status, runtime, and optimality gap where
available.

Never label a heuristic result "optimal" unless optimality has been
proven.

------------------------------------------------------------------------

## 7. Attack plan output

Produce a global ordered schedule that players can execute:

  ----------------------------------------------------------------------------------
     Order Player   Squad   Enemy   Outcome     Morale   Morale   Effective   Hearts
                                                before    after enemy power    after
                                                                      after 
  -------- -------- ------- ------- --------- -------- -------- ----------- --------

  ----------------------------------------------------------------------------------

Also export: - `optimized_plan.csv`: ordered attack schedule. -
`enemy_summary.csv`: initial/final Morale, Hearts, attacks, and
elimination status. - `squad_usage.csv`: attempts used and remaining per
squad/player. - `optimization_report.md`: objective, solver status,
runtime, assumptions, and summary. - Optional JSON with full simulation
trace and configuration.

The optimizer may reorder attacks against different enemies because
their state transitions are independent, but it must preserve the
required order of attacks against each individual enemy. Provide a
deterministic global ordering for execution, such as the sequence in
which the optimizer generated or selected the per-enemy patterns.

------------------------------------------------------------------------

## 8. Local workflow / CLI

Start with a command-line application. Add a GUI only after the model
and optimizer are validated.

Suggested commands:

``` bash
python -m winter_siege validate \
  --squads data/attack_squads.csv \
  --enemies data/enemies.csv

python -m winter_siege simulate \
  --squads data/attack_squads.csv \
  --enemies data/enemies.csv \
  --plan data/plan.csv \
  --config config.yaml

python -m winter_siege optimize \
  --squads data/attack_squads.csv \
  --enemies data/enemies.csv \
  --config config.yaml
```

Suggested project structure:

``` text
winter-siege-optimizer/
├── README.md
├── pyproject.toml
├── config.yaml
├── data/
│   ├── attack_squads.example.csv
│   └── enemies.example.csv
├── src/
│   └── winter_siege/
│       ├── __init__.py
│       ├── models.py
│       ├── config.py
│       ├── io.py
│       ├── mechanics.py
│       ├── simulator.py
│       ├── baselines.py
│       ├── patterns.py
│       ├── optimizer.py
│       ├── reporting.py
│       └── cli.py
└── tests/
    ├── test_mechanics.py
    ├── test_simulator.py
    ├── test_constraints.py
    ├── test_patterns.py
    └── test_optimizer_small.py
```

Suggested dependencies: - Python 3.11+ - OR-Tools for CP-SAT. - pytest
for tests. - PyYAML for configuration. - pandas or Python's standard
`csv` module for input/output. - Pydantic or dataclasses for validated
models.

Keep the simulator independent of the optimization library.

------------------------------------------------------------------------

## 9. Calibration and sensitivity analysis

The biggest uncertainty is whether the user's single power value
accurately represents the combat strength used by the game. Calibrate
the model using observed event data where possible.

Record observations such as: - Enemy displayed/base power. - Enemy
Morale immediately before a battle. - Attacking squad's displayed
power. - Actual battle result. - Enemy Hearts before and after. - Enemy
Morale before and after.

Use these observations to assess whether
`effective_power = base_power * morale / 100` predicts outcomes. If not,
replace the scalar formula with an empirical lookup or a more detailed
combat model.

Run sensitivity analyses for: - Safety margin. - Morale scaling
function. - Squad attempt budgets. - Enemy Heart counts. - Enemy and
attacking squad power values. - Alternative assumptions about battle
outcomes near the threshold.

Always label predicted outcomes as model predictions, not guaranteed
game outcomes.

------------------------------------------------------------------------

## 10. Recommended implementation milestones for Codex

### Milestone 1 --- Data and simulator

1.  Create project structure and data models.
2.  Implement the morale transition and Heart-loss reset.
3.  Implement configurable Morale-to-effective-power scaling.
4.  Implement the deterministic battle simulator.
5.  Implement CSV loading and validation.
6.  Write unit tests for all mechanics and constraints.

Do not implement an optimizer until the simulator tests pass.

### Milestone 2 --- Baselines

1.  Implement strongest-first.
2.  Implement weakening-then-finishing.
3.  Implement greedy marginal-value assignment.
4.  Implement random feasible plans.
5.  Compare all strategies on small synthetic datasets and the user's
    real data.

### Milestone 3 --- Optimization

1.  Generate per-enemy attack patterns.
2.  Add dominance pruning / beam search to control pattern growth.
3.  Use OR-Tools CP-SAT to select patterns under squad-level attempt
    budgets.
4.  Compare against exhaustive enumeration on tiny datasets.
5.  Report solver status and optimality gap.

### Milestone 4 --- Improvement and usability

1.  Add simulated annealing or large-neighborhood search if needed.
2.  Add CSV and Markdown reports.
3.  Add sensitivity analysis for margin and morale scaling.
4.  Add a simple local GUI only if it materially improves workflow.

### First Codex instruction

Start with Milestone 1 only. Do not jump ahead to GA, RL, or a complex
solver. Ensure that: - A defender win lowers Morale. - An attacker win
removes one Heart and resets Morale to 100%. - The updated 100 → 95 → 90
→ 88 progression is tested. - Normal and Warden Heart counts are
data-driven. - Each deployed squad has its own attempt budget.

Once the simulator is correct, proceed to baselines and then
pattern-based CP-SAT optimization.
