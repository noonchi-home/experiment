# Per-person proactive robot help based on intrusion sensitivity: design spec v0.1

> Purpose: design document to hand to the implementation agent (Codex)
> Base system: reflect FSM (KAIST 2026)
> Notation: **[decided]** settled in discussion / **[open]** to be decided before implementation or by experiment / **[initial]** a setting that may be changed

---

## 0. One-line summary

**"When and what"** the robot helps with is decided by the FSM memory of habits, and **"in what way"** it helps is decided **in advance at night** using the **intrusion sensitivity w** and **preference for help h** learned per person. By day it acts right away in the decided way, and at night w and h are updated from that day's reactions.

---

## 1. Base system: reflect FSM

### 1.1 Components (as in the original paper)

| Component | Role | Notes |
|---|---|---|
| Memory | stores the person's routine as an FSM (JSON) | state = activity stage, (trigger, action) rules per state, event-based transitions |
| Task Predictor (VLM) | recent frames + memory → task number or NO_ACT | 1 Hz, last 5 frames (stride 2), thinking off |
| Executor (VLA) | carries out the chosen task as robot motion | atomic skills fine-tuned per task |
| Reflector (VLM) | at the end of the day, revises memory from video, summary and feedback | once a day, thinking on, memory fixed during the day |

### 1.2 Reflect FSM memory schema (original)

```json
{
  "initial_state": "<state_id>",
  "states": [
    {
      "id": "<snake_case>",
      "description": "<one-sentence>",
      "rules": [
        {"trigger": "<NL statement>", "action": "Pick up <object> and place it <location>."}
      ],
      "next": [{"to": "<state_id>", "on": "<NL event>"}]
    }
  ]
}
```

`<location>` ∈ {`next to the person`, `in the designated storage area`, `in the trash can`}

### 1.3 Reflect FSM rule constraints (kept) [decided]

- A rule's action only mirrors a motion the person actually made in the video.
- If the trigger is a situation where the person is handling an object, that object ≠ the action's target object.
- The trigger must be a cue observed regardless of whether the robot helps.
- An object the person is holding or touching cannot be manipulated until it is put down.

### 1.4 Limits of the reflect FSM and what this extension addresses

| Limit of the reflect FSM | This extension's response |
|---|---|
| only two choices, act / NO_ACT | a menu of action modes (section 5) |
| assumes acting does not disturb the person | predicts the chance of disturbance with intrusion sensitivity w (section 7) |
| should ask when unsure, but that is outside the framework | `ask` included among modes |
| biased toward adding more rules (over-intervention) | the choice of mode controls the level |
| deals with only one person | per-person FSM + per-person profile |

---

## 2. Terms

| Term | Symbol | Meaning |
|---|---|---|
| perceived intrusiveness | – | how intrusive or disturbing a robot action feels to the person |
| intrusion sensitivity | w | how sensitive that person is to each of the 4 factors. A per-person vector |
| action properties | x | how much a given (rule, mode) touches the 4 factors |
| preference for help | h | how much that person welcomes the robot's help itself. A per-person scalar + correction per stage type |
| help value | help(mode) | the size of help set per mode |
| confidence | c | by day, the probability that the trigger really is the right situation |
| mode | mode | how to carry out the same action (when / where / start) |

The difference between w and h: **h is "help or not", w is "if helping, which way is bothersome"**. They must be separated to express "someone who doesn't like it coming close but wants help".

---

## 3. Decided design choices [decided]

1. **Target environment**: a general home, not a particular scenario; multi-person households.
2. **Per-person FSM**: routines differ from person to person, so there is an FSM per person.
3. **Decide at night, act by day**: the reflector chooses the mode in advance at night, and by day the written mode is carried out. By day only defined exceptions are handled.
4. **4 intrusion sensitivity factors**: proximity, territory intrusion, control intrusion, timing.
5. **Preference for help h** introduced.
6. **Action modes are chosen from a predefined menu** (the robot does not make up new modes on the spot).
7. w is learned with a **linear model + online logistic update** (no neural networks or multi-head attention).
8. Excluded: a frequency factor, a task-relevance factor, an "announce and do" mode, MBTI-based estimation (section 16).

---

## 4. Data model

### 4.1 Household memory, top level

```json
{
  "household_id": "home_01",
  "profiles": { "<person_id>": { ... 4.2 ... } },
  "fsms":     { "<person_id>": { ... 4.3 ... } },
  "config":   { ... section 12 hyperparameters ... }
}
```

