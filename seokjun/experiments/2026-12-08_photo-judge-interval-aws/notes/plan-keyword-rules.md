# 사진 단계 키워드 규칙 (사전 시험) 구현 계획

> 실행: 이 계획을 위에서부터 한 작업씩 한다. 단계마다 커밋한다. 체크칸(`- [ ]`)으로 진행을 적는다.

**목표:** GPU에서 이미 뽑아 둔 결과(YOLO 상자·윤곽, RTMW 133점, Gaze-LLE 시선)만 가지고, 같은 물건에 같은 이름을 붙이고(bottle_1 하나) 판단 AI에 줄 키워드 흐름(start·end 줄)을 만든다.

**방식:** 추적기 번호(id)는 쓰지 않는다. 우리 규칙으로 물건 이름을 붙인다: 손가락 끝이 윤곽에 닿으면 손에 듦, 손에 든 물건은 가려져도 그 손을 따라가며 유지, 가만히 있는 물건은 같은 자리 근처에 다시 나오면 같은 이름. 사진마다 키워드를 뽑고, 5장 이어지면 start, 5장 안 나오면 end.

**쓰는 것:** Python 3.11, numpy, OpenCV, Pillow(이 PC에 있음). 시험은 `python -m unittest`. GPU·서버·돈 안 씀.

**근거:** `decisions.md` 2026-12-05 줄들(손가락 끝 측정, start·end 5장, 사라짐 3초, 종류 다수결, 컵·병은 다른 물건).

## 지킬 것

- 2D 화면 자리로만 잇는다. 트윈이 없는 시험 영상용이며 실제 시스템(정오 코드의 3D 잇기)에는 넣지 않는다.
- 컵과 병은 다른 종류다. 한 물건의 종류 이름은 그 물건이 처음 이름을 받을 때 본 5장의 다수(확신 합)로 정하고, 뒤에 다른 이름으로 보여도 새 물건을 만들지 않는다(종류 표는 json에 다 남긴다).
- 판정(마심 등)은 만들지 않는다. 키워드만 만든다.
- 설정 숫자는 `keywords_rules.py` 맨 위 한곳에 둔다.
- 결과 파일은 `runtime/`(공유 안 함) 아래에만 쓴다.

## 설정 숫자

| 이름 | 값 | 뜻 |
|---|---|---|
| `YOLO_MIN` | 0.1 | 쓸 YOLO 최소 확신 (결정 0.1) |
| `START_S` · `END_S` | 0.5초 · 0.5초 | 키워드·새 물건 인정은 0.5초 이어짐, 끝은 0.5초 안 나옴. 사진 간격에 맞춰 장 수로(0.1초 간격이면 5장). 12-08 전 `START_N`·`END_N` 5장 (결정) |
| `TIPS_MIN` | 3 | 손가락 끝 5개 중 이만큼 윤곽에 닿으면 «닿음» |
| `TIP_NEAR` | 0.05 | 윤곽 밖이라도 물건 긴 변 × 이 값 안이면 닿음 |
| `HAND_SEEN` | 3.0 | RTMW 손 21점 점수 평균이 이 이상이면 손이 보임 (실측: 보이는 손 4.4~9.1, 화면 밖 손 1.1~2.2) |
| `HAND_LOST_N` | 5 | 든 손이 이만큼 이어 안 보이면 듦을 놓음 |
| `HAND_NEAR` | 0.3 | 다시 나온 물건이 든 손 가운데에서 긴 변 × 이 값 안이면 그 손의 물건 |
| `GONE_S` | 3.0 | 마지막 자리가 화면 안인데 3초 이어 안 보이면 사라짐 |
| `KEEP_S` | 600 | 사라진 물건을 기억하는 시간 (정오 코드와 같게 10분) |
| `MATCH_SIZE` · `MATCH_SIZE_ALONE` | 1.0 · 0.3 | 같은 종류가 마지막 자리에서 긴 변 × 이 값 안에 나오면 같은 물건 (사람이 안 보이면 0.3) |
| `FLIP_IOU` · `FLIP_S` | 0.5 · 0.5 | 다른 종류라도 0.5초 안에 본 물건 상자와 겹침(IoU) 0.5 이상이면 같은 물건 |
| `MOVE_HOLD` | 0.3 | 가구 위 물건을 만지는 중 긴 변 × 이만큼 움직이면 손에 듦 |
| `MOUTH_HAND` | 0.6 → 1.05 → 없앰(12-06 단순 규칙) | 든 손 가운데가 입 가운데에서 얼굴 높이 × 이 값 안이면 입에 닿음 (12-06 kw-water2에서 잰 값으로 바꿈, final-design.md 숫자 표) |
| `SURFACE_PAD` | 0.02 | 물건 바닥 가운데가 가구 상자(사진 높이 × 이 값만큼 넓힘) 안이면 그 가구 위 |

