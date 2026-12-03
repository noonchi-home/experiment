"""사진 AI 키워드 채점 (기준: docs/experiments/judge-model-size-2026-12-03/photo-ai-plan.md).

쓰는 법: python -I score_photo.py <내보낼 폴더> <이름>=<kw 폴더> [<이름>=<kw 폴더> ...]
  <kw 폴더> 안에 r1, r2, r3 가 있고 그 안에 영상 폴더(water, water2, sink, tv, reenter)가 있다.
줄이 있던 구간은 판단 글의 «HH:MM:SS start/end <줄>» (사진을 찍은 시각)으로 만든다.
"""
import csv
import json
import re
import statistics
import sys
from pathlib import Path

OUT = Path(sys.argv[1])
SETS = [a.split("=", 1) for a in sys.argv[2:]]
OUT.mkdir(parents=True, exist_ok=True)
SLOW = 1.5
TOL = 3.0  # 느린 영상 초 (사진 두 장 간격)

# 원래 영상 초 (a, b) = a초 시작 ~ b초가 끝날 때까지
WIN = {
    "sit": {"water": [(6, 18)], "water2": [(11, 29)], "sink": [(20, 36)], "reenter": [(10, 26), (59, 76)], "tv": [(11, 36)]},
    "drink": {"water": [(14, 16)], "water2": [(23, 27)], "sink": [(31, 34)], "reenter": [(22, 25), (68, 71)], "tv": []},
    "sink": {"water": [(28, 31)], "water2": [(42, 48)], "sink": [(48, 52)], "reenter": [(86, 92)], "tv": []},
    "gone": {"water": [(30, 31)], "water2": [(0, 0), (47, 48)], "sink": [(0, 1), (51, 52)], "reenter": [(0, 0), (35, 49), (88, 92)], "tv": [(0, 0), (45, 46)]},
}
PAT = {
    "sit": re.compile(r"^\{person\}\{sitting_on\}\{[^}]*\}$"),
    "drink": re.compile(r"^\{person\}\{drinking_from\}\{cup[^}]*\}$"),
    "sink": re.compile(r"^\{cup[^}]*\}\{inside\}\{sink[^}]*\}$"),
    "gone": re.compile(r"^\{person\}\{not_visible\}\{[^}]*\}$"),
}
NAME = {"sit": "앉음", "drink": "마심", "sink": "컵이 싱크대 안", "gone": "사람 안 보임"}
CLIPS = ["water", "water2", "sink", "tv", "reenter"]
STAMP = re.compile(r"^(\d\d):(\d\d):(\d\d) (start|end) (\{.*\})$", re.M)


def jl(p):
    return [json.loads(x) for x in open(p, encoding="utf-8") if x.strip()]


def sod(h, m, s):
    return int(h) * 3600 + int(m) * 60 + float(s)


ONGOING = re.compile(r"^\[ongoing\] (\{.*\}) since (\d\d):(\d\d):(\d\d) \(", re.M)


def intervals(rows, wsecs):
    """줄 모양별로 [시작, 끝] 구간(느린 영상 초)을 만든다.
    시작 = start 줄 또는 [ongoing] 줄의 since 시각(사진 찍은 시각), 끝 = 그 줄의 end 시각, 없으면 마지막으로 이어지던 판단의 영상 초.
    영상이 끝난 뒤 판단은 영상 끝(wsecs 마지막 값)으로 자른다.
    """
    m = re.search(r"T(\d\d):(\d\d):(\d\d\.\d+)", rows[0]["t"])
    off = sod(*m.groups()) - wsecs[0]
    inst, ends = {}, {}
    for r, ws in zip(rows, wsecs):
        for h, mi, s, kind, line in STAMP.findall(r["text"]):
            at = sod(h, mi, s) - off
            if kind == "start":
                inst[(line, at)] = max(inst.get((line, at), at), ws)
            else:
                ends.setdefault(line, []).append(at)
        for line, h, mi, s in ONGOING.findall(r["text"]):
            at = sod(h, mi, s) - off
            inst[(line, at)] = max(inst.get((line, at), at), ws)
    spans = {k: [] for k in PAT}
    for (line, a), seen in inst.items():
        later = [e for e in ends.get(line, []) if e >= a - 0.5]
        b = min(later) if later else seen
        b = min(max(b, a), wsecs[-1])
        for k, p in PAT.items():
            if p.match(line):
                spans[k].append((a, b))
    return spans


