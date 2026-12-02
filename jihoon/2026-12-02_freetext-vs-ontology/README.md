# 줄글 자유 설명 vs 온톨로지(장면그래프): Qwen 27B·9B 2×2 (2026-12-02)

## 한 줄 결론

**트리거는 사건 단위로 상당수 뽑혔다. 큰 모델(27B)은 사건이 일어난 직후 사진에서 바로 뽑는 경우가 많았고, 작은 모델(9B)은 같은 사건을 뽑기까지 사진 1~4장(1.5~6초)을 더 봐야 하는 경우가 있었다.** 다만 설정과 사건에 따라 달랐고, 영상 1개·사건 12개라 경향 수준이다.

- **트리거를 뽑은 정도:** 12개 사건 중 줄글 27B 8개·9B 7개, 온톨로지는 설정에 따라 3~9개(원래 지시문 27B 3개, 9B 9개 / 완화 지시문 27B 7개, 9B 5개).
- **큰 모델은 바로, 작은 모델은 더 봐야 했다** (사건 시작 기준 처음 뽑은 시각, 아래 표):
  - 따름(15초): 27B 15초(+0장) · 9B 줄글 16.5초(+1장) · 9B 온톨로지 **21초(+4장)**
  - 앉음(9초): 27B 줄글 9초(+0장) · 27B 온톨로지 10.5초(+1장) · 9B 온톨로지 **12초(+2장)**
  - 사진 AI가 그 관계를 처음 답한 시각도 같은 방향이다: 따름 `pouring_into`를 27B는 15초에, 9B는 19.5초에 처음 답했다(둘 다 2회 모두).
- **일관된 법칙은 아니다:** 줄글에서는 9B가 27B와 1.5초 안으로 같았고, 완화한 지시문에서는 9B도 따름을 정시(15초)에 뽑았다. 마시기 시작은 9B 온톨로지가 24초에 뽑았는데 이는 사진 간격 한계(23초 이후 첫 사진이 24초)라 지연이 아니다. 컵을 싱크대에 넣음은 완화 지시문의 27B도 +3장 늦었다.
- **온톨로지 형식이 줄글보다 정확하거나 싸다고는 말할 수 없다.** 정확도는 비슷했고(완화 기준 4칸: 온톨로지 90~99%, 줄글 97~100%), 서버 키워드 스키마는 출력이 4~5배 길어 27B 기준 호출 비용이 2.6배였다.

## 한 것

| | 줄글 자유 설명 | 온톨로지 |
|---|---|---|
| `qwen/qwen3.5-27b` | A (기준 1.0) | C |
| `qwen/qwen3.5-9b` | D | B |

