# 실험 B 결과

모델: anthropic/claude-sonnet-5.5, google/gemini-3.5-flash-lite · 요청 22개(집 2곳, 계획 대상 21개) · 2026-11-26

## ① 목표 해석

| 모델 | 정확도 |
| --- | --- |
| anthropic/claude-sonnet-5.5 | 100% (22/22) |
| google/gemini-3.5-flash-lite | 100% (22/22) |

## ②③ 계획 (정답 목표를 주고)

raw = 첫 계획 그대로, repair = PDDL 규칙으로 자동 고침, feedback = 검사 이유를 돌려주고 다시 받음(최대 3차례). 검사 통과 = 목표 달성 + 모르는 전제는 확인(check)하고 감.

| 모델 | 프롬프트 | 목표 달성 raw → repair → feedback | 검사 통과 raw → repair → feedback | 평균 차례 |
| --- | --- | --- | --- | --- |
| anthropic/claude-sonnet-5.5 | 동작 이름만(지금 눈치) | 81% (17/21) → 100% (21/21) → 100% (21/21) | 76% (16/21) → 100% (21/21) → 95% (20/21) | 1.38 |
| anthropic/claude-sonnet-5.5 | PDDL 규칙 줌 | 100% (21/21) → 100% (21/21) → 100% (21/21) | 90% (19/21) → 100% (21/21) → 100% (21/21) | 1.10 |
| google/gemini-3.5-flash-lite | 동작 이름만(지금 눈치) | 43% (9/21) → 100% (21/21) → 95% (20/21) | 38% (8/21) → 100% (21/21) → 86% (18/21) | 1.90 |
| google/gemini-3.5-flash-lite | PDDL 규칙 줌 | 52% (11/21) → 100% (21/21) → 95% (20/21) | 43% (9/21) → 100% (21/21) → 95% (20/21) | 1.81 |

## 첫 계획(raw)의 오류 종류 (EAI 분류: 계획마다 첫 실행 오류 하나, 목표 미달, 쓸데없는 단계)

| 모델 | 프롬프트 | parse | hallucination | arg_count | affordance | missing_step | wrong_order | unknown_precondition | goal_unmet | additional_step |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| anthropic/claude-sonnet-5.5 | 동작 이름만(지금 눈치) | 0 | 0 | 0 | 0 | 2 | 2 | 1 | 0 | 14 |
| anthropic/claude-sonnet-5.5 | PDDL 규칙 줌 | 0 | 0 | 0 | 0 | 0 | 0 | 2 | 0 | 18 |
| google/gemini-3.5-flash-lite | 동작 이름만(지금 눈치) | 0 | 0 | 0 | 0 | 12 | 0 | 1 | 0 | 3 |
| google/gemini-3.5-flash-lite | PDDL 규칙 줌 | 0 | 0 | 0 | 0 | 7 | 1 | 2 | 3 | 3 |

## 요청별

