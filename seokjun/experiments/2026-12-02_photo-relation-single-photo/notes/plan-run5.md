# Test plan: test 5, an "only holding" pair for every activity, comparing versions with and without "unknown" (before review, 2026-12-02)

## Why

In test 4 only drinking had an "only holding" pair, so the scores for eating, phone call, reading and laptop (80–100%) may look better than they are. This time every activity gets a pair: "holds or only looks at the object but does not do the activity". The test also checks whether adding "unknown" reduces the risky errors (especially "drinking" when not drinking).

## 115 photos (13 groups)

| Answer | Photos | Source |
|---|---|---|
| drinking | 10 | test-4 photos (V-COCO) reused |
| holding_drink (only holding a drink) | 10 | test-4 photos (V-COCO) |
| pouring | 10 | the pouring moments of **our 5 videos** (answer timeline [`answer-timeline.md`](../../2026-12-03_video-to-fsm-end-to-end/notes/keyword-video-2026-12-01/answer-timeline.md)). The frames stay on the local computer (they show a face) |
| eating | 10 | test-4 photos (V-COCO) |
| holding_food (only holding food) | 7 | new from V-COCO (hold + food, not eat) |
| talking_on_phone | 10 | test-4 photos (V-COCO) |
| holding_phone (only holding a phone) | 6 | new from V-COCO (hold + phone, not a call) |
| reading | 10 | test-4 photos (V-COCO) |
| holding_book (only holding a book) | 6 | new from V-COCO (hold + book, not read) |
| using_laptop | 11 | test-4 photos (V-COCO) 10 + 1 of my own photos (133, typing) |
| looking_at_laptop (only looking at a laptop) | 5 | new from V-COCO (look at or hold a laptop, not work_on_computer) |
| watching_tv | 10 | from the 223 watching_TV photos of **Stanford 40 Actions** (one hand-labelled action per photo), 10 photos where the person is watching and the TV is visible, picked by eye. The V-COCO "looking at TV" marks were left out because most show people standing and playing games |
| just_sitting | 10 | test-4 photos (V-COCO) |

- The photos removed in test 4 and the 21 filtered as unclear were not reused.
- Of the 50 new V-COCO pair photos, 16 unclear ones were removed by eye: food 103, 107, 109; phone 082, 085, 086, 087; book 111, 114, 115, 119; laptop 071, 072, 076, 077, 079. 074 and 075 were also removed as "holding a laptop". The V-COCO training split was searched too, but it had no photo of someone alone just looking at a screen, so 2 of my own photos were added (131, 132, only looking at the laptop). Only looking at a laptop = V-COCO 073, 078, 080 + my 131, 132.
- This time all 115 remaining photos are counted (no separately filtered photos).
- Photo list and sources: `../data/run5-set-labels.json`; built by `../code/run5-build-set.py`.

## The question (two versions, same photos)

**Version A (no "unknown")**, in English:
> Pick the one item from this list that best describes what the person in the middle of this photo is doing now: drinking, holding_drink, pouring, eating, holding_food, talking_on_phone, holding_phone, reading, holding_book, using_laptop, looking_at_laptop, watching_tv, just_sitting, other. Answer with JSON only.

**Version B (with "unknown")**: unknown is added at the end of the list, with one more line:
> Pick other when the person is visibly doing something not in the list, and unknown when this photo alone cannot tell what the person is doing.

- No answer hints, temperature 0, thinking off.
- 5 models (Qwen3-VL-8B, 30B-A3B, 235B-A22B, gpt-5.4-mini, gpt-5.5), each photo once per version.
- Provider connection errors (HTTP) are sent again with the same question (answers already given are not asked again).

## Scoring (fixed before the run, not changed after seeing the results)

1. Each answer is "correct", "wrong" or "unknown" (version B only). other counts as wrong.
2. Per model and version:
   - share correct overall (115 photos)
   - **share correct when answered**: correct among the answers other than unknown
   - share unknown (version B)
   - correct per group
   - **wrong "drinking"**: picks of drinking when the answer is not drinking, per answer group (especially only holding a drink, pouring, eating)
3. Confusion table per version: answer group × pick (five models summed).
4. For each "only holding" pair: the number of pair photos taken for "doing it" (e.g. only holding food → eating, only holding a phone → phone call, only holding a book → reading, only looking at a laptop → using a laptop, pouring → drinking).

## Cost

115 photos × 5 models × 2 versions = 1,150 calls. Judging by test 4 (580 calls, 26.5 cents), about 55 cents. The OpenRouter balance is read before and after the run (now about $32.80).

## Limitations

- Pouring comes only from our videos (one person, one home), TV from Stanford 40 and the rest from V-COCO, so the photo source differs by group. The models cannot guess the answer from the source (they do not know it), but the difficulty of a group may differ because of its source.
- The pair groups (food, phone, book, only looking at a laptop) are small, 4–7 photos.
- Qwen3-VL-4B, which we will actually use, is not available.
