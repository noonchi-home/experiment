sed -i 's/VLM_MODEL=q9 /VLM_MODEL=${VLM_MODEL:-q9} /' /srv/exp/run-kw.sh
grep -c 'VLM_MODEL:-q9' /srv/exp/run-kw.sh
cat > /srv/exp/all-kw35.sh <<'EOA'
#!/bin/bash
docker rm -f exp-35b >/dev/null 2>&1 || true
docker run -d --name exp-35b --gpus all --ipc=host -p 127.0.0.1:8001:8000 -v /srv/noonchi/hf:/root/.cache/huggingface vllm/vllm-openai:v0.17.0 \
  --model Qwen/Qwen3.5-35B-A3B-FP8 --served-model-name q35 --max-model-len 32768 --gpu-memory-utilization 0.92 --max-num-seqs 16 \
  --limit-mm-per-prompt '{"image":6}' --reasoning-parser qwen3 --api-key $(cat /root/exp-keys.txt) >/dev/null
for i in $(seq 1 120); do [ "$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:8001/health)" = "200" ] && { echo "35b ready after $((i*10))s"; break; }; sleep 10; done
export VLM_MODEL=q35
echo "warmup start $(date +%T)"
sudo -u ubuntu -H --preserve-env=VLM_MODEL bash /srv/exp/run-kw.sh water kitchen /srv/exp/results/warmup35/water
for r in 1 2 3; do
  for c in "water kitchen" "water2 kitchen" "sink kitchen" "tv living" "reenter kitchen"; do
    set -- $c
    sudo -u ubuntu -H --preserve-env=VLM_MODEL bash /srv/exp/run-kw.sh $1 $2 /srv/exp/results/kw35/r$r/$1
  done
  echo "round $r done $(date +%T)"
done
echo ALL35-DONE
EOA
chmod +x /srv/exp/all-kw35.sh
mkdir -p /srv/exp/results/kw35 /srv/exp/results/warmup35; chown -R ubuntu:ubuntu /srv/exp/results/kw35 /srv/exp/results/warmup35
nohup bash /srv/exp/all-kw35.sh > /srv/exp/all-kw35.log 2>&1 &
sleep 3; cat /srv/exp/all-kw35.log; echo launched
