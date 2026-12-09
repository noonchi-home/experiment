#!/bin/bash
# 간격 실험 보충(12-09, 사후): 한 조건의 사진 AI 결과는 그대로 두고 키워드 거르기만 바꿔 우리 키워드로 3번 다시 묻고 채점.
#   JUDGE_APP=<앱 사본 폴더> bash supp_filter.sh <조건 폴더> <인정·끝 초> <바라봄 아닌 줄 끝 초> <새 폴더> [바라봄 줄 끝 초]   (OPENROUTER_API_KEY는 환경변수로만)
#   바라봄 줄 끝 초를 주면 줄 시작(인정)과 바라봄 줄 끝을 따로 정한다(안 주면 인정·끝 초와 같음).
# 판정 AI를 부르는 때가 키워드와 상관없는 조건(2초마다·2.5초마다)에만 쓴다. 기본 거르기는 0.5 1.0(keywords_rules.py).
set -u
HERE=$(cd "$(dirname "$0")" && pwd)
P=$HERE/../pilot
PY=$HERE/../../../../runtime/pilot-venv/Scripts/python.exe
SRC=$(cd "$1" && pwd); SEC=$2; BODY=$3; OUT=$4; GAZE=${5:-$2}
rm -rf "$OUT"; mkdir -p "$OUT"; OUT=$(cd "$OUT" && pwd)
cp -r "$SRC"/{gpu.csv,info.json,judges.jsonl,photos.jsonl,raw} "$OUT"/
cd "$P" && "$PY" -c "
import sys, json
import keywords_rules as k
s, b, g = float(sys.argv[1]), float(sys.argv[2]), float(sys.argv[4]); k.START_S, k.END_S, k.BODY_END_S = s, g, b
step = json.load(open(sys.argv[3] + '/info.json'))['photo_every']
import accuracy
print('인정', s, '초 =', k.photos(s, step), '장, 바라봄 끝', g, '초 =', k.photos(g, step), '장, 바라봄 아닌 줄 끝', b, '초 =', k.photos(b, step), '장', accuracy.sheets(sys.argv[3])[1])
" "$SEC" "$BODY" "$OUT" "$GAZE" || exit 1
for i in 1 2 3; do node --import tsx judge_run.ts "$JUDGE_APP" "$OUT/acc/sheet-ours.jsonl" "$OUT/acc/answers-ours-$i.jsonl" --answer lines --max-tokens 600 > "$OUT/acc/log-ours-$i.txt" 2>&1 & done
wait
"$PY" accuracy.py score "$OUT"