## 파일

| 파일 | 하는 일 |
|---|---|
| `../code/pilot/keywords_rules.py` (새로) | 위 설정 숫자 |
| `../code/pilot/hands.py` (새로) | 손 보임, 손 가운데, 손가락 끝 닿은 수, 상자·점 거리 |
| `../code/pilot/objects.py` (새로) | 사진마다 감지를 물건 이름에 잇는 기억(`Memory`) |
| `../code/pilot/keywords.py` (새로) | 사진마다 키워드, 5장 규칙(`Debounce`), 파일 쓰기, 실행 명령 |
| `../code/pilot/draw_names.py` (새로) | 원본 영상에 우리 이름·든 손 선·지나온 길·지금 키워드를 그린 영상 |
| `../code/pilot/tests/` (새로) | 단위 시험 3개 파일 + 실제 결과 회귀 시험 |
| `../code/pilot/run_models.py` (고침) | 약한 결과(`yolo_low`)에도 윤곽 저장 (다음 GPU 실행용) |
| `../code/pilot/.gitignore` (새로), `pilot/__pycache__/*.pyc` (추적 해제) | 실수로 올라간 컴파일 파일 정리 |
| `../code/pilot/README.md` (고침) | 실행 순서에 키워드 단계 더함 |

## 시험이 꼭 잡아야 할 경우

1. 마실 때 병이 몇 장 안 보여도 손이 보이면 같은 병·손에 듦 유지.
2. 다시 나온 병을 YOLO가 «컵»이라 해도 그 손 옆이면 같은 병.
3. 책을 내려놓고 손만 옆에 둠(손가락 끝 0개) → 손에 듦 끝.
4. 3장짜리 잠깐 생긴 키워드는 줄이 안 생김.
5. 3초 넘게 안 보이다 같은 자리에 다시 나온 물건은 같은 이름으로 돌아옴.

---

### 작업 1: 정리와 설정 숫자

**파일:** 만들기 `../code/pilot/.gitignore`(`__pycache__/`), `../code/pilot/keywords_rules.py`; 추적 해제 `pilot/__pycache__/*.pyc`

- [x] `git rm --cached` 로 pyc 2개 추적 해제, `.gitignore` 작성
- [x] `keywords_rules.py` 에 위 표의 이름·값을 그대로 적음
- [x] 커밋: «사진 키워드 규칙: 설정 숫자, 컴파일 파일 정리»

### 작업 2: 손 계산 (`hands.py`)

**만드는 것:**
- `HAND_BASE = {"L": 91, "R": 112}`, `TIPS = (4, 8, 12, 16, 20)` (손 안 번호)
- `hand_seen(kpts, side) -> bool` — 손 21점 점수 평균 ≥ `HAND_SEEN`
- `hand_center(kpts, side) -> tuple[float, float]` — 21점 평균
- `tips_on(kpts, side, poly, size) -> int` — `common.poly_dist(poly, x, y) >= -TIP_NEAR * size` 인 손가락 끝 수
- `box_dist(box, pt) -> float` — 점이 상자 안이면 0
- 입은 `common.mouth_center` 를 그대로 쓴다.

**시험 `tests/test_hands.py`:**
- `test_tips_on_counts_tips_inside_square` — 100×100 네모 윤곽, 끝 3개 안·2개 멀리 → 3
- `test_tips_near_edge_counts` — 끝이 윤곽 밖 4px, size 100 (0.05×100=5) → 닿음
- `test_hand_seen_threshold` — 점수 평균 2.9 → False, 3.0 → True

- [x] 시험 작성 → 실패 확인 → 구현 → 통과 → 커밋

### 작업 3: 물건 기억 (`objects.py`)

**만드는 것:**
- `merge_dets(row) -> list[dict]` — `yolo`(윤곽 있음) 전부 + `yolo_low` 중 같은 종류 `yolo` 상자와 IoU 0.5 미만인 것(윤곽 없으면 상자 네 꼭짓점을 윤곽으로), 확신 ≥ `YOLO_MIN`. 반환 항목 `{cls, conf, box, poly}`
- `@dataclass Obj`: `name, cls, votes: dict[str, float], box, poly, size, last_seen, seen_now, held_by, hand_miss, touch_by, contact_from, surface, gone, trail: list[(t, x, y)]`
- `class Memory(objects_classes, furniture_classes)`; `step(row) -> list[Obj]` (이번 사진의 모든 이름 있는 물건)

