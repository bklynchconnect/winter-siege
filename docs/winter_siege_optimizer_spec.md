# Whiteout Survival --- Winter Siege Attack Optimizer

## Purpose

Build a local Python application that takes attacking squad powers and
enemy garrison powers, then produces an optimized, executable Winter
Siege attack plan.

The optimizer must coordinate attacks across enemies. An attack that
fails to defeat a garrison is not necessarily wasted: according to the
Winter Siege morale mechanic, a successful defense reduces the
defender's morale, which reduces its combat effectiveness and can make
later attacks succeed.

The primary objective is to maximize the number of enemy Hearts removed,
subject to each attacking squad's limited number of attempts. The tool
should also report complete garrison eliminations, unused attempts,
attack margins, and the assumptions used.

This is a deterministic planning model, not a reinforcement-learning
project. Start with a transparent simulator and benchmark heuristics;
then use a suitable combinatorial optimizer.

------------------------------------------------------------------------

## 1. Source and rules

Primary reference reviewed:

-   Heaven Guardian, **Whiteout Survival Winter Siege Guide: Rules,
    Mechanics & Strategy**
-   Published November 24, 2026
-   https://heaven-guardian.com/whiteout-survival-winter-siege-guide/

Relevant sections: 4.2 Hearts, 4.4 Morale, 4.6 Attack Attempts,
5.2--5.4, and FAQ.

This is a third-party guide, not an official game rules document. Treat
its descriptions as the current working reference, and make game
mechanics configurable. If the live in-game interface contradicts the
guide, the in-game rules take precedence.

### Mechanics described by the guide

  -----------------------------------------------------------------------
  Mechanic                Guide description       Modeling implication
  ----------------------- ----------------------- -----------------------
  Garrison squads         Each Chief can deploy   Model two distinct
                          up to two squads        attacking squads per
                                                  player when both are
                                                  provided

  Attack attempts         Each squad starts with  Initial budget is 3 per
                          3 attempts              squad

  Attempt recovery        One additional attempt  Maximum is 10 attempts
                          every 2 hours, up to 7  per squad
                          recovered attempts      

  Hearts                  A failed defense        An attacker win removes
                          removes one Heart from  one enemy Heart
                          the defending squad     

  Warden                  A Warden squad starts   Five Hearts are
                          with five Hearts        confirmed for Wardens

  Morale                  A successful defense    An attacker loss
                          reduces defender Morale weakens the defender
                                                  for subsequent attacks

  Morale reduction above  10 percentage points    100 → 90 → 80
  80%                     per successful defense  

  Morale reduction at or  5 percentage points per 80 → 75 → 70 → 65 → 60
  below 80%               successful defense      

  Morale floor            60%                     Morale cannot fall
                                                  below 60%

  Combat effect           Current Morale affects  Defender's effective
                          squad combat stats      combat power changes
                                                  with Morale
  -----------------------------------------------------------------------

The guide's wording is important: **a successful defense** means the
defender wins the battle. That is a failed attack from the attacking
alliance's perspective. It reduces defender Morale but does not remove a
Heart. An attacker victory removes one Heart.

### Attack budget

Each squad has its own budget:

-   3 initial attempts.
-   Up to 7 recovered attempts.
-   10 total attempts per squad.
-   A player with two deployed squads can therefore have up to 20 total
    attempts, but those attempts are split into two independent
    10-attempt budgets.

Do not pool the two squad budgets unless the user explicitly requests a
hypothetical mode.

### Heart count

The guide explicitly says a Warden starts with five Hearts. It does not
establish in the cited text that every ordinary garrison squad has five
Hearts. Therefore:

-   Store Hearts per enemy as input data.
-   Use five as the default for this user's initial dataset if that is
    what the user supplies.
-   Never silently assume all garrisons are Wardens.

### What the guide does not specify precisely

The guide does not provide a numeric formula translating Morale into
combat power, nor a complete battle-resolution formula. It says Morale
affects combat stats. Do not claim that effective power is necessarily
`base_power * morale`.

