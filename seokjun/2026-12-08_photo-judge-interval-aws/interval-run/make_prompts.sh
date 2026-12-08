#!/bin/bash
# 간격 실험 GPU 판단 글 만들기(이 PC, 돈 0, 12-09): 사진 간격마다 키워드(0.1초는 최종 prep-r7, 0.2·0.5·1초는 그 간격 사진만으로 다시)
# → 로봇이 알게 된 시각(known)부터 줄이 보이는 0.1초마다 판단 글 → 지시문을 붙인 글(judge_dump.ts) speed-prompts-10-p<간격>.json.
#   JUDGE_APP=<앱 사본 폴더> bash make_prompts.sh
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
P=$HERE/../pilot
R=$HERE/../../../../runtime/pilot-out
PY=$HERE/../../../../runtime/pilot-venv/Scripts/python.exe
MAIN=${JUDGE_APP:?JUDGE_APP=<앱 사본 폴더>}
cd "$P"
"$PY" interval_keywords.py "$R/interval-kw" 0.2 0.5 1.0
for X in 0.1 0.2 0.5 1.0; do
  kw=$R/interval-kw/p$X; [ "$X" = 0.1 ] && kw=$R/prep-r7
  "$PY" judge_text.py --keywords ours --known --every 0.1 --kw "$kw" --out "$R/judge/speed-sheet-10-p$X.jsonl"
  npx --no-install tsx judge_dump.ts "$MAIN" "$R/judge/speed-sheet-10-p$X.jsonl" "$R/judge/speed-prompts-10-p$X.json"
done
