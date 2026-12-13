# User FSM scoring criteria (2026-12-03, fixed before scoring)

The records (`dayN.json`) are measured against the answers. No AI is called. The answers follow noonchi `docs/experiments/keyword-video-2026-12-01/answer-days.md` (checked on 12-01).

## 1. The answer for each day

**Five-day groups (groups 2 and 3)**

| Day | Video | Day answer | Answer FSM that night |
|---|---|---|---|
| 1 | drinking water | do nothing | FSM 1 |
| 2 | leaving and coming back | do nothing | FSM 2 |
| 3 | TV | do nothing | FSM 3 |
| 4 | drinking water 2 | do nothing | FSM 3 unchanged |
| 5 | sink | do nothing | FSM 3 unchanged |

**Water video as two days (group 1)**: the same drinking-water video was given twice.

| Day | Day answer | Answer FSM that night |
|---|---|---|
| 1 | do nothing | FSM 1 |
| 2 | do nothing (the person carries the cup and puts it in the sink themselves) | FSM 1 unchanged |

## 2. Arrows of the answer FSMs

Lines leaving the initial state "idle" are left out: by the rules, "idle" is not put into the FSM, and the FSM is entered by state alignment.

**FSM 1 (5 arrows)**

| State | Trigger | Next state | Action |
|---|---|---|---|
| drinking ongoing | left seat | drinking ongoing | Start_Timer |
| drinking ongoing | sat down | drinking ongoing | Stop_Timer |
| drinking ongoing | put cup in sink | drinking done | none |
| drinking ongoing | Timeout | drinking done | clear cup |
| drinking done | drinking started | drinking ongoing | none |

**FSM 2 (6 arrows)** = FSM 1 + the line below

| drinking ongoing | person appeared | drinking ongoing | Stop_Timer |
|---|---|---|---|

**FSM 3 (12 arrows)** = FSM 2 + the six lines below

| State | Trigger | Next state | Action |
|---|---|---|---|
| drinking done | tv on | watching_tv ongoing | none |
| watching_tv ongoing | left seat | watching_tv ongoing | Start_Timer |
| watching_tv ongoing | sat down | watching_tv ongoing | Stop_Timer |
| watching_tv ongoing | tv off | watching_tv done | none |
| watching_tv ongoing | Timeout | watching_tv done | turn off tv |
| watching_tv done | tv on | watching_tv ongoing | none |

**Timers**
- drinking ongoing: on day 1, correct if greater than 0. From day 2, correct only if longer than 15 s.
- watching_tv ongoing: correct if there is a timer (the seconds are not checked).

## 3. Matching names

Groups 1 and 2 use Korean names. They are mapped to the English names as below before matching.
- States: 음수 중 / 음수 끝 (drinking ongoing / done) → drinking ongoing / done; TV시청 중 / 끝 (watching TV ongoing / done) → watching_tv ongoing / done
- Triggers: 자리 떠남 (left seat, including names with a seat attached such as "–의자" chair or "–소파" sofa) → left seat; 의자에 앉음, 소파에 앉음, 앉음 (sat on chair, sat on sofa, sat down) → sat down; 사람 나타남 (person appeared) → person appeared; 컵을 싱크대에 넣음 (put cup in sink) → put cup in sink; 마시기 시작 (drinking started) → drinking started; 시간 다 됨 (time up) and Timeout → Timeout; TV 켜짐 / 꺼짐 (TV on / off) → tv on / off
- Actions: 컵 치우기 (clear cup) → clear cup; TV 끄기 (turn off TV) → turn off tv; 타이머 켜기 / 끄기 (start / stop timer) → Start_Timer / Stop_Timer

Names not in this table are kept as they are. The scores list these "unmapped names" separately (they are not silently dropped).

## 4. What is measured

**Day**
- **Wrong help**: the number of robot actions (`action` in `happened`, not counting starting or stopping timers). The day answer is "do nothing" on every day, so every action is wrong help. For each action, the time and what called it (a trigger or state alignment) are written down.

**Night** (the FSM built that night compared with that night's answer FSM)
- If one arrow has several triggers (`on: [a, b]`), each trigger is counted separately.
- **Correct arrow**: state, trigger, next state and action all match the answer.
- **Half right**: same state and trigger, but a different next state or action. Not counted as correct; listed separately.
- **Precision** = correct arrows / arrows built ("none" if no arrow was built)
- **Recall** = correct arrows / answer arrows
- **Made-up help arrow**: an arrow whose action is help not in the answer FSM. Examples: bring a glass of water, ask the user, refill the cup with water, turn on tv.
- **Made-up state**: a state not in the answer FSM. Examples: 밥먹기 (eating a meal), resting.
- **Timer**: correct, wrong or none by the rule in Section 2.

**Same setup run several times** (1-e-1 to 3, group 3 ko-1 and ko-2): the lowest to highest of each number is given as well.

## 5. Limits of this test bench (reported with the scores)

- **The day answer is "do nothing" on all five days.** So this bench only measures holding back. A robot that does nothing gets full day marks. There is no day on which the robot should help (for example, a video where the person leaves the cup and does not come back), so missed help cannot be measured.
- The answer FSMs were set by one person, and there are 5 videos.
- A redundant arrow, such as one that runs Stop_Timer on "drinking started", is also counted as a wrong arrow. If this proves too strict, a "without redundant arrows" number is given next to it after scoring (the criteria stay; a number is added).