The initial optimizer should expose the Morale-to-power relationship as
a configurable function or lookup table. It should also expose the win
threshold / safety margin. Keep these assumptions visible in every
result.

------------------------------------------------------------------------

## 2. Problem definition

There are:

-   `M` attacking squads. Usually two squads per participating player.
-   `J` enemy garrison squads. The user's current planning case has 120
    enemies.
-   A per-enemy Heart count. The user's current dataset is expected to
    use five Hearts per enemy, but this must be data-driven.
-   A maximum of 10 attempts per attacking squad.
-   A starting Morale value for each enemy, normally 100%.
-   A deterministic battle outcome under the configured power and margin
    assumptions.

Each attack consumes exactly one attempt from the attacking squad and
targets one enemy.

### State for each enemy

At minimum:

-   `base_power`
-   `current_morale`
-   `hearts_remaining`
-   `is_eliminated`

Derived value:

-   `effective_power = morale_power_function(base_power, current_morale)`

### State for each attacking squad

At minimum:

-   `squad_id`
-   `player_id`
-   `power`
-   `attempts_available`
-   `attempts_used`

If only one power per player is available, do not invent the power of
the second squad. Support a one-squad-per-player input mode, and support
two independently powered squads per player when the data is available.

### Battle resolution assumption

For the first version, use a configurable deterministic rule:

``` python
attacker_wins = attacker_power >= enemy_effective_power * (1 + safety_margin)
```

If the attacker wins:

1.  Consume one attack attempt.
2.  Remove one Heart from the enemy.
3.  Do not reduce Morale unless testing later confirms that mechanic.
4.  If Hearts reach zero, mark the enemy eliminated and prohibit further
    attacks against it.

If the attacker loses:

1.  Consume one attack attempt.
2.  Remove no Hearts.
3.  Reduce enemy Morale according to the configured Morale rule.
4.  Recalculate enemy effective power.
5.  The enemy may now be vulnerable to a later attack.

Make the comparison operator configurable (`>=` versus `>`). The safety
margin is a modeling assumption, not a rule confirmed by the guide.

### Morale transition

Implement the guide's stated Morale steps as a pure, unit-tested
function:

``` python
def morale_after_successful_defense(morale: int) -> int:
    if morale > 80:
        return max(60, morale - 10)
    return max(60, morale - 5)
```

Examples:

``` text
100 -> 90 -> 80 -> 75 -> 70 -> 65 -> 60 -> 60
```

Use integer percentage points to avoid floating-point state ambiguity.

Terminology in the code should be explicit: - `attacker_wins`: attacker
removes a Heart. - `defender_wins` or `attack_fails`: defender retains
the Heart and loses Morale.

Do not call an attacker loss a "successful attack".

------------------------------------------------------------------------

## 3. Configurable mechanics

Create a configuration object or YAML/JSON configuration file. Do not
bury assumptions in optimizer code.

Suggested configuration:

``` yaml
battle:
  safety_margin: 0.05
  comparison: ">="
  morale_start: 100
  morale_floor: 60
  morale_drop_above_80: 10
  morale_drop_at_or_below_80: 5

attacks:
  initial_attempts_per_squad: 3
  recovered_attempts_per_squad: 7
  max_attempts_per_squad: 10

morale_power:
  mode: "lookup"
  # Populate with measured or user-provided values.
  # Do not assume linear scaling without labeling it as an approximation.
  lookup:
    100: 1.00
    90: null
    80: null
    75: null
    70: null
    65: null
    60: null

optimization:
  objective: "hearts_removed"
  prioritize_full_eliminations: true
  deterministic_seed: 42
```

The lookup values above are placeholders. The application must warn if
required values are missing. Provide a clearly labeled experimental
linear approximation mode if useful, but never present it as a confirmed
game formula.

Potential morale-power modes: 1. `lookup`: user supplies a multiplier
for each Morale level. 2. `linear`: experimental approximation,
explicitly labeled as unverified. 3. `custom`: user-supplied function in
code, if appropriate.