### 4.2 Per-person profile

```json
{
  "person_id": "son",
  "w":  {"proximity": 1.0, "territory": 2.5, "control": 0.8, "timing": 1.2},
  "w0": {"proximity": 1.0, "territory": 2.5, "control": 0.8, "timing": 1.2},
  "h": 1.0,
  "h0": 1.0,
  "h_phase_offset": {"prep": 0.0, "consume": 0.0, "work": 0.0, "cleanup": 0.0},
  "history_summary": "<natural-language summary updated by the reflector, optional>"
}
```

- `w0`, `h0`: the anchor points of the rubber-band term (section 11).
- Effective preference for help: `h_eff(person, phase_type) = h + h_phase_offset[phase_type]`

### 4.3 Per-person FSM (extending the habit memory schema)

```json
{
  "person_id": "son",
  "initial_state": "meal_preparation",
  "states": [
    {
      "id": "meal_preparation",
      "description": "Person is gathering ingredients and preparing food.",
      "phase_type": "prep",
      "rules": [
        {
          "rule_id": "son_r01",
          "trigger": "Person sets the cereal box down after pouring.",
          "action": "Pick up the milk and place it next to the person.",
          "action_type": "provide",
          "owner": "shared",
          "removes_from_workspace": false,
          "mode": {"when": "wait", "where": "far", "start": "silent"},
          "p_annoy": 0.28,
          "score": 0.42,
          "reason": "sensitive to proximity and timing, insensitive to control intrusion",
          "exploring": false
        }
      ],
      "next": [{"to": "eating", "on": "Person picks up a spoon"}]
    }
  ]
}
```

Added fields:

| Field | Where | Value | Written by |
|---|---|---|---|
| `phase_type` | state | `prep` / `consume` / `work` / `cleanup` | the reflector, when creating the FSM |
| `rule_id` | rule | unique ID | the system |
| `action_type` | rule | `provide` (next to the person) / `store` (storage) / `trash` (bin) | derived automatically from location |
| `owner` | rule | `shared` or a person_id | the reflector |
| `removes_from_workspace` | rule | bool | true for `store` and `trash` |
| `mode` | rule | see section 5, or `"skip"` | the night selection algorithm (section 8) |
| `p_annoy`, `score` | rule | float | the night selection algorithm |
| `reason` | rule | one natural-language line | the reflector |
| `exploring` | rule | bool | the exploration scheduler (10.6) |

### 4.4 Daytime run log (input to night learning)

```json
{
  "date": "2026-11-02",
  "executions": [
    {
      "t": "08:12:31",
      "person_id": "son",
      "rule_id": "son_r01",
      "phase_type": "prep",
      "planned_mode": {"when": "wait", "where": "far", "start": "silent"},
      "executed_mode": {"when": "wait", "where": "far", "start": "silent"},
      "confidence": 0.8,
      "downgrade_reason": null,
      "others_present": []
    }
  ]
}
```

### 4.5 Reaction events (extracted from video by the reflector at night)

```json
{
  "t": "08:12:50",
  "person_id": "son",
  "rule_id": "son_r01",
  "event_type": "pushed_away_used",
  "evidence": "Person slid the milk 20cm away, then poured it."
}
```

The `event_type` list and its learning mapping are in 10.1.

---

## 5. Action mode menu [decided; values are initial]

### 5.1 Knobs

| Knob | Options | Factor reduced | Basis |
|---|---|---|---|
| `when` | `absent` / `now` / `wait` | timing (absent reduces all) | McFarlane's classification of interruption coordination: scheduled / immediate / mediated |
| `where` | `near` / `far` | proximity | HRI proxemics |
| `start` | `silent` / `ask` | control intrusion, territory intrusion | McFarlane's negotiated type |
| (whole) | `skip` | all (help is 0 too) | – |

- `absent`: act when the person is not there. `provide` is **set up in advance before they come**, `store` and `trash` are **tidied after they leave**.
- `wait`: even when the trigger fires, postpone until the next FSM transition (task boundary).
- `where` applies only to `provide` (`store` and `trash` have fixed destinations).
- `far`: the edge of arm's reach. **[open]** the actual distance value.

### 5.2 Valid combinations

Invalid combination: `absent` + `ask` (no one to ask)

