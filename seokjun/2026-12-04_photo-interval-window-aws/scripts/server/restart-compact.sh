#!/bin/bash
# 서버에서 root로: 35B-A3B 서버를 «답 JSON에 공백 금지(disable_any_whitespace)»를 켜고 다시 띄운다. 그 밖의 설정은 all-kw35.sh와 같다.
set -u
docker rm -f exp-35b >/dev/null 2>&1 || true
docker run -d --name exp-35b --gpus all --ipc=host -p 127.0.0.1:8001:8000 -v /srv/noonchi/hf:/root/.cache/huggingface vllm/vllm-openai:v0.17.0 \
  --model Qwen/Qwen3.5-35B-A3B-FP8 --served-model-name q35 --max-model-len 32768 --gpu-memory-utilization 0.92 --max-num-seqs 16 \
  --limit-mm-per-prompt '{"image":6}' --reasoning-parser qwen3 --structured-outputs-config '{"backend": "xgrammar", "disable_any_whitespace": true}' --api-key $(cat /root/exp-keys.txt) >/dev/null
for i in $(seq 1 120); do [ "$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:8001/health)" = "200" ] && { echo "35b ready after $((i*10))s"; break; }; sleep 10; done
docker ps --format '{{.Names}} {{.Status}}' | grep exp-35b
