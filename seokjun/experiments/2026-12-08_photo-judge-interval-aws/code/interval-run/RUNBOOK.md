# 간격 실험 실행 순서서 (준비 작업 14번, 2026-12-08)

조건·반복·시간·돈은 `../../notes/interval-conditions.md`를 따른다. 시범(dry, 15번)은 자동, 본 실행(full, 18번)은 승인 뒤.
명령은 모두 이 폴더(`interval-run/`)에서 Git Bash로 돌린다. `A="aws --profile team --region ap-northeast-2"`.

## 순서

| 차례 | 할 일 | 명령 | 확인할 것 |
|---|---|---|---|
| 0 | 판단 글 만들기(이 PC) | `JUDGE_APP=<앱 사본> bash make_prompts.sh` | speed-prompts-10-p0.1·p0.2·p0.5·p1.0.json 4개 |
| 1 | 올려 두기 | `bash stage.sh` | 올림 16개(코드 4·서버 글 4·판단 글 4·영상 4) + md5 목록 |
| 2 | 서버 켜기 | `$A ec2 start-instances --instance-ids i-04d9b669b52a354f3` → `$A ec2 wait instance-running …` | SSM 연결(`$A ssm describe-instance-information`의 PingStatus Online) |
| 3 | 준비 | `python -I ssm.py server/setup.sh 1200 <안전 꺼짐 분>` (시범 40, 본 실행 300 — 멈춘 조건 다시 돌리기 몫 포함) | 마지막 줄 `SETUP-OK`, 열쇠 확인 401·200·0번 |
| 4 | 띄우기 | `python -I ssm.py server/start.sh 120 dry` (본 실행은 `full`) | 첫 조건 «시작» 줄 |
| 5 | 지켜보기 | `python -I ssm.py server/status.sh 60 dry` 몇 분마다 | rc 0, 판단 실패 0, GPU·디스크, «멈춤 → 한 번 더» 줄 |
| 6 | 꺼짐 확인 | `$A ec2 describe-instances --instance-ids i-04d9b669b52a354f3 --query "Reservations[0].Instances[0].State.Name"` 두 번 | `stopped` |
| 7 | 받기 | `$A s3 cp s3://judge-size-tmp-20261203212755/pilot/interval/out-dry ../../../../runtime/pilot-out/interval-dry --recursive`, 판정 AI 기록 `…/pilot/interval/vllm-dry.log` | 조건 폴더 수(redo- 포함) |
| 8 | GPU 답 비교 | `../../../../runtime/pilot-venv/Scripts/python.exe ../pilot/compare_vllm.py <조건 폴더> ../../../../runtime/pilot-out/judge/speed-prompts-10-p<그 조건 사진 간격>.json` (사진 안 본 조건은 p0.1) | 고른 신호 같음 비율 |
| 9 | 맞히는 정도 | `JUDGE_APP=<앱 사본> bash acc_run.sh <조건 폴더들>` | 답 모자람 0, judge.json |
| 10 | 표 | `python ../pilot/speed_report.py <결과 폴더> <표.md>` | 조건마다 한 줄 |
| 11 | 고르기 | `python ../pilot/pick_best.py <결과 폴더> <고르기.json>` (본 실행만, 반복 확인 2쌍 필요) | 단계마다 남은 조건, 고른 조건 |

## 멈추는 때

- 조건 rc가 0이 아니거나 판단 실패가 나오면: `status.sh`로 그 조건 기록을 보고, 고칠 수 없으면 서버를 끈다(`$A ec2 stop-instances …`).
- 돈: 한 번에 $25를 넘을 것 같으면 멈춘다. GPU 시간당 $2.75652.
- 서버는 run.sh 끝에서 스스로 꺼지고, setup.sh가 건 안전 꺼짐도 있다. 꺼진 것은 6번으로 반드시 확인한다.

## 열쇠

- vLLM 열쇠는 서버 안에서 만들어 파일로만 쓴다: `docker --env-file`(VLLM_API_KEY), curl은 `-H @파일`. 명령 인자·화면에 열쇠 글자가 나오지 않는다.
- setup.sh가 «열쇠 없이 401, 열쇠로 200, vLLM 기록 속 열쇠 0번»을 확인하고, 아니면 멈춘다. run.sh 끝에서 열쇠 파일을 지운다.
- OpenRouter 열쇠는 이 PC 환경변수(OPENROUTER_API_KEY)로만 쓴다.
