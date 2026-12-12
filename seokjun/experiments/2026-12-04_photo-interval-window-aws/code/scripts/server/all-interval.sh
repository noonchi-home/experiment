#!/bin/bash
# 서버에서 root로: nohup bash /srv/exp/all-interval.sh > /srv/exp/all-interval.log 2>&1 &
# 간격 4개 × 3번 × 영상 5개. 시간대 차이가 한 간격에 몰리지 않게 «번 → 간격 → 영상» 차례로 돈다.
export VLM_MODEL=q35
echo "interval sweep start $(date +%T)"
for r in 1 2 3; do
  for iv in 2000 1500 1000 500; do
    for c in "water kitchen" "water2 kitchen" "sink kitchen" "tv living" "reenter kitchen"; do
      set -- $c
      sudo -u ubuntu -H --preserve-env=VLM_MODEL bash /srv/exp/run-interval.sh $1 $2 /srv/exp/results/interval/i$iv/r$r/$1 $iv
    done
    echo "r$r i$iv done $(date +%T)"
  done
done
echo ALLINTERVAL-DONE