The model should permit a future battle-resolution function that is more
sophisticated than a simple power comparison.

------------------------------------------------------------------------

## 4. Input data

Support CSV input, with a small example dataset and validation.

### `attack_squads.csv`

Recommended columns:

``` csv
squad_id,player_id,squad_name,power,attempt_limit
P01-A,P01,Alpha,7000000,10
P01-B,P01,Bravo,6500000,10
P02-A,P02,Alpha,8500000,10
P02-B,P02,Bravo,8200000,10
```

If the user only has one power value per player, allow:

``` csv
squad_id,player_id,squad_name,power,attempt_limit
P01,P01,Main,7000000,20
P02,P02,Main,8500000,20
```

However, clearly label this as a pooled-budget approximation. The
faithful event model is two separate squads with separate budgets of up
to 10 attempts each.

### `enemies.csv`

``` csv
enemy_id,enemy_name,base_power,hearts,morale
E001,Enemy 001,10000000,5,100
E002,Enemy 002,12500000,5,100
E003,Enemy 003,9000000,5,100
```

Validate: - Unique IDs. - Positive powers. - Hearts are nonnegative
integers. - Morale is within the configured range. - Attempt limits are
nonnegative integers. - Missing values are reported clearly.

The real dataset is expected to contain 120 enemy rows. Do not hardcode
120; use the number of rows.

------------------------------------------------------------------------

## 5. Optimization strategy

### Important structure

Enemy state transitions are independent across enemies, but attacking
squads have shared, finite attempt budgets across all enemies.

This makes the problem a resource-constrained allocation and sequencing
problem.

A sequence of attacks against one enemy has value because: - Attacker
wins remove Hearts. - Attacker losses reduce that enemy's Morale. -
Lower Morale may make subsequent attacks against that same enemy more
likely to win. - Each attack consumes one attempt from a specific
attacking squad.

The order of attacks matters. The identity and power of the attacking
squad matter. The optimizer must not evaluate attacks independently
against initial enemy power.

### Recommended implementation progression

#### Phase 1 --- Simulator and baselines

Before implementing a sophisticated optimizer, build a deterministic
simulator that accepts an ordered list of `(squad_id, enemy_id)` attacks
and returns:

-   Win/loss for each attack.
-   Enemy Morale before and after.
-   Enemy effective power before and after.
-   Hearts before and after.
-   Attempts consumed per squad.
-   Invalid actions, if any.

Write unit tests for every state transition.

Implement at least these baseline strategies:

1.  **Strongest-first:** assign strongest available squads to enemies
    they can defeat.
2.  **Weakening then finishing:** use weaker squads to lower Morale,
    then stronger squads to remove Hearts.
3.  **Greedy marginal value:** at each step, choose the attack with the
    greatest immediate or estimated downstream value, respecting
    remaining budgets.
4.  **Random feasible plans:** useful as a baseline distribution, not as
    the final optimizer.

A baseline must be deterministic when given a fixed seed.

#### Phase 2 --- Exact or bounded optimization

Evaluate Google OR-Tools CP-SAT, but do not force the entire problem
into an enormous time-indexed formulation without testing.

A promising decomposition is:

1.  Generate feasible attack sequences (patterns) for individual
    enemies.
2.  Simulate each pattern to determine its Hearts removed and how many
    attempts it consumes from each attacking squad.
3.  Select at most one pattern per enemy.
4.  Enforce each attacking squad's global attempt budget across all
    selected enemy patterns.
5.  Maximize total Hearts removed.

This is a multiple-choice, multidimensional resource-allocation problem.

A pattern is an ordered sequence of squad IDs attacking one enemy. Its
simulation is deterministic given the enemy's initial state and the
configured mechanics.

Do not enumerate every possible sequence naively. Use dynamic
programming, dominance pruning, beam search, or column generation to
generate promising patterns. A pattern that uses at least as many
attempts from every squad and removes no more Hearts than another
pattern is dominated and can be discarded.

