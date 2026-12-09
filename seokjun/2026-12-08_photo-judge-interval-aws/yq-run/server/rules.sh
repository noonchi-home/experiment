#!/bin/bash
# Qwen에게 YOLO와 같은 키워드 뜻·같은 사진(0.5초마다 99장)으로 묻기(서버, 12-09). setup.sh 뒤에: python -I ssm.py server/rules.sh 900
B=s3://judge-size-tmp-20261203212755/pilot/yq
W=/srv/pilot/yq
log(){ echo "[$(date +%T)] $*"; }
. /srv/pilot/venv/bin/activate
mkdir -p $W/rules && cd $W/rules
aws s3 cp $B/rules-in/ . --recursive --only-show-errors
log "묻기 시작"
python qwen_rules.py ask $W/vids/kw-water2.mp4 y-r1-photos.jsonl http://127.0.0.1:8001/v1 /root/yq-key.txt answers.jsonl
log "답 속 열쇠 $(grep -c -F -f /root/yq-key.txt answers.jsonl)번(0이어야)"
aws s3 cp answers.jsonl $B/rules-out/answers.jsonl --only-show-errors
log RULES-DONE
