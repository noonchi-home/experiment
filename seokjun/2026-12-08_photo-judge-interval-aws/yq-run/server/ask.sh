#!/bin/bash
# 사진 읽기 비교 2단계(서버, start.sh가 뒤에서 띄움, 12-09): S3 sheets/의 시험지마다 같은 서버 판정 AI(vLLM q35)에 3번 묻는다(8개씩 나란히).
# 판정 코드는 앱(main 666cefb9 + judge-app.patch) 그대로(judge_run.ts --vllm). 답은 S3 answers/에.
B=s3://judge-size-tmp-20261203212755/pilot/yq
W=/srv/pilot/yq
P=$W/exp/photo-yolo-keywords/pilot
KEY=/root/yq-key.txt
log(){ echo "[$(date +%T)] $*"; }
export PATH=/opt/node22/bin:/usr/bin:/bin
cd $W && rm -rf sheets answers && mkdir answers && aws s3 cp $B/sheets sheets --recursive --only-show-errors
log "시험지 $(ls sheets | wc -l)개 × 3번 시작"
cd $W/app
n=0
for s in $W/sheets/*.jsonl; do b=$(basename $s .jsonl); for i in 1 2 3; do
  node --import tsx $P/judge_run.ts $W/app $s $W/answers/$b-$i.jsonl --answer lines --max-tokens 600 --vllm http://127.0.0.1:8001 --key-file $KEY > $W/answers/$b-$i.log 2>&1 &
  n=$((n + 1)); [ $((n % 8)) = 0 ] && wait
done; done
wait
bad=0
for s in $W/sheets/*.jsonl; do b=$(basename $s .jsonl); for i in 1 2 3; do
  want=$(wc -l < $s); got=$(wc -l < $W/answers/$b-$i.jsonl 2>/dev/null || echo 0)
  [ "$want" = "$got" ] || { log "답 모자람 $b-$i: $got/$want"; tail -2 $W/answers/$b-$i.log; bad=1; }
done; done
log "답 파일 $(ls $W/answers/*.jsonl | wc -l)개, 모자람 $bad, 답 속 열쇠 $(grep -rlF -f $KEY $W/answers | wc -l)개 파일(0이어야)"
aws s3 cp $W/answers $B/answers --recursive --only-show-errors
log ASK-DONE
aws s3 cp $W/ask.log $B/ask.log --only-show-errors
