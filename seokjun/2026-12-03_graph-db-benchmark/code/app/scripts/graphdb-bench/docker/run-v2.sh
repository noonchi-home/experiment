#!/usr/bin/env bash
# 2판 측정 전체 순서. 단계 이름을 인자로 주면 그 단계만 돈다(여러 개 가능):
#   bash scripts/graphdb-bench/docker/run-v2.sh build up gen seed1 explain seed2 seed3 yolo sweep summary copy restore
#   bash scripts/graphdb-bench/docker/run-v2.sh all
# explain은 seed1 바로 뒤에 돌린다(Neo4j에 seed1의 12달 자료가 든 동안만 Neo4j 계획이 맞다).
# up은 Docker 메모리를 비우려고 따로 켜 둔 Neo4j(noonchi-neo4j-bench)가 돌고 있으면 끈다.
# restore가 그것을 다시 켠다(all은 끝에 restore까지 한다. 단계를 따로 돌렸으면 끝에 restore를 직접 돌린다).
# 저장소 맨 위 폴더에서 돌린다. 환경변수 GRAPHDB_BENCH_MODELS(모델 폴더)가 있어야 한다.
# 실행 폴더는 볼륨 안 /work/runs/<날짜_시각>-v2-<이름>이고, 고른 이름은 /work/runs/v2-index.txt(이름=폴더)에 적어
# 단계를 따로 돌려도 뒷 단계가 찾는다.
set -euo pipefail
# Windows Git Bash가 /work/... 인자를 윈도 경로로 바꾸지 않게 한다
export MSYS_NO_PATHCONV=1

if [ -z "${GRAPHDB_BENCH_MODELS:-}" ]; then
  echo "GRAPHDB_BENCH_MODELS가 없다: yolo26s-seg.onnx, yolo26n-pose.onnx가 있는 폴더를 이 환경변수에 적고 다시 돌린다." >&2
  exit 1
fi

COMPOSE=(docker compose -f scripts/graphdb-bench/docker/compose.yaml)
BENCH=("${COMPOSE[@]}" exec -T bench npx tsx scripts/graphdb-bench)
INDEX=/work/runs/v2-index.txt
GEN=/work/gen
SWEEP=("2g 1g" "1g 512m" "512m 256m")

# 볼륨 안에서 명령을 돌린다
in_bench() { "${COMPOSE[@]}" exec -T bench "$@"; }

# 이름의 실행 폴더를 고른다: 색인에 이미 있으면 그것, 없으면 새로 정해 적는다
run_dir() {
  local name=$1 found
  found=$(in_bench sh -c "touch $INDEX; grep '^$name=' $INDEX | tail -1 | cut -d= -f2- || true") || return 1
  if [ -z "$found" ]; then
    found="/work/runs/$(date +%Y-%m-%d_%H%M)-v2-$name"
    in_bench sh -c "mkdir -p /work/runs && echo '$name=$found' >> $INDEX" || return 1
  fi
  echo "$found"
}
# 이번에 새로 돌리는 단계는 새 폴더를 쓴다(앞 줄을 지우고 다시 정한다)
fresh_dir() {
  local name=$1
  in_bench sh -c "mkdir -p /work/runs && touch $INDEX && { grep -v '^$name=' $INDEX > $INDEX.tmp || true; } && mv $INDEX.tmp $INDEX" || return 1
  run_dir "$name"
}

neo4j_up() { # 힙 페이지캐시
  NEO4J_HEAP=$1 NEO4J_PAGECACHE=$2 "${COMPOSE[@]}" up -d --force-recreate neo4j
}

step_build() { docker build -f scripts/graphdb-bench/docker/Dockerfile -t graphdb-bench:v2 .; }

# 따로 켜 둔 Neo4j 컨테이너 이름
OLD_NEO4J=noonchi-neo4j-bench

step_up() {
  # Docker 메모리가 빠듯해서(7.8GB) 따로 켜 둔 Neo4j를 끈다. 끌 때 120초까지 기다린다
  if [ "$(docker inspect -f '{{.State.Running}}' "$OLD_NEO4J" 2>/dev/null || true)" = "true" ]; then
    docker stop -t 120 "$OLD_NEO4J" || return 1
    echo "$OLD_NEO4J를 껐다. 측정이 끝나면 'docker start $OLD_NEO4J'로 다시 켠다(restore 단계가 한다)."
  fi
  "${COMPOSE[@]}" up -d neo4j bench || return 1
  "${COMPOSE[@]}" create load
}

