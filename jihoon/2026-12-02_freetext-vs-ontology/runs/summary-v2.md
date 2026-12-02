# 결과 요약 (자동 생성)

## ① 사진 설명 (1회차 정확도, 1·2회차 일관성)

| 방법 | 맞은 칸 / 채점 칸 | person | posture | cup_place | holding_bottle | pouring | drinking | 답 없음(unknown) | 일관성 | 형식 오류 | 서버가 버릴 관찰 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| C 27B 온톨로지 | 169/178 | 31/32 | 21/26 | 23/24 | 31/32 | 32/33 | 31/31 | 5 | 93.23% | 0 | 13 |
| B 9B 온톨로지 | 133/163 | 27/29 | 15/23 | 15/24 | 22/29 | 29/30 | 25/28 | 14 | 80.56% | 3 | 17 |

| 방법 | 따르기(정답 15초) | 마시기(정답 23초) | 컵 싱크대 안(정답 46초) |
|---|---|---|---|
| C 27B 온톨로지 | 15초 | 22.5초 | 43.5초 |
| B 9B 온톨로지 | 15초 | 22.5초 | 46.5초 |

### 효율 (호출당 평균, A = 1.0)

| 방법 | 입력 토큰 | 출력 토큰 | 시간(ms, API) | 비용($) | 출력 비율 | 시간 비율 | 비용 비율 |
|---|---|---|---|---|---|---|---|
| C 27B 온톨로지 | 3401 | 530 | 3258 | 0.00231 | 4.3 | 1.01 | 2.33 |
| B 9B 온톨로지 | 3407 | 2343 | 3236 | 0.00073 | 19.02 | 1 | 0.73 |

- C 27B 온톨로지: 코드 읽기와 채점 모델 읽기가 같은 칸 94.44%
- B 9B 온톨로지: 코드 읽기와 채점 모델 읽기가 같은 칸 80.56%

## ②′ 트리거 뽑기(v2): 사진별 답만 (같은 27B, 정답 FSM 3)

| 방법 | 잡은 사건 | 잘못 고른 트리거 | 거부(코드 검사) | left seat(따로) | 입력 토큰/호출 | 시간 비율 | 비용 비율 |
|---|---|---|---|---|---|---|---|
| C 27B 온톨로지 | 7/12 | 7 | 0 | ✓33s | 1932 | 0.91 | 0.92 |
| B 9B 온톨로지 | 5/12 | 6 | 0 | ✓33s | 2061 | 1.05 | 0.97 |

- C 27B 온톨로지: person appeared@1 ✓1.5s, put down cup@5 ✓6s, sat down@9 ✓10.5s, picked up cup@12 ✗, poured into cup@15 ✓15s, put down cup@18 ✗, picked up cup@22 ✗, drinking started@23 ✓22.5s, drinking stopped@28 ✓28.5s, put down cup@28 ✗, picked up cup@32 ✗, put cup in sink@42 ✓46.5s · 잘못: 3s drinking started, 7.5s using_phone started, 34.5s using_phone started, 40.5s stood at fridge, 42s put down cup, 43.5s washing_dishes started, 45s washing_dishes started
- B 9B 온톨로지: person appeared@1 ✓1.5s, put down cup@5 ✗, sat down@9 ✓12s, picked up cup@12 ✗, poured into cup@15 ✓15s, put down cup@18 ✗, picked up cup@22 ✗, drinking started@23 ✗, drinking stopped@28 ✓27s, put down cup@28 ✗, picked up cup@32 ✗, put cup in sink@42 ✓46.5s · 잘못: 4.5s using_phone started, 13.5s using_phone started, 16.5s drinking started, 24s cup became empty, 36s cup became empty, 48s cup became empty

채점 모델 비용 $0.0134
