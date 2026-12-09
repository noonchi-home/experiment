#!/bin/bash
# 간격 실험(준비 작업 14번) 서버 준비 — SSM으로 보낸다: python ssm.py server/setup.sh 900 <안전 꺼짐 분>
# 받아 두기 → 받은 파일이 이 PC 것과 같은지 → 판정 AI(vLLM) 켜기 → 열쇠 확인(없이 401·있으면 200·기록에 열쇠 0번) → 끝.
# 열쇠는 파일로만 다룬다: 명령 인자·화면에 열쇠 글자를 내지 않는다(12-08 시작 기록에 찍힌 사고 뒤 바꿈, decisions.md).
set -uo pipefail
B=s3://judge-size-tmp-20261203212755/pilot/interval
W=/srv/pilot/interval
KEY=/root/interval-key.txt ENVF=/root/interval-vllm.env HDR=/root/interval-auth.hdr
log(){ echo "[$(date +%T)] $*"; }
fail(){ log "실패: $*"; exit 1; }

shutdown -h +"${1:-60}" >/dev/null 2>&1 && log "안전 꺼짐 ${1:-60}분 뒤 예약(끝나면 run.sh가 바로 끔)"
mkdir -p $W && cd $W && rm -rf code vids || fail "작업 폴더"
aws s3 cp $B/ . --recursive --only-show-errors --exclude 'out-*' --exclude 'run-*.log' || fail "S3 받기"
md5sum -c --quiet manifest.md5 || fail "받은 파일이 이 PC 것과 다름"
log "받은 파일 $(wc -l < manifest.md5)개, 이 PC 것과 같음"

umask 077
[ -s $KEY ] || openssl rand -hex 16 > $KEY
{ printf 'VLLM_API_KEY='; cat $KEY; } > $ENVF
{ printf 'Authorization: Bearer '; cat $KEY; } > $HDR
docker rm -f exp-35b >/dev/null 2>&1 || true
log "vLLM 켜기"
docker run -d --name exp-35b --gpus all --ipc=host -p 127.0.0.1:8001:8000 --env-file $ENVF \
  -v /srv/noonchi/hf:/root/.cache/huggingface vllm/vllm-openai:v0.17.0 \
  --model Qwen/Qwen3.5-35B-A3B-FP8 --served-model-name q35 --max-model-len 16384 --gpu-memory-utilization 0.86 \
  --max-num-seqs 4 --max-num-batched-tokens 8192 --reasoning-parser qwen3 >/dev/null || fail "vLLM 시작"   # 8192: 글(최대 약 3,600토큰)을 자르지 않음 — 2,048로 자르면 끝 조각이 아주 짧을 때 처음 한 번 약 14초 멈춤(12-09)
ok=
for i in $(seq 1 90); do
  [ "$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:8001/health)" = 200 ] && { ok=1; log "vLLM 준비 $((i * 10))초"; break; }
  docker ps -q -f name=exp-35b | grep -q . || fail "vLLM이 멈춤: $(docker logs exp-35b 2>&1 | grep -iE 'error' | tail -2)"
  sleep 10
done
[ -n "$ok" ] || fail "vLLM 15분 안에 준비 안 됨"

no=$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:8001/v1/models)
yes=$(curl -s -o /dev/null -w '%{http_code}' -H @$HDR http://127.0.0.1:8001/v1/models)
leak=$(docker logs exp-35b 2>&1 | grep -c -F -f $KEY)
log "열쇠 확인: 열쇠 없이 $no(401이어야), 열쇠로 $yes(200이어야), vLLM 기록 속 열쇠 $leak번(0이어야)"
[ "$no" = 401 ] && [ "$yes" = 200 ] && [ "$leak" = 0 ] || fail "열쇠 확인"
docker logs exp-35b 2>&1 | grep -E "KV cache|Maximum concurrency" | tail -2 | cut -c1-160
nb=$(docker logs exp-35b 2>&1 | grep -c "max_num_batched_tokens=8192")   # grep -q는 먼저 끝나 앞 명령이 끊겨 pipefail에 걸림
[ "$nb" -ge 1 ] || fail "판정 AI가 글을 8,192토큰까지 한 번에 처리하게 안 됨"
log "글 자르기: 한 번에 8,192토큰까지(설정 확인)"
log "GPU 메모리 $(nvidia-smi --query-gpu=memory.used,memory.total --format=csv,noheader)"
log SETUP-OK
