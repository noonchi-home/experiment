"""간격 실험의 GPU 판정 AI 답으로 채점하기(12-09): 다시 묻지 않고 GPU가 실제로 본 글·낸 답을 앱 코드에 넣는다.
    python gpu_replay.py <조건 폴더> <그 사진 간격의 speed-prompts-10-p*.json> <내보낼 폴더>
내보낼 폴더에 judges.jsonl과 acc/sheet-ours.jsonl(조건의 우리 키워드 시험지에서 글만 GPU가 본 글로 바꾼 것)을 쓴다.
그다음 judge_run.ts --replay <내보낼 폴더>/judges.jsonl 로 acc/answers-ours-1.jsonl을 만들고 accuracy.py score로 채점한다.
"""
import json
import shutil
import sys
from pathlib import Path


def gpu_sheet(sheet, judges, prompts):
    """시험지 줄마다 글을 GPU가 그 판단에서 본 관찰 글(obs_t 때 글, 아직 처리한 사진이 없으면 빈 글)로 바꾼다."""
    obs_t = {(j["video"], round(j["start"], 4)): j["obs_t"] for j in judges}
    text_at = {v: {round(t, 3): x for t, x in p["obs"]} for v, p in prompts.items()}
    out = []
    for q in sheet:
        t = obs_t[(q["video"], round(q["t"], 4))]
        out.append({**q, "text": "" if t is None else text_at[q["video"]][round(t, 3)]})
    return out


def main():
    cond, prompts, out = Path(sys.argv[1]), json.load(open(sys.argv[2], encoding="utf-8")), Path(sys.argv[3])
    rows = lambda f: [json.loads(x) for x in open(f, encoding="utf-8") if x.strip()]
    sheet = gpu_sheet(rows(cond / "acc" / "sheet-ours.jsonl"), rows(cond / "judges.jsonl"), prompts)
    (out / "acc").mkdir(parents=True, exist_ok=True)
    shutil.copy(cond / "judges.jsonl", out / "judges.jsonl")
    (out / "acc" / "sheet-ours.jsonl").write_text("".join(json.dumps(q, ensure_ascii=False) + "\n" for q in sheet), encoding="utf-8")
    print(f"{cond.name}: 판단 {len(sheet)}개")


if __name__ == "__main__":
    main()
