# 더한 셈 (자동 생성, code/extra.mts)

기본 점수는 `summary.md`(RULES.md 규칙). 여기 숫자는 실험 뒤에 더한 셈이고, 기본 점수를 바꾸지 않는다.

## ① 같은 사진 3번에 답이 바뀐 칸 (정답 있는 칸만, 답 비움 = unknown/없음도 값 하나)

| 방식 | 바뀐 칸 / 채점 칸 | 자세 | 병 들기 | 따르기 | 마시기 | 컵 자리 |
|---|---|---|---|---|---|---|
| F27 | 4 / 149 | 0 | 0 | 0 | 0 | 4 |
| F9 | 17 / 149 | 2 | 2 | 4 | 2 | 7 |
| S27 | 1 / 149 | 0 | 0 | 0 | 0 | 1 |
| S9 | 32 / 149 | 5 | 4 | 3 | 10 | 10 |

바뀐 칸 전부 (1회 → 2회 → 3회):

**F27** (4칸)
- f04(4.5초) 컵 자리: in_hand → on_table → on_table (정답 in_hand)
- f06(7.5초) 컵 자리: in_hand → on_table → in_hand (정답 on_table)
- f11(15초) 컵 자리: in_hand → on_table → on_table (정답 on_table)
- f15(21초) 컵 자리: on_table → not_visible → in_hand (정답 on_table)

**F9** (17칸)
- f06(7.5초) 자세: standing → standing → sitting (정답 standing)
- f10(13.5초) 병 들기: yes → no → yes (정답 yes)
- f10(13.5초) 따르기: yes → no → no (정답 no)
- f11(15초) 병 들기: yes → yes → no (정답 yes)
- f11(15초) 따르기: no → yes → no (정답 yes)
- f11(15초) 컵 자리: on_table → in_hand → on_table (정답 on_table)
- f13(18초) 따르기: yes → no → yes (정답 no)
- f13(18초) 컵 자리: on_table → not_visible → in_hand (정답 on_table)
- f14(19.5초) 따르기: no → yes → yes (정답 no)
- f14(19.5초) 컵 자리: on_table → on_table → in_hand (정답 on_table)
- f15(21초) 컵 자리: on_table → on_table → in_hand (정답 on_table)
- f18(25.5초) 마시기: yes → no → yes (정답 yes)
- f18(25.5초) 컵 자리: in_hand → on_table → in_hand (정답 in_hand)
- f21(30초) 마시기: yes → no → no (정답 no)
- f21(30초) 컵 자리: in_hand → on_table → in_hand (정답 on_table)
- f22(31.5초) 컵 자리: on_table → in_hand → on_table (정답 on_table)
- f23(33초) 자세: standing → sitting → standing (정답 standing)

**S27** (1칸)
- f05(6초) 컵 자리: on_table → in_hand → on_table (정답 on_table)

**S9** (32칸)
- f03(3초) 마시기: no → no → yes (정답 no)
- f04(4.5초) 자세: sitting → standing → unknown (정답 standing)
- f04(4.5초) 컵 자리: in_hand → in_hand → unknown (정답 in_hand)
- f06(7.5초) 자세: standing → standing → sitting (정답 standing)
- f06(7.5초) 컵 자리: on_table → on_table → not_visible (정답 on_table)
- f07(9초) 마시기: no → yes → no (정답 no)
- f07(9초) 컵 자리: on_table → in_hand → on_table (정답 on_table)
- f08(10.5초) 컵 자리: on_table → on_table → unknown (정답 on_table)
- f10(13.5초) 병 들기: no → no → yes (정답 yes)
- f11(15초) 따르기: no → yes → yes (정답 yes)
- f12(16.5초) 병 들기: yes → no → yes (정답 yes)
- f12(16.5초) 따르기: yes → no → yes (정답 yes)
- f12(16.5초) 컵 자리: on_table → in_hand → on_table (정답 on_table)
- f13(18초) 병 들기: yes → no → yes (정답 yes)
- f13(18초) 따르기: no → no → yes (정답 no)
- f13(18초) 컵 자리: on_table → unknown → on_table (정답 on_table)
- f14(19.5초) 컵 자리: on_table → on_table → unknown (정답 on_table)
- f16(22.5초) 병 들기: no → yes → no (정답 no)
- f17(24초) 자세: standing → sitting → sitting (정답 sitting)
- f17(24초) 마시기: no → yes → no (정답 yes)
- f18(25.5초) 컵 자리: on_table → on_table → in_hand (정답 in_hand)
- f21(30초) 마시기: no → no → yes (정답 no)
- f21(30초) 컵 자리: on_table → on_table → in_hand (정답 on_table)
- f23(33초) 마시기: yes → no → no (정답 no)
- f24(34.5초) 마시기: no → no → yes (정답 no)
- f24(34.5초) 컵 자리: on_table → in_hand → in_hand (정답 in_hand)
- f25(36초) 마시기: yes → no → no (정답 no)
- f27(39초) 마시기: yes → no → no (정답 no)
- f28(40.5초) 자세: standing → unknown → standing (정답 standing)
- f28(40.5초) 마시기: yes → no → no (정답 no)
- f31(45초) 자세: unknown → standing → standing (정답 standing)
- f31(45초) 마시기: yes → no → no (정답 no)

