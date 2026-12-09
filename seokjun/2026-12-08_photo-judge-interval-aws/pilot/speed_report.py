"""속도·간격 시험(live_speed.py) 결과 → 조건마다 한 줄 표(12-08).

    python speed_report.py <결과 폴더(조건 폴더들이 든 곳)> <표.md>
"""
import json
import sys
from pathlib import Path

import numpy as np

from stalls import stalls


def q(xs, p):
    xs = [x for x in xs if x is not None]
    return round(float(np.percentile(xs, p)), 1) if xs else None


def summary(photos, judges, gpu, dur):
    """조건 하나의 요약. dur = 영상 길이 합(초)."""
    s = {}
    if photos:
        s["사진 수"] = len(photos)
        s["사진 1장 중간(ms)"] = q([r["total_ms"] for r in photos], 50)
        s["사진 1장 95%(ms)"] = q([r["total_ms"] for r in photos], 95)
        for m in ("yolo", "rtmw", "gaze", "low"):   # low = 약한 결과(YOLO 한 번 더, 12-08부터)
            s[f"{m} 중간(ms)"] = q([r.get(f"{m}_ms") for r in photos], 50)
        due = len(photos) + sum(r["dropped_after"] for r in photos)
        s["버린 사진(%)"] = round(100 * sum(r["dropped_after"] for r in photos) / due, 1)
        s["사진 늦음 중간(ms)"] = q([r["lag"] * 1000 for r in photos], 50)
        s["초당 사진"] = round(len(photos) / dur, 2)
        s["사진 AI 바쁜 시간(%)"] = round(100 * sum(r["total_ms"] for r in photos) / 1000 / dur, 1)   # 영상 시간 중 사진 AI가 일한 비율(12-09 여유)
    if judges:
        ok = [r for r in judges if not r["error"]]
        s["판단 수"] = len(judges)
        s["판단 실패"] = len(judges) - len(ok)
        s["판정 AI 멈춤"] = len(stalls(judges))   # 답 길이로 볼 때보다 5초 넘게 더 걸린 판단(12-09, 다시 돌리는 기준)
        s["판단 중간(초)"] = q([r["ms"] / 1000 for r in ok], 50)
        s["판단 95%(초)"] = q([r["ms"] / 1000 for r in ok], 95)
        s["판단 최대(초)"] = q([r["ms"] / 1000 for r in ok], 100)
        s["차례 기다림 중간(초)"] = q([r["wait"] for r in judges], 50)
        s["분당 판단"] = round(len(judges) / dur * 60, 1)
        s["보낸 글 토큰 중간"] = q([r["prompt_tokens"] for r in ok], 50)
        s["판정 AI 바쁜 시간(%)"] = round(100 * sum(r["ms"] for r in judges) / 1000 / dur, 1)   # 실패한 부름도 GPU를 썼으므로 넣는다
    if gpu:
        s["GPU 메모리 최대(MiB)"] = max(m for m, _ in gpu)
        s["GPU 사용률 평균(%)"] = round(float(np.mean([u for _, u in gpu])), 1)
    return s


def accuracy(acc):
    """맞히는 정도 칸(준비 작업 16번): accuracy.py가 남긴 acc/keywords.json·acc/judge.json. 다시 묻기 3번은 «·»로 잇는다."""
    s = {}
    if (acc / "keywords.json").exists():
        tot = [r["total"] for r in json.load(open(acc / "keywords.json", encoding="utf-8"))]
        s["키워드 잡음"] = f"{sum(t['caught'] for t in tot)}/{sum(t['answer'] for t in tot)}"
        s["키워드 헛줄"] = sum(t["false_n"] for t in tot)
    if (acc / "judge.json").exists():
        res = json.load(open(acc / "judge.json", encoding="utf-8"))
        for key, name in (("ours", "우리"), ("answer", "정답")):
            runs = [res[k] for k in sorted(res) if k.rsplit("-", 1)[0] == key]
            if not runs:
                continue
            hits = [r["앱이 낸 신호"]["맞음"].split("/") for r in runs]
            s[f"{name} 신호 맞음"] = "·".join(h for h, _ in hits) + "/" + hits[0][1]
            s[f"{name} 가짜"] = "·".join(str(r["앱이 낸 신호"]["가짜"]) for r in runs)
            s[f"{name} 형식 실패"] = sum(r["형식 실패"] for r in runs)
            late = [r["늦음"]["가운데"] for r in runs if r["늦음"]["가운데"] is not None]
            s[f"{name} 늦음 가운데(초)"] = round(float(np.median(late)), 2) if late else None
    return s


def read_gpu(path):
    out = []
    for line in Path(path).read_text().splitlines():
        p = [x.strip() for x in line.split(",")]
        if len(p) == 3 and p[1].isdigit():
            out.append((int(p[1]), int(p[2])))
    return out


def load(folder):
    f = Path(folder)
    rd = lambda n: [json.loads(l) for l in open(f / n, encoding="utf-8")] if (f / n).exists() else []
    info = json.load(open(f / "info.json", encoding="utf-8"))
    dur = sum(v["dur"] for v in info["videos"].values())
    return {**summary(rd("photos.jsonl"), rd("judges.jsonl"), read_gpu(f / "gpu.csv") if (f / "gpu.csv").exists() else [], dur),
            **accuracy(f / "acc")}


def main():
    root, out = Path(sys.argv[1]), Path(sys.argv[2])
    rows = [(d.name, load(d)) for d in sorted(root.iterdir()) if (d / "info.json").exists()]
    cols = list(dict.fromkeys(k for _, s in rows for k in s))
    lines = ["| 조건 | " + " | ".join(cols) + " |", "|" + "---|" * (len(cols) + 1)]
    lines += ["| " + n + " | " + " | ".join("" if s.get(c) is None else str(s[c]) for c in cols) + " |" for n, s in rows]
    out.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print("\n".join(lines))


if __name__ == "__main__":
    main()
