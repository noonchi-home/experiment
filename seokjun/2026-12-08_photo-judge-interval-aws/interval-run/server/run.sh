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
rm -rf $OUT && mkdir -p $OUT   # 같은 서버에서 전에 돌린 결과가 섞이지 않게

run(){   # run <이름> <사진 간격(0 = 사진 안 봄)> <판정 방식> [--only 영상]
  name=$1 every=$2 judge=$3; shift 3
  pf=$W/speed-prompts-10-p$every.json; [ "$every" = 0 ] && pf=$W/speed-prompts-10-p0.1.json   # 판단 글은 그 사진 간격의 키워드(12-09)
  log "$name 시작"
  python $W/code/live_speed.py --videos $W/vids --prompts $pf --key-file /root/interval-key.txt --photo-every $every --judge $judge --out $OUT/$name "$@" > $OUT/$name.log 2>&1
  rc=$?
  j=$OUT/$name/judges.jsonl
  log "$name 끝 rc=$rc 사진 $(cat $OUT/$name/photos.jsonl 2>/dev/null | wc -l) 판단 $(cat $j 2>/dev/null | wc -l) 판단 실패 $(grep -c '"error": "' $j 2>/dev/null)"
  [ $rc = 0 ] || tail -5 $OUT/$name.log
  aws s3 cp $OUT/$name $B/out-$MODE/$name --recursive --only-show-errors
  aws s3 cp $OUT/$name.log $B/out-$MODE/$name.log --only-show-errors
}

redo_all(){   # 판정 AI가 멈춘 조건을 한 번 더(12-09 결정, stalls.py). 이름 redo-<조건>, 또 멈춰도 그대로 쓰고 표에 적는다. 많아야 8개
  local n=0 d name s every judge
  for d in $OUT/*/; do
    name=$(basename $d); case $name in redo-*|base-photo*) continue;; esac
    s=$(python $W/code/stalls.py $d/judges.jsonl) || s=0
    [ "$s" -gt 0 ] 2>/dev/null || continue
    [ $n -ge 8 ] && { log "다시 돌릴 조건 8개 넘음 — 안 돌림: $name 멈춤 $s번"; continue; }
    n=$((n+1)); c=${name#again-}
    case $c in base-judge-*) every=0 judge=${c#base-judge-};; *) every=${c#p}; every=${every%%-*}; judge=${c#*-};; esac
    log "$name 판정 AI 멈춤 $s번 → 한 번 더"
    run redo-$name $every $judge "$@"
  done
  log "다시 돌린 조건 $n개"
}

if [ "$MODE" = dry ]; then
  for c in "0.1 continuous" "0.2 fixed2" "0.2 change" "0.5 fixed2.5" "1.0 change"; do
    set -- $c; run p$1-$2 $1 $2 --only kw-tv
  done
  run base-photo0.1 0.1 off --only kw-tv
  run base-judge-fixed2 0 fixed2 --only kw-tv
  redo_all --only kw-tv
elif [ "$MODE" = full ]; then
  run base-photo0.1 0.1 off
  run base-judge-continuous 0 continuous
  run base-judge-fixed2 0 fixed2
  for p in 0.1 0.2 0.5 1.0; do for j in continuous fixed2 fixed2.5 change; do run p$p-$j $p $j; done; done
  run again-p0.1-continuous 0.1 continuous
  run again-p0.2-fixed2 0.2 fixed2
  redo_all
else
  log "모름: $MODE"
fi
log RUN-DONE
aws s3 cp $W/run-$MODE.log $B/run-$MODE.log --only-show-errors
docker logs exp-35b > $W/vllm-$MODE.log 2>&1   # 판정 AI 기록(10초마다 처리량·돌고 있는 요청 수): 느린 판단의 까닭을 보려고(12-09)
n=$(grep -c -F -f /root/interval-key.txt $W/vllm-$MODE.log)
if [ "$n" = 0 ]; then aws s3 cp $W/vllm-$MODE.log $B/vllm-$MODE.log --only-show-errors; log "판정 AI 기록 올림 $(wc -l < $W/vllm-$MODE.log)줄"; else log "판정 AI 기록에 열쇠 ${n}번 — 안 올림"; fi
docker rm -f exp-35b >/dev/null 2>&1
rm -f /root/interval-key.txt /root/interval-vllm.env /root/interval-auth.hdr
log "판정 AI 지움, 열쇠 파일 $(ls /root/interval-* 2>/dev/null | wc -l)개 남음, 서버 끔"
aws s3 cp $W/run-$MODE.log $B/run-$MODE.log --only-show-errors
shutdown -h now
