# Photo reading comparison — YOLO vs the current Qwen, extracted keywords and speed (kw-water2, 49.1 s, 2026-12-09)

Qwen was remeasured with the current app method (latest main 6f9b1761, asking for a scene graph). The Qwen in the earlier `photo-reading-results-2026-12-09.md` ran in the old keyword-experiment mode (PR #6 answer shape) and is for reference only. YOLO reuses the same results (the keywords were identical in all 3 runs).

Not scored yet. On the same GPU server (L40S), the video was streamed at real speed with photo reading and the judge AI (every 2 s) running together. 3 runs per condition; tables show the median (lowest–highest).

## Speed

| Method | Time to read one photo (ms) | From capture to result (s) | Photos read | Photos skipped unread | One judge AI call (ms) | Peak GPU memory (MiB) | Mean GPU utilisation (%) |
|---|---|---|---|---|---|---|---|
| YOLO every 0.5 s | 121.4 (120.6~122.2) | 0.12 | 99 | 0 | 1088.3 (1088~1088.6) | 41366 | 40.6 (38.9~41.6) |
| Qwen every 2 s | 2988 (2406.5~3134) | 3.92 (3.87~4.82) | 30 (28~30) | 0 (0~2) | 1031.7 (996.2~1032.8) | 39387 (39297~39401) | 86 (82.9~89.5) |

- One YOLO photo = YOLOE (objects) + RTMW (body keypoints) + Gaze-LLE (gaze) combined. One Qwen photo = sending one photo to Qwen until the answer comes back (main also runs a small YOLO on the CPU).
- One judge AI call = the time for the same decision text (YOLO 0.5-second keywords) sent every 2 s. Both sent the same text to see how much of the GPU photo reading takes.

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
| 0.0 | 2.0 | `{person}{not_visible}` |
| 2.0 | 34.0 | `{cup_1}{contents_unknown}{unknown}` |
| 2.0 | 8.0 | `{person}{kitchen}` |
| 2.0 | 40.0 | `{person}{living_room}` |
| 2.0 | 6.0 | `{person}{unknown}` |
| 6.0 | 21.0 | `{bottle_1}{contents_unknown}{unknown}` |
| 6.0 | 48.0 | `{person}{holding}{cup_1}` |
| 6.0 | 21.0 | `{bottle_1}{placed_on}{table}` |
| 21.0 | 44.0 | `{cup_2}{has_contents}{unknown}` |
| 21.0 | 44.0 | `{cup_2}{placed_on}{table}` |
| 29.0 | 49.1 | `{cup_1}{empty}{unknown}` |

