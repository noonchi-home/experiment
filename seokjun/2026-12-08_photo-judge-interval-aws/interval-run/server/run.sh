#!/bin/bash
# 간격 실험 조건 돌리기(서버). start.sh가 뒤에서 띄운다. 조건마다 S3에 올리고, 끝나면 판정 AI·열쇠를 지우고 서버를 끈다.
#   bash run.sh dry    시범(15번): kw-tv 하나로 판정 방식 다섯 가지·사진 간격 네 가지가 끝까지 도는지
#   bash run.sh full   본 실행(18번, 승인 뒤): 조건 19개 + 반복 확인 2개(interval-conditions.md), 영상 넷
MODE=$1
B=s3://judge-size-tmp-20261203212755/pilot/interval
W=/srv/pilot/interval
OUT=$W/out-$MODE
log(){ echo "[$(date +%T)] $*"; }
cd /srv/pilot/models && . /srv/pilot/venv/bin/activate && export HOME=/root PYTHONPATH=$W/code
mkdir -p $OUT

run(){
  name=$1; shift
  log "$name 시작"
  python $W/code/live_speed.py --videos $W/vids --prompts $W/speed-prompts-9.json --key-file /root/interval-key.txt \
    --out $OUT/$name "$@" > $OUT/$name.log 2>&1
  rc=$?
  j=$OUT/$name/judges.jsonl
  log "$name 끝 rc=$rc 사진 $(cat $OUT/$name/photos.jsonl 2>/dev/null | wc -l) 판단 $(cat $j 2>/dev/null | wc -l) 판단 실패 $(grep -c '"error": "' $j 2>/dev/null)"
  [ $rc = 0 ] || tail -5 $OUT/$name.log
  aws s3 cp $OUT/$name $B/out-$MODE/$name --recursive --only-show-errors
  aws s3 cp $OUT/$name.log $B/out-$MODE/$name.log --only-show-errors
}

if [ "$MODE" = dry ]; then
  for c in "0.1 continuous" "0.2 fixed2" "0.5 fixed2.5" "1.0 change"; do
    set -- $c; run p$1-$2 --only kw-tv --photo-every $1 --judge $2
  done
  run base-photo0.1 --only kw-tv --photo-every 0.1 --judge off
  run base-judge-fixed2 --only kw-tv --photo-every 0 --judge fixed2
elif [ "$MODE" = full ]; then
  run base-photo0.1 --photo-every 0.1 --judge off
  run base-judge-continuous --photo-every 0 --judge continuous
  run base-judge-fixed2 --photo-every 0 --judge fixed2
  for p in 0.1 0.2 0.5 1.0; do for j in continuous fixed2 fixed2.5 change; do run p$p-$j --photo-every $p --judge $j; done; done
  run again-p0.1-continuous --photo-every 0.1 --judge continuous
  run again-p0.2-fixed2 --photo-every 0.2 --judge fixed2
else
  log "모름: $MODE"
fi
log RUN-DONE
aws s3 cp $W/run-$MODE.log $B/run-$MODE.log --only-show-errors
docker rm -f exp-35b >/dev/null 2>&1
rm -f /root/interval-key.txt /root/interval-vllm.env /root/interval-auth.hdr
log "판정 AI 지움, 열쇠 파일 $(ls /root/interval-* 2>/dev/null | wc -l)개 남음, 서버 끔"
aws s3 cp $W/run-$MODE.log $B/run-$MODE.log --only-show-errors
shutdown -h now
