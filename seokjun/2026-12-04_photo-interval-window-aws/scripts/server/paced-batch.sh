#!/bin/bash
# 서버에서 root로: bash paced-batch.sh <이름> "<간격 ms 목록>"   예: bash paced-batch.sh off "2000 1500 1000"
set -u
label=$1
for iv in $2; do
  bash /srv/exp/live-paced.sh $label $iv
done
echo "BATCH-DONE $label $(date +%T)"
