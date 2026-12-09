#!/bin/bash
# 사용: swap.sh q27 | q9 | stop | status
# 한 번에 vLLM 하나만 띄운다. 모델은 /srv/noonchi/hf(루트 디스크)에 캐시한다.
# vLLM은 서버 안(127.0.0.1:8001)에만 열고, 바깥(8000)은 문지기 nginx(gate)가 /v1/·/health만 넘긴다.
# API 키는 /srv/noonchi/secrets/api_keys.txt ("이름 키" 한 줄씩). 이 스크립트는 키를 출력하지 않는다.
set -euo pipefail
BASE=/srv/noonchi
IMG=vllm/vllm-openai:v0.17.0
NAME_C=vllm
PORT=8001
KEYS_FILE=$BASE/secrets/api_keys.txt
cmd="${1:-status}"

case "$cmd" in
  q27) MODEL=Qwen/Qwen3.5-27B-FP8; SERVED=q27; UTIL=0.92; MAXLEN=32768; MAXSEQ=16 ;;
  q9)  MODEL=Qwen/Qwen3.5-9B;      SERVED=q9;  UTIL=0.90; MAXLEN=32768; MAXSEQ=16 ;;
  restart) # 키를 바꾼 뒤: 지금 떠 있는 모델을 그대로 다시 띄운다
       CUR=$(docker inspect $NAME_C --format '{{range .Args}}{{.}} {{end}}' 2>/dev/null | grep -o -- '--served-model-name [a-z0-9]*' | awk '{print $2}' || true)
       [ -n "$CUR" ] || { echo "no running model"; exit 1; }
       exec "$0" "$CUR" ;;
  stop)   docker rm -f $NAME_C >/dev/null 2>&1 || true; echo stopped; exit 0 ;;
  status) docker ps --filter name=$NAME_C --format '{{.Names}} {{.Status}}'
          docker inspect $NAME_C --format '{{range .Args}}{{.}} {{end}}' 2>/dev/null | grep -o -- '--served-model-name [a-z0-9]*' || true
          curl -s -o /dev/null -w 'health=%{http_code}\n' http://127.0.0.1:$PORT/health || true; exit 0 ;;
  *) echo "usage: $0 q27|q9|restart|stop|status"; exit 1 ;;
esac

KEYS=$(awk 'NF>=2 && $1 !~ /^#/ {print $2}' "$KEYS_FILE")
[ -n "$KEYS" ] || { echo "no keys in $KEYS_FILE"; exit 1; }
docker rm -f $NAME_C >/dev/null 2>&1 || true
# shellcheck disable=SC2086
docker run -d --name $NAME_C --restart unless-stopped --gpus all --ipc=host \
  -p 127.0.0.1:$PORT:8000 \
  -v $BASE/hf:/root/.cache/huggingface \
  $IMG --model "$MODEL" --served-model-name "$SERVED" \
  --max-model-len $MAXLEN --gpu-memory-utilization $UTIL \
  --max-num-seqs $MAXSEQ --limit-mm-per-prompt '{"image":6}' --reasoning-parser qwen3 \
  --api-key $KEYS >/dev/null
echo "started $SERVED ($MODEL); keys=$(echo "$KEYS" | wc -l); waiting for /health (max 20 min)"
for i in $(seq 1 240); do
  if [ "$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:$PORT/health)" = "200" ]; then
    echo "READY after $((i*5))s"; exit 0
  fi
  if [ -z "$(docker ps -q --filter name=$NAME_C)" ]; then echo "CONTAINER EXITED"; docker logs --tail 40 $NAME_C 2>&1 | tail -40; exit 2; fi
  sleep 5
done
echo "TIMEOUT"; docker logs --tail 40 $NAME_C 2>&1 | tail -40; exit 3
