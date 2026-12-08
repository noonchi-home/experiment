#!/bin/bash
# 간격 실험 맞히는 정도(이 PC): 조건 폴더마다 키워드 다시 만들기 → 판정 AI 다시 묻기(우리·정답 키워드 × 3번, 6줄 나란히) → 채점.
#   JUDGE_APP=<앱 사본 폴더> bash acc_run.sh <조건 폴더>...      (OPENROUTER_API_KEY는 환경변수로만)
# 사진이 없는 조건(판정만 기준)은 건너뛴다. 다시 묻기 한 번 약 $0.00028.
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
P=$HERE/../pilot
PY=$HERE/../../../../runtime/pilot-venv/Scripts/python.exe
MAIN=${JUDGE_APP:?JUDGE_APP=<앱 사본 폴더>}
[ -n "${OPENROUTER_API_KEY:-}" ] || { echo "OPENROUTER_API_KEY 없음"; exit 1; }
cd "$P"
bad=0
for c in "$@"; do
  c=$(cd "$c" && pwd)
  [ -d "$c/raw" ] || { echo "$(basename "$c"): 사진 없음, 건너뜀"; continue; }
  echo "== $(basename "$c") $(date +%T)"
  "$PY" accuracy.py sheets "$c" || { echo "키워드·판단 글 실패"; bad=1; continue; }
  [ -s "$c/acc/sheet-ours.jsonl" ] || { echo "판단 없음(사진 AI만), 키워드만 채점"; continue; }
  for s in ours answer; do for i in 1 2 3; do
    npx --no-install tsx judge_run.ts "$MAIN" "$c/acc/sheet-$s.jsonl" "$c/acc/answers-$s-$i.jsonl" --answer lines --max-tokens 600 \
      > "$c/acc/log-$s-$i.txt" 2>&1 &
  done; done
  wait
  for s in ours answer; do for i in 1 2 3; do
    want=$(wc -l < "$c/acc/sheet-$s.jsonl"); got=$(wc -l < "$c/acc/answers-$s-$i.jsonl" 2>/dev/null || echo 0)
    [ "$want" = "$got" ] || { echo "답 모자람 $s-$i: $got/$want"; tail -2 "$c/acc/log-$s-$i.txt"; bad=1; }
  done; done
  "$PY" accuracy.py score "$c" || bad=1
done
exit $bad