| action_type | Number of valid combinations | List |
|---|---|---|
| `provide` | 10 + skip | absent×{near,far}×silent (2), now×{near,far}×{silent,ask} (4), wait×{near,far}×{silent,ask} (4) |
| `store` | 5 + skip | absent×silent, now×{silent,ask}, wait×{silent,ask} |
| `trash` | 2 + skip | now×ask, wait×ask (safety rule 9.5) |

### 5.3 Help value help(mode) [initial]

`provide`:
| when \ where | near | far |
|---|---|---|
| now | 1.00 | 0.85 |
| wait | 0.80 | 0.70 |
| absent | 0.90 | 0.80 |

`store` / `trash`:
| when | Value |
|---|---|
| now | 1.00 |
| wait | 0.85 |
| absent | 0.70 |

- If `start = ask`, the value above × 0.8
- `skip` = 0

---

## 6. Computing action properties x [structure decided; values are initial]

x is computed per (rule, mode, target person). Each component is 0–1.

### 6.1 Basic attributes from the rule

- `territory_other` = 1 if the rule's `owner` is neither `shared` nor the target person, otherwise 0
- `removes` = `removes_from_workspace`
- `timing_base` = default per stage type **[initial]**

| phase_type | timing_base |
|---|---|
| consume | 1.0 |
| work | 0.8 |
| prep | 0.3 |
| cleanup | 0.3 |

**[open]** later refine based on "time left until the next transition".

### 6.2 x per mode

```
x.proximity =
    0                       if when == absent
    1.0                     if action_type == provide and where == near
    0.3                     if action_type == provide and where == far
    0.7                     if action_type in {store, trash}       # goes to pick up an object near the person

x.territory =
    0                       if not territory_other
    0.3                     if territory_other and start == ask
    1.0                     if territory_other and start == silent   # 1 even if absent (intrusion while away)

x.control =
    (0.3 if start == ask else 1.0)   if removes
    0.1                              otherwise                      # putting something down is mild

x.timing =
    0                       if when == absent
    0.2 * timing_base       if when == wait
    timing_base             if when == now
```

---

## 7. Prediction model [decided]

```
P_annoy(person, rule, mode) = σ( w_person · x(rule, mode, person) + b )
σ(z) = 1 / (1 + exp(−z))
```

- `b` [initial] = −3 (probability of annoyance when no factor is touched ≈ 5%)
- Meaning: the more a mode touches the factors the person is sensitive to, the higher the probability of annoyance.

---

## 8. Night pipeline (extending the Reflector)

### 8.1 Order

1. **The habit memory's original work**: per person, revise the FSM from that day's video, summary and feedback (add or revise states, rules and transitions). Fill `phase_type` in new states and `owner` in new rules.
2. **Extract reaction events**: from the video + run log (4.4), make a list of events in the 4.5 format.
3. **Update w** (10.2)
4. **Update h** (10.3)
5. **Reselect modes**: run 8.2 for every rule of every person. Record `mode`, `p_annoy`, `score`.
6. **Mark exploration** (10.6)
7. **Write reason**: one line per rule on why it was chosen.
8. **(Optional) propose new factors**: if reactions not explained by the existing 4 factors repeat, only record a natural-language proposal (not applied automatically).

### 8.2 Mode selection algorithm

```python
def select_mode(person, rule, state):
    candidates = valid_modes(rule.action_type)          # 5.2
    candidates = apply_safety_filters(candidates, rule) # 9.5
    h_eff = person.h + person.h_phase_offset[state.phase_type]

    best, best_score = "skip", 0.0                      # skip: help 0, annoy 0
    for m in candidates:
        x = compute_x(rule, m, person, state)           # section 6
        p = sigmoid(dot(person.w, x) + config.b)
        s = h_eff * help(rule.action_type, m) - p
        if s > best_score:
            best, best_score = m, s
    return best, best_score
```

- Score = `h_eff × help(mode) − P_annoy(mode)`
- If every mode scores 0 or below, `skip`.
- Confidence c is unknown at night, so it is not in the score (handled as a daytime exception, 9.2).

---

## 9. Daytime run logic

### 9.1 Flow

