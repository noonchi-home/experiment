# 저장소 구조: 점 표와 선 표 (SQLite 3.51)

집 안 로봇이 남긴 기록이 점과 선의 그래프 모양으로 표 두 개에 들어 있다.
원래 기록 줄은 모두 기록 점으로 있고, 시작 줄과 끝 줄은 넣을 때 짝지어 구간 선과 활동 실행 점으로도 만들었다.
원래 기록에서 계산한 요약은 없다.

## 표

- `nodes(id TEXT PRIMARY KEY, type TEXT, props TEXT)`: 점. `type`은 점 종류, `props`는 점의 값을 담은 JSON 글이다.
- `edges(src TEXT, dst TEXT, type TEXT, from_ms INTEGER, to_ms INTEGER, props TEXT)`: 선. `src` → `dst`는 점 `id`, `type`은 선 종류다.
  `from_ms`는 선이 생긴 시각, `to_ms`는 구간 선이 끝난 시각(구간 선이 아니거나 끝이 없으면 NULL)이다. `props`는 JSON 글이다.

시각은 모두 정수 밀리초(유닉스 시각)다. 기록 줄 번호는 시각 순서로 매겼다. 같은 밀리초에 여러 줄이 있을 수 있고, 그때 순서는 줄 번호로 정한다.
JSON의 값이 null이면 NULL로 읽힌다.

## 점 종류 (`nodes.type`)

| type | id | props | 뜻 |
|---|---|---|---|
| `Record` | `rec:<줄 번호>` | `line`(줄 번호), `t`(시각), `kind`와 그 줄 종류의 값(아래) | 원래 기록 줄 하나 |
| `Person` | `person` | `name` | 사람 1명 |
| `Object` | 물건 이름(예: `glass_1`) | `name`, `kind` | 물건 |
| `Container` | 칸 이름(예: `sink`, `box_a`) | `name`, `kind` | 물건이 놓이는 칸 |
| `Room` | `room:<방 이름>`(예: `room:kitchen`) | `name`(앞말 없는 방 이름, 예: `kitchen`) | 방 |
| `Run` | `run:<시작 줄 번호>` | `activity`, `start`, `end`, `startLine`, `endLine` | 활동 실행 한 번: 시작 줄과 그 뒤 같은 활동의 첫 끝 줄. 끝 줄이 없으면 `end`, `endLine`이 null |
| `Version` | `ver:<판본 번호>` | `line`, `t`, `version`, `day` | 밤마다 새로 만든 습관 지도 판본(밤 기록 줄) |
| `Arrow` | `arr:<판본>:<key>` | `version`, `key`, `from`, `signal`, `to`, `action`, `timerSec` | 그 판본의 화살표 하나 |
| `Drop` | `drop:<판본>:<key>` | `version`, `key` | 그 판본에서 뺀 화살표 하나 |
| `Robot` | `robot:<줄 번호>` | `line`, `t`, `action`, `arrow`, `object` | 로봇이 한 일 한 번(로봇 기록 줄). `arrow`는 그때 탄 화살표 key, `object`는 손댄 물건(없으면 null) |
| `Fire` | `fire:<줄 번호>` | `line`, `t`, `signal`, `arrow`, `version`, `cause` | 트리거 울림 한 번: 신호 `signal`이 판본 `version`의 화살표 `arrow`에서 울림. `cause`는 그 신호 기록 줄 번호 |
| `Action` | `action:<로봇 행동>` | `name`, `activity`, `finishSignal` | 마무리 신호 대응표 한 줄: 사람의 마무리 신호 `finishSignal`은 활동 `activity`의 마무리이고, 로봇 행동 `name`이 대신할 수 있는 일이다 |

### 기록 점의 줄 종류 (`Record`의 `props.kind`)

