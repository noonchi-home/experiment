"""사진 단계 기록(kw/)에서 칸마다 판단 글과 시험지(cells/)를 만든다. 사진 AI를 다시 부르지 않는다.

쓰는 법: python -I scripts/judge-size/make_cells.py <실험 폴더> <noonchi 코드 폴더(exp/kw-numbered)> [--ns 3,5,8,12,20] [--runs 1,2,3] [--only i2000:5,i1000:5 …]
  실험 폴더/kw/i<간격>/r<번>/<영상>/ → 실험 폴더/cells/i<간격>/n<장수>/r<번>/ (kw-<영상>.keywords.md·jsonl·world.jsonl, exam.json)
모으는 시간(ms) = 장수 × 그 간격의 실제 찍힌 간격 중간값(영상이 끝나기 전 사진, 판 전체). TV는 가전 신호(켜짐 15초·꺼짐 34초)를 넣고, TV 영상이 아닌 곳은 늘 꺼짐으로 넣는다.
시험지는 build_exam.py --slow 1 --suffix "" --accept-unknown-done 이다.
"""
import json
import statistics
import subprocess
import sys
from pathlib import Path

ROOT, CODE = Path(sys.argv[1]), Path(sys.argv[2])
arg = lambda k, d: sys.argv[sys.argv.index(k) + 1] if k in sys.argv else d
NS = [int(x) for x in arg("--ns", "3,5,8,12,20").split(",")]
RUNS = [int(x) for x in arg("--runs", "1,2,3").split(",")]
ONLY = set(arg("--only", "").split(",")) - {""}
CLIPS = ["water", "water2", "sink", "tv", "reenter"]
HERE = Path(__file__).resolve().parent


def jl(p):
    return [json.loads(l) for l in open(p, encoding="utf-8") if l.strip()]


def actual_interval(iv):
    gaps = []
    for rd in sorted((ROOT / "kw" / f"i{iv}").glob("r*")):
        for c in CLIPS:
            d = rd / c
            if not (d / "raw.jsonl").exists():
                continue
            w = jl(d / f"kw-{c}.keywords.world.jsonl")
            end = max(r["sec"] for r in w)
            ended_at = min(r["at"] for r in w if r["sec"] >= end - 0.01)
            cap = sorted(int(x["capturedAtMs"]) for x in jl(d / "raw.jsonl") if x["kind"] == "photo" and int(x["capturedAtMs"]) <= ended_at)
            gaps += [(b - a) / 1000 for a, b in zip(cap, cap[1:])]
    return statistics.median(gaps)


jobs, cells = [], []
for ivdir in sorted((ROOT / "kw").glob("i*"), key=lambda p: -int(p.name[1:])):
    iv = int(ivdir.name[1:])
    act = actual_interval(iv)
    for n in NS:
        if ONLY and f"i{iv}:{n}" not in ONLY:
            continue
        for r in RUNS:
            if not (ivdir / f"r{r}").exists():
                continue
            out = ROOT / "cells" / f"i{iv}" / f"n{n}" / f"r{r}"
            cells.append(out)
            for c in CLIPS:
                src = ivdir / f"r{r}" / c / f"kw-{c}.keywords.world.jsonl"
                if src.exists():
                    jobs.append({"in": str(src), "outDir": str(out), "clip": f"kw-{c}", "windowMs": round(n * act * 1000),
                                 "tv": [15, 34] if c == "tv" else [1e9, 1e9 + 1], "slow": 1})
plan = ROOT / "cells-plan.json"
plan.write_text(json.dumps(jobs), encoding="utf-8")
print(f"칸 판 {len(cells)}개, 글 만들기 {len(jobs)}개")
subprocess.run(["npx", "tsx", "scripts/keyword-cells.ts", "--plan", str(plan)], cwd=CODE, check=True, shell=(sys.platform == "win32"))
for out in cells:
    subprocess.run([sys.executable, "-I", str(HERE / "build_exam.py"), str(out), str(out / "exam.json"), "--slow", "1", "--suffix", "", "--accept-unknown-done"], check=True)
print("끝")
