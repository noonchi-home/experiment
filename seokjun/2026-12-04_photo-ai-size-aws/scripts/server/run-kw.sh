#!/bin/bash
# 서버에서 ubuntu로 실행: run-kw.sh <clip: water|water2|sink|tv|reenter> <방> <결과 폴더>
set -u
clip=$1; room=$2; out=$3
mkdir -p "$out"
cd /srv/exp/kw
export PATH=/opt/node22/bin:/usr/bin:/bin CHROME=/usr/bin/google-chrome
export VLM_BASE_URL=http://127.0.0.1:8001/v1 VLM_MODEL=${VLM_MODEL:-q9} VLM_API_KEY="$(cat /home/ubuntu/.exp-key)"
export VLM_EXTRA_BODY='{"chat_template_kwargs":{"enable_thinking":false}}'
export VLM_WINDOW_FRAMES=1 VLM_RAW_LOG="$out/raw.jsonl" KEYWORD_ROOM="$room"
export VLM_MAX_INFLIGHT=64 VLM_TIMEOUT_MS=600000 DETECT_QUEUE_MAX=100000 BRAIN_YOLO_PROVIDER=cpu
date +%s%3N > "$out/started_ms.txt"
nvidia-smi --query-gpu=timestamp,utilization.gpu,memory.used --format=csv,noheader -l 1 > "$out/gpu.csv" 2>/dev/null &
gpu=$!
timeout 900 npx tsx scripts/keyword-video.ts --clip "kw-$clip-slow15.mp4" --every 2000 --out "$out/kw-$clip-slow15.keywords.md" > "$out/run.log" 2>&1
rc=$?
kill $gpu 2>/dev/null
echo "$clip rc=$rc"
exit $rc