| kind | props의 값 | 뜻 |
|---|---|---|
| `scene` | `edge`(`start`/`end`), `subject`, `relation`, `target` | 장면 관계의 시작·끝. `relation = 'placed_at'`이면 물건이 칸에 놓임. 그 밖의 관계(`holding`, `near`, `in` 등)도 있다. 주어나 대상은 물건, 사람(`person`), 칸, 방이다 |
| `activity` | `edge`(`start`/`end`), `activity` | 사람 활동의 시작·끝 |
| `signal` | `name`, 있으면 `object` | 신호 하나(예: `left seat` 자리 떠남, `sat down` 앉음, `person appeared` 사람 나타남, `put glass in sink` 같은 사람의 마무리 동작). `object`는 그 신호의 물건 |
| `container` | `edge`(`start`/`end`), `inner`, `outer` | 칸 관계의 시작·끝(안쪽 칸 `inner`가 더 바깥 칸이나 방 `outer` 안에 있음) |
| `robot` | `action`, `arrow`, 있으면 `object` | 로봇 행동 줄 |
| `fire` | `signal`, `arrow`, `version`, `cause` | 트리거 울림 줄 |
| `night` | `version`, `day` | 밤 판본 줄. 그날 마지막 줄이다(화살표 목록은 `Arrow`, `Drop` 점에 있다) |

값이 없는 키(예: 물건 없는 신호의 `object`)는 props에 없다.

## 선 종류 (`edges.type`)

모든 선의 `props.line`은 그 선을 만든 기록 줄 번호다.

| type | src → dst | from_ms, to_ms | 뜻 |
|---|---|---|---|
| `NEXT` | `Record` → `Record` | 앞 기록 시각 | 바로 다음 기록 줄 |
| `ABOUT` | `Record` → `Object` 또는 `Person` | 기록 시각 | 장면 줄의 주어·대상 중 물건이나 사람, 신호 줄의 물건 |
| `PLACED` | `Object` → `Container` | 놓인 시각, 치운 시각 | 놓임 구간. `props.endLine`은 끝 줄 번호 |
| `INSIDE` | `Container` → `Container` | 시작, 끝 | 칸이 더 바깥 칸 안에 있는 구간. `props.endLine`은 끝 줄 번호 |
| `IN_ROOM` | `Container` → `Room` | 시작, 끝 | 칸이 방에 있는 구간. `props.endLine`은 끝 줄 번호 |
| `RUN_START` | `Run` → `Record` | 시작 시각 | 활동 실행의 시작 기록 |
| `RUN_END` | `Run` → `Record` | 끝 시각 | 활동 실행의 끝 기록 |
| `NEXT_NIGHT` | `Version` → `Version` | 다음 판본 시각 | 바로 다음 판본 |
| `HAS` | `Version` → `Arrow` | 판본 시각 | 판본이 가진 화살표 |
| `DROPPED` | `Version` → `Drop` | 판본 시각 | 판본이 뺀 화살표 |
| `EVIDENCE` | `Arrow` 또는 `Drop` → `Record` | 판본 시각 | 그 화살표(또는 뺀 화살표)의 근거 기록 |
| `FIRED` | `Fire` → `Arrow` | 울린 시각 | 울린 화살표 |
| `CAUSE` | `Fire` → `Record` | 울린 시각 | 울림을 일으킨 신호 기록 |
| `TOOK` | `Robot` → `Arrow` | 행동 시각 | 로봇이 그때 쓰던 판본에서 탄 화살표 |
| `ACTS_ON` | `Robot` → `Object` | 행동 시각 | 로봇이 손댄 물건 |

## 구간

놓임(`PLACED`), 칸 관계(`INSIDE`, `IN_ROOM`)는 선 하나가 구간 하나이고, 활동은 `Run` 점 하나가 실행 하나다.
구간은 [시작 시각, 끝 시각)이다. 끝 줄이 없으면 끝이 NULL이고 그 구간은 아직 열려 있다.
넣은 기록 전체에서 짝지었으므로, 끝이 질문 시각 뒤에 있을 수도 있다.

## 상태와 화살표

- 상태 이름은 「<활동> ongoing」(활동 중) 또는 「<활동> done」(활동 끝남)이다. 활동 시작 줄은 「<활동> ongoing」 상태를, 끝 줄은 「<활동> done」 상태를 만든다.
- 화살표 key는 `출발 상태|신호|도착 상태|로봇 행동`이다. 로봇 행동이 없으면 끝이 빈 글이다. 판본이 달라도 key가 같으면 같은 화살표다.
- 판본 번호는 밤마다 1씩 는다.

## 매개변수

질문에 넣는 값은 이름 붙은 매개변수로 넘어간다: `$t`, `$object`, `$from`, `$to`, `$withinSec`, `$activity`, `$action`, `$unseenMin`, `$windowMs`.
질문 글에서 `$t`처럼 그 이름으로 쓴다. 질문 글은 읽기 전용으로 돈다.
