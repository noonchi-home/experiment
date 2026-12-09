#!/bin/bash
# 다시 묻기에서 «연결 실패»(OpenRouter가 120초 안에 답 안 함)가 남은 회차를 고친다(12-09): 앞 회차 답을 그 영상의 첫 실패 앞까지 그대로 넣고
# (judge_run --resume) 나머지만 다시 묻는다. 고친 회차가 줄 수가 같고 실패가 줄었을 때만 바꾸고, 끝에 조건마다 다시 채점(<조건>.rescore.txt).
#   JUDGE_APP=<앱 사본 폴더> bash fix_links.sh <받은 폴더> [최대 시도=3] [ours|answer(정답 키워드 회차)]
set -u
HERE=$(cd "$(dirname "$0")" && pwd)
P=$HERE/../pilot
PY=$HERE/../../../../runtime/pilot-venv/Scripts/python.exe
D=$(cd "$1" && pwd); TRY=${2:-3}; K=${3:-ours}
cd "$P"
for c in "$D"/*/; do
  c=${c%/}; [ -s "$c/acc/sheet-$K.jsonl" ] || continue
  for t in $(seq 1 "$TRY"); do
    bad=$(for i in 1 2 3; do f="$c/acc/answers-$K-$i.jsonl"; [ -f "$f" ] && [ "$(grep -c '연결 실패' "$f")" != 0 ] && echo $i; done)
    [ -z "$bad" ] && break
    echo "[$(date +%T)] $(basename "$c") 고쳐 묻기(${t}번째): 회차 $(echo $bad | tr '\n' ' ')"
    for i in $bad; do
      node --import tsx judge_run.ts "$JUDGE_APP" "$c/acc/sheet-$K.jsonl" "$c/acc/answers-$K-$i.retry.jsonl" --answer lines --max-tokens 600 --resume "$c/acc/answers-$K-$i.jsonl" > "$c/acc/log-$K-$i.retry.txt" 2>&1 &
    done
    wait
    for i in $bad; do
      f="$c/acc/answers-$K-$i.retry.jsonl"; o="$c/acc/answers-$K-$i.jsonl"
      before=$(grep -c '연결 실패' "$o"); after=$(grep -c '연결 실패' "$f")
      echo "  $K-$i 연결 실패 $before → $after ($(tail -1 "$c/acc/log-$K-$i.retry.txt"))"
      if [ "$(wc -l < "$f")" = "$(wc -l < "$c/acc/sheet-$K.jsonl")" ] && [ "$after" -lt "$before" ]; then mv "$f" "$o"; else rm -f "$f"; fi
    done
  done
  for i in 1 2 3; do f="$c/acc/answers-$K-$i.jsonl"; [ -f "$f" ] && n=$(grep -c '연결 실패' "$f") && [ "$n" != 0 ] && echo "  $(basename "$c") $K-$i 아직 연결 실패 $n줄"; done
done
for c in "$D"/*/; do [ -s "$c/acc/sheet-$K.jsonl" ] && "$PY" accuracy.py score "$c" > "${c%/}.rescore.txt" 2>&1; done
echo "[$(date +%T)] 다시 채점 끝"
