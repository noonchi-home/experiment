# 새 모델 사전 시험 코드

계획: `../pilot-plan.md`, 정답: `answers.json`(= `../pilot-answers-draft.md`, 확인 전).
영상은 `runtime/pilot-videos/`, 결과는 `runtime/pilot-out/`(둘 다 공유 안 함).

| 파일 | 하는 일 | 어디서 |
|---|---|---|
| `run_models.py` | 0.1초마다 사진에 YOLO26-l-seg+TrackTrack, RTMW, Gaze-LLE를 돌려 `raw/<영상>.jsonl`, 시간·메모리를 `run.json`, 세 모델 자기 그리기 함수로 그린 `overlay/<영상>.mp4`(더한 것은 눈→시선 화살표 하나) | GPU 서버 |
| `score.py` | 정답과 비교해 `결과표.md` | 이 PC |
| `fake_raw.py` | 모델 없이 가짜 결과를 만들어 채점 코드만 확인 | 이 PC |
| `keywords.py` | 물건 이름 잇기(`objects.py`, 손 계산 `hands.py`, 설정 `keywords_rules.py`) → 사진마다 키워드 → 5장 start·end 줄을 `keywords/<영상>.txt`·`.json` | 이 PC |
| `draw_names.py` | 합친 영상: YOLO 윤곽(투명도 0.2)·RTMW 관절(점수 2.5 미만 안 그림)·시선 + 우리 물건 이름·든 손 선·지나온 길·지금 키워드를 `keywords/<영상>-all(-h264).mp4`. ultralytics·rtmlib이 필요해 `runtime/pilot-venv`(CPU, 1.3GB)로 돌린다 | 이 PC |
| `tests/` | `python -m unittest discover -s tests -t .` (이 폴더에서) | 이 PC |

## 순서

1. 서버: 영상과 이 폴더를 올리고 `pip install -r requirements.txt` 후 `python run_models.py --videos <영상 폴더> --out <결과 폴더> [--only <영상 이름>]`.
2. 서버: `raw/`·`overlay/`·`run.json`을 내려받고 서버를 중지한다.
3. 이 PC: `python score.py`.
4. 이 PC: `python keywords.py --out <결과 폴더>`, 그림은 `runtime/pilot-venv/Scripts/python.exe draw_names.py --out <결과 폴더> --video <영상 이름>`. 계획: `../plan-keyword-rules.md`.
