# kw-water-slow15.mp4 키워드 글 (2초마다)

## 영상 2.3초
```
21:58:24 start {person}{kitchen}
[ongoing] {person}{kitchen} since 21:58:24 (2s)
```
## 영상 4.4초
```
21:58:24 start {person}{kitchen}
[ongoing] {person}{kitchen} since 21:58:24 (4s)
```
## 영상 6.6초
```
21:58:24 start {person}{kitchen}
[ongoing] {person}{kitchen} since 21:58:24 (6s)
```
## 영상 8.6초
```
21:58:24 start {person}{kitchen}
[ongoing] {person}{kitchen} since 21:58:24 (8s)
```
## 영상 10.7초
```
[ongoing] {person}{kitchen} since 21:58:24 (10s)
```
## 영상 12.8초
```
[ongoing] {person}{kitchen} since 21:58:24 (12s)
```
## 영상 14.8초
```
[ongoing] {person}{kitchen} since 21:58:24 (14s)
```
## 영상 16.9초
```
[ongoing] {person}{kitchen} since 21:58:24 (16s)
```
## 영상 19.0초
```
[ongoing] {person}{kitchen} since 21:58:24 (18s)
```
## 영상 21.1초
```
[ongoing] {person}{kitchen} since 21:58:24 (20s)
```
## 영상 23.1초
```
[ongoing] {person}{kitchen} since 21:58:24 (22s)
```
## 영상 25.2초
```
[ongoing] {person}{kitchen} since 21:58:24 (25s)
```
## 영상 27.3초
```
[ongoing] {person}{kitchen} since 21:58:24 (27s)
```
## 영상 29.3초
```
[ongoing] {person}{kitchen} since 21:58:24 (29s)
```
## 영상 31.4초
```
[ongoing] {person}{kitchen} since 21:58:24 (31s)
```
## 영상 33.4초
```
[ongoing] {person}{kitchen} since 21:58:24 (33s)
```
## 영상 35.6초
```
[ongoing] {person}{kitchen} since 21:58:24 (35s)
```
## 영상 37.7초
```
[ongoing] {person}{kitchen} since 21:58:24 (37s)
```
## 영상 39.9초
```
[ongoing] {person}{kitchen} since 21:58:24 (39s)
```
## 영상 42.0초
```
[ongoing] {person}{kitchen} since 21:58:24 (41s)
```
## 영상 44.0초
```
[ongoing] {person}{kitchen} since 21:58:24 (43s)
```
## 영상 46.1초
```
[ongoing] {person}{kitchen} since 21:58:24 (45s)
```
## 영상 47.9초
```
[ongoing] {person}{kitchen} since 21:58:24 (47s)
```
## 영상 47.9초
```
21:59:12 start {person}{not_visible}{unknown}
21:59:12 end {person}{kitchen}
[ongoing] {person}{not_visible}{unknown} since 21:59:12 (2s)
```
## 영상 47.9초
```
21:59:12 start {person}{not_visible}{unknown}
21:59:12 end {person}{kitchen}
[ongoing] {person}{not_visible}{unknown} since 21:59:12 (4s)
```
## 영상 47.9초
```
21:59:12 start {person}{not_visible}{unknown}
21:59:12 end {person}{kitchen}
[ongoing] {person}{not_visible}{unknown} since 21:59:12 (6s)
```

## 관찰 흐름 상태(GET /api/brain)
```json
{
  "ok": true,
  "frames": 351,
  "duplicates": 53,
  "detector": "yolo26s-seg",
  "pose": "yolo26n-pose",
  "provider": "cpu",
  "vlm_model": "q9",
  "detected": 144,
  "detect_ms": 296,
  "posed": 44,
  "pose_ms": 130,
  "queued": 0,
  "skipped": 207,
  "yolo_missing": {
    "cap": 0,
    "error": 0,
    "stale": 0
  },
  "vlm": {
    "sent": 27,
    "missing": {
      "cap": 0,
      "timeout": 0,
      "format": 0,
      "error": 0
    },
    "inflight": 27,
    "costUsd": 0
  },
  "time_source": "phone",
  "time_err_ms": 2,
  "dataset": null,
  "closer": {
    "looks": 0,
    "failed": 0,
    "costUsd": 0,
    "model": "q9"
  },
  "look": {
    "calls": 0,
    "costUsd": 0,
    "looks": 0,
    "waits": 0,
    "tells": 0
  }
}
```

## 서버 기록 마지막 40줄
```
[경고] OpenRouter는 더 쓰지 않아요, PAM_LLM_BASE_URL을 지우세요
twin 데이터: 집 mokryeon_180b(한양목련 180B (도면 기준 · 방 4·욕실 3)) · scene (/srv/exp/kw/twin) · 기기 12개 · 방 15개
[경고] OPENAI_API_KEY가 없어 에이전트(openai)가 준비되지 않았습니다. 폰 대화가 실패합니다.
관찰 흐름: 엔진 프레임 100ms · VLM 프레임 2000ms · 감지 yolo26s-seg(cpu) · VLM q9 최근 1장 동시 64개 · 감지 대기열 100000
[경고] VLM_FACTS_ONLY=1: VLM에 사진 한 장의 장면그래프(상태·자리·사람 → 물건 관계)만 묻습니다(하는 일·순간 동작 없음). 키워드 실험용입니다.
[phone] 폰 연결(지금 1대)
```