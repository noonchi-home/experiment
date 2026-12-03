#!/bin/bash
# 서버에서: bash run-cells-judge.sh <목록 파일> <동시에 돌릴 수> [sequential]
# 목록 파일: 한 줄에 칸 판 폴더 하나(…/cells/i2000/n5/r1). 각 폴더의 exam.json을 풀어 judge.jsonl을 쓴다.
# sequential을 주면 끝난 폴더마다 sequential.flag를 둔다(채점이 그 판의 판단 시간만 «혼자»로 쓴다). 동시에 돌리면 판단 시간이 부풀어서 «병렬»이다.
# 판단 AI: 모델 q35, 온도 0, 제한 시간 600초, 생각 끔(12-03과 같음).
set -u
list=$1; par=${2:-4}; seq=${3:-}
export PATH=/opt/node22/bin:/usr/bin:/bin
export EXP_KEY="$(cat /home/ubuntu/.exp-key)" seq
cd /srv/exp/judge
one() {
  d=$1; rm -f "$d/judge.jsonl" "$d/judge.log"
  npx tsx scripts/judge-size/judge-closed.ts --exam "$d/exam.json" --out "$d/judge.jsonl" --model q35 --base http://127.0.0.1:8001/v1 --key-env EXP_KEY --extra '{"temperature":0}' --timeout-s 600 >> "$d/judge.log" 2>&1
  [ -n "$seq" ] && touch "$d/sequential.flag"
  echo "$d done $(date +%T)"
}
export -f one
xargs -a "$list" -P "$par" -I{} bash -c 'one {}'
echo "ALLJUDGE-DONE $(date +%T)"