```python
def on_tick(frames):
    for person in present_persons(frames):                 # [open] identifying people
        task, c = predict_with_confidence(person.fsm, frames)
        if task is None:
            continue
        rule = lookup_rule(person, task)
        mode = rule.mode

        if rule.exploring:
            mode = rule.mode                                # already set to ask
        if c < config.c_min:
            mode = downgrade(person, rule, mode, "low_confidence")
        if today_rejected(person, rule):
            mode = downgrade(person, rule, mode, "rejected_today")
        others = present_persons(frames) - {person}
        if others:
            mode = resolve_multi_person(rule, mode, {person} | others)
        mode = apply_safety_rules(rule, mode, frames)

        execute(rule, mode)                                 # if wait, queue until the next transition
        log_execution(...)                                  # 4.4
```

### 9.2 Confidence c [initial]

- Sample the task predictor k times with the same input (k = 5, temperature 0.3)
- c = the share of samples giving the majority task
- If `c < c_min` (0.6), go down one level

### 9.3 Going down one level (downgrade)

Among valid modes whose `P_annoy` is **strictly lower** than the current mode's, the one with the highest score. If none, `skip`.

### 9.4 When several people are present

```
score_multi(m) = min_p( h_eff_p ) × help(m) − max_p( P_annoy_p(m) )
choice = argmax_m score_multi(m)    # skip if 0 or below
```

Choose conservatively, by the person who is more sensitive and wants help less. Computed right away by day from the stored w and h (lightweight).

### 9.5 Fixed safety rules (independent of learning) [decided]

1. `trash` must be `ask` (`absent` and `silent` not allowed).
2. If a rule touches another person's territory (`territory_other`) and its owner is absent, `skip`, holding off until the owner appears.
3. An object the person is holding or touching cannot be manipulated (keeping the reflect FSM constraint).
4. **[open]** a cap on the number of interventions per stage (a fixed rule in place of a frequency factor, if needed).

### 9.6 Handling same-day refusals

- If an explicit refusal is detected by day (voice "no need", a stop button, etc.), that rule goes down one level **for that day only**.
- **[open]** how to detect refusals in real time. Minimal implementation: voice keywords or a button.

---

## 10. Learning

### 10.1 Reaction events → learning mapping

| event_type | Condition | w update (y, weight, target factor) | h update (s) |
|---|---|---|---|
| `complaint` | complaint by words or gesture right after the robot's action | y=1, 1.0, all | – |
| `undo_remove` | the person brings back what the robot tidied away | y=1, 1.0, control | – |
| `pushed_away_used` | pushes aside what was brought, then uses it | y=1, 0.7, proximity | +0.5 |
| `unused_returned` | puts away what was brought without using it | – | −1 |
| `used` | uses what was brought without complaint | y=0, 0.3, all | +0.5 |
| `ask_accepted` | asked and accepted | y=0, 0.3, all | +0.5 |
| `ask_declined` | asked and declined | – | −1 |
| `missed_opportunity` | the robot didn't act, and the person did that rule's action themselves | – | +1 |
| `no_reaction` | the robot acted and there was no visible reaction | y=0, 0.3, all | – |

Principles:
- **No reaction is not approval** → a weak weight (0.3).
- **Separate disliking the mode (w) from disliking help itself (h).** `ask_declined` is the cleanest signal for h (asking is the least intrusive mode, so declining = declining help itself).
- Target factor mask: events with a clear cause update only that factor.

### 10.2 Updating w (online logistic regression + prior)

Per event:
```
p   = σ(w · x + b)
g   = weight × (y − p) × (x ⊙ mask)        # mask: 1 only for target factors
w  ← w + η × [ g − λ × (w − w0) ]
```

After the night update:
```
w_i ← clip(w_i, w_min_i, w_max_i)
w_i ← clip(w_i, w_i_before_tonight − Δw_max, w_i_before_tonight + Δw_max)
```

- On days with no events, only the rubber-band term applies: `w ← w − η × λ × (w − w0)`
- Interpretation: online logistic regression (MAP) under a Gaussian prior with mean w0.

### 10.3 Updating h

Per event (s is the value from 10.1, φ = the stage type at the time of the event):
```
h                    ← h + η_h × (1 − α) × s
h_phase_offset[φ]    ← h_phase_offset[φ] + η_h × α × s
```

Every night:
```
h                 ← h − λ_h × (h − h0)
h_phase_offset[·] ← h_phase_offset[·] − λ_h × h_phase_offset[·]
clip(h, h_min, h_max), clip(|Δh| per night ≤ Δh_max)
```

