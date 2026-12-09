# EAI 구조로 태스크 계획 일반화하기

## 왜

11월 25일 교수님 면담에서 "맥주 가져와"가 단계로 나뉘는 과정이 시나리오에 짜맞춘 것처럼 보인다는 지적을 받았다. 지금 눈치서버에는 "맥주 가져다주기", "컵에 콜라 따라 주기"처럼 시나리오마다 작업이 따로 있다(약 12개). 작업마다 검사 규칙도 따로 있고, 맥주 전용 코드도 있다.

이 실험의 범위는 다음 한 문장이다. **시나리오 하드코딩을 없애기 위해, EAI의 계획 구조화 및 사전 검증 인터페이스를 설계 청사진으로 빌렸다.**

[EAI(Embodied Agent Interface, Stanford, NeurIPS 2024)](https://arxiv.org/abs/2410.07166)는 LLM이 집안일 계획을 얼마나 잘 세우는지, 가상 집 시뮬레이터에서 4단계로 나눠 채점하는 벤치마크다. 우리는 EAI의 성능 결과를 빌린 게 아니라, 계획을 나누는 방법과 주고받는 형식을 빌렸다. 11/25 팀 회의에서 맡은 일은 "물건 좌표를 안다고 가정하고, EAI 방식으로 단계를 얼마나 정확하게 뽑는지 시험"이다.

## 버전

- **v2 (11/26):** 동작 규칙과 물건 속성을 **EAI가 VirtualHome용으로 쓴 PDDL·속성 파일**로 바꿨다. 손으로 만든 표는 물건 이름 대응표 하나만 남았다.
- **v1 (11/25):** 동작 규칙 12개(`actions.ts`)와 물건 속성(`kinds.ts`)을 이 실험에서 직접 만들었다. 코드와 결과는 [`v1-hand-tables/`](v1-hand-tables/)에 그대로 있다.

v1의 약점은 "규칙을 우리가 정했으니 결국 짜맞춘 것 아니냐"는 질문에 답하기 어렵다는 것이었다. v2에서는 규칙이 기존 연구에서 온다.

## 규칙이 어디서 오나 (v2)

| 무엇 | 출처 | 파일 |
|---|---|---|
| 동작 33개의 전제·결과 (PDDL) | EAI가 VirtualHome용으로 쓴 PDDL, EAI 저장소에서 고치지 않고 가져옴 | [`data/vh/virtualhome.pddl`](data/vh/virtualhome.pddl) |
| 물건 314종의 속성 23가지 | VirtualHome 속성 표, EAI 저장소에서 고치지 않고 가져옴 | [`data/vh/properties_data.json`](data/vh/properties_data.json) |
| 출처·커밋·라이선스(MIT) | | [`data/vh/SOURCE.md`](data/vh/SOURCE.md) |
| **우리가 더한 동작 4개 + 파생 술어 2개** (PDDL) | 이 실험 | [`data/noonchi.pddl`](data/noonchi.pddl) |
| **트윈 종류 → VirtualHome 이름** | 이 실험(유일한 손 표) | [`code/vh-names.ts`](code/vh-names.ts) |

**우리가 더한 동작과 그 까닭**
- `hand_over(obj, p)`: VirtualHome에는 다른 사람에게 건네는 동작이 없다.
- `remote_switch_on/off(obj)`: 눈치는 가전 연결로 켜고 끈다. VirtualHome의 `switch_on`(그 앞에 가서 켜기)도 그대로 쓸 수 있다.
- `check(obj)`: 카메라로 확인하는 단계다. VirtualHome은 모든 상태를 아는 시뮬레이터라 '모름'이 없다.
- `delivered`, `hands_free`: 목표를 짧게 쓰려고 만든 파생 술어(PDDL `:derived`)다.

**대응표에서 이름이 똑같지 않은 것**
- 그대로 대응하는 것: armchair → sofa, dining_table·tv_stand → table, sink_counter → sink, induction_counter → stove, dryer → washing_machine, laundry → clothes_shirt, kimchi_fridge → fridge
- VirtualHome에 없는 것: stand_ac, wall_ac, air_purifier → `HAS_SWITCH, HAS_PLUG`. water_bottle → VirtualHome `water`에 `GRABBABLE`을 더했다. VirtualHome의 water는 액체라 집을 수 없다.
- 속성은 이 경우에도 VirtualHome 속성 이름에서만 골랐다.

**코드에는 동작별 규칙이 없다.** `code/pddl.ts`가 .pddl 파일을 읽어 전제·결과를 계산한다. 자동 고치기도 "빠진 사실을 결과로 만드는 동작"을 도메인에서 찾는다. 냉장고가 닫혀 있으면 `open`, 멀면 `walk_towards`를 넣는다는 식의 규칙을 코드에 적지 않았다.

## v3 (11/26): 자리 모르는 물건

구조는 두 갈래뿐이다 (`code/pipeline.ts`).

- **자리를 안다**(트윈·World State로 봄) 또는 **말에 자리가 있다**("냉장고에서 맥주" → 목표의 `from`): 그대로 EAI 방식으로 계획·검사한다.
- **자리를 모른다**: LLM에 두 번 묻는다(`code/locate.ts`, EPoG III-B 방식). ① 어느 방 → ② 그 방의 어느 가구. 보기는 트윈에서 주고, 보기에 없는 답은 버린다.
  - 짐작은 '모름' 사실로 넣는다. 그래서 계획은 확인(`check`) 없이 집을 수 없다.
  - 확인했는데 없으면 그 가구를 빼고 다시 묻는다. 그리고 지금 선 자리에서 다시 계획한다.

같이 고친 것 (`code/simulate.ts`):
- **검사 구멍:** 자리 모르는 물건 쪽으로 `walk_towards`하면 그 결과도 '모름'으로 둔다. 전에는 확인 없이 통과했다.
- **확인 범위:** `check(x)`는 x 안·위만 확인하고, 다른 자리의 사실은 건드리지 않는다.

이번에는 LLM을 돌리지 않았다.
- 묻기는 정해 둔 답(`scriptedAsk`)으로 시험했다. 실제 LLM용 `llmAsk`와 질문 글(`questionMessages`)은 만들어 두었지만 아직 실행하지 않았다.
- 계획기 자리에는 규칙만으로 빈 계획을 채우는 `rulePlanner`를 썼다. 그래서 쓸데없는 단계가 섞인다. 실제로는 실험 B처럼 LLM이 계획하고 같은 검사를 거친다.
- 시험 7개는 `code/tests/locate.test.ts`에 있다. 맥주를 '본 적 없음'으로 두고, 실제 자리는 냉장고 또는 김치냉장고로 했다.

## EAI ↔ 이 실험 ↔ 지금 눈치서버

| EAI 모듈 | 이 실험(v2) | 지금 눈치서버(main) |
|---|---|---|
| 상태 표현: 물건·상태·관계 | 트윈 좌표 → VirtualHome 술어. 예: 컵 좌표가 식탁 바닥 안이면 `obj_ontop cup_1 dining_table` (`home.ts`) | World State를 평평한 JSON으로 LLM에 준다 (`src/agent/planInput.ts`) |
| ① 목표 해석 | 말 → 목표 틀 5개 → VirtualHome 술어로 쓴 끝 조건 (`goals.ts`) | 말 → 작업 목록 약 12개 중 하나 (`src/agent/tools.ts`) |
| ② 분해 + ③ 행동 순서 | LLM이 VirtualHome 동작으로 단계를 한 번에 낸다 | 같다 (`src/agent/planner.ts`) |
| ④ 상태 변화 (PDDL) | **VirtualHome PDDL 원본** + 우리 동작 4개 | 작업마다 다른 규칙 검사 (`src/agent/planTools.ts`) |
| 실행 검사 + 오류 분류 | PDDL로 미리 돌린다. EAI 오류 분류를 쓰고, 빠진 단계는 도메인에서 찾아 넣는다 (`simulate.ts`) | 틀린 단계에 까닭을 붙여 최대 3번 다시 받는다 (EAI 부록 H와 같은 방식) |
| (EAI에 없음) 모르는 상태 | 카메라가 못 본 사실은 '모름'으로 두고 `check`를 넣는다 | 없음 |
| (EAI에 없음) 실행 확인 | 끝 조건을 PDDL 결과에서 자동으로 만든다 (`until.ts`) | LLM이 단계마다 끝 조건을 직접 쓴다 |

## 한 일

- **집 2곳:** 목련 180B(가구 52개)와 원룸(19개)이다. twin-studio 배치에서 좌표, 방향, 바닥 크기를 가져왔다 (`prepare-homes.ts`).
- **장면:** 작은 물건의 트윈 좌표, 사용자와 폰 든 사람의 위치, 켜진 가전, 가전 연결 목록을 정했다 (`data/tasks.json` scenes). 실제 서버에서는 World State가 주는 값이다.
- **좌표 → VirtualHome 사실** (`home.ts`)
  - 속성: `properties_data.json`에서 가져온다.
  - `closed`, `off`, `plugged_in`: 속성의 기본값이다. VirtualHome 과제 파일과 같은 방식이다.
  - `obj_ontop`: 물건 좌표가 들어가는 면이다.
  - `obj_next_to`: VirtualHome 과제 파일처럼 양쪽으로 둔다.
  - `user_reach`: 같은 방에서 1.5m 안이다.
- **요청 22개:** v1과 같다. 맥주 2개(시나리오 안), 시나리오에 없던 요청 19개, 안내 1개다.
- **실험 A (LLM 없음):** 지금 눈치서버의 실제 맥주 계획을 VirtualHome 동작으로 옮겼다. 가기 → `walk_towards`, 꺼내기 → `grab`, 놓기 → `put_on`.
- **실험 B (LLM):** 모델 2개 × 프롬프트 2개로 돌렸다.
  - 프롬프트 "PDDL 규칙 줌"은 동작 37개의 PDDL 글을 그대로 준다.
  - 프롬프트 "동작 이름만"은 동작 이름과 인자만 준다.
  - 채점은 세 가지다: 첫 계획 그대로(raw), 규칙으로 자동 고침(repair), 이유를 돌려주고 다시 받음(feedback, 최대 3차례).
  - ①은 따로 채점했다.

## 결과

### 실험 A: 지금 눈치 맥주 계획

```
눈치 계획: walk_towards(fridge) → grab(beer_1) → walk_towards(coffee_table) → put_on(beer_1, coffee_table)
검사:      2번 [missing_step] grab의 전제 not closed fridge가 거짓
고침:      2번에 open(fridge)  ← 도메인에서 closed를 지우는 동작
           4번에 close(fridge) ← 집 규칙 "처음 닫혀 있던 문은 닫아 둔다"
```

**걸린 규칙.** VirtualHome `grab`의 전제 `(not (exists (?obj2) (and (obj_inside ?obj ?obj2) (closed ?obj2))))` 때문에 멈췄다. 닫힌 그릇 안의 물건은 집을 수 없다는 뜻이다. 우리가 쓴 규칙이 아니다.

**끝 조건.** 6단계 모두 PDDL 결과에서 나왔다. 놓기의 끝 조건은 눈치서버가 손으로 써 둔 것(탁자 위 + 손에 없음)과 같은 모양이다.

**시험.** `code/tests/sim.test.ts` 11개가 모두 통과한다.
- 우유 넣기, 아이스크림(모름 → `check` 넣음), 원룸(탁자가 없어 `hand_over`로만 목표가 됨), 물 따르기(VirtualHome `pour`의 결과)를 포함한다.

**빈 계획에서 시작.** 자동 고치기만 반복해도 21개 요청이 모두 목표까지 간다. 다만 쓸데없는 단계가 섞인다. 이것으로 요청과 규칙이 서로 맞는지 확인했다.

### 실험 B: 요청 22개

① 목표 해석: 두 모델 모두 22/22.

②③ 계획(21개). 목표 달성률을 raw → repair → feedback 순서로 적었다.

| 모델 | 프롬프트 | v1 (손 표) | **v2 (VirtualHome)** |
|---|---|---|---|
| Claude Sonnet 5.5 | 동작 이름만 | 90 → 95 → 100% | 81 → **100** → 100% |
| Claude Sonnet 5.5 | 규칙 줌 | 100 → 100 → 100% | **100 → 100 → 100%** |
| Gemini 3.5 Flash-Lite | 동작 이름만 | 38 → 67 → 86% | 43 → **100** → 95% |
| Gemini 3.5 Flash-Lite | 규칙 줌 | 90 → 90 → 100% | **52** → 100 → 95% |

첫 계획의 오류 종류(v2, EAI 분류):

| 모델 | 프롬프트 | 빠진 단계 | 순서 | 모름 | 목표 미달 | 쓸데없는 단계 |
|---|---|---|---|---|---|---|
| Sonnet 5.5 | 동작 이름만 | 2 | 2 | 1 | 0 | 14 |
| Sonnet 5.5 | 규칙 줌 | 0 | 0 | 2 | 0 | 18 |
| Flash-Lite | 동작 이름만 | 12 | 0 | 1 | 0 | 3 |
| Flash-Lite | 규칙 줌 | 7 | 1 | 2 | 3 | 3 |

없는 물건, 할 수 없는 동작, 인자 수 오류는 모두 0이다. 전체는 [runs/summary.md](runs/summary.md), 계획과 차례별 검사 결과는 `runs/eval.json`에 있다.

## 알게 된 것

1. **규칙을 기존 연구 것으로 바꿔도 검사와 고치기는 그대로 된다.** 오히려 자동 고치기가 좋아졌다. v1에서는 문 열기, 가기, 보기만 표로 넣을 수 있었다. 이제는 도메인 전체에서 만드는 동작을 찾는다. 그래서 4개 조합 모두 repair 뒤 21/21이다.
2. **작은 모델은 PDDL 원문을 그대로 주면 오히려 헷갈린다.** Flash-Lite의 첫 계획은 v1 표에서 90%였는데 PDDL 원문에서는 52%로 떨어졌다.
   - 동작이 12개에서 37개로 늘었고, 손이 둘이고, 켜는 방법도 두 가지다.
   - 많은 실수는 VirtualHome `switch_on/off`를 그 앞에 가지 않고 쓴 것이다(규칙 줌 3건, 이름만 3건). 가전 연결용 `remote_switch_off`를 두고도 그렇게 했다.
   - 목표와 상관없는 우유·컵을 먼저 치우는 계획도 3건 있었다(규칙 줌).
   - EAI의 행동 순서 프롬프트는 PDDL 원문이 아니라 전제를 말로 풀어 준다. 같은 방식으로 PDDL에서 설명 글을 자동으로 만들면 나아질 것으로 보지만, 아직 시험하지 않았다.
3. **큰 모델은 규칙만 주면 첫 계획부터 모두 맞았다(21/21).** 다만 "쓸데없는 단계" 18개는 모두 `walk_into(방)`이다. VirtualHome 정답 계획도 방에 먼저 들어가는 경우가 많다. 그래서 이것을 오류로 세는 것은 우리 채점 방식 탓이다.
4. **'모름'은 EAI가 잡지 못하는 오류다.** 냉동실 안 아이스크림과 냉장고 안 주스는 실제로는 그 자리에 있어서, EAI 기준(실제 사실로 실행)으로는 성공이다. 우리 검사는 확인 없이 집는 계획을 잡아 `check`를 넣는다.

## v4 (11/26): 가장 싼 모델 + 남이 만든 문제(EAI)

방향: 작은(싼) 모델이 짜고 검사기가 거른다. 모델은 `qwen/qwen3.7-flash`($0.03/$0.13 per 1M), 추론은 끔. 추론을 켜면 출력 한도를 생각에 다 써 답이 비고 느리다(호출당 36초 → 끄면 3초).

**EAI 문제를 그대로 불러온다** (`code/eai-tasks.ts`). EAI 저장소의 과제별 PDDL 문제 파일 338개(처음 상태 + 목표)와 정답 계획 296개다. 같은 `virtualhome.pddl` 기준이라 고치지 않고 읽는다. 목표는 EAI의 `:goal` 그대로다. 집 규칙과 delivered는 붙이지 않는다.

**검사기 확인:** EAI 정답 계획 296개를 우리 검사기에 넣으면 **296개 모두 실행 가능하고 목표를 이룬다.** 불러오기가 맞고, 정답을 틀렸다고 하는 일은 없다. (반대 방향은 v5에서 봤다.)

**실험 C: EAI 과제 50개(무작위, 시드 7)** · 호출 245번, $0.011 · [runs/eai-qwen-summary.md](runs/eai-qwen-summary.md)

| 프롬프트 | 첫 계획 | 자동 고침 | 이유 주고 다시(≤3) |
|---|---|---|---|
| PDDL 규칙 줌 | 20% (10/50) | **84% (42/50)** | 62% (31/50) |
| 동작 이름만 | 8% (4/50) | 66% (33/50) | 48% (24/50) |

**실험 B 다시: 우리 과제 21개** · 호출 139번, $0.016 · [runs/eval-qwen-summary.md](runs/eval-qwen-summary.md)

| 프롬프트 | 첫 계획 | 자동 고침 | 이유 주고 다시(≤3) |
|---|---|---|---|
| PDDL 규칙 줌 | 14% (3/21) | 76% (16/21) | 57% (12/21) |
| 동작 이름만 | 5% (1/21) | 81% (17/21) | 24% (5/21) |

알게 된 것:
1. **싼 모델의 첫 계획은 거의 틀린다.** 틀린 것의 대부분(EAI 50개 중 36개)은 한 가지, 그 물건 쪽으로 가는 단계(`walk_towards`)를 빼먹은 것이다.
2. **검사기의 자동 고침이 그 실수를 대부분 메운다.** EAI 과제에서 20% → 84%.
3. **틀린 이유를 돌려줘 다시 짜게 하는 것은 자동 고침보다 못하다**(62%). 싼 모델은 고치면서 다른 곳을 틀린다.
4. **규칙(PDDL)을 주는 편이 이름만 주는 것보다 낫다.** 남이 만든 문제에서도 같다(20 vs 8%, 84 vs 66%).
5. 우리 과제의 ① 목표 해석 64%는 낮게 나온 것이다. 틀렸다고 센 8개 중 7개는 말에 나온 꺼낼 자리(`from`)를 맞게 더 적은 것이다. 정답표에 from이 없어서 다르다고 셌다(채점 쪽 문제).
6. 자동 고침 뒤에도 못 푼 것: VirtualHome의 `find`/`grab`/`plug_in` 같은 동작을 인자 수나 속성을 틀리게 쓴 경우다(EAI 8개).

## v5 (11/27): 우리 동작 빼고 다시 + EAI 파이썬 채점기와 비교

**우리 동작 4개를 빼고 EAI 50개를 다시 돌렸다.** v4에서 자동 고침 뒤에도 남은 실패 대부분이 우리가 더한 `remote_switch_on`(EAI 가전에는 `connected`가 없음) 때문이었다. EAI 과제에는 EAI 도메인(`virtualhome.pddl`)만 보여 주고 그것으로 검사한다(`code/eai-tasks.ts` VH_DOMAIN, `EAI_OURS=1`이면 v4 조건). 호출 250번, $0.0099 · [runs/eai-qwen-vh-summary.md](runs/eai-qwen-vh-summary.md)

| 동작 | 첫 계획 | 자동 고침 | 이유 주고 다시(≤3) |
|---|---|---|---|
| VirtualHome + 우리 4개 (v4) | 20% | 84% | 62% |
| **VirtualHome만 (v5)** | 14% | **90% (45/50)** | 70% (35/50) |

첫 계획이 20 → 14%로 내린 것은 temperature 0이어도 한 번씩만 돌린 차이 안이다(3개).

**EAI의 파이썬 채점기에 같은 계획을 넣었다** (`code/eai-export.ts` → `code/eai_grade.py`, 결과 [runs/eai-qwen-vh-eaigrade.json](runs/eai-qwen-vh-eaigrade.json)). EAI 행동 순서 채점(`evaluate_results.py`)과 같은 절차다: 우리 PDDL 동작을 VirtualHome 대본 동작으로 바꾸고(walk_towards·walk_into → WALK, put_on → PUTBACK …), EAI 시뮬레이터(evolving_graph)로 돌려 EAI 오류 분류를 받는다.

두 가지를 먼저 밝힌다.
- `plug_in`/`plug_out`은 VirtualHome 대본 동작에 없다. 그 동작이 든 과제 8개는 EAI 채점기로 잴 수 없어 뺐다(42개 남음).
- **목표가 서로 다르다.** EAI 행동 순서 시험의 목표에는 "고양이 만지기" 같은 행동 목표가 더 있다. 우리가 읽은 PDDL 문제 파일 `:goal`에는 없다. 그래서 EAI 정답 PDDL 계획도 EAI 목표로는 19/50만 통과한다. 목표 통과는 비교하지 않고 **실행 가능한가**만 비교한다.

| 계획(42개) | 우리 검사기: 실행 가능 | EAI 시뮬레이터: 실행 가능 |
|---|---|---|
| EAI 정답 PDDL 계획 | 42 | 42 |
| 첫 계획 | 8 | 22 |
| **자동 고침 뒤** | **39** | **38** |
| 이유 주고 다시 | 33 | 37 |

168개 계획 중 판정이 같은 것 149개(89%). 다른 19개 중 18개는 **우리가 더 엄격**하다. "방에 들어가기 → 물건 찾기(find)"를 EAI 시뮬레이터는 통과시키지만, EAI의 PDDL은 find 전에 그 물건 옆(next_to)이어야 한다. 우리가 더 느슨한 것은 1개(리모컨을 든 채 TV 켜기: EAI는 TV 쪽으로 가는 단계가 빠졌다고 봄).

알게 된 것:
1. **자동 고침 뒤 계획은 EAI 자기 시뮬레이터에서도 42개 중 38개(90%)가 실행된다.** "우리 검사기만 통과하는 계획"이 아니다.
2. **첫 계획 14~20%는 실제보다 낮게 잰 것이다.** EAI 시뮬레이터로는 22/42(52%)가 실행된다. 빠진 `walk_towards` 대부분은 PDDL이 시뮬레이터보다 엄격해서 생긴 오류다. 그래서 "자동 고침이 20%를 84~90%로 올린다"에는 PDDL의 엄격함을 우리 검사기가 스스로 메운 몫이 섞여 있다.
3. 우리 검사기가 틀린 계획을 통과시킨 것은 168개 중 1개다.

## VirtualHome 규칙을 그대로 쓰면서 생긴 점

원본을 고치지 않았기 때문에 아래가 그대로 남아 있다.

- `close`가 `open`을 지우지 않는다. 닫은 뒤에도 `open`과 `closed`가 둘 다 참이다.
- `grab`이 `obj_inside`/`obj_ontop`을 지우지 않는다. 꺼낸 맥주도 "냉장고 안"이 참으로 남는다. 목표는 새로 생긴 관계로 채점하므로 결과는 바뀌지 않는다.
- `drop`의 전제가 `(obj_inside ?obj ?room)`이다. 방은 `inside_room`으로 적으므로 이 전제는 사실상 맞을 수 없다. Flash-Lite가 물병을 `drop`하다가 끝까지 못 고친 2건이 이 때문이다.
- 한 손에 물건을 든 채 `grab`하면 조건부 결과 두 개가 함께 적용된다. 그래서 새 물건이 두 손 모두에 들린다.

## 한계

- 계획 21개 × 한 번씩만 돌렸다(temperature 0). 수가 적어 비율은 참고용이다.
- 실험 B의 시험 문제(요청 22개, 정답 목표)는 우리가 만든 것이다. 실험 C(v4)는 EAI 과제 50개로 같은 검사를 했다.
- 목표 틀 5개는 아직 우리가 만든 것이다. EAI처럼 술어 조합을 바로 받는 것은 다음 단계다.
- 장면 좌표는 손으로 정했다. 위치 오차나 잘못 본 물건은 들어 있지 않다.
- 1.5m, 0.5m 같은 기준 값은 이 실험에서 정했다. 이동 거리는 직선 거리다.
- 가구끼리의 `obj_next_to`는 만들지 않았다. 물건과 그 물건이 놓인 가구 사이에만 있다.
- "동작 이름만" 프롬프트는 지금 눈치서버 입력을 흉내 낸 것이지 같은 것은 아니다.
- 집 규칙 두 개(처음 닫혀 있던 가구 문은 닫아 둔다, 손은 비운다)는 우리가 정한 것이다.

## 다음

1. 목표를 LLM이 조건으로 바로 쓰게 하고(목표 틀 5개 없앰), 그 목표로 처음부터 끝까지 잰다.
2. EAI 행동 순서 목표(행동 목표 포함)로도 채점한다.
3. 실험 단계를 눈치서버 단계 형식(go·pick·place·do)으로 바꿔 잇는다.

## 실행

Node 22, 의존성 없음.

```
node --experimental-strip-types --test code/tests/*.test.ts                 # 시험 18개
node --experimental-strip-types code/run-beer.ts                            # 실험 A → runs/beer.json
node --experimental-strip-types --env-file=<OPENROUTER_API_KEY가 든 파일> code/run-eval.ts [모델…]   # 실험 B → runs/eval.json, runs/summary.md
node --experimental-strip-types code/summarize.ts                           # eval.json에서 summary.md만 다시
RUN=eval-qwen node --experimental-strip-types --env-file=<키 파일> code/run-eval.ts            # 실험 B, 기본 모델 qwen3.7-flash, 추론 끔(REASONING=low로 켬)
RUN=eai-qwen-vh N=50 node --experimental-strip-types --env-file=<키 파일> code/run-eai.ts [모델]  # 실험 C: EAI 과제 → runs/eai-qwen-vh*. EAI 저장소 위치는 EAI_DIR, EAI_OURS=1이면 우리 동작 포함(v4)
node --experimental-strip-types code/eai-export.ts eai-qwen-vh <plans.json>                    # v5: 계획 내보내기
<venv>/bin/python -I code/eai_grade.py <plans.json> <out.json> <EAI 저장소>/src                 # v5: EAI 파이썬 채점기(pip install networkx numpy)
node --experimental-strip-types code/prepare-homes.ts <twin-studio 폴더>    # 집 데이터 다시 뽑기
```

## 파일

| 파일 | 내용 |
|---|---|
| `data/vh/` | VirtualHome PDDL·속성 원본, 출처, 라이선스 |
| `data/noonchi.pddl` | 우리가 더한 동작 4개, 파생 술어 2개 |
| `code/locate.ts`, `code/pipeline.ts` | v3: 자리 모르는 물건의 두 번 묻기, 확인 → 다음 후보 흐름 |
| `code/pddl.ts` | PDDL 읽기, 참·거짓·모름 계산, 결과 적용 |
| `code/vh-names.ts` | 트윈 종류 → VirtualHome 이름(유일한 손 표) |
| `code/home.ts` | 트윈 좌표 → VirtualHome 사실, 계획 모델에 줄 집 설명 |
| `code/goals.ts` | 목표 틀 5개 → 끝 조건, 집 규칙 |
| `code/simulate.ts` | 미리 돌려 보기, EAI 오류 분류, 도메인에서 찾아 고치기 |
| `code/until.ts` | PDDL 결과 → 눈치서버 모양 끝 조건 |
| `code/prompts.ts`, `code/llm.ts` | 프롬프트(집·일과 무관하게 하나), OpenRouter 호출 |
| `code/run-beer.ts`, `code/run-eval.ts`, `code/summarize.ts` | 실험 A, 실험 B, 요약 |
| `code/eai-tasks.ts`, `code/run-eai.ts` | v4: EAI 문제 파일 불러오기, 실험 C |
| `code/eai-export.ts`, `code/eai_grade.py` | v5: 같은 계획을 EAI 파이썬 채점기로 채점 |
| `data/homes/*.json`, `data/tasks.json` | 집 2곳, 장면 2개, 요청 22개와 정답 목표 |
| `runs/` | v2 결과(eval.json, summary.md), v4 결과(eval-qwen*, eai-qwen*), v5 결과(eai-qwen-vh*) |
| `v1-hand-tables/` | v1(손으로 만든 규칙) 코드와 결과 |
