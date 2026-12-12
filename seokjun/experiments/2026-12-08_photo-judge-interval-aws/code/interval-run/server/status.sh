#!/bin/bash
# 지켜보기(서버): python ssm.py server/status.sh 60 dry|full
W=/srv/pilot/interval
echo "== 진행"; tail -6 $W/run-$1.log
echo "== 끝난 조건 $(grep -c ' 끝 rc=' $W/run-$1.log)개, rc 0 아님 $(grep ' 끝 rc=' $W/run-$1.log | grep -vc ' rc=0 ')개"
echo "== 지금 조건 기록 끝"; c=$(ls -t $W/out-$1/*.log 2>/dev/null | head -1); [ -n "$c" ] && tail -3 "$c" | cut -c1-200
echo "== GPU $(nvidia-smi --query-gpu=memory.used,utilization.gpu --format=csv,noheader)"
echo "== 판정 AI $(docker ps --format '{{.Names}} {{.Status}}' | grep exp-35b || echo 없음)"
echo "== 디스크 남음 $(df -h /srv | tail -1 | awk '{print $4}')"
