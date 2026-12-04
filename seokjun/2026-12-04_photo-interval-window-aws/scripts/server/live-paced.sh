#!/bin/bash
# 서버에서 root로: bash live-paced.sh <이름> <사진 간격 ms>
# 같은 GPU에서 사진 AI(영상 5개를 그 간격으로)와 판단 AI(그 간격 «5장 칸» 시험지를 2초마다 한 문제씩, 사진 AI가 끝날 때까지 반복)를 같이 돌린다.
# 판단은 실제 로봇처럼 2초 시계에 맞춰 부른다. 늦으면 lagMs에 밀린 시간이 남는다. 판단 시험지는 미리 만든 것(사진 단계의 실시간 글이 아니다).
set -u
label=$1; iv=$2
out=/srv/exp/results/paced/$label/i$iv; ex=/srv/exp/cells/paced/$label/i$iv
rm -rf $out $ex; mkdir -p $out $ex
cp /srv/exp/cells/cells/i$iv/n5/r1/exam.json $ex/exam.json
chown -R ubuntu:ubuntu /srv/exp/results/paced /srv/exp/cells/paced
echo "paced start $label $iv $(date +%T)"
date +%s%3N > $out/paced_start_ms.txt
sudo -u ubuntu -H bash -c "cd /srv/exp/judge && export PATH=/opt/node22/bin:/usr/bin:/bin && export EXP_KEY=\"\$(cat /home/ubuntu/.exp-key)\" && npx tsx scripts/judge-size/judge-closed.ts --exam $ex/exam.json --out $ex/judge.jsonl --model q35 --base http://127.0.0.1:8001/v1 --key-env EXP_KEY --extra '{\"temperature\":0}' --timeout-s 600 --every-ms 2000 --stop-file $ex/stop > $ex/judge.log 2>&1" &
sleep 8
for c in "water kitchen" "water2 kitchen" "sink kitchen" "tv living" "reenter kitchen"; do
  set -- $c
  sudo -u ubuntu -H --preserve-env=VLM_MODEL bash /srv/exp/run-interval.sh $1 $2 $out/$1 $iv
done
touch $ex/stop
wait
date +%s%3N > $out/paced_end_ms.txt
echo "paced done $label $iv $(date +%T)"
