#!/bin/bash
# 사진 읽기 비교 올려 두기(이 PC → S3 pilot/yq, 12-09): 앱(main 666cefb9 묶음 + 패치 2개 + 화면 빌드)·코드·판단 글·영상 kw-water2와 md5 목록.
# 열쇠 없음.   UI_DIST=<그 판으로 빌드한 ui/dist> [APP=<앱 커밋, 기본 666cefb9> QWEN_PATCH=<실행기 패치>] bash stage.sh
# 12-09 지금 Qwen 다시 재기: APP=6f9b1761 QWEN_PATCH=pilot/qwen-scene.patch(키워드 실험 모드 끔) — judge-app.patch는 빈 파일로 올려 setup이 건너뛰게 한다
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
APP=${APP:-666cefb9}
git -C "$WT" archive -o "$T/app.tar" "$APP"
tar -czf "$T/ui-dist.tgz" -C "$UI" .
if [ "$APP" = 666cefb9 ]; then cp "$X"/pilot/{judge-app,qwen-app}.patch "$T/"; else : > "$T/judge-app.patch"; cp "$X/${QWEN_PATCH:?QWEN_PATCH}" "$T/qwen-app.patch"; fi
cp "$X"/pilot/{common,run_models,live_speed,stalls}.py "$X"/pilot/{judge_run,judge_prompt}.ts "$T/code/"
cp "$X/answers/fsm.json" "$T/fsm/photo-fsm.json"
cp "$X/../judge-model-size-2026-12-03/answer-fsm.json" "$T/fsm/answer-fsm.json"
cp "$HERE"/server/*.sh "$T/"
cp "$R/pilot-out/judge/speed-prompts-10-p0.5.json" "$T/"
cp "$R/pilot-videos/kw-water2.mp4" "$T/vids/"
(cd "$T" && find . -type f | sed 's#^\./##' | sort | xargs md5sum | sed 's/ \*/  /' > manifest.md5)
$A s3 cp "$T" $B --recursive --only-show-errors
echo "올림: $(wc -l < "$T/manifest.md5")개 + md5 목록"
