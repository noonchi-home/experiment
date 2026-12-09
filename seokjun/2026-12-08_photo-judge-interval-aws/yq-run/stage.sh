#!/bin/bash
# 사진 읽기 비교 올려 두기(이 PC → S3 pilot/yq, 12-09): 앱(main 666cefb9 묶음 + 패치 2개 + 화면 빌드)·코드·판단 글·영상 kw-water2와 md5 목록.
# 열쇠 없음.   UI_DIST=<666cefb9로 빌드한 ui/dist> bash stage.sh
set -euo pipefail
B=s3://judge-size-tmp-20261203212755/pilot/yq
HERE=$(cd "$(dirname "$0")" && pwd)
X=$HERE/..
WT=$(cd "$X/../../.." && pwd)
R=$WT/runtime
A="aws --profile team --region ap-northeast-2"
UI=${UI_DIST:?UI_DIST=<666cefb9로 빌드한 ui/dist 폴더>}
T=$(mktemp -d)
trap 'rm -rf "$T"' EXIT
mkdir -p "$T/code" "$T/vids" "$T/fsm"
git -C "$WT" archive -o "$T/app.tar" 666cefb9
tar -czf "$T/ui-dist.tgz" -C "$UI" .
cp "$X"/pilot/{judge-app,qwen-app}.patch "$T/"
cp "$X"/pilot/{common,run_models,live_speed,stalls}.py "$X"/pilot/{judge_run,judge_prompt}.ts "$T/code/"
cp "$X/answers/fsm.json" "$T/fsm/photo-fsm.json"
cp "$X/../judge-model-size-2026-12-03/answer-fsm.json" "$T/fsm/answer-fsm.json"
cp "$HERE"/server/*.sh "$T/"
cp "$R/pilot-out/judge/speed-prompts-10-p0.5.json" "$T/"
cp "$R/pilot-videos/kw-water2.mp4" "$T/vids/"
(cd "$T" && find . -type f | sed 's#^\./##' | sort | xargs md5sum | sed 's/ \*/  /' > manifest.md5)
$A s3 cp "$T" $B --recursive --only-show-errors
echo "올림: $(wc -l < "$T/manifest.md5")개 + md5 목록"