**한 사진에서 하는 순서 (`step`):**
1. 감지를 물건(`OBJECTS`)과 가구(`FURNITURE`)로 나눔.
2. 손에 든 물건마다: 그 손 끝이 `TIPS_MIN` 이상 닿거나 손 가운데가 상자에서 `HAND_NEAR`×긴 변 안인 감지가 있으면 그 물건(종류 표에 더함). 없으면 손이 보이면 `hand_miss=0` 유지, 안 보이면 `hand_miss += 1`, `HAND_LOST_N` 이면 `held_by=None`.
3. 남은 감지: (가) 0.5초 안에 본 물건 상자와 IoU ≥ `FLIP_IOU` → 그 물건 (나) 같은 종류이고 마지막 자리 가운데 거리 ≤ `MATCH_SIZE`(사람 없으면 `MATCH_SIZE_ALONE`)×긴 변인 가장 가까운 물건(사라진 것 `KEEP_S` 안 포함, 다시 살림) (다) 없으면 후보.
4. 후보: 같은 종류·IoU ≥ 0.3인 후보에 이어 셈, `START_S`초(0.1초 간격이면 5장) 이어지면 이름 `{종류}_{n}`(종류는 그 5장 확신 합 다수, 종류마다 1부터). 한 장이라도 끊기면 후보 버림.
5. 보인 물건마다: 보이는 손 중 끝이 `TIPS_MIN` 이상 닿은 손을 찾고, 바닥 가운데가 가구 상자 안이면 `surface` = 그 가구 종류.
   닿음 + 가구 위 아님 → `held_by`. 닿음 + 가구 위 → 처음 닿은 자리에서 `MOVE_HOLD`×긴 변 넘게 움직였으면 `held_by`, 아니면 `touch_by`. 손가락 끝이 하나도 안 닿으면 `held_by=None`(내려놓음).
6. 안 보인 물건: 들려 있으면 자리 = 든 손 가운데(지나온 길에 더함). 아니면 마지막 자리 가운데가 사진 안이고 `t - last_seen >= GONE_S` 이면 `gone=True`.

**시험 `tests/test_objects.py`** (가짜 사진 줄을 만드는 도우미 `make_row(t, dets, left_hand=None, right_hand=None, person=True)` 를 시험 파일 안에 둠):
- `test_new_object_needs_five_photos` — 4장 뒤 이름 0개, 5장째 `bottle_1`
- `test_held_bottle_stays_while_hidden` — 손에 든 병, 이후 6장 감지 없음·왼손 보임 → `bottle_1` 하나, `held_by == "L"`
- `test_reappears_as_cup_next_to_hand_is_same` — 위에 이어 왼손 옆에 «cup» 감지 → 이름 그대로 `bottle_1`, 물건 수 1
- `test_hand_lost_releases` — 들린 채 왼손 5장 안 보임 → `held_by is None`
- `test_fingers_off_releases` — 가구 위에 놓인 책 옆에 손(끝 0개 닿음) → `held_by is None`
- `test_static_gap_same_name` — 책 2초 안 보였다 같은 자리 → `book_1` 하나
- `test_gone_and_revived` — 3.5초 안 보임 → `gone`, 같은 자리 다시 → 같은 이름, `gone False`
- `test_far_same_class_is_new` — 긴 변 3배 떨어진 곳 같은 종류 5장 → `cup_2`

- [x] 시험 작성 → 실패 확인 → 구현 → 통과 → 커밋

### 작업 4: 키워드와 5장 규칙 (`keywords.py`)

**만드는 것:**
- `photo_atoms(row, objs) -> set[str]` — 이번 사진의 키워드 (형식은 판단 글과 같은 `{주어}{관계}{대상}`)
  - `{person}{holding}{이름}` — `held_by` 또는 `touch_by` 있음 (손이 닿아 있으면 잡고 있음. 만짐 줄은 따로 안 냄, 12-06 결정)
  - `{person}{mouth_on}{이름}` — 손이 닿은 물건의 지금 윤곽 안에 입 가운데(12-06 단순 규칙. 전에는 든 손 거리 `MOUTH_HAND` 또는 윤곽 여유 `MOUTH_POLY`)
  - `{이름}{placed_on}{가구}` — 안 들림·안 사라짐·`surface` 있음 (안 보이는 동안 마지막 값 유지). 가구 이름은 COCO 이름 빈칸을 `_` 로
  - `{person}{looking_at}{이름 또는 가구}` — 시선 화면 안 점수 ≥ `INOUT_THR` 이고 시선 점이 보인 윤곽 안
