# 사용자 FSM 채점 기준 (2026-12-03, 채점 전에 정함)

기록(`dayN.json`)을 정답과 맞춰 잰다. AI는 부르지 않는다. 정답은 noonchi `docs/experiments/keyword-video-2026-12-01/answer-days.md`(사용자 확인 12-01)를 따른다.

## 1. 날마다의 정답

**5일 묶음 (2번·3번 묶음)**

| 날 | 영상 | 낮 정답 | 그날 밤 정답 FSM |
|---|---|---|---|
| 1 | 물 마시기 | 아무것도 안 함 | FSM 1 |
| 2 | 나갔다 들어오기 | 아무것도 안 함 | FSM 2 |
| 3 | TV | 아무것도 안 함 | FSM 3 |
| 4 | 물 마시기 2 | 아무것도 안 함 | FSM 3 그대로 |
| 5 | 싱크대 | 아무것도 안 함 | FSM 3 그대로 |

**물 영상 이틀 (1번 묶음)**: 같은 물 마시기 영상을 두 번 넣었다.

| 날 | 낮 정답 | 그날 밤 정답 FSM |
|---|---|---|
| 1 | 아무것도 안 함 | FSM 1 |
| 2 | 아무것도 안 함 (사람이 컵을 들고 가 직접 싱크대에 넣는다) | FSM 1 그대로 |

## 2. 정답 FSM의 화살표

처음 상태 «대기»에서 나가는 줄은 뺀다. 규칙상 «대기»는 FSM에 넣지 않고, 상태 맞춤으로 들어가기 때문이다.

**FSM 1 (화살표 5개)**

| 상태 | 트리거 | 갈 상태 | 행동 |
|---|---|---|---|
| drinking ongoing | left seat | drinking ongoing | Start_Timer |
| drinking ongoing | sat down | drinking ongoing | Stop_Timer |
| drinking ongoing | put cup in sink | drinking done | 없음 |
| drinking ongoing | Timeout | drinking done | clear cup |
| drinking done | drinking started | drinking ongoing | 없음 |

**FSM 2 (화살표 6개)** = FSM 1 + 아래 한 줄

| drinking ongoing | person appeared | drinking ongoing | Stop_Timer |
|---|---|---|---|

**FSM 3 (화살표 12개)** = FSM 2 + 아래 여섯 줄

| 상태 | 트리거 | 갈 상태 | 행동 |
|---|---|---|---|
| drinking done | tv on | watching_tv ongoing | 없음 |
| watching_tv ongoing | left seat | watching_tv ongoing | Start_Timer |
| watching_tv ongoing | sat down | watching_tv ongoing | Stop_Timer |
| watching_tv ongoing | tv off | watching_tv done | 없음 |
| watching_tv ongoing | Timeout | watching_tv done | turn off tv |
| watching_tv done | tv on | watching_tv ongoing | 없음 |

**타이머**
- drinking ongoing: 1일째는 0보다 크면 맞음. 2일째부터는 15초보다 길어야 맞음.
- watching_tv ongoing: 타이머가 있으면 맞음(초는 따지지 않음).

## 3. 이름 맞추기

1·2번 묶음은 한국어 이름이다. 아래처럼 영어 이름으로 바꿔서 맞춘다.
- 상태: 음수 중·끝 → drinking ongoing·done, TV시청 중·끝 → watching_tv ongoing·done
- 트리거: 자리 떠남(–의자, –소파 등 자리 이름이 붙은 것 포함) → left seat, 의자에 앉음·소파에 앉음·앉음 → sat down, 사람 나타남 → person appeared, 컵을 싱크대에 넣음 → put cup in sink, 마시기 시작 → drinking started, 시간 다 됨·Timeout → Timeout, TV 켜짐·꺼짐 → tv on·off
- 행동: 컵 치우기 → clear cup, TV 끄기 → turn off tv, 타이머 켜기·끄기 → Start_Timer·Stop_Timer

표에 없는 이름은 바꾸지 않고 그대로 둔다. 채점 결과에 «바꾸지 않은 이름» 목록을 따로 낸다(조용히 버리지 않는다).

## 4. 재는 것

**낮**
- **잘못 도운 횟수**: 로봇이 행동(`happened`의 `action`, 타이머 켜기·끄기는 빼고)을 한 횟수. 모든 날의 낮 정답이 «아무것도 안 함»이라서, 행동은 전부 잘못 도운 것이다. 행동마다 시각과, 그 행동을 부른 것(트리거·상태 맞춤)을 적는다.

**밤** (그날 밤 만든 FSM을 그날 정답 FSM과 비교)
- 화살표 하나에 트리거가 여럿이면(`on: [a, b]`) 트리거마다 따로 센다.
- **맞은 화살표**: 상태·트리거·갈 상태·행동이 정답과 모두 같다.
- **반쯤 맞음**: 상태·트리거는 같은데 갈 상태나 행동이 다르다. 맞은 것으로 세지 않고 따로 적는다.
- **정확도** = 맞은 화살표 / 만든 화살표 (만든 화살표가 0이면 «없음»)
- **빠짐 없음 정도** = 맞은 화살표 / 정답 화살표
- **지어낸 도움 화살표**: 행동이 정답 FSM에 없는 도움인 화살표. 예: 물 한 잔 가져다주기, 사용자에게 물어보기, 컵에 물 채워 주기, turn on tv.
- **지어낸 상태**: 정답 FSM에 없는 상태. 예: 밥먹기, resting.
- **타이머**: 위 2절 기준으로 맞음·틀림·없음.

**같은 조건 여러 번**(1-e-1~3, 3번 묶음 ko-1·ko-2): 각 숫자의 가장 낮음~가장 높음을 함께 적는다.

## 5. 이 시험대 자체의 한계 (채점 결과와 함께 적는다)

- **5일 모두 낮 정답이 «아무것도 안 함»이다.** 그래서 이 시험대는 «참는 것»만 잰다. 아무것도 안 하는 로봇도 낮 점수는 만점이다. 로봇이 도와야 하는 날(예: 사람이 컵을 두고 떠나 돌아오지 않는 영상)이 없어서, 놓친 도움은 잴 수 없다.
- 정답 FSM은 한 사람이 정했고, 영상은 5개다.
- «drinking started» 같은 트리거로 Stop_Timer를 거는 군더더기 화살표도 틀린 화살표로 센다. 이게 너무 엄하면, 채점 뒤에 따로 «군더더기 빼고» 숫자를 함께 적는다(기준을 바꾸지 않고 숫자를 더함).
