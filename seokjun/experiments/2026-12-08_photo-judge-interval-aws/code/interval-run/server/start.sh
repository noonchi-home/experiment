#!/bin/bash
# run.sh를 뒤에서 띄운다(SSM이 기다리지 않게): python ssm.py server/start.sh 60 dry|full
W=/srv/pilot/interval
cd $W && setsid nohup bash run.sh "$1" > run-$1.log 2>&1 < /dev/null &
sleep 30
cat $W/run-$1.log