- α: the share split between the whole-person value and the stage correction. At first it moves as a whole-person value, and as records of a particular stage build up, only that stage diverges.

### 10.4 Stabilisers, summarised

| Mechanism | What it prevents |
|---|---|
| λ, λ_h (pull toward the default) | being swayed by one reaction, endless divergence |
| [w_min, w_max], [h_min, h_max] | unrealistic values, negatives |
| Δw_max, Δh_max (largest change per night) | abrupt behaviour changes |
| fixed safety rules (9.5) | dangerous actions being unlocked by learning |

### 10.5 Ratio of update sizes and tolerated complaint frequency

The ratio of the sizes of positive and negative signals determines the complaint frequency it converges to (e.g. positive +0.01, negative −0.1 balances at about 9%). **[open]** decide the tolerated complaint frequency first and work the weights back from it.

### 10.6 Exploration

- A rule at `skip` for 3 or more days in a row is, with probability ε the next day, set to its highest-scoring `ask` mode and marked `exploring: true`.
- At most 1 rule per person per day.
- Purpose: prevent switched-off rules from never being observed again (`ask` is cheap).

---

## 11. Initial values (cold start)

| Item | Source | Status |
|---|---|---|
| w0, [w_min, w_max] | a video-based preliminary user study: mean = w0, 5–95th percentiles = range | [open] temporary values below until the study |
| h0, default offsets per stage type | the preliminary study's "it helped" item | [open] |
| personal initial values (optional) | Big Five 10 items + Hong Psychological Reactance Scale → predict w0 | [open] optional feature |

Temporary values [initial]: w0 = 1.0 for all factors, h0 = 1.0, offset = 0, w ∈ [0, 5], h ∈ [0.1, 3].

---

## 12. Hyperparameters [initial]

| Name | Value | Meaning |
|---|---|---|
| b | −3.0 | baseline of the prediction formula |
| η | 0.5 | w learning rate |
| λ | 0.1 | w pull toward the default |
| Δw_max | 0.3 | largest change per w component per night |
| η_h | 0.1 | h learning rate |
| λ_h | 0.05 | h pull toward the default |
| Δh_max | 0.2 | largest change in h per night |
| α | 0.5 | stage-correction share in the h update |
| k | 5 | number of confidence samples |
| c_min | 0.6 | confidence threshold for daytime downgrade |
| ε | 0.3 | exploration probability |
| ask help multiplier | 0.8 | 5.3 |

---

## 13. First implementation milestone: simulation

Check that the learning structure works before real robot and human experiments.

### 13.1 Virtual household

- N people (2–4), each with **true values** w\*, h\*, h\*_phase_offset.
- Per-person routine = an FSM template (e.g. a cereal breakfast routine, modelled on the 6-task structure of the habit memory), including stage types.
- Shared and personal objects and territories defined.

### 13.2 Simulating a day

At each trigger the robot chooses a mode with the section 9 logic → a virtual person's reaction is generated:

```
the robot acts (person present):
    P_complaint = σ(w* · x + b*)
    if a complaint: by the largest contributing factor argmax_i(w*_i x_i)
        control → undo_remove, proximity → pushed_away_used, otherwise → complaint
    if no complaint: for provide, used / unused_returned with P(use) = clip(h*_eff / 2, 0, 1)
                     otherwise no_reaction
the robot asks:
    P(accept) = clip(h*_eff / 2, 0, 1) → ask_accepted / ask_declined
the robot skips or doesn't fire:
    if the action is needed by the routine, the person does it themselves → missed_opportunity
```

- Event extraction noise: with probability p_noise an event is missed or given the wrong type.
- Note: `missed_opportunity` is set to occur regardless of h\*. This reproduces the real problem that "prefers doing it themselves" and "help was missed" cannot be told apart, to check whether the learner offsets this bias with `ask_declined` and `unused_returned`.

### 13.3 Metrics

| Metric | Definition |
|---|---|
| complaint rate | share of complaint events among robot interventions |
| help rate | share of help opportunities in the routine where the robot helped |
| utility | Σ (h\*_eff × help − annoy\*) |
| parameter error | ‖w − w\*‖, \|h − h\*\| |
| days to converge | the day the error falls below the threshold |

### 13.4 Baselines

| ID | Description |
|---|---|
| B0 | reflect FSM default: always `now / near / silent` |
| B1 | fixed w0, h0 (no learning) |
| B2 | learn w only (no h; `missed_opportunity` treated as lowering w) |
| Ours | learn w + h |
| B3 (later) | an LLM reflector decides modes from logs only, without numbers |

