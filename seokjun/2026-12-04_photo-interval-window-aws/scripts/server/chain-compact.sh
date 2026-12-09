#!/bin/bash
# 서버에서 root로(nohup): 끔 1.5초가 끝나면 → 서버를 공백 금지로 다시 띄움 → 예열 1번(버림) → 켬 2초, 1.5초.
while [ ! -f /srv/exp/results/paced/off/i1500/paced_end_ms.txt ]; do sleep 5; done
echo "off done $(date +%T)"
bash /srv/exp/restart-compact.sh
mkdir -p /srv/exp/results/warmup-compact; chown -R ubuntu:ubuntu /srv/exp/results/warmup-compact
echo "warmup start $(date +%T)"
sudo -u ubuntu -H --preserve-env=VLM_MODEL bash /srv/exp/run-interval.sh water kitchen /srv/exp/results/warmup-compact/water 2000
echo "warmup done $(date +%T)"
bash /srv/exp/paced-batch.sh on "2000 1500"
echo "CHAIN-DONE $(date +%T)"
