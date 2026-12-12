#!/bin/bash
# 지켜보기(서버): python -I ssm.py server/status.sh 60 run|ask
W=/srv/pilot/yq
echo "== 진행"; tail -8 $W/$1.log
echo "== GPU $(nvidia-smi --query-gpu=memory.used,utilization.gpu --format=csv,noheader)"
echo "== 판정 AI $(docker ps --format '{{.Names}} {{.Status}}' | grep exp-35b || echo 없음)"
echo "== 디스크 남음 $(df -h /srv | tail -1 | awk '{print $4}')"
