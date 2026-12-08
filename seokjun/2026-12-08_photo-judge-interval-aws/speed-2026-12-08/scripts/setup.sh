B=s3://judge-size-tmp-20261203212755/pilot/speed
log(){ echo "[$(date +%T)] $*"; }
mkdir -p /srv/pilot/speed && cd /srv/pilot/speed && rm -rf code vids out && aws s3 cp $B/ . --recursive --only-show-errors --exclude 'out/*' && ls -R | head -20
[ -s /root/speed-key.txt ] || (openssl rand -hex 16 > /root/speed-key.txt; chmod 600 /root/speed-key.txt)
docker rm -f exp-35b >/dev/null 2>&1 || true
log "vllm start"
docker run -d --name exp-35b --gpus all --ipc=host -p 127.0.0.1:8001:8000 -v /srv/noonchi/hf:/root/.cache/huggingface vllm/vllm-openai:v0.17.0 \
  --model Qwen/Qwen3.5-35B-A3B-FP8 --served-model-name q35 --max-model-len 16384 --gpu-memory-utilization 0.86 --max-num-seqs 4 \
  --reasoning-parser qwen3 --api-key "$(cat /root/speed-key.txt)" >/dev/null
for i in $(seq 1 90); do [ "$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:8001/health)" = "200" ] && { log "vllm ready after $((i*10))s"; break; }; sleep 10; done
docker logs exp-35b 2>&1 | grep -iE "error|KV cache|memory" | tail -5
nvidia-smi --query-gpu=memory.used --format=csv,noheader
cd /srv/pilot/models && . /srv/pilot/venv/bin/activate && export HOME=/root PYTHONPATH=/srv/pilot/speed/code
log "smoke start"
timeout 300 python /srv/pilot/speed/code/live_speed.py --videos /srv/pilot/speed/vids --prompts /srv/pilot/speed/speed-prompts.json \
  --only kw-tv --photo-every 0.1 --judge fixed2 --key-file /root/speed-key.txt --out /srv/pilot/speed/out/smoke 2>&1 | grep -v -E "Downloading|it/s|B/s|warnings.warn|xFormers" | tail -15
log "smoke end"
cd /srv/pilot/speed/out/smoke && wc -l *.jsonl && python - <<'EOP'
import json, statistics as st
p=[json.loads(l) for l in open("photos.jsonl")]; j=[json.loads(l) for l in open("judges.jsonl")]
print("사진", len(p), "중간 ms", st.median(r["total_ms"] for r in p), "버림", sum(r["dropped_after"] for r in p))
print("판단", len(j), "중간 ms", st.median(r["ms"] for r in j) if j else None, "오류", sum(1 for r in j if r["error"]), "글 토큰", st.median(r["prompt_tokens"] or 0 for r in j) if j else None)
print(j[0]["raw"] if j else None, j[0]["error"] if j else None)
EOP
nvidia-smi --query-gpu=memory.used --format=csv,noheader
