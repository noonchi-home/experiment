### ① 사진 설명

| 방법 | 엄격: 맞은 칸 / 6칸 전체 | **완화: 답한 것 중 맞음 (4칸)** | 비움(4칸) | 응답률(4칸) | 일관성(같은 사진 2회) |
|---|---|---|---|---|---|
| A 27B 줄글 | 175/178 (98.3%) | 122/122 (100.0%) | 0 | 100% | 96% |
| D 9B 줄글 | 171/178 (96.1%) | 119/122 (97.5%) | 0 | 100% | 94% |
| C 27B 온톨로지 | 157/178 (88.2%) | 106/110 (96.4%) | 12 | 90% | 88% |
| B 9B 온톨로지 | 142/178 (79.8%) | 100/107 (93.5%) | 15 | 88% | 76% |
| C v2 | 169/178 (94.9%) | 117/118 (99.2%) | 4 | 97% | 93% |
| B v2 | 133/163 (81.6%) | 92/102 (90.2%) | 8 | 93% | 81% |

### ① 엄격 점수의 분해 (6칸, 프레임마다 정확히 맞아야 함)

| 방법 | 맞음 | 오답 | 비움 | 채점 칸 |
|---|---|---|---|---|
| A 27B 줄글 | 175 | 3 | 0 | 178 |
| D 9B 줄글 | 171 | 7 | 0 | 178 |
| C 27B 온톨로지 | 157 | 9 | 12 | 178 |
| B 9B 온톨로지 | 142 | 14 | 22 | 178 |
| C v2 | 169 | 4 | 5 | 178 |
| B v2 | 133 | 16 | 14 | 163 |

### ① 효율 (호출당 평균, A = 1.0, 시간은 API 측정)

| 방법 | 입력 토큰 | 출력 토큰 | 시간(초) | 출력 비율 | 시간 비율 | 비용 비율 |
|---|---|---|---|---|---|---|
| A 27B 줄글 | 2152 | 123 | 3.2 | 1.00 | 1.00 | 1.00 |
| D 9B 줄글 | 2152 | 128 | 3.1 | 1.04 | 0.95 | 0.28 |
| C 27B 온톨로지 | 3397 | 589 | 3.5 | 4.78 | 1.08 | 2.56 |
| B 9B 온톨로지 | 3397 | 519 | 3.6 | 4.21 | 1.12 | 0.51 |
| C v2 | 3401 | 530 | 3.3 | 4.30 | 1.01 | 2.33 |
| B v2 | 3407 | 2343 | 3.2 | 19.02 | 1.00 | 0.73 |

### ②′ 트리거: 잡은 사건과 잘못 고른 것

| 방법 | 잡은 사건(12개 중) | 잘못 고른 것(엄격) | 잘못 고른 것(완화) |
|---|---|---|---|
| A 27B 줄글 | 8/12 | 2 | **1** |
| D 9B 줄글 | 7/12 | 5 | **3** |
| C 27B 온톨로지 | 3/12 | 12 | **10** |
| B 9B 온톨로지 | 9/12 | 7 | **6** |
| C v2 | 7/12 | 7 | **6** |
| B v2 | 5/12 | 6 | **6** |

### 시점마다 고른 트리거 (②′, 영상 33개 시점, 원래 지시문)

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

### 같은 표: 온톨로지 원래 지시문(v1) vs 완화 지시문(v2)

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

### 사건마다 처음 뽑은 시각 (사건 시작 기준, 괄호는 시작 뒤 사진 몇 장째인지)

| 사건 | A 27B 줄글 | D 9B 줄글 | C 27B 온톨로지 | B 9B 온톨로지 | C v2 | B v2 |
|---|---|---|---|---|---|---|
| 앉음 (9초) | 9초 (+0장) | 9초 (+0장) | 10.5초 (+1장) | 12초 (+2장) | 10.5초 (+1장) | 12초 (+2장) |
| 따름 (15초) | 15초 (+0장) | 16.5초 (+1장) | 못 뽑음 | 21초 (+4장) | 15초 (+0장) | 15초 (+0장) |
| 마시기 시작 (23초) | 22.5초 (정시) | 못 뽑음 | 22.5초 (정시) | 24초 (+1장) | 22.5초 (정시) | 못 뽑음 |
| 컵을 싱크대에 넣음 (42초) | 43.5초 (+1장) | 43.5초 (+1장) | 못 뽑음 | 45초 (+2장) | 46.5초 (+3장) | 46.5초 (+3장) |

### 사진 AI가 그 관계를 처음 답한 시각 (1회차 / 2회차)

| 관계 | C 27B v1 | B 9B v1 | C v2 | B v2 |
|---|---|---|---|---|
| 자세 sitting_on (9~11초) | 6초 / 10.5초 | 12초 / 10.5초 | 10.5초 / 10.5초 | 12초 / 7.5초 |
| 따름 pouring_into (15~17초) | 15초 / 15초 | 19.5초 / 19.5초 | 15초 / 15초 | 15초 / 16.5초 |
| 마시기 drinking_from·mouth_on (23~27초) | 22.5초 / 22.5초 | 24초 / 24초 | 22.5초 / 22.5초 | 22.5초 / 24초 |
