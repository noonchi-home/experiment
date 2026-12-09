# 실험 B 결과

모델: qwen/qwen3.7-flash · 요청 22개(집 2곳, 계획 대상 21개) · 2026-11-26

## ① 목표 해석

| 모델 | 정확도 |
| --- | --- |
| qwen/qwen3.7-flash | 64% (14/22) |

## ②③ 계획 (정답 목표를 주고)

raw = 첫 계획 그대로, repair = PDDL 규칙으로 자동 고침, feedback = 검사 이유를 돌려주고 다시 받음(최대 3차례). 검사 통과 = 목표 달성 + 모르는 전제는 확인(check)하고 감.

| 모델 | 프롬프트 | 목표 달성 raw → repair → feedback | 검사 통과 raw → repair → feedback | 평균 차례 |
| --- | --- | --- | --- | --- |
| qwen/qwen3.7-flash | 동작 이름만(지금 눈치) | 5% (1/21) → 81% (17/21) → 24% (5/21) | 5% (1/21) → 81% (17/21) → 24% (5/21) | 2.90 |
| qwen/qwen3.7-flash | PDDL 규칙 줌 | 14% (3/21) → 76% (16/21) → 57% (12/21) | 14% (3/21) → 76% (16/21) → 57% (12/21) | 2.67 |

## 첫 계획(raw)의 오류 종류 (EAI 분류: 계획마다 첫 실행 오류 하나, 목표 미달, 쓸데없는 단계)

| 모델 | 프롬프트 | parse | hallucination | arg_count | affordance | missing_step | wrong_order | unknown_precondition | goal_unmet | additional_step |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| qwen/qwen3.7-flash | 동작 이름만(지금 눈치) | 0 | 0 | 0 | 0 | 19 | 0 | 1 | 0 | 0 |
| qwen/qwen3.7-flash | PDDL 규칙 줌 | 0 | 0 | 2 | 0 | 16 | 0 | 0 | 0 | 1 |

## 요청별

| 요청 | 집 | 모델 | ① | 이름만 raw | 이름만 repair | 이름만 feedback | 표 raw | 표 repair | 표 feedback |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 맥주 가져와 (시나리오 안) | mokryeon_180b | qwen3.7-flash | X {"template":"bring","object":"beer_1","from":"fridge_bbc363a3"} | missing_step | 통과 | missing_step(3) | 통과 | 통과 | 통과(1) |
| 리모컨 좀 갖다줘 | mokryeon_180b | qwen3.7-flash | O | missing_step | 통과 | 통과(3) | missing_step | missing_step | missing_step(3) |
| 우유 냉장고에 넣어 줘 | mokryeon_180b | qwen3.7-flash | O | missing_step | 통과 | missing_step(3) | missing_step | 통과 | 통과(3) |
| 김치냉장고에서 김치 꺼내서 식탁에 놔 줘 | mokryeon_180b | qwen3.7-flash | X {"template":"put","object":"kimchi_1","dest":"dining_table_978b20c7","from":"kimchi_fridge_bce0bf96"} | missing_step | 통과 | missing_step(3) | 통과 | 통과 | 통과(1) |
| 식탁 위 컵에 물 좀 따라 줘 | mokryeon_180b | qwen3.7-flash | O | missing_step | 통과 | missing_step(3) | arg_count | arg_count | arg_count(3) |
| 거실 에어컨 꺼 줘 | mokryeon_180b | qwen3.7-flash | O | missing_step | missing_step | missing_step(3) | missing_step | missing_step | 통과(2) |
| 빨래 건조기로 옮겨 줘 | mokryeon_180b | qwen3.7-flash | X {"template":"put","object":"laundry_1","dest":"dryer_7aa61816","from":"washer_d559f0ae"} | missing_step | 통과 | missing_step(3) | missing_step | 통과 | missing_step(3) |
| 거실 탁자 위 컵 싱크대에 치워 줘 | mokryeon_180b | qwen3.7-flash | X {"template":"put","object":"cup_1","dest":"sink_counter_kitchen"} | missing_step | 통과 | missing_step(3) | 통과 | 통과 | 통과(1) |
| 책상 위 책 책장에 꽂아 줘 | mokryeon_180b | qwen3.7-flash | O | missing_step | 통과 | missing_step(3) | arg_count | arg_count | 통과(3) |
| 거실 TV 켜 줘 | mokryeon_180b | qwen3.7-flash | O | missing_step | 통과 | 통과(3) | missing_step | 통과 | missing_step(3) |
| 아이스크림 갖다줘 | mokryeon_180b | qwen3.7-flash | X {"template":"bring","object":"icecream_1","from":"freezer_0c022ae2"} | missing_step | 통과 | missing_step(3) | missing_step | 통과 | unknown_precondition(3) |
| 맥주 가져와 (시나리오 안) | oneroom | qwen3.7-flash | X {"template":"bring","object":"beer_1","from":"fridge_1"} | 통과 | 통과 | 통과(1) | missing_step | 통과 | 통과(3) |
| 리모컨 좀 갖다줘 | oneroom | qwen3.7-flash | O | missing_step | 통과 | 통과(3) | missing_step | 통과 | 통과(3) |
| 우유 냉장고에 넣어 줘 | oneroom | qwen3.7-flash | O | missing_step | 통과 | 통과(3) | missing_step | 통과 | 통과(3) |
| 책상 위 컵에 물 좀 따라 줘 | oneroom | qwen3.7-flash | O | missing_step | 통과 | missing_step(3) | missing_step | 통과 | missing_step(3) |
| 에어컨 꺼 줘 | oneroom | qwen3.7-flash | O | missing_step | missing_step | missing_step(3) | missing_step | 통과 | 통과(3) |
| 공기청정기 켜 줘 | oneroom | qwen3.7-flash | O | missing_step | missing_step | missing_step(3) | missing_step | 통과 | 통과(3) |
| TV 선반 위 컵 싱크대에 치워 줘 | oneroom | qwen3.7-flash | O | missing_step | 통과 | missing_step(3) | missing_step | 통과 | missing_step(3) |
| 세탁기에서 빨래 꺼내서 침대에 놔 줘 | oneroom | qwen3.7-flash | X {"template":"put","object":"laundry_1","dest":"bed_1","from":"washer_1"} | missing_step | 통과 | missing_step(3) | missing_step | missing_step | missing_step(3) |
| 방 불 꺼 줘 | oneroom | qwen3.7-flash | O | missing_step | 통과 | missing_step(3) | missing_step | 통과 | 통과(3) |
| 냉장고에서 주스 꺼내서 책상에 놔 줘 | oneroom | qwen3.7-flash | X {"template":"put","object":"juice_1","dest":"desk_1","from":"fridge_1"} | unknown_precondition | goal_unmet | missing_step(3) | missing_step | 통과 | unknown_precondition(3) |
| 라면 끓이는 법 알려 줘 | oneroom | qwen3.7-flash | O | - | - | - | - | - | - |
