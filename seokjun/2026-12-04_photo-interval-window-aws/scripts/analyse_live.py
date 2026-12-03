"""사진 AI와 판단 AI를 같은 GPU에서 동시에 돌린 확인(scripts/judge-size/server/live-check.sh) 분석.
쓰는 법: python -I analyse_live.py <live 폴더(results/live, cells/live가 든 곳)> <score_cells 결과 폴더(칸표.csv, 사진표.csv)> <내보낼 폴더>
사진 단계는 같은 간격의 혼자 돌린 값(사진표.csv)과, 판단 시간은 같은 칸을 혼자 돌린 값(칸표.csv)과 견준다."""
import csv
import json
import re
import statistics
import sys
from pathlib import Path

LIVE, SC, OUT = Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3])
OUT.mkdir(parents=True, exist_ok=True)
CLIPS = ["water", "water2", "sink", "tv", "reenter"]
jl = lambda p: [json.loads(l) for l in open(p, encoding="utf-8") if l.strip()]
q = lambda xs, p: statistics.quantiles(xs, n=100)[p - 1] if len(xs) > 1 else (xs[0] if xs else None)
cells = list(csv.DictReader(open(SC / "칸표.csv", encoding="utf-8-sig")))
photo = {int(r["간격 설정(ms)"]): r for r in csv.DictReader(open(SC / "사진표.csv", encoding="utf-8-sig"))}
col = lambda row, s: row[[k for k in row if k.startswith(s)][0]]
rows = []
for n in (5, 8):
    d = LIVE / "results" / "live" / f"i2000-n{n}"
    ex = LIVE / "cells" / "live" / f"i2000-n{n}" / f"n{n}" / "r1" / "judge.jsonl"
    res, vlm, gaps = {}, [], []
    for c in CLIPS:
        w = jl(d / c / f"kw-{c}.keywords.world.jsonl")
        end = max(r["sec"] for r in w)
        ended = min(r["at"] for r in w if r["sec"] >= end - 0.01)
        raw = jl(d / c / "raw.jsonl")
        cap = sorted(int(x["capturedAtMs"]) for x in raw if x["kind"] == "photo" and int(x["capturedAtMs"]) <= ended)
        gaps += [(b - a) / 1000 for a, b in zip(cap, cap[1:])]
        for x in raw:
            if x["kind"] == "photo" and int(x["capturedAtMs"]) <= ended:
                res[x["result"]] = res.get(x["result"], 0) + 1
            elif x["kind"] == "call" and x.get("ok") and int(x["sentAt"]) <= ended:
                vlm.append(x["ms"] / 1000)
    total = sum(res.values())
    j = jl(ex)
    jm = [r["ms"] / 1000 for r in j]
    alone = next(c for c in cells if int(c["간격 설정(ms)"]) == 2000 and int(c["장수"]) == n)
    p2 = photo[2000]
    rows.append({
        "칸": f"2초 × {n}장", "사진 수(동시)": total, "시간 초과로 버려진 비율(%)": 100 * res.get("timeout", 0) / total, "답 모양 깨져 버려진 비율(%)": 100 * res.get("format", 0) / total,
        "실제 간격 중간값(초)": statistics.median(gaps), "사진 AI 중간값(초)": statistics.median(vlm), "사진 AI 95%(초)": q(vlm, 95), "사진 AI 최대(초)": max(vlm),
        "(혼자) 시간 초과 비율(%)": float(p2["시간 초과 비율(%)"]), "(혼자) 사진 AI 중간값(초)": float(p2["사진 AI 중간값(초)"]), "(혼자) 사진 AI 95%(초)": float(p2["95%(초)"]),
        "판단 중간값(동시, 초)": statistics.median(jm), "판단 95%(동시, 초)": q(jm, 95), "판단 최대(동시, 초)": max(jm),
        "(혼자) 판단 중간값(초)": float(alone["판단 시간 중간값(초)"]), "(혼자) 판단 95%(초)": float(alone["판단 시간 95%(초)"]),
    })
cols = list(rows[0])
with open(OUT / "동시확인.csv", "w", encoding="utf-8-sig", newline="") as f:
    w = csv.DictWriter(f, fieldnames=cols)
    w.writeheader()
    w.writerows(rows)
cell = lambda v: f"{v:.2f}" if isinstance(v, float) else str(v)
(OUT / "동시확인.md").write_text("\n".join(["| " + " | ".join(cols) + " |", "|" + "---|" * len(cols)] + ["| " + " | ".join(cell(r[c]) for c in cols) + " |" for r in rows]) + "\n", encoding="utf-8")
print("끝", OUT)
