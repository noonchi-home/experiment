# Charades 행동 157개를 관계 9개로 적어 보기 (2026-12-05)

## 결론

- **적힘 92개, 일부만 46개, 안 됨 19개.**
- 적힘 92개 가운데 5개는 관계가 아니라 다른 것으로 적혀요. 4개는 가전 신호(불 켜기·끄기, 냉장고 열기·닫기)이고, 1개는 방 속성(문 지나가기)이에요.
- 안 되거나 일부만 되는 65개에서 모자란 것을 세면 이래요.

| 모자란 것 | 개수 | 예 |
|---|---|---|
| 물건의 열림·닫힘 | 13 | 문 열기, 책 덮기, 노트북 열기 |
| 움직임의 빠르기 (던짐과 놓음 가르기) | 11 | 베개 던지기 |
| 문지르는 움직임 (닦기·씻기) | 9 | 컵 씻기, 창문 닦기, 손 씻기 |
| 물건과 물건 사이 관계 (위·안·닿음) | 9 | 컵에 따르기, 상자에서 꺼내기, 공구로 고치기 |
| 표정 | 6 | 웃기, 미소 |
| 몸에 걸침 | 5 | 옷 입기, 신발 신기, 이불 덮기 |
| 모양 바뀜 (개기) | 3 | 옷 개기, 수건 개기 |
| 귀·머리에 댐 | 2 | 전화 통화, 머리 매만지기 |
| 깸 (눈 뜸) | 2 | 침대에서 깨기 |
| 몸만 쓰는 움직임 | 2 | 뛰기, 재채기 |
| 위에 올라섬 | 1 | 의자 위에 서기 |
| 앉아서 무엇 앞에 있음 | 1 | 탁자 앞에 앉기 |
| 물건이 무엇을 향함 | 1 | 사진 찍기 |

## 관계 9개

모든 관계는 줄 하나 `{주어}{관계}{대상}`이고, 줄이 생기면 «시작», 없어지면 «끝»이에요. 이 시작·끝 하나하나가 원자 행동이에요.

| 번호 | 관계 | 뜻 | 주어 → 대상 | 예 |
|---|---|---|---|---|
| 1 | `holding` | 듦 | 사람 → 물건 | `{person}{holding}{cup_1}` 컵을 들고 있음 |
| 2 | `touching` | 만짐 (손이 닿았지만 물건은 제자리) | 사람 → 물건 | `{person}{touching}{laptop_1}` 노트북 자판에 손을 올림 |
| 3 | `mouth_on` | 입에 댐 | 사람 → 물건 | `{person}{mouth_on}{cup_1}` 컵을 입에 댐 |
| 4 | `looking_at` | 바라봄 | 사람 → 물건·가전 | `{person}{looking_at}{tv}` TV를 봄 |
| 5 | `sitting_on` | 앉음 | 사람 → 가구 | `{person}{sitting_on}{sofa}` |
| 6 | `lying_on` | 누움 | 사람 → 가구 | `{person}{lying_on}{bed}` |
| 7 | `standing_at` | 앞에 섬 | 사람 → 가구 | `{person}{standing_at}{sink}` |
| 8 | `placed_on` | 위에 놓임 | 물건 → 가구 | `{cup_1}{placed_on}{table}` |
| 9 | `inside` | 안에 있음 | 물건 → 가구 | `{cup_1}{inside}{sink}` |

관계 밖에 함께 쓰는 것: 사람이 있는 방(속성), 가전 신호(TV·냉장고·불·에어컨).

## 판정 기준

- 물건은 다 찾는다고 가정했어요(2026-12-04 사용자 결정).
- **적힘(○):** 그 행동을 이루는 원자 행동이 모두 관계 줄의 시작·끝으로 적혀요. «정리», «일함» 같은 이름 붙이기는 판단 AI의 몫이라 따지지 않았어요.
- **일부만(△):** 일부는 적히지만, 그 행동을 다른 행동과 가르는 핵심이 빠져요. 예를 들어 «던짐»은 «듦 끝 + 놓임 시작»까지는 적혀요. 그런데 이것만으로는 «놓음»과 같아요.
- **안 됨(×):** 핵심이 통째로 안 적혀요.
- 판정은 Claude가 했어요. △와 ×의 경계에는 판단이 들어가 있어요.

