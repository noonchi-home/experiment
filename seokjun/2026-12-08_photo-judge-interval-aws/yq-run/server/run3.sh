#!/bin/bash
# 지금 Qwen 다시 재기(서버, start.sh run3, 12-09): 최신 main 6f9b1761 + 키워드 실험 모드 끔(장면 그래프로 물음). kw-water2를 Qwen 2초로 3번. YOLO는 다시 돌리지 않는다(앞 결과 그대로).
# 판정 AI는 셋 다 같은 0.5초 판단 글을 2초마다(live_speed.py). 실행마다 S3 out/에 올린다. 다시 묻기가 남아서 서버는 끄지 않는다.
B=s3://judge-size-tmp-20261203212755/pilot/yq
W=/srv/pilot/yq
OUT=$W/out-3
P=$W/exp/photo-yolo-keywords/pilot
KEY=/root/yq-key.txt UKEY=/home/ubuntu/.yq-key
log(){ echo "[$(date +%T)] $*"; }
. /srv/pilot/venv/bin/activate && export HOME=/root PYTHONPATH=$P
mkdir -p $OUT   # 12-09: 끝난 실행은 건너뛴다(done 표시), 다시 돌려도 앞 결과를 지우지 않는다

judge(){ (cd /srv/pilot/models && python $P/live_speed.py --videos $W/vids --prompts $W/speed-prompts-10-p0.5.json --key-file $KEY --judge fixed2 --only kw-water2 "$@"); }
jfail(){ grep -c '"error": "' "$1" 2>/dev/null; }
up(){ aws s3 cp $OUT/$1 $B/out-3/$1 --recursive --only-show-errors; }

y(){   # y <이름>
  [ -f $OUT/$1/judges.jsonl ] && { log "$1 이미 끝남, 건너뜀"; return 0; }
  log "$1 시작(YOLO 0.5초)"
  judge --photo-every 0.5 --out $OUT/$1 > $OUT/$1.log 2>&1; rc=$?
  mv $OUT/$1.log $OUT/$1/run.log 2>/dev/null || true
  log "$1 끝 rc=$rc 사진 $(wc -l < $OUT/$1/photos.jsonl) 판단 $(wc -l < $OUT/$1/judges.jsonl) 판단 실패 $(jfail $OUT/$1/judges.jsonl)"
  up $1
}

q(){   # q <이름> <사진 AI 간격 ms>
  [ -f $OUT/$1/kw-water2.keywords.jsonl ] && { log "$1 이미 끝남, 건너뜀"; return 0; }
  d=$OUT/$1; mkdir -p $d && chown ubuntu:ubuntu $d
  log "$1 시작(Qwen ${2}ms)"
  nvidia-smi --query-gpu=timestamp,memory.used,utilization.gpu --format=csv,noheader,nounits -lms 200 > $d/gpu.csv & smi=$!
  sudo -u ubuntu -H env PATH=/opt/node22/bin:/usr/bin:/bin CHROME=/usr/bin/google-chrome VLM_BASE_URL=http://127.0.0.1:8001/v1 VLM_MODEL=q35 \
    VLM_EXTRA_BODY='{"chat_template_kwargs":{"enable_thinking":false}}' VLM_RAW_LOG=$d/raw.jsonl VLM_FRAME_MS=$2 \
    bash -c "cd $W/app && VLM_API_KEY=\"\$(cat $UKEY)\" exec timeout 300 node --import tsx scripts/keyword-video.ts --clip kw-water2.mp4 --every 2000 --tail 12 --out $d/kw-water2.keywords.md" > $d/run.log 2>&1 &
  kv=$!
  for i in $(seq 1 900); do grep -q "재생 시작" $d/run.log && break; kill -0 $kv 2>/dev/null || break; sleep 0.1; done
  judge --photo-every 0 --out $d/judge > $d/judge.log 2>&1; jr=$?
  wait $kv; rc=$?
  kill $smi 2>/dev/null
  # 멈춤 조건(12-09 고침): 보낸 사진 중 절반 넘게 실패(시간 초과·형식·오류)일 때. 동시 4장 제한으로 보내지 않은 사진(cap)은 main 동작이라 실패로 안 센다
  read ok all cap <<< "$(python3 -c "
import json,sys
r=[json.loads(l) for l in open(sys.argv[1]) if l.strip()]
p=[x for x in r if x.get('kind')=='photo']
print(sum(x.get('result')=='ok' for x in p), len(p), sum(x.get('result')=='cap' for x in p))" $d/raw.jsonl 2>/dev/null || echo '0 0 0')"
  sent=$((all - cap))
  log "$1 끝 rc=$rc 판정 rc=$jr 글 $(wc -l < $d/kw-water2.keywords.jsonl 2>/dev/null) 사진 AI 성공 $ok/$all(보낸 것 $sent, 동시 제한으로 안 보냄 $cap) 판단 $(wc -l < $d/judge/judges.jsonl) 판단 실패 $(jfail $d/judge/judges.jsonl)"
  up $1
  [ "$rc" = 0 ] && [ "$sent" -gt 0 ] && [ $(((sent - ok) * 2)) -le "$sent" ]
}

# 예열(12-09): 첫 사진 요청은 서버가 답 형식(strict json_schema) 준비를 해야 하는데, CPU가 꽉 찬 실행 중에는 10초 안에 못 끝내 사진 27장이 모두 실패했다(decisions.md).
# 측정 전에 같은 형식의 요청을 한 번 보내 둔다(YOLO도 모델을 띄운 뒤에 잰다).
aws s3 cp $B/warmup.json $W/warmup.json --only-show-errors
log "사진 AI 예열: $(curl -s -m 120 -o /dev/null -w '%{http_code} %{time_total}s' -H @/root/yq-auth.hdr -H 'Content-Type: application/json' --data-binary @$W/warmup.json http://127.0.0.1:8001/v1/chat/completions)"
for r in 1 2 3; do
  q q2-r$r 2000 || { log "멈춤: q2-r$r 실행기 실패 또는 사진 AI 절반 넘게 실패"; tail -5 $OUT/q2-r$r/run.log; break; }
  # 첫 번은 장면 그래프로 물었는지 확인: 답에 "relations" 칸이 있어야 한다(옛 꼴은 household·observations). 12-09 고침: 최신 main은 tv_attention 칸이 앞에 와서 «맨 앞이 relations»로 보면 안 됨
  if [ $r = 1 ]; then
    g=$(python3 -c "
import json,sys
c=[json.loads(l) for l in open(sys.argv[1]) if l.strip()]
c=[x for x in c if x.get('kind')=='call' and x.get('ok')]
print(sum('\"relations\"' in x['text'] for x in c), sum('observations' in x['text'] for x in c), len(c))" $OUT/q2-r1/raw.jsonl)
    log "답 꼴 확인(장면 그래프 / 옛 꼴 / 성공한 답): $g"
    set -- $g; [ "$1" -gt 0 ] && [ "$2" = 0 ] || { log "멈춤: 장면 그래프 답이 아님"; break; }
  fi
done
log "결과 속 열쇠 $(grep -rlF -f $KEY $OUT | wc -l)개 파일(0이어야)"
log RUN-DONE
aws s3 cp $W/run3.log $B/run-3.log --only-show-errors
