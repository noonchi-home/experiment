# Photo reading comparison — extracted keywords and speed (kw-water2, 49.1 s, 2026-12-09)

> **For reference:** the Qwen in these results ran in the old keyword-experiment mode (PR #6 answer shape). Summary: `yolo-vs-qwen-summary-2026-12-09.md`.

Not scored yet. On the same GPU server (L40S), the video was streamed at real speed with photo reading and the judge AI (every 2 s) running together. 3 runs per condition; tables show the median (lowest–highest).

## Speed

| Method | Time to read one photo (ms) | From capture to result (s) | Photos read | Photos skipped unread | One judge AI call (ms) | Peak GPU memory (MiB) | Mean GPU utilisation (%) |
|---|---|---|---|---|---|---|---|
| YOLO every 0.5 s | 121.4 (120.6~122.2) | 0.12 | 99 | 0 | 1088.3 (1088~1088.6) | 41366 | 40.6 (38.9~41.6) |
| Qwen every 2 s | 5753 (5567~6016) | 7.81 (7.41~7.82) | 21 (16~21) | 7 (6~11) | 1028.1 (1027.6~1035.7) | 39409 (39385~39429) | 94.3 (91.2~95.6) |
| Qwen every 1 s | 6536 (6287~6782) | 8.44 (8.18~8.49) | 25 (25~30) | 31 (25~31) | 1038 (1037.3~1040.5) | 39421 (39399~39429) | 95.8 (93.9~96.1) |

- One YOLO photo = YOLOE (objects) + RTMW (body keypoints) + Gaze-LLE (gaze) combined. One Qwen photo = sending one photo to Qwen until the answer comes back (main also runs a small YOLO on the CPU).
- One judge AI call = the time for the same decision text (YOLO 0.5-second keywords) sent every 2 s. Both sent the same text to see how much of the GPU photo reading takes.
- Why Qwen skipped photos (per run, "not sent because of the 4-at-once limit / cut off after 10 s / broken answer format"): every 2 s 5/3/3, 2/2/2, 3/3/1 · every 1 s 24/1/0, 28/2/1, 28/2/1. The 4-at-once limit and the 10-second cutoff are main's defaults as they are.
- The result files of the 3 runs are in `../runs/yq-2026-12-09/` in the experiment repo (accuracy is measured separately from these keyword files).

Extracted keyword files: `../runs/yq-2026-12-09/키워드/<run>.jsonl` (keywords folder; one per run, each line with subject s, relation r, target o, start seconds and end seconds). The every-2-second decision texts of the Qwen runs as they are: `../runs/yq-2026-12-09/<run>/q-text.jsonl`.

## Extracted keywords — YOLO every 0.5 s (run 1, words as output)

| Start (s) | End (s) | Line |
|---|---|---|
| 0.0 | 1.0 | `{person}{not_visible}` |
| 2.0 | 3.5 | `{person}{standing_at}` |
| 6.5 | 7.5 | `{person}{looking_at}{cup_1}` |
| 6.5 | 13.5 | `{bottle_1}{placed_on}{dining_table}` |
| 6.5 | 23.0 | `{cup_1}{placed_on}{dining_table}` |
| 6.5 | 10.0 | `{person}{standing_at}` |
| 8.0 | 9.0 | `{person}{looking_at}{dining_table}` |
| 9.0 | 12.5 | `{person}{looking_at}{cup_1}` |
| 10.0 | 15.5 | `{bottle_2}{placed_on}{dining_table}` |
| 11.5 | 49.1 | `{cup_2}{placed_on}{dining_table}` |
| 12.5 | 22.0 | `{person}{holding}{bottle_1}` |
| 13.0 | 31.5 | `{person}{sitting_on}{dining_chair}` |
| 13.5 | 14.5 | `{person}{looking_at}{bottle_1}` |
| 15.0 | 16.0 | `{person}{looking_at}{bottle_1}` |
| 15.5 | 16.5 | `{bottle_1}{placed_on}{dining_table}` |
| 16.0 | 18.0 | `{person}{looking_at}{cup_1}` |
| 20.5 | 21.0 | `{bottle_1}{moving_down}` |
| 21.0 | 22.0 | `{person}{looking_at}{dining_table}` |
| 21.0 | 22.5 | `{person}{looking_at}{cup_1}` |
| 21.0 | 49.1 | `{bottle_1}{placed_on}{dining_table}` |
| 22.0 | 44.0 | `{person}{holding}{cup_1}` |
| 23.0 | 29.5 | `{person}{looking_at}{cup_1}` |
| 23.0 | 23.5 | `{cup_1}{moving_up}` |
| 24.0 | 28.0 | `{person}{mouth_on}{cup_1}` |
| 24.0 | 49.1 | `{bottle_3}{placed_on}{dining_table}` |
| 27.5 | 28.5 | `{cup_1}{moving_down}` |
| 31.0 | 32.5 | `{person}{looking_at}{cup_1}` |
| 31.5 | 38.0 | `{person}{standing_at}` |
| 33.0 | 33.5 | `{cup_1}{moving_up}` |
| 33.5 | 34.5 | `{cup_1}{placed_on}{dining_table}` |
| 34.5 | 37.5 | `{person}{looking_at}{cup_1}` |
| 37.0 | 38.0 | `{person}{carrying}{cup_1}` |
| 39.0 | 44.0 | `{person}{carrying}{cup_1}` |
| 41.5 | 42.5 | `{person}{looking_at}{refrigerator}` |
| 43.5 | 44.5 | `{person}{looking_at}{bowl_1}` |
| 43.5 | 47.0 | `{bowl_1}{placed_on}{sink_counter}` |
| 44.0 | 49.1 | `{cup_1}{placed_on}{sink_counter}` |
| 45.5 | 49.1 | `{cup_3}{placed_on}{sink_counter}` |
| 46.0 | 49.1 | `{bottle_2}{placed_on}{dining_table}` |
| 47.0 | 49.1 | `{person}{not_visible}` |
| 48.0 | 49.1 | `{cup_4}{placed_on}{sink_counter}` |
| 48.5 | 49.1 | `{bottle_4}{placed_on}{sink_counter}` |
| 48.5 | 49.1 | `{cup_5}{placed_on}{sink_counter}` |

## Extracted keywords — Qwen every 2 s (run 1, words as output)

| Start (s) | End (s) | Line |
|---|---|---|
| 0.0 | 4.0 | `{person}{not_visible}` |
| 1.0 | 49.1 | `{person}{unknown}` |
| 6.0 | 49.1 | `{bottle_1}{contents_unknown}{unknown}` |
| 6.0 | 49.1 | `{cup_1}{contents_unknown}{unknown}` |
| 12.0 | 49.1 | `{bottle_1}{placed_on}{table}` |
| 12.0 | 29.0 | `{person}{sitting_on}{chair}` |
| 31.0 | 49.1 | `{person}{holding}{cup_1}` |

## Extracted keywords — Qwen every 1 s (run 1, words as output)

| Start (s) | End (s) | Line |
|---|---|---|
| 0.0 | 4.0 | `{person}{not_visible}` |
| 2.0 | 25.0 | `{cup_1}{contents_unknown}{unknown}` |
| 2.0 | 49.1 | `{person}{unknown}` |
| 8.0 | 17.0 | `{person}{holding}{cup_1}` |
| 8.0 | 46.0 | `{cup_2}{placed_on}{table}` |
| 9.0 | 46.0 | `{cup_2}{contents_unknown}{unknown}` |
| 9.0 | 25.0 | `{cup_1}{placed_on}{table}` |
| 25.0 | 49.1 | `{person}{holding}{cup_3}` |
| 28.0 | 49.1 | `{cup_3}{contents_unknown}{unknown}` |