## 157개 하나씩

목록 출처: [Hugging Face HuggingFaceM4/charades classes.py](https://huggingface.co/datasets/HuggingFaceM4/charades/blob/refs%2Fpr%2F1/classes.py) (c000~c156, 157개)

| 번호 | 원문 | 뜻 | 관계로 적기 | 판정 | 모자란 것 |
|---|---|---|---|---|---|
| c000 | Holding some clothes | 옷을 들고 있음 | 듦(옷) | ○ | |
| c001 | Putting clothes somewhere | 옷을 어디에 놓음 | 듦(옷) 끝 + 옷 위에 놓임(가구) 시작 | ○ | |
| c002 | Taking some clothes from somewhere | 옷을 가져옴 | 옷 위에 놓임 끝 + 듦(옷) 시작 | ○ | |
| c003 | Throwing clothes somewhere | 옷을 던짐 | 듦 끝 + 먼 곳에 놓임 시작 | △ | 빠르기 |
| c004 | Tidying some clothes | 옷을 정리함 | 듦·놓임 되풀이 | △ | 개기(모양 바뀜) |
| c005 | Washing some clothes | 옷을 빪 | 듦(옷) + 옷 안에 있음(대야·세탁기) | △ | 문지름 |
| c006 | Closing a door | 문을 닫음 | 만짐(문) | × | 열림·닫힘 |
| c007 | Fixing a door | 문을 고침 | 만짐(문) + 듦(공구) | △ | 공구가 문에 닿음(물건-가구 닿음) |
| c008 | Opening a door | 문을 엶 | 만짐(문) | × | 열림·닫힘 |
| c009 | Putting something on a table | 탁자에 무엇을 놓음 | 듦 끝 + 위에 놓임(탁자) 시작 | ○ | |
| c010 | Sitting on a table | 탁자 위에 앉음 | 앉음(탁자) | ○ | |
| c011 | Sitting at a table | 탁자 앞에 앉음 | 앉음(의자) | △ | 앉아서 탁자 앞에 있음 |
| c012 | Tidying up a table | 탁자를 치움 | 위에 놓임(탁자) 끝 + 듦, 되풀이 | ○ | |
| c013 | Washing a table | 탁자를 닦음 | 듦(행주) + 만짐(탁자) | △ | 문지름 |
| c014 | Working at a table | 탁자에서 일함 | 앉음(의자) + 바라봄·만짐(탁자 위 물건) | ○ | |
| c015 | Holding a phone/camera | 휴대폰을 들고 있음 | 듦(휴대폰) | ○ | |
| c016 | Playing with a phone/camera | 휴대폰을 만지작거림 | 듦 + 바라봄 + 만짐(휴대폰) | ○ | |
| c017 | Putting a phone/camera somewhere | 휴대폰을 놓음 | 듦 끝 + 위에 놓임 시작 | ○ | |
| c018 | Taking a phone/camera from somewhere | 휴대폰을 가져옴 | 위에 놓임 끝 + 듦 시작 | ○ | |
| c019 | Talking on a phone/camera | 전화 통화 | 듦(휴대폰) | △ | 귀에 댐 |
| c020 | Holding a bag | 가방을 들고 있음 | 듦(가방) | ○ | |
| c021 | Opening a bag | 가방을 엶 | 만짐(가방) | × | 열림·닫힘 |
| c022 | Putting a bag somewhere | 가방을 놓음 | 듦 끝 + 위에 놓임 시작 | ○ | |
| c023 | Taking a bag from somewhere | 가방을 가져옴 | 위에 놓임 끝 + 듦 시작 | ○ | |
| c024 | Throwing a bag somewhere | 가방을 던짐 | 듦 끝 + 먼 곳에 놓임 | △ | 빠르기 |
| c025 | Closing a book | 책을 덮음 | 만짐(책) | × | 열림·닫힘 |
| c026 | Holding a book | 책을 들고 있음 | 듦(책) | ○ | |
| c027 | Opening a book | 책을 폄 | 만짐(책) | × | 열림·닫힘 |
| c028 | Putting a book somewhere | 책을 놓음 | 듦 끝 + 위에 놓임 시작 | ○ | |
| c029 | Smiling at a book | 책을 보며 미소 | 바라봄(책) | △ | 표정 |
| c030 | Taking a book from somewhere | 책을 가져옴 | 위에 놓임 끝 + 듦 시작 | ○ | |
| c031 | Throwing a book somewhere | 책을 던짐 | 듦 끝 + 먼 곳에 놓임 | △ | 빠르기 |
| c032 | Watching/Reading/Looking at a book | 책을 읽음 | 바라봄(책) | ○ | |
| c033 | Holding a towel/s | 수건을 들고 있음 | 듦(수건) | ○ | |
| c034 | Putting a towel/s somewhere | 수건을 놓음 | 듦 끝 + 위에 놓임 시작 | ○ | |
| c035 | Taking a towel/s from somewhere | 수건을 가져옴 | 위에 놓임 끝 + 듦 시작 | ○ | |
| c036 | Throwing a towel/s somewhere | 수건을 던짐 | 듦 끝 + 먼 곳에 놓임 | △ | 빠르기 |
| c037 | Tidying up a towel/s | 수건을 정리함 | 듦·놓임 되풀이 | △ | 개기(모양 바뀜) |
| c038 | Washing something with a towel | 수건으로 무엇을 닦음 | 듦(수건) | △ | 수건이 물건에 닿음(물건끼리), 문지름 |
| c039 | Closing a box | 상자를 닫음 | 만짐(상자) | × | 열림·닫힘 |
| c040 | Holding a box | 상자를 들고 있음 | 듦(상자) | ○ | |
| c041 | Opening a box | 상자를 엶 | 만짐(상자) | × | 열림·닫힘 |
| c042 | Putting a box somewhere | 상자를 놓음 | 듦 끝 + 위에 놓임 시작 | ○ | |
| c043 | Taking a box from somewhere | 상자를 가져옴 | 위에 놓임 끝 + 듦 시작 | ○ | |
| c044 | Taking something from a box | 상자에서 꺼냄 | 듦 시작 | △ | 물건이 상자 안에 있음(물건끼리) |
| c045 | Throwing a box somewhere | 상자를 던짐 | 듦 끝 + 먼 곳에 놓임 | △ | 빠르기 |
| c046 | Closing a laptop | 노트북을 덮음 | 만짐(노트북) | × | 열림·닫힘 |
| c047 | Holding a laptop | 노트북을 들고 있음 | 듦(노트북) | ○ | |
| c048 | Opening a laptop | 노트북을 엶 | 만짐(노트북) | × | 열림·닫힘 |
| c049 | Putting a laptop somewhere | 노트북을 놓음 | 듦 끝 + 위에 놓임 시작 | ○ | |
| c050 | Taking a laptop from somewhere | 노트북을 가져옴 | 위에 놓임 끝 + 듦 시작 | ○ | |
| c051 | Watching a laptop or something on a laptop | 노트북 화면을 봄 | 바라봄(노트북) | ○ | |
| c052 | Working/Playing on a laptop | 노트북으로 일함 | 바라봄 + 만짐(노트북) | ○ | |
| c053 | Holding a shoe/shoes | 신발을 들고 있음 | 듦(신발) | ○ | |
| c054 | Putting shoes somewhere | 신발을 놓음 | 듦 끝 + 위에 놓임 시작 | ○ | |
| c055 | Putting on shoe/shoes | 신발을 신음 | 듦(신발) 끝 | △ | 걸침 |
| c056 | Taking shoes from somewhere | 신발을 가져옴 | 위에 놓임 끝 + 듦 시작 | ○ | |
| c057 | Taking off some shoes | 신발을 벗음 | 듦(신발) 시작 | △ | 걸침 |
| c058 | Throwing shoes somewhere | 신발을 던짐 | 듦 끝 + 먼 곳에 놓임 | △ | 빠르기 |
| c059 | Sitting in a chair | 의자에 앉음 | 앉음(의자) | ○ | |
| c060 | Standing on a chair | 의자 위에 올라섬 | (없음: 앞에 섬은 옆에 선 것) | × | 위에 올라섬 |
| c061 | Holding some food | 음식을 들고 있음 | 듦(음식) | ○ | |
| c062 | Putting some food somewhere | 음식을 놓음 | 듦 끝 + 위에 놓임 시작 | ○ | |
| c063 | Taking food from somewhere | 음식을 가져옴 | 위에 놓임 끝 + 듦 시작 | ○ | |
| c064 | Throwing food somewhere | 음식을 던짐 | 듦 끝 + 먼 곳에 놓임 | △ | 빠르기 |
| c065 | Eating a sandwich | 샌드위치를 먹음 | 듦 + 입에 댐(샌드위치) | ○ | |
| c066 | Making a sandwich | 샌드위치를 만듦 | 듦(재료) | △ | 재료가 빵 위에 놓임(물건끼리) |
| c067 | Holding a sandwich | 샌드위치를 들고 있음 | 듦(샌드위치) | ○ | |
| c068 | Putting a sandwich somewhere | 샌드위치를 놓음 | 듦 끝 + 위에 놓임 시작 | ○ | |
| c069 | Taking a sandwich from somewhere | 샌드위치를 가져옴 | 위에 놓임 끝 + 듦 시작 | ○ | |
| c070 | Holding a blanket | 이불을 들고 있음 | 듦(이불) | ○ | |
| c071 | Putting a blanket somewhere | 이불을 놓음 | 듦 끝 + 위에 놓임 시작 | ○ | |
| c072 | Snuggling with a blanket | 이불을 덮고 웅크림 | 누움·앉음 + 만짐(이불) | △ | 걸침(덮임) |
| c073 | Taking a blanket from somewhere | 이불을 가져옴 | 위에 놓임 끝 + 듦 시작 | ○ | |
| c074 | Throwing a blanket somewhere | 이불을 던짐 | 듦 끝 + 먼 곳에 놓임 | △ | 빠르기 |
| c075 | Tidying up a blanket/s | 이불을 갬 | 듦·놓임 | △ | 개기(모양 바뀜) |
| c076 | Holding a pillow | 베개를 들고 있음 | 듦(베개) | ○ | |
| c077 | Putting a pillow somewhere | 베개를 놓음 | 듦 끝 + 위에 놓임 시작 | ○ | |
| c078 | Snuggling with a pillow | 베개를 끌어안음 | 듦(베개) + 앉음·누움 | ○ | |
| c079 | Taking a pillow from somewhere | 베개를 가져옴 | 위에 놓임 끝 + 듦 시작 | ○ | |
| c080 | Throwing a pillow somewhere | 베개를 던짐 | 듦 끝 + 먼 곳에 놓임 | △ | 빠르기 |
| c081 | Putting something on a shelf | 선반에 무엇을 놓음 | 듦 끝 + 위에 놓임(선반) 시작 | ○ | |
| c082 | Tidying a shelf or something on a shelf | 선반을 정리함 | 위에 놓임(선반) 끝·시작 + 듦, 되풀이 | ○ | |
| c083 | Reaching for and grabbing a picture | 손을 뻗어 사진을 잡음 | 만짐 → 듦(사진) 시작 | ○ | |
| c084 | Holding a picture | 사진을 들고 있음 | 듦(사진) | ○ | |
| c085 | Laughing at a picture | 사진을 보고 웃음 | 바라봄(사진) | △ | 표정 |
| c086 | Putting a picture somewhere | 사진을 놓음 | 듦 끝 + 위에 놓임 시작 | ○ | |
| c087 | Taking a picture of something | 무엇을 사진 찍음 | 듦(휴대폰) + 바라봄(휴대폰) | △ | 휴대폰이 무엇을 향함 |
| c088 | Watching/looking at a picture | 사진을 봄 | 바라봄(사진) | ○ | |
| c089 | Closing a window | 창문을 닫음 | 만짐(창문) | × | 열림·닫힘 |
| c090 | Opening a window | 창문을 엶 | 만짐(창문) | × | 열림·닫힘 |
| c091 | Washing a window | 창문을 닦음 | 듦(걸레) + 만짐(창문) | △ | 문지름 |
| c092 | Watching/Looking outside of a window | 창밖을 봄 | 바라봄(창문) | ○ | |
| c093 | Holding a mirror | 거울을 들고 있음 | 듦(거울) | ○ | |
| c094 | Smiling in a mirror | 거울을 보며 미소 | 바라봄(거울) | △ | 표정 |
| c095 | Washing a mirror | 거울을 닦음 | 듦(걸레) + 만짐(거울) | △ | 문지름 |
| c096 | Watching something/someone/themselves in a mirror | 거울을 봄 | 바라봄(거울) | ○ | |
| c097 | Walking through a doorway | 문을 지나감 | 방 바뀜(방 속성) | ○ | (관계가 아니라 방 속성) |
| c098 | Holding a broom | 빗자루를 들고 있음 | 듦(빗자루) | ○ | |
| c099 | Putting a broom somewhere | 빗자루를 놓음 | 듦 끝 + 위에 놓임 시작 | ○ | |
| c100 | Taking a broom from somewhere | 빗자루를 가져옴 | 위에 놓임 끝 + 듦 시작 | ○ | |
| c101 | Throwing a broom somewhere | 빗자루를 던짐 | 듦 끝 + 먼 곳에 놓임 | △ | 빠르기 |
| c102 | Tidying up with a broom | 빗자루로 쓺 | 듦(빗자루) | △ | 빗자루가 바닥에 닿음(물건-가구 닿음), 문지름 |
| c103 | Fixing a light | 전등을 고침 | 만짐(전등) | △ | 공구가 전등에 닿음(물건-가구 닿음) |
| c104 | Turning on a light | 불을 켬 | 가전 신호 «light on» | ○ | (관계가 아니라 가전 신호) |
| c105 | Turning off a light | 불을 끔 | 가전 신호 «light off» | ○ | (관계가 아니라 가전 신호) |
| c106 | Drinking from a cup/glass/bottle | 컵으로 마심 | 듦 + 입에 댐(컵) | ○ | |
| c107 | Holding a cup/glass/bottle of something | 컵을 들고 있음 | 듦(컵) | ○ | |
| c108 | Pouring something into a cup/glass/bottle | 컵에 따름 | 듦(병) | △ | 병이 컵 위에서 기울어짐(물건끼리) |
| c109 | Putting a cup/glass/bottle somewhere | 컵을 놓음 | 듦 끝 + 위에 놓임 시작 | ○ | |
| c110 | Taking a cup/glass/bottle from somewhere | 컵을 가져옴 | 위에 놓임 끝 + 듦 시작 | ○ | |
| c111 | Washing a cup/glass/bottle | 컵을 씻음 | 앞에 섬(싱크대) + 듦(컵) + 컵 안에 있음(싱크대) | △ | 문지름 |
| c112 | Closing a closet/cabinet | 옷장을 닫음 | 만짐(옷장) | × | 열림·닫힘 |
| c113 | Opening a closet/cabinet | 옷장을 엶 | 만짐(옷장) | × | 열림·닫힘 |
| c114 | Tidying up a closet/cabinet | 옷장을 정리함 | 안에 있음(옷장) 끝·시작 + 듦, 되풀이 | ○ | |
| c115 | Someone is holding a paper/notebook | 종이를 들고 있음 | 듦(종이) | ○ | |
| c116 | Putting their paper/notebook somewhere | 종이를 놓음 | 듦 끝 + 위에 놓임 시작 | ○ | |
| c117 | Taking paper/notebook from somewhere | 종이를 가져옴 | 위에 놓임 끝 + 듦 시작 | ○ | |
| c118 | Holding a dish | 접시를 들고 있음 | 듦(접시) | ○ | |
| c119 | Putting a dish/es somewhere | 접시를 놓음 | 듦 끝 + 위에 놓임 시작 | ○ | |
| c120 | Taking a dish/es from somewhere | 접시를 가져옴 | 위에 놓임 끝 + 듦 시작 | ○ | |
| c121 | Wash a dish/dishes | 설거지 | 앞에 섬(싱크대) + 듦(접시) + 안에 있음(싱크대) | △ | 문지름 |
| c122 | Lying on a sofa/couch | 소파에 누움 | 누움(소파) | ○ | |
| c123 | Sitting on sofa/couch | 소파에 앉음 | 앉음(소파) | ○ | |
| c124 | Lying on the floor | 바닥에 누움 | 누움(바닥) | ○ | |
| c125 | Sitting on the floor | 바닥에 앉음 | 앉음(바닥) | ○ | |
| c126 | Throwing something on the floor | 바닥에 던짐 | 듦 끝 + 위에 놓임(바닥) | △ | 빠르기 |
| c127 | Tidying something on the floor | 바닥의 물건을 치움 | 위에 놓임(바닥) 끝 + 듦 | ○ | |
| c128 | Holding some medicine | 약을 들고 있음 | 듦(약) | ○ | |
| c129 | Taking/consuming some medicine | 약을 먹음 | 듦 + 입에 댐(약) | ○ | |
| c130 | Putting groceries somewhere | 장 본 것을 넣음 | 듦 끝 + 안에 있음(냉장고)·위에 놓임(선반) | ○ | |
| c131 | Laughing at television | TV를 보며 웃음 | 바라봄(TV) | △ | 표정 |
| c132 | Watching television | TV를 봄 | 바라봄(TV) | ○ | |
| c133 | Someone is awakening in bed | 침대에서 깸 | 누움(침대) 끝 + 앉음(침대) 시작 | △ | 깸(눈 뜸) |
| c134 | Lying on a bed | 침대에 누움 | 누움(침대) | ○ | |
| c135 | Sitting in a bed | 침대에 앉음 | 앉음(침대) | ○ | |
| c136 | Fixing a vacuum | 청소기를 고침 | 만짐(청소기) + 듦(공구) | △ | 공구가 청소기에 닿음(물건끼리) |
| c137 | Holding a vacuum | 청소기를 들고 있음 | 듦(청소기) | ○ | |
| c138 | Taking a vacuum from somewhere | 청소기를 가져옴 | 위에 놓임 끝 + 듦 시작 | ○ | |
| c139 | Washing their hands | 손을 씻음 | 앞에 섬(싱크대) | △ | 손이 싱크대 안, 문지름 |
| c140 | Fixing a doorknob | 문손잡이를 고침 | 만짐(문손잡이) + 듦(공구) | △ | 공구가 문손잡이에 닿음(물건-가구 닿음) |
| c141 | Grasping onto a doorknob | 문손잡이를 잡음 | 듦·만짐(문손잡이) | ○ | |
| c142 | Closing a refrigerator | 냉장고를 닫음 | 만짐(냉장고) + 가전 신호 «fridge closed» | ○ | (관계가 아니라 가전 신호) |
| c143 | Opening a refrigerator | 냉장고를 엶 | 만짐(냉장고) + 가전 신호 «fridge opened» | ○ | (관계가 아니라 가전 신호) |
| c144 | Fixing their hair | 머리를 매만짐 | (없음) | × | 손이 머리에 닿음 |
| c145 | Working on paper/notebook | 종이에 씀 | 듦(펜) + 바라봄(종이) | △ | 펜이 종이에 닿음(물건끼리) |
| c146 | Someone is awakening somewhere | 어딘가에서 깸 | 누움 끝 + 앉음 시작 | △ | 깸(눈 뜸) |
| c147 | Someone is cooking something | 요리함 | 앞에 섬(가스레인지) + 듦(조리 도구) | △ | 도구가 냄비 안(물건끼리) |
| c148 | Someone is dressing | 옷을 입음 | 듦(옷) 끝 | △ | 걸침 |
| c149 | Someone is laughing | 웃음 | (없음) | × | 표정 |
| c150 | Someone is running somewhere | 뜀 | (없음) | × | 몸 움직임(빠르기) |
| c151 | Someone is going from standing to sitting | 섰다가 앉음 | 앉음 시작 | ○ | |
| c152 | Someone is smiling | 미소 | (없음) | × | 표정 |
| c153 | Someone is sneezing | 재채기 | (없음) | × | 몸 움직임 |
| c154 | Someone is standing up from somewhere | 일어섬 | 앉음·누움 끝 | ○ | |
| c155 | Someone is undressing | 옷을 벗음 | 듦(옷) 시작 | △ | 걸침 |
| c156 | Someone is eating something | 무엇을 먹음 | 입에 댐(음식) | ○ | |
