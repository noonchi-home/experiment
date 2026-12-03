#!/bin/bash
# 서버에서 root로: bash live-check.sh <간격ms> <장수> <시험지 폴더(…/cells/iXXXX/nN/r1)>
# 같은 GPU에서 사진 AI(영상 5개를 그 간격으로)와 판단 AI(그 칸의 시험지)를 «동시에» 돌려, 둘이 서로를 얼마나 느리게 하는지 잰다.
# 판단 AI는 미리 만든 시험지를 읽는다(사진 단계의 실시간 글이 아니다). 목적은 GPU를 같이 쓸 때의 속도 변화다.
set -u
iv=$1; n=$2; src=$3
out=/srv/exp/results/live/i$iv; ex=/srv/exp/cells/live/i$iv/n$n/r1
rm -rf $out $ex; mkdir -p $out $ex
cp $src/exam.json $ex/exam.json; chown -R ubuntu:ubuntu /srv/exp/cells/live /srv/exp/results/live 2>/dev/null
echo "live start $(date +%T)"
sudo -u ubuntu -H bash -c "cd /srv/exp/judge && export PATH=/opt/node22/bin:/usr/bin:/bin && export EXP_KEY=\"\$(cat /home/ubuntu/.exp-key)\" && npx tsx scripts/judge-size/judge-closed.ts --exam $ex/exam.json --out $ex/judge.jsonl --model q35 --base http://127.0.0.1:8001/v1 --key-env EXP_KEY --extra '{\"temperature\":0}' --timeout-s 600 > $ex/judge.log 2>&1; echo judge-done \$(date +%T)" &
for c in "water kitchen" "water2 kitchen" "sink kitchen" "tv living" "reenter kitchen"; do
  set -- $c
  sudo -u ubuntu -H --preserve-env=VLM_MODEL bash /srv/exp/run-interval.sh $1 $2 $out/$1 $iv
done
wait
echo "live done $(date +%T)"
