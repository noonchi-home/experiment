# 결과 요약 (자동 생성)

## ① 사진 설명 (1회차 정확도, 1·2회차 일관성)

| 방법 | 맞은 칸 / 채점 칸 | person | posture | cup_place | holding_bottle | pouring | drinking | 답 없음(unknown) | 일관성 | 형식 오류 | 서버가 버릴 관찰 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| A 27B 줄글 | 175/178 | 32/32 | 26/26 | 21/24 | 32/32 | 33/33 | 31/31 | 0 | 96.46% | 0 | 0 |
| C 27B 온톨로지 | 157/178 | 30/32 | 12/26 | 23/24 | 30/32 | 32/33 | 30/31 | 12 | 88.38% | 0 | 7 |
| D 9B 줄글 | 171/178 | 32/32 | 26/26 | 22/24 | 28/32 | 32/33 | 31/31 | 0 | 93.94% | 0 | 0 |
| B 9B 온톨로지 | 142/178 | 30/32 | 11/26 | 14/24 | 28/32 | 30/33 | 29/31 | 19 | 75.52% | 1 | 10 |

| 방법 | 따르기(정답 15초) | 마시기(정답 23초) | 컵 싱크대 안(정답 46초) |
|---|---|---|---|
| A 27B 줄글 | 15초 | 22.5초 | 43.5초 |
| C 27B 온톨로지 | 15초 | 22.5초 | 45초 |
| D 9B 줄글 | 16.5초 | 24초 | 43.5초 |
| B 9B 온톨로지 | 19.5초 | 24초 | 45초 |

### 효율 (호출당 평균, A = 1.0)

| 방법 | 입력 토큰 | 출력 토큰 | 시간(ms, API) | 비용($) | 출력 비율 | 시간 비율 | 비용 비율 |
|---|---|---|---|---|---|---|---|
| A 27B 줄글 | 2152 | 123 | 3225 | 0.00099 | 1 | 1 | 1 |
| C 27B 온톨로지 | 3397 | 589 | 3495 | 0.00255 | 4.78 | 1.08 | 2.56 |
| D 9B 줄글 | 2152 | 128 | 3079 | 0.00028 | 1.04 | 0.95 | 0.28 |
| B 9B 온톨로지 | 3397 | 519 | 3610 | 0.00051 | 4.21 | 1.12 | 0.51 |

- C 27B 온톨로지: 코드 읽기와 채점 모델 읽기가 같은 칸 87.88%
- B 9B 온톨로지: 코드 읽기와 채점 모델 읽기가 같은 칸 79.8%

## ② 트리거 뽑기: World State 꼴 판단 글(start·end, 단순판) (같은 27B, 정답 FSM 3)

| 방법 | 잡은 사건 | 잘못 고른 트리거 | 거부(코드 검사) | left seat(따로) | 입력 토큰/호출 | 시간 비율 | 비용 비율 |
|---|---|---|---|---|---|---|---|
| A 27B 줄글 | 8/12 | 2 | 0 | ✓31.5s | 2172 | 1 | 1 |
| C 27B 온톨로지 | 5/12 | 13 | 0 | ✗ | 3081 | 1.07 | 1.44 |
| D 9B 줄글 | 8/12 | 5 | 1 | ✓33s | 2230 | 0.97 | 1.04 |
| B 9B 온톨로지 | 5/12 | 16 | 0 | ✗ | 3253 | 1.12 | 1.41 |