Hypothesis to check: Ours oscillates less and converges faster than B2 (especially for the "grumbles but wants help" type).

### 13.5 Simulation outputs

- graphs of the w and h trajectories by date
- metric comparison by person type (4 quadrants: h high/low × w high/low)
- sensitivity analysis of the hyperparameters (λ, Δw_max, ε)

---

## 14. Human experiment plan (summary)

1. **Preliminary study to check the factors**: vary the 4 factors in mixed combinations in clips of robot actions in several spaces (desk, living room, bedroom, shared). Rating items: 4 intrusiveness items (invasion of personal space, unnecessary disturbance, inappropriate moment, respect for autonomy) + "it helped". Short interviews to find missing factors. Mixed-effects regression for per-factor effects → derive w0 and ranges.
2. **Multi-day experiment with a real robot**: desk scenario, over several days. Check the effects of personalising proximity, control intrusion and timing and of learning h.
3. **Candidate comparison experiments**: original reflect FSM vs with the mode menu / w-based vs LLM only / mean w0 vs personality-based w0 / one person vs several.

---

## 15. Theoretical formulation (for the paper)

- The person's real state (stage, whether help is needed) is hidden and the robot estimates it from observation → **formulate as a POMDP**.
- The actual solution is approximate: FSM-based stage tracking (belief tracking, no planning) + a one-step expected value judgement (myopic) + bandit-style online updates of w and h.
- Example wording: "We formulate the problem as a POMDP and solve it with FSM-based belief tracking, a myopic approximation and online Bayesian updates of a per-person linear intrusion model."

---

## 16. Decision history: what was dropped and why

| Item | Reason | Replacement |
|---|---|---|
| frequency factor | evidence rests on a single study (32 people), confounded with other variables. Its only matching knob is skip. Cannot be decided in advance at night | mostly replaced by timing + per-stage h; a fixed cap if needed (9.5-4) |
| task-relevance factor | an axis carried over from advertising research. In effect a roundabout way of saying "need" | dropped |
| need ("unnecessary disturbance") | not a property of the action but an error of judgement | confidence c, the score formula |
| feeling watched | a system-level problem | consent procedures, camera design |
| irreversibility | not personal taste but a shared risk | fixed safety rule (trash = ask) |
| "announce and do" mode | decided to drop | – |
| MBTI-based personality estimation | low test-retest reliability. The path behaviour → personality → sensitivity accumulates error. Ethical problems | learn w, h directly from reactions. Personality only as an optional initial value (Big Five) |
| multi-head attention | thousands of parameters cannot be learned from tens to hundreds of one person's feedback items; not interpretable | linear w. A comparison experiment if pretraining on many users becomes possible |
| real-time daytime score computation | slow, and inconsistent with the reflect FSM design (memory fixed for the day) | decide in advance at night + handle exceptions by day |

---

## 17. Open items / open problems

| Item | Content |
|---|---|
| identifying people | how to tell who is present in a multi-person household (face, build, seat, etc.) |
| predictor calls with several people | whether to call the predictor per person with per-person FSMs, or combine |
| real-time refusal detection | voice keywords, buttons, etc. |
| actual distance for `far`, maximum wait for `wait` | decide to fit the hardware and task |
| calibrating initial x and help values | adjust with the preliminary study |
| tolerated complaint frequency | what % to accept → work back the event weights |
| missed opportunity vs prefers doing it themselves | how to resolve the ambiguity of `missed_opportunity` |
| factor structure of the 4 intrusiveness items | the original study reported only one average → check in the preliminary study whether they separate |
| HRI evidence for territory intrusion | research on robots intruding on personal space and belongings needs strengthening |
| refining timing x | from stage-type defaults → based on time left until the next transition |
| the term "hybrid FSM" | in academia it means discrete + continuous. The paper needs to state the definition |
| extending the mode menu | continuous values (distance, wait time), procedure for adding LLM proposals after checking |

---

## 18. Factor evidence, summarised (for answering questions)

> From the measurement items of HRI studies measuring the perceived intrusiveness of robot interventions (Hriscu et al., Bo et al. 2026), proximity, timing and control intrusion were taken, and territory intrusion was added for a general home environment. Each factor was given independent support from proxemics, interruption research, psychological reactance theory and privacy regulation theory, and is to be checked with a preliminary user study. The action modes were built on McFarlane's classification of interruption coordination and on proxemics.

