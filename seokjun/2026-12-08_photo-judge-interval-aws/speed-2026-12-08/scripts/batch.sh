cat > /srv/pilot/speed/batch-run.sh <<'EOB'
#!/bin/bash
B=s3://judge-size-tmp-20261203212755/pilot/speed
log(){ echo "[$(date +%T)] $*"; }
cd /srv/pilot/models && . /srv/pilot/venv/bin/activate && export HOME=/root PYTHONPATH=/srv/pilot/speed/code
run(){ name=$1; shift
  log "$name start"
  python /srv/pilot/speed/code/live_speed.py --videos /srv/pilot/speed/vids --prompts /srv/pilot/speed/speed-prompts.json \
    --key-file /root/speed-key.txt --out /srv/pilot/speed/out/$name "$@" > /srv/pilot/speed/out/$name.log 2>&1
  log "$name end rc=$?"; grep -E "^kw-" /srv/pilot/speed/out/$name.log | tail -4
  aws s3 cp /srv/pilot/speed/out/$name $B/out/$name --recursive --only-show-errors; aws s3 cp /srv/pilot/speed/out/$name.log $B/out/$name.log --only-show-errors
}
mkdir -p /srv/pilot/speed/out
run base-photo0.1 --photo-every 0.1 --judge off
run base-judge-continuous --photo-every 0 --judge continuous
run base-judge-fixed2 --photo-every 0 --judge fixed2
for p in 0.1 0.2 0.5 1.0; do for j in continuous fixed2 fixed2.5 change; do run p$p-$j --photo-every $p --judge $j; done; done
log SPEED-DONE
aws s3 cp /srv/pilot/speed/batch.log $B/out/batch.log --only-show-errors
docker rm -f exp-35b >/dev/null 2>&1; rm -f /root/speed-key.txt
shutdown -h now
EOB
chmod +x /srv/pilot/speed/batch-run.sh
nohup /srv/pilot/speed/batch-run.sh > /srv/pilot/speed/batch.log 2>&1 &
sleep 20; cat /srv/pilot/speed/batch.log