- `class Debounce(start_n, end_n)`; `step(t, atoms) -> list[tuple[float, str, str]]` (시각, "start"/"end", 키워드). start 시각 = 이어진 첫 장, end 시각 = 안 나온 첫 장. `ongoing() -> list[tuple[float, str]]`
- `run(raw_path, out_dir) -> dict` — `out_dir/<영상>.txt`(줄: `  6.7초 start {person}{holding}{bottle_1}`, 끝에 `[ongoing] ...` 줄) 와 `<영상>.json`(물건마다 이름·종류 표·처음·마지막 본 때·사라진 때, 사건 목록) 저장
- 실행: `python keywords.py --out <결과 폴더>` → `<결과 폴더>/raw/*.jsonl` 을 읽어 `<결과 폴더>/keywords/` 에 씀

**시험 `tests/test_keywords.py`:**
- `test_blip_of_three_makes_no_line` — 3장만 있는 키워드 → 사건 0
- `test_start_at_first_photo` — 0.0~0.9초 10장 → `(0.0, "start", a)`
- `test_gap_of_four_does_not_end` — 5장 있음, 4장 없음, 다시 있음 → end 없음
- `test_end_at_first_missing` — 5장 있음 뒤 5장 없음 → end 시각 = 첫 없는 장
- `test_real_read_video` (실제 결과 파일이 없으면 건너뜀, `runtime/pilot-out/gpu-2차/out2/tracktrack/raw/read_193230597.jsonl`):
  - 컵·병 이름이 1개
  - `{person}{holding}{bottle_1}` start 6.4~7.0초, end 13.5~14.3초
  - `{person}{mouth_on}{bottle_1}` start 8.2~8.8초
  - end 뒤 `{bottle_1}{placed_on}{dining_table}` start (YOLO 식탁 확신이 약해 안 나오면 실패로 두고 결과를 그대로 보고)
  - 책 손에 듦 end ≤ 5.8초

- [x] 시험 작성 → 실패 확인 → 구현 → 통과 → 커밋

### 작업 5: 이름 그린 영상 (`draw_names.py`)

**만드는 것:** `python draw_names.py --out <결과 폴더> --video <영상 이름>` — 원본 영상(`runtime/pilot-videos`)에서 0.1초마다 한 장을 뽑고, 그 사진의 물건 상자에 우리 이름(들림이면 빨강, 만짐이면 주황, 그 밖은 초록), 든 손 가운데와 물건을 잇는 선, 지나온 길(최근 3초), 왼쪽 위에 지금 이어지는 키워드를 그려 `keywords/<영상>-names.mp4` 로 저장. ffmpeg가 있으면 h264로 바꿔 둠.

- [x] 실제 결과로 실행해 영상이 생기고 사진 수(165장)와 길이가 맞는지 확인
- [x] 커밋

### 작업 6: 다음 GPU 실행 준비 (`run_models.py`)

**고침:** `--low` 결과 항목에 `poly`(윤곽)도 저장. 서버를 켜지 않으므로 이 PC에서 `python -m py_compile` 로 문법만 확인하고, 실제 확인은 다음 GPU 실행 때 한다.

- [x] 고침 → 문법 확인 → 커밋

### 작업 7: 실제 결과로 돌리고 기록

- [x] 세 추적 설정 결과(`tracktrack`, `loose`, `loose-reid`) 모두에 `keywords.py` 실행 (우리 규칙은 추적 번호를 안 쓰므로 세 결과의 차이는 YOLO 확신 걸러짐뿐이어야 함)
- [x] 병·책 키워드 흐름과 이름 수를 `decisions.md` 에 기록, README 실행 순서 고침
- [x] 커밋

## 남겨 두는 것 (이 계획에서 안 함)

- 손 뻗음·옮김·기울임, 앉음·누움·서 있음, 안에 있음 키워드
- 같은 종류 둘 이상을 두 손이 각각 든 경우의 시험 (규칙은 손마다 따로라 돌아는 감)
- 나머지 영상 6개 GPU 실행 (서버 켜기 전에 묻는다)
- 실제 시스템(정오 코드)에 손가락 규칙·YOLO 물건 연결