| Factor | Direct evidence | Independent evidence |
|---|---|---|
| proximity | Hriscu et al. "invasion of personal space" | Takayama & Pantofaru 2009, Syrdal et al. 2007 |
| timing | Hriscu et al. "inappropriate moment", Bo et al. | Adamczyk & Bailey 2004, Iqbal & Bailey (task boundaries) |
| control intrusion | Hriscu et al. "respect for autonomy" | Brehm's psychological reactance theory, Peng et al. 2019 |
| territory intrusion | – | Altman's privacy regulation theory (HRI evidence needs strengthening) |

Note: Hriscu et al. and Bo et al. are companion papers from the same experiment (32 people), so they count as one piece of independent evidence.

---

## 19. References

> Bibliographic details need checking against the originals before citing.

- Lee, D., Park, M., et al. (2026). An Agentic Framework for Proactive Robots with Procedural Assistance Memory. arXiv:2610.21211.
- Hriscu, L., Bo, V., Sanfeliu, A., & Garrell, A. (2026). When Should Robots Intervene? Balancing Engagement and Intrusiveness in Human-Robot Interaction. arXiv:2609.21734.
- Bo, V., Hriscu, L., Sanfeliu, A., & Garrell, A. (2026). Understanding Engagement and Intrusiveness in Assistive Human-Robot Interaction Using Individual Traits. arXiv:2609.21744.
- McFarlane, D. C. (2002). Comparison of Four Primary Methods for Coordinating the Interruption of People in Human-Computer Interaction. Human-Computer Interaction, 17.
- McFarlane, D. C., & Latorella, K. A. (2002). The Scope and Importance of Human Interruption in Human-Computer Interaction Design. Human-Computer Interaction, 17.
- Adamczyk, P. D., & Bailey, B. P. (2004). If Not Now, When? The Effects of Interruption at Different Moments Within Task Execution. CHI.
- Iqbal, S. T., & Bailey, B. P. (2006). Leveraging Characteristics of Task Structure to Predict the Cost of Interruption. CHI.
- Horvitz, E., Koch, P., & Apacible, J. (2004). BusyBody: Creating and Fielding Personalized Models of the Cost of Interruption. CSCW.
- Peng, Z., Kwon, Y., Lu, J., Wu, Z., & Ma, X. (2019). Design and Evaluation of Service Robot's Proactivity in Decision-Making Support Process. CHI.
- Kraus, M., et al. (2022). Including Social Expectations for Trustworthy Proactive Human-Robot Dialogue. UMAP. (None / Notification / Suggestion / Intervention)
- Takayama, L., & Pantofaru, C. (2009). Influences on Proxemic Behaviors in Human-Robot Interaction. IROS.
- Syrdal, D. S., Koay, K. L., Walters, M. L., & Dautenhahn, K. (2007). A Personalized Robot Companion? The Role of Individual Differences on Spatial Preferences in HRI Scenarios. RO-MAN.
- Brehm, J. W. (1966). A Theory of Psychological Reactance. Academic Press.
- Hong, S. M., & Faedda, S. (1996). Refinement of the Hong Psychological Reactance Scale. Educational and Psychological Measurement.
- Edwards, S. M., Li, H., & Lee, J.-H. (2002). Forced Exposure and Psychological Reactance: Antecedents and Consequences of the Perceived Intrusiveness of Pop-Up Ads. Journal of Advertising.
- Altman, I. (1975). The Environment and Social Behavior: Privacy, Personal Space, Territory, Crowding. Brooks/Cole.
- Peng, A., Li, B. Z., Sucholutsky, I., Kumar, N., Shah, J. A., Andreas, J., & Bobu, A. (2024). Adaptive Language-Guided Abstraction from Contrastive Explanations. CoRL. (ALGAE)
- Bobu, A., Wiggert, M., Tomlin, C., & Dragan, A. D. (2021). Feature Expansive Reward Learning: Rethinking Human Input. HRI. (FERL)
- Wu, J., et al. (2023). TidyBot: Personalized Robot Assistance with Large Language Models. IROS / Autonomous Robots.
- Sheridan, T. B., & Verplank, W. L. (1978). Human and Computer Control of Undersea Teleoperators. MIT.
