#!/bin/bash
# run.sh(또는 ask.sh)를 뒤에서 띄운다(SSM이 기다리지 않게): python -I ssm.py server/start.sh 90 run|ask <이름>
W=/srv/pilot/yq
cd $W && setsid nohup bash $1.sh "${@:2}" > $1.log 2>&1 < /dev/null &
sleep 45
cat $W/$1.log
