#!/bin/bash
# 사진 읽기 비교 서버 준비(SSM, 12-09): python -I ssm.py server/setup.sh 1500 <안전 꺼짐 분>
# 받기 → md5 확인 → 앱 풀고 패치·화면·패키지 연결 → 실행기가 뜨는지 → vLLM 켜기 → 열쇠 확인(없이 401·있으면 200·기록 속 0번).
# 열쇠는 파일로만 다룬다(docker --env-file, curl -H @파일, 앱은 환경변수). 명령 인자·화면에 열쇠 글자를 내지 않는다.
set -uo pipefail
B=s3://judge-size-tmp-20261203212755/pilot/yq
W=/srv/pilot/yq
P=$W/exp/photo-yolo-keywords/pilot
KEY=/root/yq-key.txt ENVF=/root/yq-vllm.env HDR=/root/yq-auth.hdr UKEY=/home/ubuntu/.yq-key
log(){ echo "[$(date +%T)] $*"; }
fail(){ log "실패: $*"; exit 1; }

shutdown -h +"${1:-150}" >/dev/null 2>&1 && log "안전 꺼짐 ${1:-150}분 뒤 예약(끝나면 finish.sh가 바로 끔)"
rm -rf $W && mkdir -p $W && cd $W || fail "작업 폴더"
aws s3 cp $B/ . --recursive --only-show-errors --exclude 'out/*' --exclude 'out-*' --exclude 'ask-*' --exclude 'vllm.log' --exclude 'sheets/*' --exclude 'answers/*' --exclude '*.log' || fail "S3 받기"
md5sum -c --quiet manifest.md5 || fail "받은 파일이 이 PC 것과 다름"
log "받은 파일 $(wc -l < manifest.md5)개, 이 PC 것과 같음"

mkdir app && tar -xf app.tar -C app || fail "앱 풀기"
(cd app && for p in judge-app qwen-app; do [ -s ../$p.patch ] || continue; patch -p1 -s < ../$p.patch || exit 1; done) || fail "패치"   # 빈 패치는 건너뜀(12-09 최신 main)
mkdir -p app/ui/dist && tar -xzf ui-dist.tgz -C app/ui/dist || fail "화면 풀기"
[ -d /srv/exp/kw/node_modules ] || fail "패키지 폴더(/srv/exp/kw/node_modules) 없음"
cmp -s app/package-lock.json /srv/exp/kw/package-lock.json || fail "package-lock이 12-04 앱과 다름"
ln -s /srv/exp/kw/node_modules app/node_modules
mkdir -p app/runtime/videos && cp vids/kw-water2.mp4 app/runtime/videos/
mkdir -p $P $W/exp/photo-yolo-keywords/answers $W/exp/judge-model-size-2026-12-03
echo '{"type":"module"}' > $W/exp/package.json && cp code/* $P/ && cp fsm/photo-fsm.json $W/exp/photo-yolo-keywords/answers/fsm.json && cp fsm/answer-fsm.json $W/exp/judge-model-size-2026-12-03/answer-fsm.json
chown -R ubuntu:ubuntu $W/app
u=$(cd $W/app && sudo -u ubuntu -H env PATH=/opt/node22/bin:/usr/bin:/bin timeout 120 node --import tsx scripts/keyword-video.ts 2>&1 | grep -c "쓰는 법")
[ "$u" = 1 ] || fail "Qwen 실행기가 뜨지 않음"
log "앱 준비: node $(/opt/node22/bin/node -v), $(/usr/bin/google-chrome --version 2>&1 | head -1), 실행기 뜸"

umask 077
[ -s $KEY ] || openssl rand -hex 16 > $KEY
{ printf 'VLLM_API_KEY='; cat $KEY; } > $ENVF
{ printf 'Authorization: Bearer '; cat $KEY; } > $HDR
install -o ubuntu -g ubuntu -m 600 $KEY $UKEY
docker rm -f exp-35b >/dev/null 2>&1 || true
log "vLLM 켜기"
docker run -d --name exp-35b --gpus all --ipc=host -p 127.0.0.1:8001:8000 --env-file $ENVF \
  -v /srv/noonchi/hf:/root/.cache/huggingface vllm/vllm-openai:v0.17.0 \
  --model Qwen/Qwen3.5-35B-A3B-FP8 --served-model-name q35 --max-model-len 16384 --gpu-memory-utilization 0.86 \
  --max-num-seqs 16 --max-num-batched-tokens 8192 --limit-mm-per-prompt '{"image":6}' --reasoning-parser qwen3 >/dev/null || fail "vLLM 시작"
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
log "GPU 메모리 $(nvidia-smi --query-gpu=memory.used,memory.total --format=csv,noheader)"
log SETUP-OK
