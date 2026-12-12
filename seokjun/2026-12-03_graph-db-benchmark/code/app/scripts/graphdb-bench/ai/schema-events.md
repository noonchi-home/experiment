# 저장소 구조: 기록 표 하나 (SQLite 3.51)

집 안 로봇이 남긴 기록이 표 `events` 하나에 들어 있다. 기록 줄 하나가 한 행이다.
넣을 때 아무것도 짝짓거나 요약하지 않았다. 원래 기록 줄이 그대로 있다.

## 표

`events(id INTEGER PRIMARY KEY, at_ms INTEGER, day TEXT, kind TEXT, subject TEXT, text TEXT, data TEXT)`

| 칸 | 뜻 |
|---|---|
| `id` | 기록 줄 번호. 시각 순서로 매겼다. 같은 밀리초에 여러 줄이 있을 수 있고, 그때 순서는 줄 번호로 정한다 |
| `at_ms` | 시각. 정수 밀리초(유닉스 시각) |
| `day` | 서울 날짜 글 `YYYY-MM-DD` |
| `kind` | 줄 종류: `scene`, `activity`, `signal`, `container`, `robot`, `fire`, `night`, `catalog` |
| `subject` | 줄이 무엇에 대한 것인지(아래 종류별 표) |
| `text` | 사람이 읽는 한 줄 설명. 질문에는 필요 없다 |
| `data` | 줄 전체를 JSON 글로 담은 것. `id`, `t`(= `at_ms`), `kind`와 종류별 값이 들어 있다. 값이 없는 키는 JSON에 아예 없다 |

## 줄 종류

| kind | subject | data의 값 | 뜻 |
|---|---|---|---|
| `scene` | 주어 | `edge`(`start`/`end`), `subject`, `relation`, `target` | 장면 관계의 시작·끝. `relation = 'placed_at'`이면 물건(`subject`)이 칸(`target`)에 놓임. 그 밖의 관계(`holding`, `near`, `in` 등)도 있다. 주어나 대상은 물건, 사람(`person`), 칸, 방이다 |
| `activity` | 활동 이름 | `edge`(`start`/`end`), `activity` | 사람 활동의 시작·끝 |
| `signal` | 신호 이름 | `name`, 있으면 `object` | 신호 하나(예: `left seat` 자리 떠남, `sat down` 앉음, `person appeared` 사람 나타남, `put glass in sink` 같은 사람의 마무리 동작). `object`는 그 신호의 물건 |
| `container` | 안쪽 칸 | `edge`(`start`/`end`), `inner`, `outer` | 칸 관계의 시작·끝. 안쪽 칸 `inner`가 더 바깥 칸 `outer` 안에 있음. `outer`가 `room:`으로 시작하면 방이다(예: `room:kitchen`, 방 이름은 앞말을 뺀 `kitchen`) |
| `robot` | 로봇 행동 이름 | `action`, `arrow`, 있으면 `object` | 로봇이 한 일 한 번. `arrow`는 그때 탄 화살표의 key, `object`는 손댄 물건 |
| `fire` | 화살표 key | `signal`, `arrow`, `version`, `cause` | 트리거 울림 한 번: 신호 `signal`이 판본 `version`의 화살표 `arrow`에서 울림. `cause`는 그 신호 기록 줄 번호 |
| `night` | 판본 번호 글 | `version`, `day`, `arrows`, `dropped` | 밤마다 새로 만든 습관 지도 판본. 그날 마지막 줄이다. `arrows`는 이 판본의 화살표 목록이고 하나는 `{key, from, signal, to, action, timerSec, evidence}`. `dropped`는 이 판본에서 뺀 화살표 목록이고 하나는 `{key, evidence}`. `evidence`는 근거 기록 줄 번호 목록이다 |
| `catalog` | 없음 | 고정 목록 | 시각이 없는 행 하나(`at_ms = 0`). 아래 「고정 목록」 |

## 구간

놓임(`scene`의 `placed_at`), 칸 관계(`container`), 활동(`activity`)은 시작 줄과 끝 줄로 따로 들어 있다.
구간 하나는 시작 줄과, 그 뒤(줄 번호 순서) 같은 짝의 첫 끝 줄이다. 같은 짝은 놓임이면 같은 `subject`·`target`,
칸 관계면 같은 `inner`·`outer`, 활동이면 같은 `activity`다. 끝 줄이 없으면 그 구간은 아직 열려 있다.
구간은 [시작 시각, 끝 시각)이다.

## 상태와 화살표

- 상태 이름은 「<활동> ongoing」(활동 중) 또는 「<활동> done」(활동 끝남)이다. 활동 시작 줄은 「<활동> ongoing」 상태를, 끝 줄은 「<활동> done」 상태를 만든다.
- 화살표 key는 `출발 상태|신호|도착 상태|로봇 행동`이다. 로봇 행동이 없으면 끝이 빈 글이다. 판본이 달라도 key가 같으면 같은 화살표다.
- 판본 번호는 밤마다 1씩 는다.

## 고정 목록 (`kind = 'catalog'` 행의 data)

`{activities, actions, finishing, rooms, containers, objects}`
- 이 행은 `at_ms = 0`이고 `id`가 모든 기록 줄보다 크다(기록 줄을 다 넣은 뒤 넣었다). 기록 줄만 볼 때는 `kind`로 거른다.
- `finishing`: 마무리 신호 대응표. 하나는 `{signal, activity, action}`: 사람의 마무리 신호 `signal`은 활동 `activity`의 마무리이고, 로봇 행동 `action`이 대신할 수 있는 일이다.
- `activities`: 활동 목록 `{name, startSignal, stopSignal, help}`. `actions`: 로봇 행동 이름 목록.
- `rooms`: 방 이름 목록(앞말 없음). `containers`, `objects`: 칸과 물건 목록 `{id, kind}`.

## 매개변수

질문에 넣는 값은 이름 붙은 매개변수로 넘어간다: `$t`, `$object`, `$from`, `$to`, `$withinSec`, `$activity`, `$action`, `$unseenMin`, `$windowMs`.
질문 글에서 `$t`처럼 그 이름으로 쓴다. 질문 글은 읽기 전용으로 돈다.
