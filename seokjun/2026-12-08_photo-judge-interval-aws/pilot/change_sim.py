"""간격 실험 보충(12-09, 사후): 키워드 거르기를 바꿨을 때 «새 줄 생기면» 판정 AI를 부르는 시각을 모의로 셈한다.

    python change_sim.py <본 실행 조건 폴더(새 줄 생기면)> <인정·끝 초> <바라봄 아닌 줄 끝 초> <새 폴더>

- 사진 AI 결과(raw)와 사진마다 처리가 끝난 시각(photos.jsonl)은 그 GPU 실행 그대로 쓰고, 키워드만 거르기를 바꿔 다시 만든다.
- 로봇이 아는 글(사진 처리가 끝날 때마다)에 아직 안 본 줄이 생기면 그때 부르고, 판단 중에 생긴 줄은 판단이 끝나자마자 부른다
  (live_speed.judge_loop와 같음). 판단 한 번에 걸린 시간은 같은 영상에서 시각이 가장 가까운 실제 GPU 판단의 시간을 쓴다.
- 새 폴더의 judges.jsonl(모의 부름)로 accuracy.sheets가 시험지를 만든다. 다시 묻기·채점은 judge_run.ts·accuracy.py score로 따로.
"""
import json
import shutil
import sys
from pathlib import Path

import numpy as np

from live_speed import watched


def change_calls(known, dur, took):
    """known = [(알게 된 시각, 그때 아는 글)] 시각 차례, took(T) = T초에 부른 판단이 걸린 초 → 부름마다 (시작, 끝)."""
    seen, free, text, i, out = set(), 0.0, "", 0, []
    while True:
        while i < len(known) and known[i][0] <= free + 1e-9:
            text = known[i][1]
            i += 1
        T = free
        if not (watched(text) - seen):
            while i < len(known) and not (watched(known[i][1]) - seen):
                i += 1
            if i == len(known):
                break
            T, text = known[i]
            i += 1
        if T >= dur:
            break
        out.append((T, T + took(T)))
        seen, free = watched(text), out[-1][1]
    return out


def main(src, start_s, body_s, out):
    import keywords_rules as k
    k.START_S = k.END_S = start_s
    k.BODY_END_S = body_s
    import accuracy
    import judge_text
    import keywords
    from common import read_raw

    src, out = Path(src), Path(out)
    if out.exists():
        shutil.rmtree(out)
    out.mkdir(parents=True)
    for f in ("info.json", "photos.jsonl", "gpu.csv"):
        shutil.copy(src / f, out / f)
    shutil.copytree(src / "raw", out / "raw")
    info = json.loads((src / "info.json").read_text(encoding="utf-8"))
    photos, real = accuracy.jsonl(src / "photos.jsonl"), accuracy.jsonl(src / "judges.jsonl")
    rows = []
    for raw in sorted((out / "raw").glob("*.jsonl")):
        v = raw.stem
        kw = keywords.run(raw, out / "acc" / "keywords-3d", accuracy.WORLD[v])
        done = accuracy.done_map([p for p in photos if p["video"] == v], read_raw(raw))
        times = sorted(done.values())
        known = [(T, q["text"]) for T, q in zip(times, judge_text.live_sheet(v, "ours", times, kw, done))]
        mine = [j for j in real if j["video"] == v and j.get("error") is None]
        starts = np.array([j["start"] for j in mine])
        near = lambda T: mine[int(np.abs(starts - T).argmin())]
        for s, e in change_calls(known, info["videos"][v]["dur"], lambda T: near(T)["end"] - near(T)["start"]):
            j = near(s)
            rows.append({"video": v, "policy": "change-sim", "start": round(s, 4), "end": round(e, 4), "wait": 0.0, "ms": round((e - s) * 1000, 1),
                         "error": None, "prompt_tokens": j.get("prompt_tokens"), "completion_tokens": j.get("completion_tokens")})
    (out / "judges.jsonl").write_text("".join(json.dumps(r) + "\n" for r in rows), encoding="utf-8")
    print("모의 부름", len(rows), "번(실제", len(real), "번), 판정 AI 바쁜 시간",
          round(100 * sum(r["ms"] for r in rows) / 1000 / sum(x["dur"] for x in info["videos"].values()), 1), "%")
    print("시험지", accuracy.sheets(out)[1])


if __name__ == "__main__":
    main(sys.argv[1], float(sys.argv[2]), float(sys.argv[3]), sys.argv[4])
