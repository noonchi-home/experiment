# 측정 꾸러미 (Docker)

측정 코드·SQLite 저장소(`bench`), Neo4j(`neo4j`), YOLO 부하(`load`)를 한 네트워크의 리눅스 컨테이너로 돌린다.
**이 노트북 숫자는 실제 서버 숫자가 아니다.**

## 켜는 순서

저장소 맨 위 폴더에서 한다.

1. 모델 폴더를 환경변수에 적는다. `yolo26s-seg.onnx`, `yolo26n-pose.onnx`가 들어 있는 폴더다.
   `load` 서비스에만 쓰지만, 컴포즈는 파일 전체를 읽을 때 이 값을 확인하므로 `neo4j`·`bench`만 켤 때도 꼭 있어야 한다(없으면 오류).
   - PowerShell: `$env:GRAPHDB_BENCH_MODELS = "<모델 폴더>"`
   - bash: `export GRAPHDB_BENCH_MODELS="<모델 폴더>"`
2. 이미지 빌드: `docker build -f scripts/graphdb-bench/docker/Dockerfile -t graphdb-bench:v2 .`
3. 측정·Neo4j 켜기: `docker compose -f scripts/graphdb-bench/docker/compose.yaml up -d neo4j bench`
4. 부하 컨테이너 만들기(켜지는 않는다. 측정 코드가 `docker start`/`docker stop`으로 켜고 끈다): `docker compose -f scripts/graphdb-bench/docker/compose.yaml create load`
5. 측정: `docker compose -f scripts/graphdb-bench/docker/compose.yaml exec bench npx tsx scripts/graphdb-bench/run.ts …`
6. 끄기: `docker compose -f scripts/graphdb-bench/docker/compose.yaml down` (볼륨은 남는다. 지우려면 `-v`)

## 설정

- Neo4j 메모리: `NEO4J_HEAP`(힙, 기본 2g), `NEO4J_PAGECACHE`(페이지 캐시, 기본 1g). 힙은 처음 크기와 최대 크기를 같게 준다.
- 이름: 컴포즈 프로젝트 `graphdb-bench`, 컨테이너 `gb-neo4j`·`gb-bench`·`gb-load`, 작업 볼륨 `graphdb-bench_gb-work`(`/work`에 붙음).
- `bench`는 Docker 소켓(`/var/run/docker.sock`)으로 형제 컨테이너를 다룬다.
- `neo4j` 서비스는 포트를 밖으로 열지 않는다. `bench`가 컴포즈 네트워크로 `bolt://gb-neo4j:7687`에 붙는다.