# 끈 Neo4j 컨테이너를 다시 켠다(없거나 이미 돌고 있으면 아무것도 안 한다)
step_restore() {
  if [ "$(docker inspect -f '{{.State.Running}}' "$OLD_NEO4J" 2>/dev/null || true)" = "false" ]; then
    docker start "$OLD_NEO4J" && echo "$OLD_NEO4J를 다시 켰다."
  else
    echo "$OLD_NEO4J: 다시 켤 것이 없다(없거나 이미 돌고 있다)."
  fi
}

step_gen() {
  for s in 1 2 3; do
    in_bench npx tsx scripts/graphdb-bench/generate.ts --seed "$s" --days 365 --out "$GEN/seed$s" || return 1
  done
}

step_seed1() {
  local d; d=$(fresh_dir seed1) || return 1
  "${BENCH[@]}/run.ts" --gen "$GEN/seed1" --out "$d" --months 3,6,9,12 --neo4j-fresh --cond idle
}

step_explain() {
  local d; d=$(run_dir seed1) || return 1
  "${BENCH[@]}/explain.ts" --gen "$GEN/seed1" --out "$d" --months 12
}

step_seed2() {
  local d; d=$(fresh_dir seed2) || return 1
  "${BENCH[@]}/run.ts" --gen "$GEN/seed2" --out "$d" --months 12 --neo4j-fresh --cond idle
}

step_seed3() {
  local d; d=$(fresh_dir seed3) || return 1
  "${BENCH[@]}/run.ts" --gen "$GEN/seed3" --out "$d" --months 12 --neo4j-fresh --cond idle
}

step_yolo() {
  local d; d=$(fresh_dir yolo) || return 1
  "${BENCH[@]}/run.ts" --gen "$GEN/seed1" --out "$d" --months 12 --neo4j-fresh --load --qs A,B,H
}

step_sweep() {
  # 도중에 실패해도 Neo4j를 본 설정(힙 2g, 페이지 캐시 1g)으로 되돌리고, 실패는 그대로 알린다
  local status=0
  ( sweep_loop ) || status=$?
  neo4j_up 2g 1g
  return "$status"
}

sweep_loop() {
  local cfg heap pc name d
  for cfg in "${SWEEP[@]}"; do
    read -r heap pc <<<"$cfg"
    name="neo4j-$heap-$pc"
    neo4j_up "$heap" "$pc" || exit 1
    d=$(fresh_dir "$name") || exit 1
    "${BENCH[@]}/run.ts" --gen "$GEN/seed1" --out "$d" --stores neo4j --months 12 --neo4j-fresh --cond "$name" || exit 1
  done
}

# 색인의 이름=폴더 줄들
index_lines() { in_bench cat "$INDEX"; }

step_summary() {
  local runs out="/work/runs/v2-summary.md"
  runs=$(index_lines | tr -d '\r' | paste -sd, -)
  in_bench npx tsx scripts/graphdb-bench/summary.ts --runs "$runs" --out "$out"
}

step_copy() {
  mkdir -p runs/graphdb
  local line folder lines
  lines=$(index_lines | tr -d '\015') || return 1
  while IFS= read -r line; do
    folder=${line#*=}
    docker cp "gb-bench:$folder" runs/graphdb/
  done <<<"$lines"
  docker cp gb-bench:/work/runs/v2-summary.md runs/graphdb/ 2>/dev/null || true
  docker cp gb-bench:/work/runs/v2-index.txt runs/graphdb/
}

# 재기 단계가 하나 실패해도 종합 보고서·복사·Neo4j 다시 켜기는 한다. 실패는 끝에 종료 코드로 알린다
# (|| 가 걸린 줄 안에서는 set -e가 꺼지므로 단계마다 && 로 잇는다)
step_all() {
  local status=0
  { step_build && step_up && step_gen && step_seed1 && step_explain && step_seed2 && step_seed3 && step_yolo && step_sweep; } || status=$?
  step_summary || status=$?
  step_copy || status=$?
  step_restore || status=$?
  return "$status"
}

if [ $# -eq 0 ]; then
  echo "사용법: run-v2.sh <단계>… (build up gen seed1 explain seed2 seed3 yolo sweep summary copy restore all)" >&2
  exit 1
fi
for step in "$@"; do
  case $step in
    build|up|gen|seed1|explain|seed2|seed3|yolo|sweep|summary|copy|restore|all) "step_$step" ;;
    *) echo "모르는 단계: $step" >&2; exit 1 ;;
  esac
done
