#!/bin/bash
# 간격 실험 올려 두기(이 PC → S3 pilot/interval): 코드 4개·서버 글 4개·판단 글 4개(사진 간격마다)·영상 4개와 그 md5 목록.
# 서버 setup.sh가 md5 목록으로 받은 것이 이 PC 것과 같은지 본다. 열쇠 없음.   bash stage.sh
set -euo pipefail
B=s3://judge-size-tmp-20261203212755/pilot/interval
HERE=$(cd "$(dirname "$0")" && pwd)
P=$HERE/../pilot
R=$HERE/../../../../runtime
A="aws --profile team --region ap-northeast-2"
export PYTHONUTF8=1
T=$(mktemp -d)
trap 'rm -rf "$T"' EXIT
mkdir -p "$T/code" "$T/vids"
cp "$P"/{common,run_models,live_speed,stalls}.py "$T/code/"
cp "$HERE"/server/{setup,run,start,status}.sh "$T/"
cp "$R"/pilot-out/judge/speed-prompts-10-p{0.1,0.2,0.5,1.0}.json "$T/"   # 사진 간격마다 판단 글(make_prompts.sh, 12-09)
cp "$R"/pilot-videos/kw-{water2,tv,reenter,s3}.mp4 "$T/vids/"
(cd "$T" && find . -type f | sed 's#^\./##' | sort | xargs md5sum | sed 's/ \*/  /' > manifest.md5)
$A s3 cp "$T" $B --recursive --only-show-errors
echo "올림: $(wc -l < "$T/manifest.md5")개 + md5 목록"
$A s3 ls $B/ --recursive | grep -v '/out-' | awk '{print $3, $4}'
