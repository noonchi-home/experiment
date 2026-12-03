#!/bin/bash
# Order of the run on the AWS server (g6e.2xlarge, L40S 46 GB), as executed on 2026-12-03.
# Model keys are read from root-only files; no key value appears here or in any log.
# The team's own vLLM (port 8000) was stopped during the run and is not part of this experiment.

serve() { # name port model served-name gpu-util
  docker run -d --name "$1" --gpus all --ipc=host -p 127.0.0.1:$2:8000 \
    -v /srv/noonchi/hf:/root/.cache/huggingface vllm/vllm-openai:v0.17.0 \
    --model "$3" --served-model-name "$4" --max-model-len 32768 --gpu-memory-utilization "$5" \
    --max-num-seqs 16 --limit-mm-per-prompt '{"image":6}' --reasoning-parser qwen3 \
    --api-key "$(cat /root/exp-keys.txt)"
}

# 1. Photo stage: YOLO (CPU) + photo model Qwen3.5-9B, 5 videos x 3 runs
serve exp-9b 8001 Qwen/Qwen3.5-9B q9 0.55
serve exp-4b 8002 Qwen/Qwen3.5-4B q4 0.35
for r in 1 2 3; do
  for c in "water kitchen" "water2 kitchen" "sink kitchen" "tv living" "reenter kitchen"; do
    set -- $c
    bash run-kw.sh "$1" "$2" /srv/exp/results/kw/r$r/$1
  done
done

# 2. Judges 9B and 4B (both loaded, asked one at a time); exam = run 1 of the photo stage
bash run-judge.sh 9b 8001 q9
bash run-judge.sh 4b 8002 q4
docker rm -f exp-9b exp-4b

# 3. Judges 27B and 35B-A3B (FP8), each alone on the GPU
serve exp-27b 8001 Qwen/Qwen3.5-27B-FP8 q27 0.92
bash run-judge.sh 27b 8001 q27
docker rm -f exp-27b
serve exp-35b 8001 Qwen/Qwen3.5-35B-A3B-FP8 q35 0.92
bash run-judge.sh 35b-a3b 8001 q35
docker rm -f exp-35b
