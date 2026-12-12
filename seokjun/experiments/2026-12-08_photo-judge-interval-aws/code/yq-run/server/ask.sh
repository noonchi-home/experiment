#!/bin/bash
# 다시 묻기(서버, start.sh가 뒤에서 띄움, 12-09): bash ask.sh <이름> — S3 ask-<이름>/sheets/의 시험지마다 같은 서버 판정 AI(vLLM q35)에 3번 묻는다(8개씩 나란히).
# 판정 코드는 앱(main 666cefb9 + judge-app.patch) 그대로(judge_run.ts --vllm). 답은 S3 answers/에.
B=s3://judge-size-tmp-20261203212755/pilot/yq
W=/srv/pilot/yq
P=$W/exp/photo-yolo-keywords/pilot
KEY=/root/yq-key.txt
log(){ echo "[$(date +%T)] $*"; }
[ -f $W/exp/package.json ] || echo '{"type":"module"}' > $W/exp/package.json   # 이 PC는 작업 폴더 package.json이 ESM으로 읽게 함(12-09)
export PATH=/opt/node22/bin:$PATH   # aws는 /usr/local/bin에 있어 PATH를 덮지 않는다(12-09)
X=ask-${1:?이름}
mkdir -p $W/$X && cd $W/$X && mkdir -p answers && aws s3 cp $B/$X/sheets sheets --recursive --only-show-errors
log "시험지 $(ls sheets | wc -l)개 × 3번 시작"
cd $W/app
n=0
for s in $W/$X/sheets/*.jsonl; do b=$(basename $s .jsonl); for i in 1 2 3; do
  node --import tsx $P/judge_run.ts $W/app $s $W/$X/answers/$b-$i.jsonl --answer lines --max-tokens 600 --vllm http://127.0.0.1:8001 --key-file $KEY > $W/$X/answers/$b-$i.log 2>&1 &
  n=$((n + 1)); [ $((n % 8)) = 0 ] && wait
done; done
wait
bad=0
for s in $W/$X/sheets/*.jsonl; do b=$(basename $s .jsonl); for i in 1 2 3; do
  want=$(wc -l < $s); got=$(wc -l < $W/$X/answers/$b-$i.jsonl 2>/dev/null || echo 0)
  [ "$want" = "$got" ] || { log "답 모자람 $b-$i: $got/$want"; tail -2 $W/$X/answers/$b-$i.log; bad=1; }
done; done
log "답 파일 $(ls $W/$X/answers/*.jsonl | wc -l)개, 모자람 $bad, 답 속 열쇠 $(grep -rlF -f $KEY $W/$X/answers | wc -l)개 파일(0이어야)"
aws s3 cp $W/$X/answers $B/$X/answers --recursive --only-show-errors
log ASK-DONE
aws s3 cp $W/ask.log $B/$X/ask.log --only-show-errors