## ② 트리거: 고른 것 하나 = 사건 하나로 다시 세기

기본 규칙(창 안에서 같은 이름이면 잡음)에서는 같은 이름 사건(put down cup@18·@28, picked up cup@12·@22·@32)의 창이 겹치면 한 번 고른 것이 두 사건으로 세질 수 있다. 여기서는 시간 순으로 사건마다 아직 안 쓴 고름 하나만 쓴다.

| 방식 | 기본(회차별) | 한 고름 = 한 사건(회차별) |
|---|---|---|
| F27 | 7 · 6 · 7 (평균 6.7) | 7 · 6 · 7 (평균 6.7) |
| F9 | 6 · 7 · 8 (평균 7) | 6 · 7 · 8 (평균 7) |
| O27 | 5 (평균 5) | 5 (평균 5) |
| O9 | 8 (평균 8) | 7 (평균 7) |
| S27 | 10 · 10 · 10 (평균 10) | 9 · 9 · 9 (평균 9) |
| S9 | 8 · 7 · 6 (평균 7) | 8 · 7 · 6 (평균 7) |

## ③ 속도: 따라가기(처리량)와 늦게 나옴(지연)

사진은 1.5초마다 한 장. 처리량 = 동시 16개로 보낸 단계의 걸린 시간 ÷ 호출 수(서버가 한 장을 소화하는 평균 간격). 지연 = 한 장을 혼자 보냈을 때 답이 올 때까지.

| 단계 | 방식 | 호출 | 걸린 시간 | 처리량(초/장) |
|---|---|---|---|---|
| describe | F27,O27,S27 r1 | 99 | 343초 | 3.46 |
| describe | F27,S27 r2,3 | 132 | 137초 | 1.04 |
| describe | F9,O9,S9 r1 | 99 | 134초 | 1.35 |
| describe | F9,S9 r2,3 | 132 | 60초 | 0.45 |
| interpret | F27,F9 r1,2,3 | 198 | 26초 | 0.13 |
| trigger | F27,F9,O27,O9,S27,S9 r1 | 198 | 389초 | 1.97 |
| trigger | F27,F9,S27,S9 r2,3 | 264 | 397초 | 1.50 |

사건 → 트리거 확정까지 대략 시간(초). 사진 설명·해석은 혼자 보낸 값(태그 lat), 트리거 판단은 본 실행(14줄 동시)에서 한 번 부른 평균. 「사건이 사진에 드러날 때까지」는 기본 표의 평균 지연(영상 시간).

| 방식 | 사건이 드러날 때까지 | 사진 설명 | 해석(F) | 트리거 판단 | 합계(대략) |
|---|---|---|---|---|---|
| F27 | 0.3 | 10.5 | 1.4 | 11.9 | 24.1 |
| F9 | 1.7 | 3.2 | 1.4 | 11.8 | 18.1 |
| O27 | 0.6 | 66.7 | - | 11.6 | 78.9 |
| O9 | 3 | 15.8 | - | 11.8 | 30.6 |
| S27 | 1.9 | 7.6 | - | 11.6 | 21.1 |
| S9 | 2.3 | 4.9 | - | 11.7 | 18.9 |

서버가 사진 한 장에 쓰는 GPU 시간(초) = 한 장 비용 ÷ 시간당 값. 동시 16 본 실행의 걸린 시간을 방식별 호출 시간 비율로 나눈 값이라 대략이다. 사진이 1.5초마다 오므로 합계가 1.5초를 넘으면 지금 설정의 GPU 한 대로는 카메라 1대를 실시간으로 못 따라간다(추정). 27B와 9B는 한 GPU에 같이 못 올리므로(한 번에 모델 하나) F9·S9·O9도 트리거(27B)용 서버가 따로 있어야 한다.

| 방식 | 설명(+해석) | 트리거 | 합계 | 1.5초 대비 |
|---|---|---|---|---|
| F27 | 1.62 | 1.68 | 3.30 | 2.2배 |
| F9 | 0.76 | 1.66 | 2.42 | 1.6배 |
| O27 | 6.85 | 1.95 | 8.81 | 5.9배 |
| O9 | 2.64 | 1.98 | 4.62 | 3.1배 |
| S27 | 1.07 | 1.63 | 2.71 | 1.8배 |
| S9 | 0.45 | 1.66 | 2.11 | 1.4배 |

트리거 판단 한 번: 입력 평균 2059토큰, 출력 평균 89토큰(최대 144).

## ④ 1시간 영상(1.5초마다 한 장 = 2,400장) 비용

summary.md의 한 장 비용(설명 + F는 해석)과 트리거 비용을 2,400배. GPU 서버 시간당 $2.75652 기준. 서버를 꽉 채워 쓴다고 본 값이다. 합계가 $2.76을 넘으면 GPU 한 대가 1시간 안에 못 끝낸다는 뜻이기도 하다(위 표).

| 방식 | 설명(+해석) | 트리거 | 합계 |
|---|---|---|---|
| F27 | $2.97 | $3.08 | $6.06 |
| F9 | $1.40 | $3.05 | $4.46 |
| O27 | $12.59 | $3.59 | $16.18 |
| O9 | $4.85 | $3.64 | $8.49 |
| S27 | $1.97 | $3.00 | $4.97 |
| S9 | $0.83 | $3.04 | $3.87 |
