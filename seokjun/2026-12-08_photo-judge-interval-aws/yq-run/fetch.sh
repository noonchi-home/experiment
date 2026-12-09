#!/bin/bash
# 1단계 결과 받기·정리(이 PC, 12-09): S3 out/ → runtime/pilot-out/yq-2026-12-09, Qwen 글을 영상 초 기준으로(q_text.ts),
# YOLO 키워드·시험지 만들기(yq.py sheets), 뽑은 키워드·속도 문서(yq.py report).   QAPP=<666cefb9 앱 사본(패키지 연결)> bash fetch.sh
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
P=$HERE/../pilot
WT=$(cd "$HERE/../../../.." && pwd)
R=$WT/runtime/pilot-out/yq-2026-12-09
PY=$WT/runtime/pilot-venv/Scripts/python.exe
APP=${QAPP:?QAPP=<앱 사본>}
A="aws --profile team --region ap-northeast-2"
$A s3 cp s3://judge-size-tmp-20261203212755/pilot/yq/out-2 "$R" --recursive --only-show-errors
$A s3 cp s3://judge-size-tmp-20261203212755/pilot/yq/run-2.log "$R/run.log" --only-show-errors || true
for q in "$R"/q*-r*; do
  (cd "$APP" && node --import tsx "$P/q_text.ts" "$APP" "$q/kw-water2.keywords.world.jsonl" "$q/kw-water2.keywords.jsonl" "$q/q-text.jsonl") | sed "s#^#$(basename "$q") #"
done
cd "$P"
export PYTHONDONTWRITEBYTECODE=1 PYTHONUTF8=1
"$PY" yq.py sheets "$R"
"$PY" yq.py report "$R" "$R/결과-키워드-속도.md"
