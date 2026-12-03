# 실행 순서 (GPU 서버, 3회 구성)

규칙은 `RULES.md`. 코드는 지훈 Mac에서 서버 API로 부른다. 서버 조작은 AWS CLI(`--profile noonchi-gpu --region ap-northeast-2`) + SSM.
결과는 `out/`(회차마다 새 파일, 있으면 멈춤). 모든 단계는 「3장 먼저 → 확인 → 본 실행」.

## 0. 준비 (Mac)
```bash
cd jihoon/2026-12-03_ontology-vs-freetext-27b-9b   # 사진 33장은 data/frames에 따로 넣는다(저장소에 없음, PR #6 README 참고)
export PATH=/opt/homebrew/opt/node@22/bin:$PATH
TSX=~/Desktop/소웨공/오케스트레이션/noonchi-kw/node_modules/.bin/tsx
export LLM_BASE_URL=http://<서버 주소>:8000/v1                                         # 저장소에 적지 않는다
export LLM_API_KEY=$(awk '$1=="SJH"{print $2}' ~/.config/noonchi-gpu/api_keys.txt)   # 찍지 않는다
caffeinate -dimsu &   # 실행 중 Mac 잠들지 않게
```
- 팀원에게 실행 시간 동안 API 사용 금지 공지.
- 서버 켜기: `aws ec2 start-instances --instance-ids <인스턴스 ID> …` → 약 7분 뒤 `curl -s $LLM_BASE_URL/../health` 200. 서버를 켜면 마지막 모델(q27)이 자동으로 뜬다.
- 미리 부르기: 아무 요청 한 번(첫 요청은 30~50초).
- vLLM 기본 샘플링 값 기록: 서버 `docker logs vllm 2>&1 | grep -i "sampling\|generation config"` → `out/server-27b.txt`.

## 1. 27B 사진 설명
```bash
$TSX code/describe.mts --arms F27,O27,S27 --reps 1 --tag test --only 6,14,22      # 3장 시험 → out/describe-test-* 확인
$TSX code/describe.mts --arms F27,O27,S27 --reps 1                                  # 본 실행 1회차
$TSX code/describe.mts --arms F27,S27 --reps 2,3                                    # 2·3회차
$TSX code/describe.mts --arms F27,O27,S27 --reps 1 --tag lat --conc 1 --only 5,11,17,23,29,32   # 혼자 시간
```
확인: 성공 수, O·S JSON(`summarize` 형식 깨짐 표), `finish`, 출력 토큰.

## 2. 9B로 교체 → 사진 설명 + 줄글 해석
서버: `/srv/noonchi/swap.sh q9` (READY까지), 미리 부르기, 샘플링 값 기록 → `out/server-9b.txt`.
```bash
$TSX code/describe.mts --arms F9,O9,S9 --reps 1 --tag test --only 6,14,22
$TSX code/interpret.mts --arms F27,F9 --reps 1 --tag test
$TSX code/describe.mts --arms F9,O9,S9 --reps 1
$TSX code/describe.mts --arms F9,S9 --reps 2,3
$TSX code/interpret.mts --arms F27,F9 --reps 1,2,3
$TSX code/describe.mts --arms F9,O9,S9 --reps 1 --tag lat --conc 1 --only 5,11,17,23,29,32
$TSX code/interpret.mts --arms F27,F9 --reps 1 --tag lat --conc 1
```

## 3. 27B로 교체 → 트리거
서버: `/srv/noonchi/swap.sh q27`, 미리 부르기.
```bash
$TSX code/trigger.mts --arms F27,F9,O27,O9,S27,S9 --reps 1 --only-first 3   # 시험 → out/trigger-test-*
$TSX code/trigger.mts --arms F27,F9,O27,O9,S27,S9 --reps 1 &                 # 1회차 6개와
$TSX code/trigger.mts --arms F27,F9,S27,S9 --reps 2,3 &                       # 2·3회차 8개를 같이(14개 ≤ 동시 16)
wait
```

## 4. 마무리
- 서버 **중지**(`aws ec2 stop-instances …`, `stopped` 확인). 켠 시각·끈 시각을 `out/server-time.txt`에.
- `$TSX code/summarize.mts` → `out/summary.md`.
- 팀원에게 API 다시 써도 된다고 알림.

## 시험(가짜 서버)
돈 없이 흐름만 볼 때: 가짜 OpenAI 서버를 띄우고 `LLM_BASE_URL=http://127.0.0.1:18000/v1 OUT_DIR=<임시 폴더>`로 같은 명령. 12-03에 전체 흐름 통과.
