# Line-by-line check of the development video kw-water2 (2026-12-07, round 1 freeze tag keywords-final-r1)

- 114 tests passing. No code changes since the freeze (`git diff keywords-final-r1 HEAD -- pilot` is empty).
- Rerun with the real run script: `runtime/pilot-out/final-r1/keywords-3d/kw-water2.*`, score sheet `runtime/pilot-out/final-r1/점수표.md` (score sheet).
- Total: 27 of 31 answer lines caught (87%), median time difference 0.3 s, 2 false lines (2.4 per minute), matched names for the answer objects (cup cup_1, water bottle bottle_1) → fails on false lines alone.

## The 31 answer lines

| Keyword | Subject · target | Answer (s) | Result | Start difference | End difference |
|---|---|---|---|---|---|
| holding | cup | 1.5–7.3 | caught | 0.5 | 0.3 |
| holding | cup | 21.9–46.0 | caught | 0.3 | 1.1 |
| holding | bottle | 12.6–21.5 | caught | 0.3 | 0.5 |
| placed on | cup · table | 5.6–22.2 | caught | 1.6 | 0 |
| placed on | cup · table | 28.8–33.3 | caught | 0 | 0 |
| placed on | cup · sink | 44.8–49.0 | caught | 1.9 | 0 |
| placed on | bottle · table | 5.4–13.1 | caught | 0 | 0.4 |
| placed on | bottle · table | 21.0–49.0 | caught | 0 | 0 |
| moving up | bottle | 13.0–13.6 | **missed** | | |
| moving up | bottle | 17.4–18.0 | **missed** | | |
| moving up | cup | 22.4–23.0 | caught | 0.3 | 0.5 |
| moving up | cup | 33.0–33.4 | caught | 0 | 0.4 |
| moving down | cup | 4.8–5.6 | caught | 0.6 | 0.5 |
| moving down | bottle | 15.0–15.4 | **missed** | | |
| moving down | bottle | 20.4–21.0 | caught | 0.3 | 0 |
| moving down | cup | 27.8–28.8 | caught | 0.3 | 0 |
| moving down | cup | 43.6–44.8 | caught | 0 | 0 |
| carrying | cup | 1.5–4.8 | caught | 1.2 | 2.4 |
| carrying | bottle | 13.0–13.6 | **missed** | | |
| carrying | cup | 35.8–43.6 | caught | 0.9 | 3.1 |
| mouth on | cup | 23.4–27.9 | caught | 0.9 | 0 |
| looking at | bottle | 13.4–15.0 | caught | 1.3 | 0.7 |
| looking at | cup or bottle | 15.4–17.2 | caught | 0.4 | 0.6 |
| looking at | bottle | 18.0–20.4 | caught | 0 | 0.6 |
| looking at | cup | 21.6–22.2 | caught | 0.9 | 7.3 (the tail is in an excluded span, so not a false line) |
| looking at | cup or sink | 44.0–45.8 | caught | 0 | 0 |
| sitting | chair | 11.4–31.6 | caught | 0 | 0 |
| standing | | 1.0–9.8 | caught | 0 | 1.7 |
| standing | | 32.4–47.0 | caught | 1.0 | 0 |
| person not visible | | 0.0–1.0 | caught | 0 | 0 |
| person not visible | | 47.0–49.0 | caught | 0 | 0 |

## The 4 missed lines: causes (hand height and object height traced photo by photo)

| Missed line | Actual values | Kind of cause |
|---|---|---|
| bottle up 13.0–13.6 | hand height 1.01 (13.0) → 1.11 (13.5), but a single photo at 13.4 s jumps to 0.97 → our line 13.4–13.7, overlap 0.2 s (under half, 0.3 s) | model (one-photo depth spike) |
| bottle carrying 13.0–13.6 | a single "on the table" judgment at 13.4 s resets the carrying reference position to 13.5 s → afterwards the hand moves 0.07–0.22 m on the floor plane, under the 0.405 m threshold. How far it would be measured from the grab (12.7 s) was not checked | rule (reference position reset by one placed photo) |
| bottle down 15.0–15.4 | object height 0.87 → 0.83 (0.04 m), under the 0.066 m threshold | the model cannot see it (by hand height it barely drops) |
| bottle up 17.4–18.0 | object height 0.85 → 0.84 (no change) | difference in judging standards from the answers (looks like the bottle was tilted to pour — hand height unchanged. The tilting keyword was dropped) |

## The 2 false lines

| False line | Actual values | Kind of cause |
|---|---|---|
| cup up 36.6–37.3 | while walking with it, hand height 1.13 → 1.22 (0.09 m); the arm rises slightly in the photos too | difference in judging standards from the answers (a small real movement) |
| cup up 45.5–45.7 | the hand gripping the cup in the sink 0.69 → 0.77 (0.08 m) | difference in judging standards from the answers (a small real movement) |

## Lines with time differences over 1 s

- Carrying ends 2.4 s and 3.1 s late: carrying lasts until the hand lets go (a known weak point).
- Cup placed on the table starts 1.6 s late: the cup was carried in from the start, so the grip height is unknown and it is placed only after the hand lets go (principle 10).
- Cup placed in the sink starts 1.9 s late: the sink bowl bottom is lower than the plan's "sink" top, so placing it while still in hand is not recognised. Placed only after the hand leaves (46.7 s).
- Looking at starts 1.3 s and ends 7.3 s late: the end side is inside an excluded span (eyes not visible).
- Standing ends 1.7 s late, holding ends 1.1 s late.