- A 27B 줄글: person appeared@1 ✓1.5s, put down cup@5 ✓6s, sat down@9 ✓9s, picked up cup@12 ✗, poured into cup@15 ✓15s, put down cup@18 ✗, picked up cup@22 ✓21s, drinking started@23 ✓22.5s, drinking stopped@28 ✓28.5s, put down cup@28 ✗, picked up cup@32 ✗, put cup in sink@42 ✓43.5s · 잘못: 39s stood at fridge, 40.5s stood at fridge
- C 27B 온톨로지: person appeared@1 ✓0s, put down cup@5 ✗, sat down@9 ✓7.5s, picked up cup@12 ✗, poured into cup@15 ✗, put down cup@18 ✓21s, picked up cup@22 ✗, drinking started@23 ✓22.5s, drinking stopped@28 ✓27s, put down cup@28 ✗, picked up cup@32 ✗, put cup in sink@42 ✗ · 잘못: 1.5s picked up cup, 6s sat down, 13.5s drinking started, 15s cooking started, 16.5s cooking started, 19.5s using_phone started, 24s sat down, 33s drinking started, 34.5s using_phone started, 39s put down cup, 40.5s stood at fridge, 43.5s washing_dishes started, 46.5s cup became empty
- D 9B 줄글: person appeared@1 ✓1.5s, put down cup@5 ✓4.5s, sat down@9 ✓9s, picked up cup@12 ✗, poured into cup@15 ✓16.5s, put down cup@18 ✓21s, picked up cup@22 ✗, drinking started@23 ✗, drinking stopped@28 ✓28.5s, put down cup@28 ✓31.5s, picked up cup@32 ✗, put cup in sink@42 ✓43.5s · 잘못: 22.5s drinking stopped, 37.5s stood at fridge, 39s stood at fridge, 40.5s stood at fridge, 45s washing_dishes started
- B 9B 온톨로지: person appeared@1 ✓9s, put down cup@5 ✓7.5s, sat down@9 ✓12s, picked up cup@12 ✗, poured into cup@15 ✗, put down cup@18 ✗, picked up cup@22 ✗, drinking started@23 ✓24s, drinking stopped@28 ✓28.5s, put down cup@28 ✗, picked up cup@32 ✗, put cup in sink@42 ✗ · 잘못: 0s watching_tv started, 1.5s drinking started, 3s using_phone started, 16.5s drinking started, 18s drinking stopped, 19.5s cooking started, 21s drinking stopped, 25.5s drinking stopped, 27s using_phone started, 39s drinking started, 40.5s put down cup, 42s put down cup, 43.5s washing_dishes started, 45s cooking started, 46.5s lay down on sofa, 48s resting stopped

## ②′ 트리거 뽑기: 사진별 답만(줄마다 한 시점) (같은 27B, 정답 FSM 3)

| 방법 | 잡은 사건 | 잘못 고른 트리거 | 거부(코드 검사) | left seat(따로) | 입력 토큰/호출 | 시간 비율 | 비용 비율 |
|---|---|---|---|---|---|---|---|
| A 27B 줄글 | 8/12 | 2 | 0 | ✓31.5s | 2213 | 1 | 1 |
| C 27B 온톨로지 | 3/12 | 12 | 1 | ✓31.5s | 1933 | 0.96 | 0.92 |
| D 9B 줄글 | 7/12 | 5 | 1 | ✓33s | 2271 | 0.95 | 1.08 |
| B 9B 온톨로지 | 9/12 | 7 | 0 | ✓36s | 1905 | 1.02 | 0.93 |

- A 27B 줄글: person appeared@1 ✓1.5s, put down cup@5 ✓6s, sat down@9 ✓9s, picked up cup@12 ✗, poured into cup@15 ✓15s, put down cup@18 ✗, picked up cup@22 ✓21s, drinking started@23 ✓22.5s, drinking stopped@28 ✓28.5s, put down cup@28 ✗, picked up cup@32 ✗, put cup in sink@42 ✓43.5s · 잘못: 39s stood at fridge, 40.5s stood at fridge
- C 27B 온톨로지: person appeared@1 ✗, put down cup@5 ✗, sat down@9 ✓10.5s, picked up cup@12 ✗, poured into cup@15 ✗, put down cup@18 ✗, picked up cup@22 ✗, drinking started@23 ✓22.5s, drinking stopped@28 ✓28.5s, put down cup@28 ✗, picked up cup@32 ✗, put cup in sink@42 ✗ · 잘못: 1.5s drinking started, 6s sat down, 7.5s left seat, 19.5s using_phone started, 33s drinking started, 34.5s using_phone started, 40.5s stood at fridge, 42s put down cup, 43.5s washing_dishes started, 45s washing_dishes started, 46.5s cup became empty, 48s washing_dishes stopped
- D 9B 줄글: person appeared@1 ✓1.5s, put down cup@5 ✓7.5s, sat down@9 ✓9s, picked up cup@12 ✗, poured into cup@15 ✓16.5s, put down cup@18 ✓21s, picked up cup@22 ✗, drinking started@23 ✗, drinking stopped@28 ✓28.5s, put down cup@28 ✗, picked up cup@32 ✗, put cup in sink@42 ✓43.5s · 잘못: 22.5s drinking stopped, 37.5s stood at fridge, 39s stood at fridge, 40.5s stood at fridge, 45s washing_dishes started
- B 9B 온톨로지: person appeared@1 ✓0s, put down cup@5 ✓7.5s, sat down@9 ✓12s, picked up cup@12 ✗, poured into cup@15 ✓21s, put down cup@18 ✓25.5s, picked up cup@22 ✗, drinking started@23 ✓24s, drinking stopped@28 ✓31.5s, put down cup@28 ✗, picked up cup@32 ✓39s, put cup in sink@42 ✓45s · 잘못: 1.5s drinking started, 19.5s drinking started, 27s using_phone started, 40.5s drinking started, 43.5s drinking stopped, 46.5s lay down on sofa, 48s washing_dishes stopped

채점 모델 비용 $0.0066