def sink_spans(world):
    """사진 AI 답 기록(월드 스테이트)에서 컵의 장소가 in_sink였던 구간(느린 영상 초). 판단 글은 이 장소를 줄로 쓰지 않는다."""
    start_epoch = world[0]["at"] - world[0]["sec"] * 1000
    end = world[-1]["sec"]
    firsts = []
    for r in world:
        for o in r["world"]["objects"]:
            f = (o.get("facts") or {}).get("place")
            if o["id"].startswith("cup") and f and f.get("value") == "in_sink":
                firsts.append((o["id"], f["since_ms"]))
    seen = {}
    for oid, since in firsts:
        seen[oid] = min(seen.get(oid, since), since)
    return [(min(max((s - start_epoch) / 1000, 0.0), end), end) for s in seen.values()]


def union(sp):
    out = []
    for a, b in sorted(sp):
        if out and a <= out[-1][1]:
            out[-1][1] = max(out[-1][1], b)
        else:
            out.append([a, b])
    return out


def overlap(u, a, b):
    return sum(max(0.0, min(y, b) - max(x, a)) for x, y in u)


def score_run(root, r):
    res = {k: {"caught": 0, "windows": 0, "cov": 0.0, "win_sec": 0.0, "false": 0.0} for k in PAT}
    for c in CLIPS:
        d = root / f"r{r}" / c
        rows = jl(d / f"kw-{c}-slow15.keywords.jsonl")
        w = jl(d / f"kw-{c}-slow15.keywords.world.jsonl")
        spans = intervals(rows, [x["sec"] for x in w])
        spans["sink"] = sink_spans(w)
        for k in PAT:
            u = union(spans[k])
            wins = [(a * SLOW, (b + 1) * SLOW) for a, b in WIN[k][c]]
            for a, b in wins:
                res[k]["windows"] += 1
                res[k]["win_sec"] += b - a
                res[k]["cov"] += overlap(u, a, b)
                res[k]["caught"] += overlap(u, a - TOL, b + TOL) > 0
            total = sum(y - x for x, y in u)
            near = sum(overlap(u, a - TOL, b + TOL) for a, b in wins)
            res[k]["false"] += max(0.0, total - near)
    return res


def timing(root):
    yolo, vlm, used, dropped, retry = [], [], 0, 0, 0
    for r in (1, 2, 3):
        for c in CLIPS:
            for x in jl(root / f"r{r}" / c / "raw.jsonl"):
                if x["kind"] == "yolo":
                    yolo.append(x["totalMs"] / 1000)
                elif x["kind"] == "call":
                    if x["ok"]:
                        vlm.append(x["ms"] / 1000)
                    else:
                        retry += 1
                elif x["kind"] == "photo":
                    used += x["result"] == "ok"
                    dropped += x["result"] != "ok"
    q = lambda v, p: statistics.quantiles(v, n=100)[p - 1]
    return {"YOLO 중간값(초)": statistics.median(yolo), "사진 AI 답 수": len(vlm), "사진 AI 중간값(초)": statistics.median(vlm), "사진 AI 95%(초)": q(vlm, 95),
            "사진 AI 최대(초)": max(vlm), "반영된 사진": used, "버려진 사진": dropped, "다시 물은 횟수": retry}


def write(name, rows):
    with open(OUT / f"{name}.csv", "w", encoding="utf-8-sig", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0]))
        w.writeheader()
        w.writerows(rows)
    cell = lambda v: f"{v:.2f}" if isinstance(v, float) else str(v)
    md = ["| " + " | ".join(rows[0]) + " |", "|" + "---|" * len(rows[0])] + ["| " + " | ".join(cell(v) for v in r.values()) + " |" for r in rows]
    (OUT / f"{name}.md").write_text("\n".join(md) + "\n", encoding="utf-8")


acc, tim, summary = [], [], {}
for label, root in SETS:
    root = Path(root)
    runs = [score_run(root, r) for r in (1, 2, 3)]
    summary[label] = runs
    for k in PAT:
        cov = [100 * x[k]["cov"] / x[k]["win_sec"] for x in runs]
        acc.append({"사진 AI": label, "줄": NAME[k], "전체 구간": runs[0][k]["windows"],
                    "잡은 구간(3번 각각)": " / ".join(str(x[k]["caught"]) for x in runs),
                    "맞은 시간 비율 %(3번 각각)": " / ".join(f"{v:.0f}" for v in cov),
                    "헛줄 시간 초(3번 각각)": " / ".join(f"{x[k]['false']:.0f}" for x in runs)})
    t = timing(root)
    tim.append({"사진 AI": label, **t})
write("사진AI-정확도", acc)
write("사진AI-시간", tim)
json.dump(summary, open(OUT / "사진AI-채점.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print("끝", OUT)
