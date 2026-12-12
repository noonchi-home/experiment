#!/bin/bash
# 끝내기(서버): 판정 AI 기록의 열쇠 확인 → 판정 AI 지우기 → 열쇠 파일 지우기 → 끄기.   python -I ssm.py server/finish.sh 120
B=s3://judge-size-tmp-20261203212755/pilot/yq
KEY=/root/yq-key.txt
echo "판정 AI 기록 속 열쇠 $(docker logs exp-35b 2>&1 | grep -c -F -f $KEY)번(0이어야)"
docker logs exp-35b > /tmp/vllm-yq.log 2>&1; aws s3 cp /tmp/vllm-yq.log $B/vllm.log --only-show-errors; rm -f /tmp/vllm-yq.log
docker rm -f exp-35b >/dev/null 2>&1
rm -f $KEY /root/yq-vllm.env /root/yq-auth.hdr /home/ubuntu/.yq-key
echo "열쇠 파일 남음 $(ls $KEY /root/yq-vllm.env /root/yq-auth.hdr /home/ubuntu/.yq-key 2>/dev/null | wc -l)개"
shutdown -h +1 >/dev/null 2>&1; echo "1분 뒤 꺼짐"