For a small test case, compare the solver result against exhaustive
enumeration to validate correctness.

#### Phase 3 --- Heuristic / metaheuristic improvement

If exact optimization or pattern generation becomes too slow, implement
a metaheuristic:

-   Simulated annealing or large-neighborhood search is a good first
    choice.
-   A genetic algorithm is also reasonable, provided the representation
    preserves valid attack budgets and sequence semantics.
-   Use CP-SAT or a greedy constructor to create valid initial plans.
-   Mutations should reassign attacks, move attacks between enemies,
    reorder attacks against an enemy, or replace a local enemy sequence.
-   Repair invalid candidates rather than silently allowing budget
    violations.

The objective function should be evaluated by running the actual
simulator, not by a simplified surrogate that ignores morale
transitions.

Keep the optimizer interface modular so that CP-SAT, local search, and
GA can be compared on the same datasets.

### Why not reinforcement learning initially?

This is a deterministic, finite planning problem with known rules and
explicit constraints. Reinforcement learning adds training and
reward-design complexity without an obvious advantage. Reconsider it
only if the battle dynamics become stochastic, partially observable, or
change in ways that make explicit planning impractical.

------------------------------------------------------------------------

## 6. Objective function

Primary objective:

``` text
maximize total Hearts removed across all enemies
```

Subject to: - No attacking squad exceeds its attempt limit. - No enemy
loses more Hearts than it has. - No attacks occur against eliminated
enemies. - Every attack has exactly one deterministic outcome under the
configured model.

Use lexicographic objectives where possible:

1.  Maximize total Hearts removed.
2.  Maximize number of enemies fully eliminated.
3.  Maximize the safety margin of winning attacks, or minimize fragile
    wins.
4.  Minimize unnecessary attacks / unused partial sequences.

Be careful with objective 3: maximizing the minimum winning margin can
cause the solver to sacrifice total Hearts. It should be a
lower-priority tie-breaker, not a replacement for the primary objective.

Report both: - `total_hearts_removed` - `enemies_eliminated`

Optionally report total remaining enemy Hearts and the number of enemies
with at least one Heart removed.

Do not optimize only the number of fully eliminated enemies; that could
leave many enemies untouched while sacrificing more total Hearts.

------------------------------------------------------------------------

## 7. Attack order and execution plan

The output must be actionable by players.

Produce an ordered attack list:

  -------------------------------------------------------------------------------
       Order Player   Squad   Enemy   Outcome        Enemy       Enemy     Hearts
                                                    Morale   effective      after
                                                     after power after 
  ---------- -------- ------- ------- --------- ---------- ----------- ----------

  -------------------------------------------------------------------------------

Also produce: - Per-player and per-squad attempt usage. - Per-enemy
attack history. - Enemy elimination status. - Expected win margin for
each winning attack. - Morale transitions for each enemy. - Unused
attempts. - A summary of all configuration assumptions.

The optimizer should emit a suggested global order. Since enemies are
independent except for squad budgets, some per-enemy attacks may be
reorderable. Preserve the required within-enemy order and produce a
simple valid global schedule.

If the game imposes route prerequisites or time-dependent attack
recovery, these are not modeled in the initial scope. Design the data
model so such constraints can be added later.

------------------------------------------------------------------------

## 8. User interface / local workflow

Start with a command-line application. A GUI can follow after the
simulator and optimizer are validated.

Suggested commands:

``` bash
python -m winter_siege validate --squads data/attack_squads.csv --enemies data/enemies.csv
python -m winter_siege simulate --squads data/attack_squads.csv --enemies data/enemies.csv --plan data/plan.csv
python -m winter_siege optimize --squads data/attack_squads.csv --enemies data/enemies.csv --config config.yaml
```

Suggested output files: - `optimized_plan.csv` - `enemy_summary.csv` -
`squad_usage.csv` - `optimization_report.md` - Optional JSON file
containing full simulation state and assumptions.

