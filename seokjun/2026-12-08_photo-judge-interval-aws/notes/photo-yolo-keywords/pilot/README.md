# 새 모델 사전 시험 코드

계획: `../pilot-plan.md`, 정답: `answers.json`(= `../pilot-answers-draft.md`, 사용자 확인 전).
영상은 `runtime/pilot-videos/`, 결과는 `runtime/pilot-out/`(둘 다 공유 안 함).

| 파일 | 하는 일 | 어디서 |
|---|---|---|
| `run_models.py` | 0.1초마다 사진에 YOLO26-l-seg+TrackTrack, RTMW, Gaze-LLE를 돌려 `raw/<영상>.jsonl`, 시간·메모리를 `run.json`에 | GPU 서버 |
| `overlay.py` | 결과를 영상 위에 그려 `overlay/<영상>.mp4` (물건 윤곽·번호, 몸·손·얼굴 점, 시선 화살표·열 지도, 아래 정답 띠) | 이 PC |
| `score.py` | 정답과 비교해 `결과표.md` | 이 PC |
| `fake_raw.py` | 모델 없이 가짜 결과를 만들어 그리기·채점 코드만 확인 | 이 PC |

## 순서

1. 서버: 영상 7개와 이 폴더를 올리고 `pip install -r requirements.txt` 후 `python run_models.py --videos <영상 폴더> --out <결과 폴더>`.
2. 서버: `raw/`와 `run.json`을 내려받고 서버를 끈다(그림 그리기는 서버에서 하지 않는다).
3. 이 PC: `python score.py`, `python overlay.py`.
