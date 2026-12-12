# 측정 꾸러미 이미지: 측정 코드, SQLite 저장소, YOLO 부하 프로그램이 모두 이 이미지에서 돈다.
# 빌드는 저장소 맨 위 폴더에서: docker build -f scripts/graphdb-bench/docker/Dockerfile -t graphdb-bench:v2 .
FROM node:22.15.0-bookworm-slim

# 측정 코드가 형제 컨테이너(Neo4j, 부하)를 다루려면 Docker 명령 하나가 필요하다
COPY --from=docker:27-cli /usr/local/bin/docker /usr/local/bin/docker

WORKDIR /app

# 윈도우에서 설치한 node_modules는 복사하지 않고(Dockerfile.dockerignore) 리눅스에서 다시 설치한다
COPY package.json package-lock.json ./
RUN npm ci

COPY tsconfig.json ./
COPY src ./src
COPY scripts ./scripts
COPY tests ./tests
