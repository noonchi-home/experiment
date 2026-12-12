#!/bin/bash
# 간격 실험 보충(12-09, 사후): «새 줄 생기면» 조건의 사진 AI 결과로 키워드 거르기를 바꾸고, 부르는 시각을 모의로 셈해(pilot/change_sim.py)
# 우리 키워드로 3번 다시 묻고 채점.
#   JUDGE_APP=<앱 사본 폴더> bash supp_change_sim.sh <새 줄 생기면 조건 폴더> <인정·끝 초> <바라봄 아닌 줄 끝 초> <새 폴더>
set -u
HERE=$(cd "$(dirname "$0")" && pwd)
P=$HERE/../pilot
PY=$HERE/../../../../runtime/pilot-venv/Scripts/python.exe
SRC=$(cd "$1" && pwd); SEC=$2; BODY=$3; OUT=$4
mkdir -p "$OUT"; OUT=$(cd "$OUT" && pwd)
cd "$P" && "$PY" change_sim.py "$SRC" "$SEC" "$BODY" "$OUT" || exit 1
for i in 1 2 3; do node --import tsx judge_run.ts "$JUDGE_APP" "$OUT/acc/sheet-ours.jsonl" "$OUT/acc/answers-ours-$i.jsonl" --answer lines --max-tokens 600 > "$OUT/acc/log-ours-$i.txt" 2>&1 & done
wait
"$PY" accuracy.py score "$OUT"