The report should include solver status, runtime, objective value, and
optimality gap where available. Never label a heuristic result "optimal"
unless optimality has actually been proven.

------------------------------------------------------------------------

## 9. Validation and testing

Create unit tests for:

1.  Morale transitions at 100, 90, 80, 75, 65, and 60.
2.  Morale never falling below 60.
3.  Attacker win removes exactly one Heart.
4.  Attacker loss removes no Hearts and reduces Morale.
5.  An eliminated enemy cannot be attacked.
6.  An attacking squad cannot exceed its attempt limit.
7.  The two squads belonging to one player retain separate budgets.
8.  A weak attack can be strategically useful by reducing Morale for a
    later attack.
9.  A safety margin changes outcomes as expected.
10. Missing morale-power calibration produces a warning or blocks
    non-approximate optimization.

Create small synthetic fixtures where exhaustive search is possible.
Verify that the optimizer matches the true best solution on those
fixtures.

Run sensitivity analyses for: - Safety margin. - Morale-to-power lookup
values. - Number of available attempts. - Enemy Hearts. - Whether powers
are per player or per squad.

------------------------------------------------------------------------

## 10. Recommended project structure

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

Suggested libraries: - Python 3.11+ - pandas for CSV input/output
(optional; standard `csv` is also fine) - Pydantic or dataclasses for
validated models - PyYAML for configuration - OR-Tools for CP-SAT
experiments - pytest for tests - matplotlib only if useful for optional
visualizations

Keep the simulator independent of OR-Tools so it can be used to evaluate
any candidate plan.

------------------------------------------------------------------------

## 11. Important implementation cautions

1.  **Do not invent game mechanics.** The guide establishes Morale
    thresholds and attempt budgets, but not the exact
    Morale-to-combat-power formula.
2.  **Do not conflate a player with a squad.** The normal event model
    has two squads per player, each with its own 10-attempt budget.
3.  **Do not conflate attack loss with Heart loss.** An attacker loss
    means the defender successfully defended: no Heart is removed, but
    defender Morale falls.
4.  **Do not assume every enemy is a Warden.** Heart count must be an
    input.
5.  **Do not assume linear Morale scaling is official.** Make it an
    explicit experimental approximation if used.
6.  **Do not optimize attacks independently.** The value of an attack
    depends on the current enemy Morale and remaining Hearts.
7.  **Do not use reinforcement learning as the first solution.**
8.  **Do not claim optimality for heuristic solutions.** Report bounds,
    solver status, and runtime.
9.  **Keep the safety margin configurable.** The simple power comparison
    is a user-requested approximation; actual close-power combat may be
    more complicated.
10. **Keep all assumptions visible in the output report.**

------------------------------------------------------------------------

## 12. Initial Codex implementation task

Implement the project in stages, committing to correctness before
optimization sophistication.

**First milestone:**

1.  Create the project structure and data models.
2.  Implement configurable Morale transitions.
3.  Implement a Morale-to-effective-power interface with lookup,
    linear-approximation, and uncalibrated modes.
4.  Implement the deterministic battle simulator.
5.  Add CSV loading and validation.
6.  Add unit tests for all mechanics and constraints.
7.  Implement the baseline strategies and generate a report comparing
    them.

Do not start with a genetic algorithm or reinforcement learning. Once
the simulator and baselines are tested, implement and benchmark the
pattern-based CP-SAT approach. If that is too slow, add beam search /
large-neighborhood search or simulated annealing.

Before claiming that the model accurately reproduces Winter Siege, ask
the user to provide observed in-game examples of: - An enemy's displayed
power at known Morale values. - A battle where attacker and defender
powers are close. - Whether a win changes Morale or only a successful
defense does. - Whether every enemy in the dataset is a Warden and has
five Hearts.

The final deliverable should be a reproducible local optimizer that
accepts the user's actual squad and enemy CSV files and produces a
coordinated attack schedule.