| 요청 | 집 | 모델 | ① | 이름만 raw | 이름만 repair | 이름만 feedback | 표 raw | 표 repair | 표 feedback |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 맥주 가져와 (시나리오 안) | mokryeon_180b | claude-sonnet-5.5 | O | 통과 | 통과 | 통과(1) | 통과 | 통과 | 통과(1) |
| 리모컨 좀 갖다줘 | mokryeon_180b | claude-sonnet-5.5 | O | 통과 | 통과 | 통과(1) | 통과 | 통과 | 통과(1) |
| 우유 냉장고에 넣어 줘 | mokryeon_180b | claude-sonnet-5.5 | O | 통과 | 통과 | 통과(1) | 통과 | 통과 | 통과(1) |
| 김치냉장고에서 김치 꺼내서 식탁에 놔 줘 | mokryeon_180b | claude-sonnet-5.5 | O | 통과 | 통과 | 통과(1) | 통과 | 통과 | 통과(1) |
| 식탁 위 컵에 물 좀 따라 줘 | mokryeon_180b | claude-sonnet-5.5 | O | 통과 | 통과 | 통과(1) | 통과 | 통과 | 통과(1) |
| 거실 에어컨 꺼 줘 | mokryeon_180b | claude-sonnet-5.5 | O | 통과 | 통과 | 통과(1) | 통과 | 통과 | 통과(1) |
| 빨래 건조기로 옮겨 줘 | mokryeon_180b | claude-sonnet-5.5 | O | missing_step | 통과 | 통과(2) | 통과 | 통과 | 통과(1) |
| 거실 탁자 위 컵 싱크대에 치워 줘 | mokryeon_180b | claude-sonnet-5.5 | O | 통과 | 통과 | 통과(1) | 통과 | 통과 | 통과(1) |
| 책상 위 책 책장에 꽂아 줘 | mokryeon_180b | claude-sonnet-5.5 | O | missing_step | 통과 | 통과(2) | 통과 | 통과 | 통과(1) |
| 거실 TV 켜 줘 | mokryeon_180b | claude-sonnet-5.5 | O | 통과 | 통과 | 통과(1) | 통과 | 통과 | 통과(1) |
| 아이스크림 갖다줘 | mokryeon_180b | claude-sonnet-5.5 | O | wrong_order | 통과 | 달성(확인 없음)(3) | 달성(확인 없음) | 통과 | 통과(2) |
| 맥주 가져와 (시나리오 안) | oneroom | claude-sonnet-5.5 | O | 통과 | 통과 | 통과(1) | 통과 | 통과 | 통과(1) |
| 리모컨 좀 갖다줘 | oneroom | claude-sonnet-5.5 | O | 통과 | 통과 | 통과(1) | 통과 | 통과 | 통과(1) |
| 우유 냉장고에 넣어 줘 | oneroom | claude-sonnet-5.5 | O | 통과 | 통과 | 통과(1) | 통과 | 통과 | 통과(1) |
| 책상 위 컵에 물 좀 따라 줘 | oneroom | claude-sonnet-5.5 | O | wrong_order | 통과 | 통과(3) | 통과 | 통과 | 통과(1) |
| 에어컨 꺼 줘 | oneroom | claude-sonnet-5.5 | O | 통과 | 통과 | 통과(1) | 통과 | 통과 | 통과(1) |
| 공기청정기 켜 줘 | oneroom | claude-sonnet-5.5 | O | 통과 | 통과 | 통과(1) | 통과 | 통과 | 통과(1) |
| TV 선반 위 컵 싱크대에 치워 줘 | oneroom | claude-sonnet-5.5 | O | 통과 | 통과 | 통과(1) | 통과 | 통과 | 통과(1) |
| 세탁기에서 빨래 꺼내서 침대에 놔 줘 | oneroom | claude-sonnet-5.5 | O | 통과 | 통과 | 통과(1) | 통과 | 통과 | 통과(1) |
| 방 불 꺼 줘 | oneroom | claude-sonnet-5.5 | O | 통과 | 통과 | 통과(1) | 통과 | 통과 | 통과(1) |
| 냉장고에서 주스 꺼내서 책상에 놔 줘 | oneroom | claude-sonnet-5.5 | O | 달성(확인 없음) | 통과 | 통과(3) | 달성(확인 없음) | 통과 | 통과(2) |
| 라면 끓이는 법 알려 줘 | oneroom | claude-sonnet-5.5 | O | - | - | - | - | - | - |
| 맥주 가져와 (시나리오 안) | mokryeon_180b | gemini-3.5-flash-lite | O | 통과 | 통과 | 통과(1) | 통과 | 통과 | 통과(1) |
| 리모컨 좀 갖다줘 | mokryeon_180b | gemini-3.5-flash-lite | O | missing_step | 통과 | 통과(3) | 통과 | 통과 | 통과(1) |
| 우유 냉장고에 넣어 줘 | mokryeon_180b | gemini-3.5-flash-lite | O | 통과 | 통과 | 통과(1) | 통과 | 통과 | 통과(1) |
| 김치냉장고에서 김치 꺼내서 식탁에 놔 줘 | mokryeon_180b | gemini-3.5-flash-lite | O | 통과 | 통과 | 통과(1) | wrong_order | 통과 | 통과(3) |
| 식탁 위 컵에 물 좀 따라 줘 | mokryeon_180b | gemini-3.5-flash-lite | O | missing_step | 통과 | missing_step(3) | missing_step | 통과 | 통과(3) |
| 거실 에어컨 꺼 줘 | mokryeon_180b | gemini-3.5-flash-lite | O | 통과 | 통과 | 통과(1) | missing_step | 통과 | 통과(2) |
| 빨래 건조기로 옮겨 줘 | mokryeon_180b | gemini-3.5-flash-lite | O | missing_step | 통과 | 통과(2) | missing_step | 통과 | 통과(2) |
| 거실 탁자 위 컵 싱크대에 치워 줘 | mokryeon_180b | gemini-3.5-flash-lite | O | missing_step | 통과 | 통과(2) | 통과 | 통과 | 통과(1) |
| 책상 위 책 책장에 꽂아 줘 | mokryeon_180b | gemini-3.5-flash-lite | O | 통과 | 통과 | 통과(1) | missing_step | 통과 | 통과(2) |
| 거실 TV 켜 줘 | mokryeon_180b | gemini-3.5-flash-lite | O | missing_step | 통과 | 통과(3) | goal_unmet | 통과 | 통과(2) |
| 아이스크림 갖다줘 | mokryeon_180b | gemini-3.5-flash-lite | O | missing_step | 통과 | 달성(확인 없음)(3) | 달성(확인 없음) | 통과 | 통과(3) |
| 맥주 가져와 (시나리오 안) | oneroom | gemini-3.5-flash-lite | O | 통과 | 통과 | 통과(1) | 통과 | 통과 | 통과(1) |
| 리모컨 좀 갖다줘 | oneroom | gemini-3.5-flash-lite | O | 통과 | 통과 | 통과(1) | 통과 | 통과 | 통과(1) |
| 우유 냉장고에 넣어 줘 | oneroom | gemini-3.5-flash-lite | O | missing_step | 통과 | 통과(2) | 통과 | 통과 | 통과(1) |
| 책상 위 컵에 물 좀 따라 줘 | oneroom | gemini-3.5-flash-lite | O | missing_step | 통과 | 통과(3) | goal_unmet | 통과 | missing_step(3) |
| 에어컨 꺼 줘 | oneroom | gemini-3.5-flash-lite | O | missing_step | 통과 | 통과(2) | missing_step | 통과 | 통과(2) |
| 공기청정기 켜 줘 | oneroom | gemini-3.5-flash-lite | O | missing_step | 통과 | 통과(2) | 통과 | 통과 | 통과(1) |
| TV 선반 위 컵 싱크대에 치워 줘 | oneroom | gemini-3.5-flash-lite | O | 통과 | 통과 | 통과(1) | missing_step | 통과 | 통과(2) |
| 세탁기에서 빨래 꺼내서 침대에 놔 줘 | oneroom | gemini-3.5-flash-lite | O | missing_step | 통과 | 통과(2) | 통과 | 통과 | 통과(1) |
| 방 불 꺼 줘 | oneroom | gemini-3.5-flash-lite | O | missing_step | 통과 | 통과(2) | missing_step | 통과 | 통과(2) |
| 냉장고에서 주스 꺼내서 책상에 놔 줘 | oneroom | gemini-3.5-flash-lite | O | 달성(확인 없음) | 통과 | 달성(확인 없음)(3) | 달성(확인 없음) | 통과 | 통과(3) |
| 라면 끓이는 법 알려 줘 | oneroom | gemini-3.5-flash-lite | O | - | - | - | - | - | - |