- 영상: 시연 녹화 「물 마시기 2」(팀 이름 kw-water2, 49초, SHA-256 `8a3e7514fa9cd8876d7726022b216dd346fabdb4b7ce22c2221164d9ab0c84d1`). 사진은 공개 저장소라 넣지 않았다. 다음 명령으로 같은 33장을 뽑는다(1.5초 간격, 가로 768px): `ffmpeg -i <영상> -vf "fps=2/3:round=near,scale=768:-2" -q:v 3 data/frames/f%02d.jpg`
- 호출마다 최근 6장 창(1.5×5간격=7.5초, 서버는 2초×4간격=8초). 생각 끔, OpenRouter.
- 감지 목록: 서버와 같은 YOLO26(`yolo26s-seg.onnx`)을 로컬에서 돌려 두 형식에 똑같이 줬다(`code/detect.mts`, `data/detections.json`).
- **온톨로지**: 서버 키워드 모드 지시문·스키마 그대로(noonchi `src/observe/scene.ts`의 `KEYWORD_SCENE_PROMPT`·`KEYWORD_SCENE_JSON_SCHEMA`, `feat/keyword-scene-graph` 081bdd55, PR #6·#7). **줄글**: 같은 앞 문장 + 「자유롭게 설명」.
- ② 트리거: 사진마다 답(줄글은 설명 문장, 온톨로지는 그 사진의 장면그래프)을 최근 10초 줄로 이어 붙여, 같은 27B(온도 0)와 같은 지시문(PR #7 `TriggerPicker` 한국어판)에 정답 FSM 3(`data/fsm3.json`)과 함께 넣는다. 지시문 차이는 「한 줄에 무엇이 적혀 있나」 설명 한 군데뿐이고, 트리거 기준 글(괄호)은 두 형식 모두 뺐다. World State는 쓰지 않았다.
- v2: 온톨로지 사진 AI 지시문의 「관계는 분명히 보일 때만, 확실하지 않으면 빼라」를 「보이는 건 다 적어라 / 사람이 보이면 자세 관계를 늘 적어라」로 완화하고, 트리거 에이전트가 쓴 이름이 목록과 조금 다르면(`pouring into cup` → `poured into cup`) 가장 가까운 목록 이름으로 맞췄다. 낱말장은 그대로.

## 결과

**시점마다 고른 트리거 (②′, 영상 33개 시점, 원래 지시문)**

`·`은 「아무 트리거도 안 고름」, 맨 오른쪽은 정답 사건표(앞뒤 1프레임 안에 있는 사건)다.

| 시각(초) | A 27B 줄글 | C 27B 온톨로지 | D 9B 줄글 | B 9B 온톨로지 | 정답 사건 |
|---|---|---|---|---|---|
| 0 | · | · | · | person appeared | person appeared |
| 1.5 | person appeared | drinking started | person appeared | drinking started | person appeared |
| 3 | person appeared | · | person appeared | · |  |
| 4.5 | person appeared | · | person appeared | · | put down cup |
| 6 | put down cup | sat down | person appeared | · | put down cup |
| 7.5 | put down cup | left seat | put down cup | put down cup | sat down |
| 9 | sat down | · | sat down | put down cup | sat down |
| 10.5 | sat down | sat down | sat down | put down cup | sat down, picked up cup(병) |
| 12 | sat down | · | sat down | sat down | sat down, picked up cup(병) |
| 13.5 | sat down | · | sat down | · | poured into cup |
| 15 | poured into cup | · | · | · | poured into cup |
| 16.5 | poured into cup | · | poured into cup | · | poured into cup, put down cup(병) |
| 18 | poured into cup | · | poured into cup | · | poured into cup, put down cup(병) |
| 19.5 | poured into cup | using_phone started | poured into cup | drinking started | put down cup(병) |
| 21 | picked up cup | · | put down cup | poured into cup | put down cup(병), picked up cup |
| 22.5 | drinking started | drinking started | drinking stopped | · | picked up cup, drinking started |
| 24 | · | · | · | drinking started | drinking started |
| 25.5 | · | · | · | put down cup |  |
| 27 | · | · | · | using_phone started | drinking stopped, put down cup |
| 28.5 | drinking stopped | drinking stopped | drinking stopped | · | drinking stopped, put down cup |
| 30 | drinking stopped | drinking stopped | drinking stopped | · |  |
| 31.5 | left seat | left seat | · | drinking stopped | picked up cup |
| 33 | left seat | drinking started | left seat | drinking stopped | picked up cup |
| 34.5 | left seat | using_phone started | left seat | · |  |
| 36 | left seat | left seat | left seat | left seat |  |
| 37.5 | left seat | · | stood at fridge | left seat |  |
| 39 | stood at fridge | left seat | stood at fridge | picked up cup |  |
| 40.5 | stood at fridge | stood at fridge | stood at fridge | drinking started | put cup in sink |
| 42 | left seat | put down cup | · | left seat | put cup in sink |
| 43.5 | put cup in sink | washing_dishes started | put cup in sink | drinking stopped |  |
| 45 | put cup in sink | washing_dishes started | washing_dishes started | put cup in sink |  |
| 46.5 | put cup in sink | cup became empty | · | lay down on sofa |  |
| 48 | put cup in sink | washing_dishes stopped | · | washing_dishes stopped |  |

**같은 표: 온톨로지 원래 지시문(v1) vs 완화 지시문(v2)**

| 시각(초) | C v1 | C v2 | B v1 | B v2 | 정답 사건 |
|---|---|---|---|---|---|
| 0 | · | · | person appeared | · | person appeared |
| 1.5 | drinking started | person appeared | drinking started | person appeared | person appeared |
| 3 | · | drinking started | · | · |  |
| 4.5 | · | · | · | using_phone started | put down cup |
| 6 | sat down | put down cup | · | · | put down cup |
| 7.5 | left seat | using_phone started | put down cup | · | sat down |
| 9 | · | put down cup | put down cup | · | sat down |
| 10.5 | sat down | sat down | put down cup | · | sat down, picked up cup(병) |
| 12 | · | sat down | sat down | sat down | sat down, picked up cup(병) |
| 13.5 | · | sat down | · | using_phone started | poured into cup |
| 15 | · | poured into cup | · | poured into cup | poured into cup |
| 16.5 | · | sat down | · | drinking started | poured into cup, put down cup(병) |
| 18 | · | poured into cup | · | · | poured into cup, put down cup(병) |
| 19.5 | using_phone started | poured into cup | drinking started | · | put down cup(병) |
| 21 | · | · | poured into cup | · | put down cup(병), picked up cup |
| 22.5 | drinking started | drinking started | · | · | picked up cup, drinking started |
| 24 | · | · | drinking started | cup became empty | drinking started |
| 25.5 | · | · | put down cup | · |  |
| 27 | · | · | using_phone started | drinking stopped | drinking stopped, put down cup |
| 28.5 | drinking stopped | drinking stopped | · | · | drinking stopped, put down cup |
| 30 | drinking stopped | drinking stopped | · | · |  |
| 31.5 | left seat | · | drinking stopped | drinking stopped | picked up cup |
| 33 | drinking started | left seat | drinking stopped | left seat | picked up cup |
| 34.5 | using_phone started | using_phone started | · | left seat |  |
| 36 | left seat | left seat | left seat | cup became empty |  |
| 37.5 | · | · | left seat | · |  |
| 39 | left seat | · | picked up cup | · |  |
| 40.5 | stood at fridge | stood at fridge | drinking started | · | put cup in sink |
| 42 | put down cup | put down cup | left seat | · | put cup in sink |
| 43.5 | washing_dishes started | washing_dishes started | drinking stopped | · |  |
| 45 | washing_dishes started | washing_dishes started | put cup in sink | · |  |
| 46.5 | cup became empty | put cup in sink | lay down on sofa | put cup in sink |  |
| 48 | washing_dishes stopped | · | washing_dishes stopped | cup became empty |  |

**사건마다 처음 뽑은 시각 (사건 시작 기준, 괄호는 시작 뒤 사진 몇 장째인지)**

| 사건 | A 27B 줄글 | D 9B 줄글 | C 27B 온톨로지 | B 9B 온톨로지 | C v2 | B v2 |
|---|---|---|---|---|---|---|
| 앉음 (9초) | 9초 (+0장) | 9초 (+0장) | 10.5초 (+1장) | 12초 (+2장) | 10.5초 (+1장) | 12초 (+2장) |
| 따름 (15초) | 15초 (+0장) | 16.5초 (+1장) | 못 뽑음 | 21초 (+4장) | 15초 (+0장) | 15초 (+0장) |
| 마시기 시작 (23초) | 22.5초 (정시) | 못 뽑음 | 22.5초 (정시) | 24초 (+1장) | 22.5초 (정시) | 못 뽑음 |
| 컵을 싱크대에 넣음 (42초) | 43.5초 (+1장) | 43.5초 (+1장) | 못 뽑음 | 45초 (+2장) | 46.5초 (+3장) | 46.5초 (+3장) |

**②′ 트리거: 잡은 사건과 잘못 고른 것**

| 방법 | 잡은 사건(12개 중) | 잘못 고른 것(엄격) | 잘못 고른 것(완화) |
|---|---|---|---|
| A 27B 줄글 | 8/12 | 2 | **1** |
| D 9B 줄글 | 7/12 | 5 | **3** |
| C 27B 온톨로지 | 3/12 | 12 | **10** |
| B 9B 온톨로지 | 9/12 | 7 | **6** |
| C v2 | 7/12 | 7 | **6** |
| B v2 | 5/12 | 6 | **6** |

**사진 AI가 그 관계를 처음 답한 시각 (1회차 / 2회차)**

| 관계 | C 27B v1 | B 9B v1 | C v2 | B v2 |
|---|---|---|---|---|
| 자세 sitting_on (9~11초) | 6초 / 10.5초 | 12초 / 10.5초 | 10.5초 / 10.5초 | 12초 / 7.5초 |
| 따름 pouring_into (15~17초) | 15초 / 15초 | 19.5초 / 19.5초 | 15초 / 15초 | 15초 / 16.5초 |
| 마시기 drinking_from·mouth_on (23~27초) | 22.5초 / 22.5초 | 24초 / 24초 | 22.5초 / 22.5초 | 22.5초 / 24초 |

- 온톨로지 C 1회차의 자세 `sitting_on`은 6초에 이미 답했다. 앉기 전(서 있음)이라 틀린 답이다.

### 사진 설명 (①)

**① 사진 설명**

| 방법 | 엄격: 맞은 칸 / 6칸 전체 | **완화: 답한 것 중 맞음 (4칸)** | 비움(4칸) | 응답률(4칸) | 일관성(같은 사진 2회) |
|---|---|---|---|---|---|
| A 27B 줄글 | 175/178 (98.3%) | 122/122 (100.0%) | 0 | 100% | 96% |
| D 9B 줄글 | 171/178 (96.1%) | 119/122 (97.5%) | 0 | 100% | 94% |
| C 27B 온톨로지 | 157/178 (88.2%) | 106/110 (96.4%) | 12 | 90% | 88% |
| B 9B 온톨로지 | 142/178 (79.8%) | 100/107 (93.5%) | 15 | 88% | 76% |
| C v2 | 169/178 (94.9%) | 117/118 (99.2%) | 4 | 97% | 93% |
| B v2 | 133/163 (81.6%) | 92/102 (90.2%) | 8 | 93% | 81% |

**① 엄격 점수의 분해 (6칸, 프레임마다 정확히 맞아야 함)**

| 방법 | 맞음 | 오답 | 비움 | 채점 칸 |
|---|---|---|---|---|
| A 27B 줄글 | 175 | 3 | 0 | 178 |
| D 9B 줄글 | 171 | 7 | 0 | 178 |
| C 27B 온톨로지 | 157 | 9 | 12 | 178 |
| B 9B 온톨로지 | 142 | 14 | 22 | 178 |
| C v2 | 169 | 4 | 5 | 178 |
| B v2 | 133 | 16 | 14 | 163 |

**① 효율 (호출당 평균, A = 1.0, 시간은 API 측정)**

| 방법 | 입력 토큰 | 출력 토큰 | 시간(초) | 출력 비율 | 시간 비율 | 비용 비율 |
|---|---|---|---|---|---|---|
| A 27B 줄글 | 2152 | 123 | 3.2 | 1.00 | 1.00 | 1.00 |
| D 9B 줄글 | 2152 | 128 | 3.1 | 1.04 | 0.95 | 0.28 |
| C 27B 온톨로지 | 3397 | 589 | 3.5 | 4.78 | 1.08 | 2.56 |
| B 9B 온톨로지 | 3397 | 519 | 3.6 | 4.21 | 1.12 | 0.51 |
| C v2 | 3401 | 530 | 3.3 | 4.30 | 1.01 | 2.33 |
| B v2 | 3407 | 2343 | 3.2 | 19.02 | 1.00 | 0.73 |

- 9B 완화 지시문(B v2)은 호출 66번 중 10번이 1,500토큰을 넘었고 최대 40,960토큰이었다. 한 물건 항목(상자 좌표 `0.0, 0.0, 0.25, 0.43`)이 468번 넘게 반복되다 한도에서 잘렸다(JSON이 닫히지 않음, 영상 후반 36~46초). 이 호출들의 시간은 의미가 없다.
- 시간은 OpenRouter API 측정이다. EC2(L40S)에서 잰 값이 아니다.

## 채점 규칙: 엄격과 완화 (결과를 본 뒤 완화 규칙을 더했다)

처음 채점(엄격)은 돌리기 전에 정했다. 아래 완화 규칙은 **결과를 본 뒤에 정했다**(돌리기 전 규칙이 아니다). 그래서 두 점수를 같이 적었다.

| | 엄격(처음) | 완화(결과를 본 뒤) |
|---|---|---|
| ① 채점 칸 | 6칸(사람 보임, 자세, 컵 자리, 병 들기, 따르기, 마시기) | **4칸**(자세, 병 들기, 따르기, 마시기). 사람 보임·컵 자리(식탁 위/싱크대 안)는 실제 흐름에서 World State(사람 감지, 트윈 좌표)가 정하는 값이라 뺐다 |
| ① 비움(답을 안 적음) | 오답 | 오답이 아니라 따로 센다. 점수 = 답한 것 중 맞은 비율, 응답률 병기 |
| ① 정답이 바뀌는 경계 | 프레임마다 정확히 | 앞뒤 1프레임(±1.5초)의 정답값과 같으면 맞음(모든 칸·방법에 같게) |
| ②′ 잘못 고른 트리거 | 정답 사건 창(시작 2초 전 ~ 끝 8초 뒤) 밖의 것 | 창에서 앞뒤 1프레임 더 벗어난 것만, 연달아 같은 트리거는 한 번으로 |
| ②′ 잡은 사건 | 석준 규칙(`plan-lang-compare.md`): 창 안에 같은 이름을 골랐으면 잡음 | 같음(이미 후하다) |

- 정답 사건 목록은 팀이 확정한 `noonchi docs/experiments/keyword-video-2026-12-01/answer-timeline.md`의 「물 마시기 2」다. `left seat`는 이 단순판에서 온톨로지 쪽에 자리 비움 줄이 없어 본 집계에서 뺐다.
- 줄글 답은 고정 채점 모델(`qwen/qwen3.7-flash`, 온도 0)이 같은 칸으로 옮겨 채점했다(5장은 직접 보고 맞음을 확인). 온톨로지 답은 코드가 옮겼다.
- 표는 `python3 code/report.py`가 만든다(`runs/report.md`).

## 한계

| 한계 | 내용 |
|---|---|
| 표본 | 영상 1개, 사건 12개, 설정마다 1회(트리거). 같은 설정이라도 흔들릴 수 있다(예: 9B 온톨로지가 원래 지시문에서 9개, 완화 지시문에서 5개) |
| **정답표 미검토** | 사건 목록은 팀 확정본이지만 **프레임별 33개 칸(`data/answer_key.json`)은 Claude가 그 표를 사진 시각에 옮겨 만들었고 사람이 검토하지 않았다.** 바뀌는 장면을 `skip`으로 정한 것도 옮긴 쪽의 판단이다 |
| 완화 규칙은 사후 | 위 채점 규칙 절 참고. 엄격 점수를 같이 적었다 |
| 입력이 단순판 | World State 없이 사진별 답으로 판단 글을 만들었다. 방 이름, 같은 물건 잇기, 2장 이어야 확정, 사람 보임·자리 비움 판정이 없다. 온톨로지 쪽에는 사진 AI의 놓인 곳(`on_table` 등)을 줄로 더 넣었고, 실제 판단 글에는 없는 값이다. 사진 AI가 한 장에서 잘못 본 것(없는 휴대폰, 컵 6개)이 걸러지지 않고 트리거로 이어졌다 |
| 지시문 차이 | 줄글 쪽 트리거 기준 글(괄호)을 뺐다 |
| 간격 | 1.5초·6장 창(서버는 2초·5장) |
| 시간 | API 측정, EC2와 다르다. 9B 폭주 호출은 시간이 의미 없다 |
| 모델 | 9B는 완화 지시문에서 폭주했다. 서버 VLM은 Qwen3-VL-4B라 여기 모델과 다르다 |
| 가능한 원인(미확인) | 온톨로지 오답 대부분이 「답을 비운 것」이다. 서버 지시문의 「확실하지 않으면 빼라」(완화하면 27B 자세 비움 12→5)와 자세 낱말에 「그냥 서 있음」이 없는 것이 원인으로 보이나 이 실험에서 따로 확인하지는 않았다 |

## 재현

1. noonchi를 `feat/keyword-scene-graph` 081bdd55 상태로 받아 `NOONCHI_DIR`로 지정한다(YOLO 모델과 서버 지시문을 읽는다).
2. 사진 33장을 위 `ffmpeg` 명령으로 `data/frames/`에 만든다.
3. `OPENROUTER_API_KEY`를 환경 변수나 `.env`로 주고 `node --env-file=<.env> --import tsx code/<파일>.mts` 로 돌린다: `detect`(감지) → `describe --arms A,B,C,D --rep 1|2 [--tag v2]` → `grade [--tag v2]` → `trigger2 [--tag v2] [--arms ..]` → `python3 code/report.py`.

## 파일

- `code/`: `common.mts`(OpenRouter 호출), `detect.mts`, `describe.mts`(①), `grade.mts`, `trigger.mts`(World State 꼴 입력의 첫 시도, 결과는 `runs/trigger-*`), `trigger2.mts`(②′), `summarize.mts`, `report.py`
- `data/`: `answer_key.json`, `fsm3.json`(정답 FSM 3), `detections.json`
- `runs/`: `describe-*`(사진 설명 원본), `graded*.json`, `trigger*-*.jsonl`(에이전트 입력·출력), `summary*`, `report.md`

## 비용

약 $0.85(① 4방법×33장×2회 $0.29, 채점 $0.02, 첫 트리거 시도 $0.14, ②′ $0.11, v2 $0.26, 시험 호출 약 $0.04).
