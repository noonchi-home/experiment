#!/bin/bash
# 서버에서 ubuntu로 실행: run-judge.sh <이름> <포트> <모델 이름>
# 시험지(1번째 판 판단 글)로 예열 5문제(버림) → 3번 푼다. 판단 AI 제한 시간 600초(결정 28), 온도 0(계획), 생각 끔.
set -u
name=$1; port=$2; model=$3
J=/srv/exp/judge; R=/srv/exp/results/judge
mkdir -p $R
export PATH=/opt/node22/bin:/usr/bin:/bin
export EXP_KEY="$(cat /home/ubuntu/.exp-key)"
cd $J
if [ ! -f $R/exam.json ]; then
  mkdir -p $R/exam-src
  for c in water water2 sink tv reenter; do cp /srv/exp/results/kw/r1/$c/kw-$c-slow15.keywords.jsonl /srv/exp/results/kw/r1/$c/kw-$c-slow15.keywords.world.jsonl $R/exam-src/; done
  python3 scripts/judge-size/build_exam.py $R/exam-src $R/exam.json > $R/exam-build.log 2>&1
  python3 -c "import json; d=json.load(open('$R/exam.json')); json.dump(d[:5], open('$R/warm-exam.json','w'))"
fi
run() { npx tsx scripts/judge-size/judge-closed.ts --exam "$1" --out "$2" --model "$model" --base http://127.0.0.1:$port/v1 --key-env EXP_KEY --extra '{"temperature":0}' --timeout-s 600 >> $R/$name.log 2>&1; }
rm -f $R/$name-warm.jsonl; run $R/warm-exam.json $R/$name-warm.jsonl
for i in 1 2 3; do
  rm -f $R/$name-r$i.jsonl
  nvidia-smi --query-gpu=timestamp,utilization.gpu,memory.used --format=csv,noheader -l 1 > $R/$name-r$i-gpu.csv 2>/dev/null &
  g=$!
  run $R/exam.json $R/$name-r$i.jsonl
  kill $g 2>/dev/null
done
echo "$name done"
